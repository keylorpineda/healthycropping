import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';

import { diag } from '@/diagnostics';
import { type SupportedCrop } from '@/version';
import {
  collectNativeMemory,
  getModelSource,
  loadCachedModel,
  resetLoadedModelsForTests,
} from './modelLoader';
import { runPhotoGate } from './photoGate';
import { assessPhotoQuality } from './photoQuality';
import { preprocessImageUri } from './preprocess';
import { getCropRegistry, getModelVersion, getSeverityForClass } from './registry';
import { type InferencePrediction, type InferenceResult, type TfliteRunner } from './types';

export { getModelSource, resetLoadedModelsForTests, type TfliteRunner };

/**
 * Numerically stable softmax implementation for raw model logits.
 */
export function softmax(values: Float32Array | number[]): number[] {
  let max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    if (val !== undefined && val > max) {
      max = val;
    }
  }

  let sum = 0;
  const exp = new Array<number>(values.length);
  for (let i = 0; i < values.length; i++) {
    const val = values[i];
    const expVal = val !== undefined ? Math.exp(val - max) : 0;
    exp[i] = expVal;
    sum += expVal;
  }

  for (let i = 0; i < values.length; i++) {
    const expVal = exp[i] ?? 0;
    exp[i] = sum > 0 ? expVal / sum : 0;
  }

  return exp;
}

/**
 * Parses model output tensor, checks calibrated confidence threshold,
 * and formats the final InferencePrediction.
 */
export function evaluatePrediction(
  crop: SupportedCrop,
  rawOutputs: Float32Array | number[],
  inferenceTimeMs = 0,
): InferencePrediction {
  const registry = getCropRegistry(crop);
  const labels = registry.labels;

  if (rawOutputs.length !== labels.length) {
    throw new Error(
      `Model output dimension mismatch: expected ${labels.length} classes, got ${rawOutputs.length}`,
    );
  }

  // Determine if output is already probabilities or raw logits
  let sum = 0;
  let allNonNegative = true;
  for (let i = 0; i < rawOutputs.length; i++) {
    const out = rawOutputs[i] ?? 0;
    sum += out;
    if (out < 0) allNonNegative = false;
  }

  const isProbabilities = allNonNegative && Math.abs(sum - 1.0) < 0.05;
  const probabilities = isProbabilities ? Array.from(rawOutputs) : softmax(rawOutputs);

  // Identify top-1 prediction
  let maxIndex = 0;
  let maxConfidence = -1;
  const probabilityMap: Record<string, number> = {};

  for (let i = 0; i < labels.length; i++) {
    const label = labels[i];
    const prob = probabilities[i] ?? 0;
    if (label) {
      probabilityMap[label] = Math.round(prob * 10000) / 10000;
    }
    if (prob > maxConfidence) {
      maxConfidence = prob;
      maxIndex = i;
    }
  }

  const predictedClass = labels[maxIndex] ?? 'healthy';
  const threshold = registry.confidence_threshold;
  const isLowConfidence = maxConfidence < threshold;
  const severity = getSeverityForClass(crop, predictedClass, isLowConfidence);

  return {
    crop,
    predictedClass,
    confidence: Math.round(maxConfidence * 10000) / 10000,
    threshold,
    isLowConfidence,
    severity,
    probabilities: probabilityMap,
    rawProbabilities: probabilities,
    inferenceTimeMs: Math.round(inferenceTimeMs),
  };
}

export function loadCropModel(
  crop: SupportedCrop,
  load: typeof loadTensorflowModel = loadTensorflowModel,
): Promise<TensorflowModel> {
  return loadCachedModel(getCropRegistry(crop), load);
}

function top3Probabilities(
  probabilities: Record<string, number>,
): Array<{ label: string; prob: number }> {
  return Object.entries(probabilities)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([label, prob]) => ({ label, prob }));
}

/**
 * Runs the complete on-device inference pipeline from image URI to structured prediction,
 * or returns a rejected photo when the on-device photo gate does not see the selected crop.
 */
export async function runInference(
  imageUri: string,
  crop: SupportedCrop,
  runner?: TfliteRunner,
  gateRunner?: TfliteRunner,
): Promise<InferenceResult> {
  const registry = getCropRegistry(crop);
  const startTime = Date.now();

  try {
    // 1. Preprocess image (224x224 RGB normalized to [-1, 1], shared with photo gate)
    const preprocessStart = Date.now();
    const inputTensor = await preprocessImageUri(
      imageUri,
      registry.input.width,
      registry.input.height,
      registry.normalization,
    );
    const preprocessMs = Math.max(0, Date.now() - preprocessStart);

    // 2. Photo quality check (too dark / too blurry skip the gate and keep existing behavior)
    const quality = assessPhotoQuality(
      inputTensor,
      registry.input.width,
      registry.input.height,
      registry.normalization,
    );

    // 3. Photo gate: verify the photo shows the selected crop before loading/running the disease model
    let gateMs: number | null = null;
    let gateScore: number | null = null;
    let gateThreshold: number | null = null;

    if (!quality.issue) {
      const gateStart = Date.now();
      const gate = await runPhotoGate(inputTensor, crop, gateRunner);
      gateMs = Math.max(0, Date.now() - gateStart);
      gateScore = gate.score;
      gateThreshold = gate.threshold;

      if (!gate.accepted) {
        const elapsedMs = Math.max(0, Date.now() - startTime);
        diag.event('ml_inference', {
          crop,
          model_version: getModelVersion(crop),
          preprocess_ms: preprocessMs,
          gate_ms: gateMs,
          gate_score: gate.score,
          gate_threshold: gate.threshold,
          gate_accepted: false,
          model_load_ms: 0,
          model_run_ms: 0,
          duration_ms: elapsedMs,
          rejected: true,
          rejection_reason: 'notCrop',
          quality_issue: null,
          brightness: Math.round(quality.brightness),
          sharpness: Math.round(quality.sharpness * 10) / 10,
          custom_runner: Boolean(runner),
        });

        return {
          rejected: true,
          crop,
          reason: 'notCrop',
          gateScore: gate.score,
          gateThreshold: gate.threshold,
        };
      }
    }

    // 4. Disease model (never loaded nor run when rejected by the gate)
    let rawOutput: Float32Array | number[];
    let modelRunMs: number;
    let modelLoadMs = 0;

    if (runner) {
      const runStart = Date.now();
      rawOutput = await runner.run(inputTensor);
      modelRunMs = Date.now() - runStart;
    } else {
      const loadStart = Date.now();
      const model = await loadCropModel(crop);
      modelLoadMs = Math.max(0, Date.now() - loadStart);

      const runStart = Date.now();
      const results = await model.run([inputTensor]);
      modelRunMs = Date.now() - runStart;
      const firstOutput = results[0];
      if (!firstOutput) {
        throw new Error('TFLite model did not return any output tensors');
      }
      rawOutput = firstOutput as Float32Array;
    }

    const elapsedMs = Date.now() - startTime;
    const evaluated = evaluatePrediction(crop, rawOutput, elapsedMs);
    const prediction: InferencePrediction = {
      ...evaluated,
      // An unusable photo gets the retake screen however confident the model is.
      ...(quality.issue && {
        isLowConfidence: true,
        severity: getSeverityForClass(crop, evaluated.predictedClass, true),
        qualityIssue: quality.issue,
      }),
      modelRunMs: Math.round(modelRunMs),
    };

    diag.event('ml_inference', {
      crop,
      model_version: getModelVersion(crop),
      preprocess_ms: preprocessMs,
      gate_ms: gateMs,
      gate_score: gateScore,
      gate_threshold: gateThreshold,
      gate_accepted: quality.issue ? null : true,
      model_load_ms: modelLoadMs,
      model_run_ms: prediction.modelRunMs ?? 0,
      duration_ms: prediction.inferenceTimeMs,
      predicted_class: prediction.predictedClass,
      severity: prediction.severity,
      confidence: prediction.confidence,
      threshold: prediction.threshold,
      abstained: prediction.isLowConfidence,
      quality_issue: quality.issue,
      brightness: Math.round(quality.brightness),
      sharpness: Math.round(quality.sharpness * 10) / 10,
      top3: top3Probabilities(prediction.probabilities),
      custom_runner: Boolean(runner),
    });

    return prediction;
  } catch (error) {
    diag.error('ml_inference_error', error, {
      crop,
      duration_ms: Math.max(0, Date.now() - startTime),
    });
    throw error;
  } finally {
    // Tensors and photo buffers live in native memory that Hermes does not count, so without this
    // the app grew about 4 MB per scan (#75).
    collectNativeMemory();
  }
}

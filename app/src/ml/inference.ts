import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';

import { diag } from '@/diagnostics';
import { type SupportedCrop } from '@/version';
import { assessPhotoQuality } from './photoQuality';
import { preprocessImageUri } from './preprocess';
import {
  getCropRegistry,
  getModelResourceName,
  getModelVersion,
  getSeverityForClass,
} from './registry';
import { type InferencePrediction, type ModelRegistry } from './types';

export interface TfliteRunner {
  run: (inputTensor: Float32Array) => Promise<Float32Array | number[]>;
}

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

/**
 * Model source for `react-native-fast-tflite`. A value without `://` is resolved on Android
 * as a raw resource name, which `app/plugins/withTfliteModels.js` bundles at prebuild.
 */
export function getModelSource(registry: ModelRegistry): { url: string } {
  return { url: getModelResourceName(registry) };
}

/**
 * Loaded interpreters per crop. Loading a 5-8 MB model on every scan cost hundreds of
 * milliseconds on the emulator (#75); a failed load is dropped so the next scan retries.
 */
const loadedModels = new Map<SupportedCrop, Promise<TensorflowModel>>();

export function loadCropModel(
  crop: SupportedCrop,
  load: typeof loadTensorflowModel = loadTensorflowModel,
): Promise<TensorflowModel> {
  const registry = getCropRegistry(crop);
  const modelVersion = getModelVersion(crop);
  const modelSha256 = typeof registry.model_sha256 === 'string' ? registry.model_sha256 : null;

  const cached = loadedModels.get(crop);
  if (cached) {
    diag.event('model_loaded', {
      crop,
      model_version: modelVersion,
      model_sha256: modelSha256,
      cache_hit: true,
      duration_ms: 0,
    });
    return cached;
  }

  const loadStart = Date.now();
  const loading = load(getModelSource(registry));
  loadedModels.set(crop, loading);
  loading.then(
    () => {
      diag.event('model_loaded', {
        crop,
        model_version: modelVersion,
        model_sha256: modelSha256,
        cache_hit: false,
        duration_ms: Math.max(0, Date.now() - loadStart),
      });
    },
    (error: unknown) => {
      loadedModels.delete(crop);
      diag.error('model_load_error', error, {
        crop,
        model_version: modelVersion,
        model_sha256: modelSha256,
        duration_ms: Math.max(0, Date.now() - loadStart),
      });
    },
  );
  return loading;
}

/** Test-only: forget loaded models. */
export function resetLoadedModelsForTests(): void {
  loadedModels.clear();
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
 * Runs the complete on-device inference pipeline from image URI to structured prediction.
 */
export async function runInference(
  imageUri: string,
  crop: SupportedCrop,
  runner?: TfliteRunner,
): Promise<InferencePrediction> {
  const registry = getCropRegistry(crop);
  const startTime = Date.now();

  try {
    // 1. Preprocess image
    const preprocessStart = Date.now();
    const inputTensor = await preprocessImageUri(
      imageUri,
      registry.input.width,
      registry.input.height,
      registry.normalization,
    );
    const preprocessMs = Math.max(0, Date.now() - preprocessStart);
    const quality = assessPhotoQuality(
      inputTensor,
      registry.input.width,
      registry.input.height,
      registry.normalization,
    );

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
  }
}

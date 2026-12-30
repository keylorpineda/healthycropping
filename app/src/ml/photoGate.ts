import { loadTensorflowModel, type TensorflowModel } from 'react-native-fast-tflite';

import { type SupportedCrop } from '@/version';
import { loadCachedModel } from './modelLoader';
import { PHOTO_GATE_REGISTRY } from './registry';
import {
  type InferenceResult,
  type PhotoGateResult,
  type RejectedPhoto,
  type TfliteRunner,
} from './types';

export function isRejectedPhoto(result: InferenceResult): result is RejectedPhoto {
  return result.rejected === true;
}

export function loadPhotoGateModel(
  load: typeof loadTensorflowModel = loadTensorflowModel,
): Promise<TensorflowModel> {
  return loadCachedModel(PHOTO_GATE_REGISTRY, load);
}

/**
 * Validates the photo gate output tensor (3 independent scores in [coffee, cacao, banana] order)
 * and compares the selected crop's score against its calibrated threshold.
 */
export function evaluatePhotoGate(
  crop: SupportedCrop,
  rawOutputs: Float32Array | number[],
): PhotoGateResult {
  const expectedLength = PHOTO_GATE_REGISTRY.outputs.length;
  if (rawOutputs.length !== expectedLength) {
    throw new Error(
      `Photo gate output dimension mismatch: expected ${expectedLength} scores, got ${rawOutputs.length}`,
    );
  }

  for (let i = 0; i < expectedLength; i++) {
    const value = rawOutputs[i];
    if (value === undefined || !Number.isFinite(value)) {
      throw new Error(`Photo gate produced non-finite score at index ${i}`);
    }
  }

  const index = PHOTO_GATE_REGISTRY.outputs.indexOf(crop);
  if (index === -1) {
    throw new Error(`No photo gate output found for crop: ${crop}`);
  }

  const score = rawOutputs[index];
  if (score === undefined) {
    throw new Error(`Photo gate missing score for crop: ${crop}`);
  }

  const threshold = PHOTO_GATE_REGISTRY.thresholds[crop];
  return {
    score,
    threshold,
    accepted: score >= threshold,
  };
}

/**
 * Runs the on-device photo gate on the preprocessed 224x224 RGB [-1, 1] tensor.
 * Fails closed: throws on load failure, execution failure, wrong length, or non-finite values.
 */
export async function runPhotoGate(
  inputTensor: Float32Array,
  crop: SupportedCrop,
  runner?: TfliteRunner,
): Promise<PhotoGateResult> {
  let rawOutput: Float32Array | number[];

  if (runner) {
    rawOutput = await runner.run(inputTensor);
  } else {
    const model = await loadPhotoGateModel();
    const results = await model.run([inputTensor]);
    const firstOutput = results[0];
    if (!firstOutput) {
      throw new Error('Photo gate model did not return any output tensors');
    }
    rawOutput = firstOutput as Float32Array;
  }

  return evaluatePhotoGate(crop, rawOutput);
}

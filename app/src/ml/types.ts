import { type SupportedCrop } from '@/version';

export interface ModelInputConfig {
  width: number;
  height: number;
  channels: number;
  color_order: 'RGB' | 'BGR';
  dtype: 'float32';
  layout: 'NHWC';
}

export interface ModelNormalizationConfig {
  mean: [number, number, number];
  std: [number, number, number];
}

export interface BaseModelRegistry {
  schema_version: number;
  crop: string;
  version: string;
  model_file: string;
  model_sha256: string;
  model_size_bytes: number;
  quantization: string;
  input: ModelInputConfig;
  normalization: ModelNormalizationConfig;
}

export interface ModelRegistry extends BaseModelRegistry {
  labels: string[];
  confidence_threshold: number;
  metrics?: Record<string, unknown>;
}

export interface PhotoGateRegistry extends BaseModelRegistry {
  crop: 'photo_gate';
  outputs: readonly SupportedCrop[];
  thresholds: Record<SupportedCrop, number>;
}

export interface PhotoGateResult {
  score: number;
  threshold: number;
  accepted: boolean;
}

export interface TfliteRunner {
  run: (inputTensor: Float32Array) => Promise<Float32Array | number[]>;
}

export type DiagnosisSeverity = 'healthy' | 'watch' | 'actNow';

export interface InferencePrediction {
  rejected?: false;
  crop: SupportedCrop;
  predictedClass: string;
  confidence: number;
  threshold: number;
  isLowConfidence: boolean;
  severity: DiagnosisSeverity;
  probabilities: Record<string, number>;
  rawProbabilities: number[];
  /** Whole pipeline: decode, resize and normalize the photo, load the model if needed, run it. */
  inferenceTimeMs: number;
  /** Model execution only (`model.run`), the figure compared with the < 300 ms target (#75). */
  modelRunMs?: number;
  /** Set when the photo itself is unusable; `isLowConfidence` is then true. */
  qualityIssue?: 'tooDark' | 'tooBright' | 'tooBlurry';
}

export interface RejectedPhoto {
  rejected: true;
  crop: SupportedCrop;
  reason: 'notCrop';
  gateScore: number;
  gateThreshold?: number;
}

export type InferenceResult = InferencePrediction | RejectedPhoto;

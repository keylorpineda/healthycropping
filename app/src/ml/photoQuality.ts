import { type ModelNormalizationConfig } from './types';

/**
 * The classifier answers with high confidence even for a black or smeared photo, so the
 * confidence threshold cannot catch them (#198). Both limits were set on the 6,314 coffee and
 * cacao dataset photos resized to 224x224: almost none falls under them, while a black frame
 * (brightness ~6, sharpness 0) and a strong blur (sharpness ~2) do.
 */
export const MIN_MEAN_BRIGHTNESS = 20;
export const MIN_SHARPNESS = 5;
/**
 * An overexposed pod with moniliasis was shown as healthy at 95% (#261): burnt-out pixels hide the
 * symptoms. Of the dataset photos, 17 of 3,490 cacao and none of 1,313 banana exceed this limit.
 */
export const BURNT_OUT_LUMA = 250;
export const MAX_BURNT_OUT_SHARE = 0.35;

export type PhotoQualityIssue = 'tooDark' | 'tooBright' | 'tooBlurry';

export interface PhotoQuality {
  /** Mean luma, 0-255. */
  brightness: number;
  /** Variance of the Laplacian of the luma: low when there are no edges. */
  sharpness: number;
  issue: PhotoQualityIssue | null;
}

/** Measures the normalized NHWC RGB tensor that is about to be fed to the model. */
export function assessPhotoQuality(
  tensor: Float32Array,
  width: number,
  height: number,
  { mean, std }: ModelNormalizationConfig,
): PhotoQuality {
  const luma = new Float32Array(width * height);
  let lumaSum = 0;
  let burntOut = 0;
  for (let p = 0; p < luma.length; p++) {
    const r = (tensor[p * 3] ?? 0) * std[0] + mean[0];
    const g = (tensor[p * 3 + 1] ?? 0) * std[1] + mean[1];
    const b = (tensor[p * 3 + 2] ?? 0) * std[2] + mean[2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    luma[p] = y;
    lumaSum += y;
    if (y >= BURNT_OUT_LUMA) burntOut++;
  }

  let sum = 0;
  let sumOfSquares = 0;
  let count = 0;
  for (let row = 1; row < height - 1; row++) {
    for (let col = 1; col < width - 1; col++) {
      const i = row * width + col;
      const laplacian =
        (luma[i - width] ?? 0) +
        (luma[i + width] ?? 0) +
        (luma[i - 1] ?? 0) +
        (luma[i + 1] ?? 0) -
        4 * (luma[i] ?? 0);
      sum += laplacian;
      sumOfSquares += laplacian * laplacian;
      count++;
    }
  }

  const brightness = luma.length > 0 ? lumaSum / luma.length : 0;
  const sharpness = count > 0 ? sumOfSquares / count - (sum / count) ** 2 : 0;
  const burntOutShare = luma.length > 0 ? burntOut / luma.length : 0;
  // Dark and burnt-out photos can also lack edges; report the cause the user can act on first.
  const issue =
    brightness < MIN_MEAN_BRIGHTNESS
      ? 'tooDark'
      : burntOutShare > MAX_BURNT_OUT_SHARE
        ? 'tooBright'
        : sharpness < MIN_SHARPNESS
          ? 'tooBlurry'
          : null;

  return { brightness, sharpness, issue };
}

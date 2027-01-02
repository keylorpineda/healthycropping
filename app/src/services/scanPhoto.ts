import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';

import { diag } from '@/diagnostics';

/**
 * Keeps the peak memory of a scan down (#75).
 *
 * A full-resolution phone photo (50 MP on the test HONOR) is decoded into a native bitmap
 * twice per scan: once to show it and once to resize it to the model's 224x224 input. At
 * 4 bytes per pixel that single bitmap is larger than the whole model set, and it is what
 * pushed 2 of 30 scans to a 276 MB peak over the 250 MB budget.
 *
 * The photo only has to survive a 224x224 resize and a phone-screen preview, so a long edge
 * of 1600 px is kept: still sharper than any screen in the field, about 16 times less bitmap.
 */
export const MAX_SCAN_PHOTO_EDGE = 1600;

/**
 * Picks the smallest camera picture size whose long edge still reaches `maxEdge`.
 *
 * `expo-camera` reports the sizes the device supports as `"<width>x<height>"`. Sizes below
 * `maxEdge` are only used when the camera offers nothing larger, and an unreadable entry is
 * ignored instead of failing the capture.
 */
export function choosePictureSize(
  sizes: readonly string[],
  maxEdge: number = MAX_SCAN_PHOTO_EDGE,
): string | undefined {
  const parsed = sizes
    .map((size) => {
      const match = /^(\d+)x(\d+)$/.exec(size.trim());
      if (!match) {
        return null;
      }
      const width = Number(match[1]);
      const height = Number(match[2]);
      if (width <= 0 || height <= 0) {
        return null;
      }
      return { size, pixels: width * height, longEdge: Math.max(width, height) };
    })
    .filter((entry): entry is { size: string; pixels: number; longEdge: number } => entry !== null);

  if (parsed.length === 0) {
    return undefined;
  }

  const bigEnough = parsed.filter((entry) => entry.longEdge >= maxEdge);
  if (bigEnough.length > 0) {
    return bigEnough.reduce((best, entry) => (entry.pixels < best.pixels ? entry : best)).size;
  }
  return parsed.reduce((best, entry) => (entry.pixels > best.pixels ? entry : best)).size;
}

function isUnderCacheDirectory(uri: string): boolean {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    return false;
  }
  const prefix = cacheDir.endsWith('/') ? cacheDir : `${cacheDir}/`;
  if (!uri.startsWith(prefix) || uri.length <= prefix.length) {
    return false;
  }
  const relative = uri.slice(prefix.length);
  return !relative.split('/').includes('..');
}

/** Deletes a temporary photo; files outside the app cache are never touched. */
export function deleteCachedTempPhoto(uri: string): void {
  if (!isUnderCacheDirectory(uri)) {
    return;
  }
  void FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined);
}

/**
 * Shrinks a gallery photo to `maxEdge` on its long side before it enters the scan pipeline.
 *
 * The camera is capped at capture time with `choosePictureSize`, but the gallery hands over
 * whatever the farmer already has, together with its size. A photo that is already small is
 * returned untouched and never decoded. Any failure returns the original URI: a larger photo
 * still scans, it only costs more memory.
 */
export async function downscaleScanPhoto(
  uri: string,
  width: number | undefined,
  height: number | undefined,
  maxEdge: number = MAX_SCAN_PHOTO_EDGE,
  manipulate: typeof ImageManipulator.manipulateAsync = ImageManipulator.manipulateAsync,
): Promise<string> {
  if (!width || !height || width <= 0 || height <= 0) {
    // The picker did not report a size; leave the photo alone rather than decode it to find out.
    diag.event('scan_photo_downscale', { resized: false, reason: 'unknownSize' });
    return uri;
  }
  if (width <= maxEdge && height <= maxEdge) {
    diag.event('scan_photo_downscale', { resized: false, width, height });
    return uri;
  }

  const startMs = Date.now();
  try {
    const resize = width >= height ? { width: maxEdge } : { height: maxEdge };
    const result = await manipulate(uri, [{ resize }], {
      format: ImageManipulator.SaveFormat.JPEG,
      compress: 0.9,
    });

    diag.event('scan_photo_downscale', {
      resized: true,
      width,
      height,
      result_width: result.width,
      result_height: result.height,
      duration_ms: Math.max(0, Date.now() - startMs),
    });
    // Only the resized copy is tracked from here on, so the picker's copy would stay in the cache.
    if (result.uri !== uri) {
      deleteCachedTempPhoto(uri);
    }
    return result.uri;
  } catch (error) {
    diag.error('scan_photo_downscale_error', error, {
      duration_ms: Math.max(0, Date.now() - startMs),
    });
    return uri;
  }
}

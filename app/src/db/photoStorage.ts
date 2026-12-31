import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';

import { getDatabase } from './database';

export const SCAN_PHOTOS_DIRECTORY = 'scans/';

const SUPPORTED_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'heic'];

function getPhotoExtension(uri: string): string {
  const match = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(uri);
  const extension = match?.[1]?.toLowerCase();
  return extension && SUPPORTED_EXTENSIONS.includes(extension) ? extension : 'jpg';
}

/**
 * Copies a captured or picked photo out of the volatile camera/picker cache into the app's
 * document directory, so History and Scan Detail keep their photos after Android clears
 * the cache. Returns the persistent file URI.
 */
export async function persistScanPhoto(sourceUri: string): Promise<string> {
  const { documentDirectory } = FileSystem;
  if (!documentDirectory) {
    throw new Error('Document directory is not available on this platform');
  }

  const directory = `${documentDirectory}${SCAN_PHOTOS_DIRECTORY}`;
  await FileSystem.makeDirectoryAsync(directory, { intermediates: true });

  const destination = `${directory}${Crypto.randomUUID()}.${getPhotoExtension(sourceUri)}`;
  await FileSystem.copyAsync({ from: sourceUri, to: destination });
  return destination;
}

/**
 * Deletes every photo stored in the app's dedicated scan photos directory.
 * Never touches files outside `${documentDirectory}${SCAN_PHOTOS_DIRECTORY}`.
 */
export async function deleteAllScanPhotos(): Promise<void> {
  const { documentDirectory } = FileSystem;
  if (!documentDirectory) {
    return;
  }
  const directory = `${documentDirectory}${SCAN_PHOTOS_DIRECTORY}`;
  await FileSystem.deleteAsync(directory, { idempotent: true });
}

/** Cache folders where Expo leaves copies of captured, picked, cropped and resized photos. */
const TEMP_PHOTO_DIRECTORIES = ['Camera/', 'ImagePicker/', 'ImageManipulator/'];

/**
 * Deletes the temporary photo copies left in the cache by earlier sessions (#235).
 * Call it only at launch: a scan in progress still needs its own copy.
 */
export async function deleteTemporaryPhotos(): Promise<void> {
  const { cacheDirectory } = FileSystem;
  if (!cacheDirectory) {
    return;
  }
  for (const name of TEMP_PHOTO_DIRECTORIES) {
    await FileSystem.deleteAsync(`${cacheDirectory}${name}`, { idempotent: true });
  }
}

/**
 * Deletes the stored scan photos that no scan row references, so a failed
 * `deleteAllScanPhotos` can be repeated later without touching photos of newer scans.
 */
export async function deleteOrphanScanPhotos(): Promise<void> {
  const { documentDirectory } = FileSystem;
  if (!documentDirectory) {
    return;
  }
  const directory = `${documentDirectory}${SCAN_PHOTOS_DIRECTORY}`;
  const info = await FileSystem.getInfoAsync(directory);
  if (!info.exists) {
    return;
  }
  const names = await FileSystem.readDirectoryAsync(directory);
  // Read the rows after listing: a photo saved in between is not in `names`.
  const rows = getDatabase().getAllSync<{ local_photo_uri: string }>(
    'SELECT local_photo_uri FROM scans',
  );
  const inUse = new Set(rows.map((row) => row.local_photo_uri.split('/').pop()));
  for (const name of names) {
    if (!inUse.has(name)) {
      await FileSystem.deleteAsync(`${directory}${name}`, { idempotent: true });
    }
  }
}

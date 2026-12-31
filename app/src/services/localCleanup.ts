import { FEATURES } from '@/constants/features';
import { deleteOrphanScanPhotos, deleteTemporaryPhotos, purgeSoftDeletedRecords } from '@/db';
import { diag } from '@/diagnostics';

/** Deletes temporary photo copies of earlier sessions at launch. Never throws (#235). */
export async function clearTemporaryPhotos(): Promise<void> {
  try {
    await deleteTemporaryPhotos();
  } catch (error) {
    diag.error('temp_photo_cleanup_error', error);
  }
}

/**
 * Permanently removes soft-deleted scans, plots, farms, orphaned scan explanations, and
 * unreferenced scan photos on app launch when accounts/sync are disabled (#235).
 *
 * Runs once at startup so in-session undo toasts remain intact. Never throws.
 */
export async function purgeDeletedRecords(): Promise<void> {
  if (FEATURES.accounts) {
    return;
  }
  try {
    purgeSoftDeletedRecords();
    await deleteOrphanScanPhotos();
  } catch (error) {
    diag.error('local_cleanup_error', error);
  }
}

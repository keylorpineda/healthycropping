import { FEATURES } from '@/constants/features';
import { deleteOrphanScanPhotos, purgeSoftDeletedRecords } from '@/db';
import { diag } from '@/diagnostics';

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

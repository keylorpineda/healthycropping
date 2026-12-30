import AsyncStorage from '@react-native-async-storage/async-storage';

import { detachLocalDataForOfflineUse, getDatabase } from '@/db';

/**
 * Small persisted sync metadata: who owns the local data on this device and when
 * it was last synced. Kept in AsyncStorage (not SQLite) because it describes the
 * device session, not a synced record.
 */

export const OWNER_UID_KEY = 'hc.sync.ownerUid';
export const LAST_SYNCED_AT_KEY = 'hc.sync.lastSyncedAt';
/** Persisted marker holding the uid whose account deletion is in progress or incomplete (#222). */
export const DELETION_PENDING_KEY = 'hc.account.deletionPending';

export async function loadLastSyncedAt(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(LAST_SYNCED_AT_KEY);
  } catch {
    return null;
  }
}

export async function saveLastSyncedAt(iso: string): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_SYNCED_AT_KEY, iso);
  } catch {
    // Losing the timestamp only affects the Settings label.
  }
}

export async function loadDeletionPendingUid(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(DELETION_PENDING_KEY);
  } catch {
    return null;
  }
}

export async function saveDeletionPendingUid(uid: string): Promise<void> {
  await AsyncStorage.setItem(DELETION_PENDING_KEY, uid);
}

export async function clearDeletionPendingUid(): Promise<void> {
  try {
    await AsyncStorage.removeItem(DELETION_PENDING_KEY);
  } catch {
    // Best-effort cleanup.
  }
}

export async function clearSyncMetadata(): Promise<void> {
  try {
    await AsyncStorage.multiRemove([OWNER_UID_KEY, LAST_SYNCED_AT_KEY]);
  } catch {
    // Fall back to individual removals if multiRemove is unavailable.
    await AsyncStorage.removeItem(OWNER_UID_KEY).catch(() => undefined);
    await AsyncStorage.removeItem(LAST_SYNCED_AT_KEY).catch(() => undefined);
  }
}

export type ClaimOutcome = 'claimed' | 'sameOwner' | 'otherOwner';

/** Put records the API refused earlier back in the queue for another attempt. */
function requeueFailed(): number {
  const db = getDatabase();
  let changes = 0;
  for (const table of ['farms', 'plots', 'scans'] as const) {
    changes += db.runSync(
      `UPDATE ${table} SET sync_status = 'pending' WHERE sync_status = 'failed'`,
    ).changes;
  }
  return changes;
}

/**
 * When `uid` signs in while another account's deletion was left unfinished, detach that
 * account's rows first so they are never uploaded under `uid`. Runs once: the data then
 * belongs to `uid`'s device session.
 */
export async function releaseAbandonedLocalData(uid: string): Promise<void> {
  const deletedUid = await loadDeletionPendingUid();
  if (!deletedUid || deletedUid === uid) {
    return;
  }
  if ((await AsyncStorage.getItem(OWNER_UID_KEY)) !== deletedUid) {
    return;
  }
  detachLocalDataForOfflineUse();
  await AsyncStorage.setItem(OWNER_UID_KEY, uid);
}

/**
 * Claim the device's local data for the user who just signed in.
 *
 * Records created without an account are already `pending`, so the next sync
 * uploads them under this user. The first sign-in on a device (or the same user
 * signing in again) also re-queues `failed` records. When a different account
 * signs in, data synced by the previous account stays as it is: those IDs belong
 * to the other user on the API and would be rejected, and uploading them would
 * copy someone else's diagnoses into this account.
 */
export async function claimLocalData(uid: string): Promise<ClaimOutcome> {
  if ((await loadDeletionPendingUid()) === uid) {
    return 'sameOwner';
  }
  await releaseAbandonedLocalData(uid);
  let owner: string | null = null;
  try {
    owner = await AsyncStorage.getItem(OWNER_UID_KEY);
  } catch {
    owner = null;
  }
  if (owner && owner !== uid) {
    return 'otherOwner';
  }
  requeueFailed();
  if (!owner) {
    try {
      await AsyncStorage.setItem(OWNER_UID_KEY, uid);
    } catch {
      // Without the marker the next sign-in simply claims again.
    }
    return 'claimed';
  }
  return 'sameOwner';
}

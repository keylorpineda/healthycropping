import type * as SQLite from 'expo-sqlite';

import { getDatabase } from './database';

/**
 * Local database transitions for account deletion (#222) and offline record purging (#235).
 */

/**
 * Permanently deletes soft-deleted rows from `scans`, `plots`, and `farms`, plus any
 * `scan_explanations` entries whose scan no longer exists. Caller must wrap in a transaction.
 */
export function deleteSoftDeletedRows(db: SQLite.SQLiteDatabase): void {
  db.runSync('DELETE FROM scans WHERE deleted_at IS NOT NULL');
  db.runSync('DELETE FROM scan_explanations WHERE id NOT IN (SELECT id FROM scans)');
  db.runSync('DELETE FROM plots WHERE deleted_at IS NOT NULL');
  db.runSync('DELETE FROM farms WHERE deleted_at IS NOT NULL');
}

/**
 * Permanently deletes soft-deleted tombstones and orphaned scan explanations inside a
 * single transaction (#235).
 */
export function purgeSoftDeletedRecords(): void {
  const db = getDatabase();
  db.withTransactionSync(() => {
    deleteSoftDeletedRows(db);
  });
}

/**
 * Keeps local farms, plots, and scans usable offline after account deletion while
 * ensuring none of them remain `pending` or `failed` (so another account signing in
 * later will never upload them automatically), removing soft-deleted tombstones, and
 * clearing Cloudinary public IDs that no longer exist remotely.
 */
export function detachLocalDataForOfflineUse(): void {
  const db = getDatabase();
  db.withTransactionSync(() => {
    deleteSoftDeletedRows(db);

    db.runSync("UPDATE farms SET sync_status = 'local'");
    db.runSync("UPDATE plots SET sync_status = 'local'");
    db.runSync("UPDATE scans SET sync_status = 'local', cloudinary_public_id = NULL");
  });
}

/**
 * Erases every user data and offline cache table in foreign-key-safe order inside a
 * single transaction. App preferences (theme, language, onboarding) live in
 * AsyncStorage and are left untouched.
 */
export function wipeAllLocalData(): void {
  const db = getDatabase();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM scan_explanations');
    db.runSync('DELETE FROM explanations');
    db.runSync('DELETE FROM weather_risks');
    db.runSync('DELETE FROM plot_ndvi');
    db.runSync('DELETE FROM scans');
    db.runSync('DELETE FROM plots');
    db.runSync('DELETE FROM farms');
  });
}

import { create } from 'zustand';

import { FEATURES } from '@/constants/features';
import { countPending } from '@/db';
import { apiClient } from '@/services/api';
import { SyncInterruptedError, syncAll } from '@/services/sync';
import {
  clearDeletionPendingUid,
  loadDeletionPendingUid,
  loadLastSyncedAt,
  releaseAbandonedLocalData,
  saveDeletionPendingUid,
  saveLastSyncedAt,
} from '@/services/syncMeta';

import { useAuthStore } from './auth';

/**
 * Sync status shown by the status pill:
 * - `idle`: nothing has run yet (signed out, or waiting for the first trigger)
 * - `syncing`: a run is in progress (pulse)
 * - `synced`: the last run finished (checkmark)
 * - `offline`: no connection, changes wait locally
 * - `error`: the last run stopped on a server or session error
 */
export type SyncPhase = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface SyncState {
  phase: SyncPhase;
  isOnline: boolean;
  pendingCount: number;
  lastSyncedAt: string | null;
  refreshPending: () => void;
  /** Load the persisted last sync time. */
  hydrate: () => Promise<void>;
  setOnline: (online: boolean) => void;
  /** Run a sync now if signed in and online; concurrent calls share one run. */
  requestSync: () => Promise<void>;
  /**
   * Blocks all new sync runs for `uid`, awaits any in-flight sync run to settle, and
   * persists `hc.account.deletionPending` so restarts also keep sync paused (#222).
   */
  pauseSyncForDeletion: (uid: string) => Promise<void>;
  /** Removes the deletion marker and lifts the sync block after a non-destructive abort. */
  resumeSyncAfterDeletionAbort: () => Promise<void>;
  /** Clears the persisted deletion marker and lifts the in-memory sync block on completion. */
  clearDeletionPending: () => Promise<void>;
  reset: () => void;
}

const INITIAL = {
  phase: 'idle' as SyncPhase,
  isOnline: true,
  pendingCount: 0,
  lastSyncedAt: null as string | null,
};

let running: Promise<void> | null = null;
let rerunRequested = false;
let deletionBlocked = false;
let deletionPendingUid: string | null = null;

function safeCountPending(): number {
  try {
    return countPending();
  } catch {
    return 0;
  }
}

export const useSyncStore = create<SyncState>((set, get) => {
  async function runOnce(): Promise<void> {
    set({ phase: 'syncing' });
    try {
      await syncAll();
      const lastSyncedAt = new Date().toISOString();
      set({ phase: 'synced', lastSyncedAt });
      await saveLastSyncedAt(lastSyncedAt);
    } catch (error) {
      const offline = error instanceof SyncInterruptedError && error.reason === 'offline';
      set({ phase: offline ? 'offline' : 'error' });
    } finally {
      set({ pendingCount: safeCountPending() });
    }
  }

  return {
    ...INITIAL,

    refreshPending: () => set({ pendingCount: safeCountPending() }),

    hydrate: async () => {
      const [lastSyncedAt, pendingUid] = await Promise.all([
        loadLastSyncedAt(),
        loadDeletionPendingUid(),
      ]);
      if (pendingUid) {
        deletionPendingUid = pendingUid;
      }
      if (lastSyncedAt && !get().lastSyncedAt) {
        set({ lastSyncedAt });
      }
    },

    setOnline: (isOnline) => {
      const { phase } = get();
      if (!isOnline && phase !== 'syncing') {
        set({ isOnline, phase: useAuthStore.getState().status === 'signedIn' ? 'offline' : phase });
        return;
      }
      set({ isOnline });
    },

    requestSync: () => {
      if (!FEATURES.accounts) {
        return Promise.resolve();
      }
      get().refreshPending();
      const auth = useAuthStore.getState();
      if (auth.status !== 'signedIn' || !auth.user || !apiClient.isConfigured) {
        return Promise.resolve();
      }
      const uid = auth.user.uid;
      if (deletionBlocked || deletionPendingUid === uid) {
        return Promise.resolve();
      }
      if (!get().isOnline) {
        set({ phase: 'offline' });
        return Promise.resolve();
      }
      if (running) {
        // Changes made during a run are picked up by one follow-up run.
        rerunRequested = true;
        return running;
      }
      rerunRequested = false;
      const prevPhase = get().phase;
      set({ phase: 'syncing' });
      running = (async () => {
        const persistedPendingUid = await loadDeletionPendingUid();
        if (persistedPendingUid) {
          deletionPendingUid = persistedPendingUid;
        }
        if (deletionBlocked || persistedPendingUid === uid || deletionPendingUid === uid) {
          if (get().phase === 'syncing') {
            set({ phase: prevPhase });
          }
          return;
        }
        try {
          // Also here because a foreground event can request a sync before the claim finishes.
          await releaseAbandonedLocalData(uid);
        } catch {
          set({ phase: 'error' });
          return;
        }
        let runAgain = true;
        while (runAgain) {
          await runOnce();
          runAgain =
            rerunRequested &&
            get().phase === 'synced' &&
            !deletionBlocked &&
            deletionPendingUid !== uid;
          rerunRequested = false;
        }
      })().finally(() => {
        running = null;
      });
      return running;
    },

    pauseSyncForDeletion: async (uid) => {
      deletionBlocked = true;
      deletionPendingUid = uid;
      rerunRequested = false;
      if (running) {
        await running.catch(() => undefined);
      }
      await saveDeletionPendingUid(uid);
    },

    resumeSyncAfterDeletionAbort: async () => {
      await clearDeletionPendingUid();
      deletionBlocked = false;
      deletionPendingUid = null;
    },

    clearDeletionPending: async () => {
      await clearDeletionPendingUid();
      deletionBlocked = false;
      deletionPendingUid = null;
    },

    reset: () => {
      rerunRequested = false;
      deletionBlocked = false;
      deletionPendingUid = null;
      set(INITIAL);
    },
  };
});

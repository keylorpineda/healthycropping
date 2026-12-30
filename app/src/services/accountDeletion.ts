import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';

import { FEATURES } from '@/constants/features';
import {
  deleteAllScanPhotos,
  deleteOrphanScanPhotos,
  detachLocalDataForOfflineUse,
  wipeAllLocalData,
} from '@/db';
import { diag } from '@/diagnostics';
import { useAuthStore } from '@/stores/auth';
import { useSyncStore } from '@/stores/sync';

import { type ApiClient, ApiError, apiClient } from './api';
import {
  GOOGLE_PROVIDER_ID,
  PASSWORD_PROVIDER_ID,
  isDeletedUserAuthError,
  isSignedInAccountGone,
  reauthenticateWithGoogle,
  reauthenticateWithPassword,
  signOutQuietly,
  toAuthError,
} from './auth';
import { explanationsQueryClient } from './explanations';
import { ndviQueryClient } from './ndvi';
import { DELETION_PENDING_KEY, clearSyncMetadata, loadDeletionPendingUid } from './syncMeta';
import { isOnline } from './syncTriggers';
import { weatherRiskQueryClient } from './weatherRisk';

export { DELETION_PENDING_KEY, loadDeletionPendingUid };

/** Set when the photos of an erased account could not be deleted from the phone (#222). */
export const PHOTO_CLEANUP_PENDING_KEY = 'hc.account.photoCleanupPending';

export type LocalDataChoice = 'keep' | 'delete';

export interface DeleteAccountApiResponse {
  status: string;
  erased?: string[];
  pending?: string[];
}

export type DeleteAccountErrorCode =
  | 'offline'
  | 'not-signed-in'
  | 'not-configured'
  | 'invalid-credential'
  | 'too-many-requests'
  | 'recent-login-required'
  | 'unauthorized'
  | 'rate-limited'
  | 'user-mismatch'
  | 'play-services'
  | 'in-progress'
  | 'network'
  | 'unknown';

export type DeleteAccountOutcome =
  /** `confirmed` is false when the server's answer was lost and Firebase no longer knows the user. */
  | {
      status: 'deleted';
      confirmed: boolean;
      /** Some photos could not be deleted from the phone; the app retries on the next start. */
      photosLeft: boolean;
    }
  | { status: 'cancelled' }
  | {
      status: 'incomplete';
      reason: 'partial' | 'network';
      partialBody?: DeleteAccountApiResponse;
    }
  | { status: 'error'; code: DeleteAccountErrorCode };

export interface DeleteAccountDeps {
  api?: ApiClient;
  reauthenticatePassword?: (password: string) => Promise<string>;
  reauthenticateGoogle?: () => Promise<string | null>;
  signOutQuietly?: (wasGoogleUser: boolean) => Promise<void>;
  isAccountGone?: () => Promise<boolean>;
  checkOnline?: () => Promise<boolean>;
}

export interface DeleteAccountParams {
  localData: LocalDataChoice;
  password?: string;
  deps?: DeleteAccountDeps;
}

let activeDeletion: Promise<DeleteAccountOutcome> | null = null;

async function defaultCheckOnline(): Promise<boolean> {
  if (!useSyncStore.getState().isOnline) {
    return false;
  }
  try {
    const state = await NetInfo.fetch();
    return isOnline(state);
  } catch {
    return useSyncStore.getState().isOnline;
  }
}

function toPartialBody(value: unknown): DeleteAccountApiResponse | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.status !== 'string') {
    return undefined;
  }
  return record as unknown as DeleteAccountApiResponse;
}

function mapAuthErrorCode(error: unknown): DeleteAccountErrorCode {
  const code = toAuthError(error).code;
  switch (code) {
    case 'invalid-credential':
    case 'too-many-requests':
    case 'network':
    case 'not-configured':
    case 'user-mismatch':
    case 'play-services':
    case 'in-progress':
      return code;
    default:
      return 'unknown';
  }
}

/** Deletes all scan photos; on failure leaves a marker for `retryPendingPhotoCleanup`. */
async function erasePhotos(): Promise<boolean> {
  try {
    await deleteAllScanPhotos();
    return true;
  } catch (error) {
    diag.error('account_photo_cleanup_error', error);
    await AsyncStorage.setItem(PHOTO_CLEANUP_PENDING_KEY, '1').catch(() => undefined);
    return false;
  }
}

/** Repeats, at app start, a photo cleanup that failed while erasing an account's local data. */
export async function retryPendingPhotoCleanup(): Promise<void> {
  try {
    if ((await AsyncStorage.getItem(PHOTO_CLEANUP_PENDING_KEY)) !== '1') {
      return;
    }
    await deleteOrphanScanPhotos();
    await AsyncStorage.removeItem(PHOTO_CLEANUP_PENDING_KEY);
  } catch (error) {
    // The marker stays, so the next start tries again.
    diag.error('account_photo_cleanup_error', error);
  }
}

async function finalizeLocalDeletion(
  localData: LocalDataChoice,
  wasGoogleUser: boolean,
  quietSignOut: (wasGoogle: boolean) => Promise<void>,
): Promise<{ photosLeft: boolean }> {
  let photosLeft = false;
  if (localData === 'delete') {
    wipeAllLocalData();
    photosLeft = !(await erasePhotos());
  } else {
    detachLocalDataForOfflineUse();
  }

  await clearSyncMetadata();
  await useSyncStore.getState().clearDeletionPending();

  explanationsQueryClient.clear();
  ndviQueryClient.clear();
  weatherRiskQueryClient.clear();

  useSyncStore.getState().reset();
  useSyncStore.getState().refreshPending();

  await quietSignOut(wasGoogleUser).catch(() => undefined);
  useAuthStore.getState().clearSession();
  return { photosLeft };
}

/**
 * Permanently deletes the signed-in account from the backend (`DELETE /me`) after fresh
 * re-authentication, pausing and draining sync first and persisting `hc.account.deletionPending`
 * so partial or lost responses can be safely retried without re-uploading deleted data (#222).
 */
export function deleteAccount(params: DeleteAccountParams): Promise<DeleteAccountOutcome> {
  if (!FEATURES.accounts) {
    return Promise.resolve({ status: 'error', code: 'not-configured' });
  }
  if (activeDeletion) {
    return activeDeletion;
  }

  const run = executeDeleteAccount(params)
    .catch(async (): Promise<DeleteAccountOutcome> => {
      // Storage failed. With the marker set the request may already have gone out, so offer a retry.
      diag.warn('account_delete_end', { ok: false, outcome: 'local_failure' });
      return (await loadDeletionPendingUid())
        ? { status: 'incomplete', reason: 'partial' }
        : { status: 'error', code: 'unknown' };
    })
    .finally(() => {
      activeDeletion = null;
    });
  activeDeletion = run;
  return run;
}

async function executeDeleteAccount({
  localData,
  password,
  deps = {},
}: DeleteAccountParams): Promise<DeleteAccountOutcome> {
  const api = deps.api ?? apiClient;
  const reauthPassword = deps.reauthenticatePassword ?? reauthenticateWithPassword;
  const reauthGoogle = deps.reauthenticateGoogle ?? reauthenticateWithGoogle;
  const quietSignOut = deps.signOutQuietly ?? signOutQuietly;
  const checkOnline = deps.checkOnline ?? defaultCheckOnline;
  const isAccountGone = deps.isAccountGone ?? isSignedInAccountGone;

  const user = useAuthStore.getState().user;
  if (!user) {
    return { status: 'error', code: 'not-signed-in' };
  }
  if (!api.isConfigured) {
    return { status: 'error', code: 'not-configured' };
  }
  if (!(await checkOnline())) {
    return { status: 'error', code: 'offline' };
  }

  const uid = user.uid;
  const hasPasswordProvider = user.providers.includes(PASSWORD_PROVIDER_ID);
  const wasGoogleUser = user.providers.includes(GOOGLE_PROVIDER_ID);
  const hadMarkerBefore = (await loadDeletionPendingUid()) === uid;

  diag.event('account_delete_start', {
    local_data: localData,
    provider: hasPasswordProvider ? 'password' : 'google',
    is_retry: hadMarkerBefore,
  });

  const finishWithoutConfirmation = async (): Promise<DeleteAccountOutcome> => {
    const { photosLeft } = await finalizeLocalDeletion(localData, wasGoogleUser, quietSignOut);
    diag.event('account_delete_end', {
      ok: true,
      local_data: localData,
      recovered_from_auth_gone: true,
    });
    return { status: 'deleted', confirmed: false, photosLeft };
  };

  // Checked before asking for credentials: for a deleted user Firebase may answer
  // "invalid credential", which would trap the farmer in a wrong-password loop.
  if (hadMarkerBefore && (await isAccountGone())) {
    return finishWithoutConfirmation();
  }

  let freshToken: string;
  try {
    if (hasPasswordProvider) {
      freshToken = await reauthPassword(password ?? '');
    } else {
      const token = await reauthGoogle();
      if (!token) {
        diag.event('account_delete_end', { ok: false, outcome: 'cancelled' });
        return { status: 'cancelled' };
      }
      freshToken = token;
    }
  } catch (error) {
    if (hadMarkerBefore && isDeletedUserAuthError(error)) {
      return finishWithoutConfirmation();
    }
    const code = mapAuthErrorCode(error);
    diag.warn('account_delete_end', { ok: false, outcome: 'reauth_failed', code });
    return { status: 'error', code };
  }

  try {
    await useSyncStore.getState().pauseSyncForDeletion(uid);
  } catch {
    // Without the persisted marker a restart could re-upload erased data, so do not send anything.
    if (!hadMarkerBefore) {
      await useSyncStore.getState().resumeSyncAfterDeletionAbort();
    }
    return { status: 'error', code: 'unknown' };
  }

  try {
    await api.request<DeleteAccountApiResponse>('/me', {
      method: 'DELETE',
      token: freshToken,
      retryOn401: false,
    });
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 503) {
        const partialBody = toPartialBody(error.body);
        diag.warn('account_delete_end', { ok: false, outcome: 'incomplete', http_status: 503 });
        return {
          status: 'incomplete',
          reason: 'partial',
          ...(partialBody ? { partialBody } : {}),
        };
      }
      if (error.status === 0 || error.status >= 500) {
        diag.warn('account_delete_end', {
          ok: false,
          outcome: 'incomplete',
          http_status: error.status,
        });
        return { status: 'incomplete', reason: 'network' };
      }
      // 401, 403, 429, or other 4xx: the server deleted nothing in this attempt.
      if (!hadMarkerBefore) {
        await useSyncStore.getState().resumeSyncAfterDeletionAbort();
      }
      const code: DeleteAccountErrorCode =
        error.status === 403 && error.code === 'recent_login_required'
          ? 'recent-login-required'
          : error.status === 401 || error.status === 403
            ? 'unauthorized'
            : error.status === 429
              ? 'rate-limited'
              : 'unknown';
      diag.warn('account_delete_end', {
        ok: false,
        outcome: 'rejected',
        http_status: error.status,
        code,
      });
      return { status: 'error', code };
    }

    // Timeout / AbortError / unexpected transport interruption: server may have completed erasure.
    diag.warn('account_delete_end', { ok: false, outcome: 'incomplete', reason: 'transport' });
    return { status: 'incomplete', reason: 'network' };
  }

  const { photosLeft } = await finalizeLocalDeletion(localData, wasGoogleUser, quietSignOut);
  diag.event('account_delete_end', {
    ok: true,
    local_data: localData,
    recovered_from_auth_gone: false,
  });
  return { status: 'deleted', confirmed: true, photosLeft };
}

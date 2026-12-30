import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import {
  attachCloudinaryPublicId,
  closeDatabase,
  countPending,
  explanationsRepository,
  farmsRepository,
  getDatabase,
  markSyncResult,
  plotNdviRepository,
  plotsRepository,
  scansRepository,
  weatherRisksRepository,
} from '@/db';
import { diag } from '@/diagnostics';
import { apiClient, createApiClient } from '@/services/api';
import { AuthError } from '@/services/auth';
import { explanationsQueryClient } from '@/services/explanations';
import { ndviQueryClient } from '@/services/ndvi';
import { syncAll } from '@/services/sync';
import {
  DELETION_PENDING_KEY,
  LAST_SYNCED_AT_KEY,
  OWNER_UID_KEY,
  claimLocalData,
} from '@/services/syncMeta';
import { weatherRiskQueryClient } from '@/services/weatherRisk';
import { useAuthStore } from '@/stores/auth';
import { PREFERENCES_KEY, usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';

import {
  PHOTO_CLEANUP_PENDING_KEY,
  deleteAccount,
  retryPendingPhotoCleanup,
} from '../accountDeletion';

const mockDb = (SQLite as unknown as { __mockDb: { reset: () => void } }).__mockDb;

const PASSWORD_USER = {
  uid: 'uid-secret-123',
  email: 'ana@finca.cr',
  providers: ['password'],
};

const GOOGLE_USER = {
  uid: 'uid-google-456',
  email: 'ana@gmail.com',
  providers: ['google.com'],
};

function jsonResponse(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

function seedLocalDatabase() {
  const farmActive = farmsRepository.create({ name: 'Finca Activa', region: 'Tarrazú' });
  const farmFailed = farmsRepository.create({ name: 'Finca Fallida', region: 'Naranjo' });
  markSyncResult('farms', farmFailed.id, 'failed', farmFailed.updated_at);
  const farmDeleted = farmsRepository.create({ name: 'Finca Borrada', region: 'Pérez Zeledón' });
  farmsRepository.delete(farmDeleted.id);

  const plotActive = plotsRepository.create({
    farm_id: farmActive.id,
    name: 'Lote Norte',
    crop: 'coffee',
    area_ha: 2.5,
  });
  const plotDeleted = plotsRepository.create({
    farm_id: farmActive.id,
    name: 'Lote Borrado',
    crop: 'coffee',
  });
  plotsRepository.delete(plotDeleted.id);

  const scanActive = scansRepository.create({
    farm_id: farmActive.id,
    plot_id: plotActive.id,
    crop: 'coffee',
    predicted_class: 'leaf_rust',
    severity: 'actNow',
    confidence: 0.92,
    threshold: 0.79,
    is_low_confidence: false,
    model_version: 'v0.1.0-coffee-float16',
    local_photo_uri: 'file:///mock/documents/scans/photo-1.jpg',
  });
  attachCloudinaryPublicId(scanActive.id, 'healthycropping/u1/scan-1');

  const scanDeleted = scansRepository.create({
    farm_id: farmActive.id,
    plot_id: plotActive.id,
    crop: 'coffee',
    predicted_class: 'healthy',
    severity: 'healthy',
    confidence: 0.96,
    threshold: 0.79,
    is_low_confidence: false,
    model_version: 'v0.1.0-coffee-float16',
    local_photo_uri: 'file:///mock/documents/scans/photo-2.jpg',
  });
  scansRepository.delete(scanDeleted.id);

  const explanationKey = {
    crop: 'coffee',
    disease_class: 'leaf_rust',
    severity: 'actNow' as const,
    language: 'es' as const,
  };
  explanationsRepository.save(
    explanationKey,
    JSON.stringify({ covered: true, summary: 'Roya' }),
    '2026-12-01T00:00:00.000Z',
  );
  explanationsRepository.linkToScan(
    scanActive.id,
    explanationKey,
    JSON.stringify({ covered: true, summary: 'Roya' }),
    '2026-12-01T00:00:00.000Z',
  );
  weatherRisksRepository.save(
    plotActive.id,
    9.66,
    -84.02,
    JSON.stringify({ plot_id: plotActive.id }),
    '2026-12-01T00:00:00.000Z',
  );
  plotNdviRepository.save(
    plotActive.id,
    'point:9.66,-84.02',
    JSON.stringify({ plot_id: plotActive.id }),
    '2026-12-01T00:00:00.000Z',
  );

  return { farmActive, farmFailed, farmDeleted, plotActive, plotDeleted, scanActive, scanDeleted };
}

describe('accountDeletion service (in-memory test DB)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setFeatureOverridesForTests({ accounts: true });
    closeDatabase();
    mockDb.reset();
    getDatabase();
    await AsyncStorage.clear();
    usePreferencesStore.getState().resetPreferences();
    useSyncStore.getState().reset();
    useAuthStore.setState({ status: 'signedIn', user: PASSWORD_USER });
    explanationsQueryClient.clear();
    ndviQueryClient.clear();
    weatherRiskQueryClient.clear();
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  it('succeeds while keeping local data: detaches rows, clears Cloudinary IDs, removes soft-deleted rows, clears metadata/caches, signs out despite sign-out error, and logs no PII', async () => {
    const seeded = seedLocalDatabase();
    await AsyncStorage.setItem(OWNER_UID_KEY, PASSWORD_USER.uid);
    await AsyncStorage.setItem(LAST_SYNCED_AT_KEY, '2026-12-20T10:00:00.000Z');
    explanationsQueryClient.setQueryData(['explanation', 'k'], { cached: true });
    ndviQueryClient.setQueryData(['plot-ndvi', seeded.plotActive.id], { cached: true });
    weatherRiskQueryClient.setQueryData(['weather-risk', seeded.plotActive.id], { cached: true });

    const diagSpy = jest.spyOn(diag, 'event');
    const diagWarnSpy = jest.spyOn(diag, 'warn');
    const diagErrSpy = jest.spyOn(diag, 'error');

    const fetchImpl = jest.fn().mockResolvedValueOnce(
      jsonResponse(200, {
        status: 'deleted',
        erased: { farms: 2, plots: 1, scans: 1, photos: 1, auth: true },
        pending: [],
      }),
    );
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('old-token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const reauthenticatePassword = jest.fn().mockResolvedValue('fresh-secret-token-xyz');
    const signOutQuietly = jest.fn().mockRejectedValue(new Error('signout-failed'));

    const outcome = await deleteAccount({
      localData: 'keep',
      password: 'MySecretPassword99',
      deps: {
        api,
        reauthenticatePassword,
        signOutQuietly,
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(outcome).toEqual({ status: 'deleted', confirmed: true, photosLeft: false });
    expect(reauthenticatePassword).toHaveBeenCalledWith('MySecretPassword99');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      'http://api.test/me',
      expect.objectContaining({
        method: 'DELETE',
        headers: expect.objectContaining({ Authorization: 'Bearer fresh-secret-token-xyz' }),
      }),
    );

    // Local data kept and usable offline, with zero pending/failed, no tombstones, no Cloudinary IDs.
    expect(countPending()).toBe(0);
    const farms = farmsRepository.getAll(true);
    expect(farms.map((f) => f.id).sort()).toEqual(
      [seeded.farmActive.id, seeded.farmFailed.id].sort(),
    );
    expect(farms.every((f) => f.sync_status === 'local')).toBe(true);
    expect(farmsRepository.getById(seeded.farmDeleted.id)).toBeNull();

    const plots = plotsRepository.getAll(true);
    expect(plots.map((p) => p.id)).toEqual([seeded.plotActive.id]);
    expect(plots[0]?.sync_status).toBe('local');
    expect(plotsRepository.getById(seeded.plotDeleted.id)).toBeNull();

    const scans = scansRepository.getAll({ includeDeleted: true });
    expect(scans.map((s) => s.id)).toEqual([seeded.scanActive.id]);
    expect(scans[0]?.sync_status).toBe('local');
    expect(scans[0]?.cloudinary_public_id).toBeNull();
    expect(scansRepository.getById(seeded.scanDeleted.id)).toBeNull();

    // Photos must NOT be deleted when keeping local data.
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();

    // Metadata, marker, caches, sync store, and auth store are all cleared.
    await expect(AsyncStorage.getItem(OWNER_UID_KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(LAST_SYNCED_AT_KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
    expect(explanationsQueryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(ndviQueryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(weatherRiskQueryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(useSyncStore.getState()).toMatchObject({
      phase: 'idle',
      pendingCount: 0,
      lastSyncedAt: null,
    });
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null });

    // Diagnostics never log email, password, token, or uid.
    const serializedDiag = JSON.stringify([
      ...diagSpy.mock.calls,
      ...diagWarnSpy.mock.calls,
      ...diagErrSpy.mock.calls,
    ]);
    expect(serializedDiag).not.toContain(PASSWORD_USER.email);
    expect(serializedDiag).not.toContain('MySecretPassword99');
    expect(serializedDiag).not.toContain('fresh-secret-token-xyz');
    expect(serializedDiag).not.toContain(PASSWORD_USER.uid);
  });

  it('prevents another account from uploading previously kept local data on sign-in', async () => {
    seedLocalDatabase();
    const deleteFetch = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
    const deleteApi = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token-a'),
      fetchImpl: deleteFetch as unknown as typeof fetch,
    });

    await expect(
      deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api: deleteApi,
          reauthenticatePassword: () => Promise.resolve('fresh-a'),
          signOutQuietly: () => Promise.resolve(),
          checkOnline: () => Promise.resolve(true),
        },
      }),
    ).resolves.toEqual({ status: 'deleted', confirmed: true, photosLeft: false });

    // Another account signs in, claims local data, and runs syncAll.
    const syncFetch = jest.fn();
    const syncApi = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token-b'),
      fetchImpl: syncFetch as unknown as typeof fetch,
    });

    await expect(claimLocalData('user-b')).resolves.toBe('claimed');
    const report = await syncAll({ api: syncApi });

    expect(report).toEqual({ synced: 0, failed: 0, photosUploaded: 0 });
    expect(syncFetch).not.toHaveBeenCalled();
  });

  it('succeeds while deleting local data: empties all data tables and scan photos while keeping theme, language, and onboarding', async () => {
    seedLocalDatabase();
    usePreferencesStore.getState().setTheme('dark');
    usePreferencesStore.getState().setLanguage('en');
    usePreferencesStore.getState().setHasCompletedOnboarding(true);
    await AsyncStorage.setItem(OWNER_UID_KEY, PASSWORD_USER.uid);
    await AsyncStorage.setItem(LAST_SYNCED_AT_KEY, '2026-12-20T10:00:00.000Z');

    const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const outcome = await deleteAccount({
      localData: 'delete',
      password: 'secret',
      deps: {
        api,
        reauthenticatePassword: () => Promise.resolve('fresh-token'),
        signOutQuietly: () => Promise.resolve(),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(outcome).toEqual({ status: 'deleted', confirmed: true, photosLeft: false });

    const db = getDatabase();
    for (const table of [
      'farms',
      'plots',
      'scans',
      'explanations',
      'scan_explanations',
      'weather_risks',
      'plot_ndvi',
    ]) {
      expect(db.getAllSync(`SELECT * FROM ${table}`)).toHaveLength(0);
    }

    expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///mock/documents/scans/', {
      idempotent: true,
    });

    // Preferences remain intact.
    expect(usePreferencesStore.getState()).toMatchObject({
      theme: 'dark',
      language: 'en',
      hasCompletedOnboarding: true,
    });
    const storedPrefs = await AsyncStorage.getItem(PREFERENCES_KEY);
    expect(storedPrefs).toContain('"theme":"dark"');
    expect(storedPrefs).toContain('"language":"en"');
    expect(storedPrefs).toContain('"hasCompletedOnboarding":true');
    expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null });
  });

  it('reports photos that could not be deleted and removes only those on the next start', async () => {
    seedLocalDatabase();
    useAuthStore.setState({ status: 'signedIn', user: PASSWORD_USER });
    const deleteAsync = FileSystem.deleteAsync as jest.Mock;
    deleteAsync.mockRejectedValueOnce(new Error('EIO'));
    const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));

    const outcome = await deleteAccount({
      localData: 'delete',
      password: 'secret',
      deps: {
        api: createApiClient({
          baseUrl: 'http://api.test',
          getToken: () => Promise.resolve('token'),
          fetchImpl: fetchImpl as unknown as typeof fetch,
        }),
        reauthenticatePassword: () => Promise.resolve('fresh-token'),
        signOutQuietly: () => Promise.resolve(),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(outcome).toEqual({ status: 'deleted', confirmed: true, photosLeft: true });
    await expect(AsyncStorage.getItem(PHOTO_CLEANUP_PENDING_KEY)).resolves.toBe('1');

    // A scan made after the deletion must survive the retry.
    scansRepository.create({
      crop: 'coffee',
      predicted_class: 'healthy',
      severity: 'healthy',
      confidence: 0.96,
      threshold: 0.79,
      is_low_confidence: false,
      model_version: 'v0.1.0-coffee-float16',
      local_photo_uri: 'file:///mock/documents/scans/new.jpg',
    });
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true });
    (FileSystem.readDirectoryAsync as jest.Mock).mockResolvedValue(['photo-1.jpg', 'new.jpg']);

    // A second failure keeps the marker for another attempt.
    deleteAsync.mockClear();
    deleteAsync.mockRejectedValueOnce(new Error('EIO'));
    await retryPendingPhotoCleanup();
    await expect(AsyncStorage.getItem(PHOTO_CLEANUP_PENDING_KEY)).resolves.toBe('1');

    deleteAsync.mockClear();
    await retryPendingPhotoCleanup();
    expect(deleteAsync.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      'file:///mock/documents/scans/photo-1.jpg',
    ]);
    await expect(AsyncStorage.getItem(PHOTO_CLEANUP_PENDING_KEY)).resolves.toBeNull();

    // Without the marker nothing is touched.
    deleteAsync.mockClear();
    await retryPendingPhotoCleanup();
    expect(deleteAsync).not.toHaveBeenCalled();
  });

  it('blocks deletion when offline without re-authenticating or calling the API', async () => {
    seedLocalDatabase();
    const fetchImpl = jest.fn();
    const reauthenticatePassword = jest.fn();
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const outcome = await deleteAccount({
      localData: 'delete',
      password: 'secret',
      deps: {
        api,
        reauthenticatePassword,
        checkOnline: () => Promise.resolve(false),
      },
    });

    expect(outcome).toEqual({ status: 'error', code: 'offline' });
    expect(reauthenticatePassword).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
    expect(farmsRepository.getAll()).toHaveLength(2);
  });

  it('rejects wrong password without calling the API or setting the deletion marker', async () => {
    seedLocalDatabase();
    const fetchImpl = jest.fn();
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const outcome = await deleteAccount({
      localData: 'delete',
      password: 'wrong-password',
      deps: {
        api,
        reauthenticatePassword: () =>
          Promise.reject(
            new AuthError('invalid-credential', 'auth/wrong-password', 'auth/wrong-password'),
          ),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(outcome).toEqual({ status: 'error', code: 'invalid-credential' });
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
    expect(farmsRepository.getAll()).toHaveLength(2);
  });

  it.each([
    [
      403,
      { error: { code: 'recent_login_required', message: 'Reauth needed' } },
      'recent-login-required',
    ],
    [401, { error: { code: 'invalid_token', message: 'Revoked' } }, 'unauthorized'],
    [429, { error: { code: 'rate_limited', message: 'Too many requests' } }, 'rate-limited'],
  ] as const)(
    'clears marker and preserves local data on HTTP %s (%s) without retrying',
    async (status, body, expectedCode) => {
      seedLocalDatabase();
      const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(status, body));
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('token'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });

      const outcome = await deleteAccount({
        localData: 'delete',
        password: 'secret',
        deps: {
          api,
          reauthenticatePassword: () => Promise.resolve('fresh-token'),
          checkOnline: () => Promise.resolve(true),
        },
      });

      expect(outcome).toEqual({ status: 'error', code: expectedCode });
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
      expect(farmsRepository.getAll()).toHaveLength(2);
      expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
    },
  );

  it('keeps deletion marker and local data on 503 partial failure, blocks sync across restart, and completes on retry', async () => {
    seedLocalDatabase();
    const partialBody = {
      status: 'partial',
      erased: ['photos'],
      pending: ['documents', 'auth_user'],
    };
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, partialBody))
      .mockResolvedValueOnce(
        jsonResponse(200, {
          status: 'deleted',
          erased: ['photos', 'documents', 'auth_user'],
          pending: [],
        }),
      );
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const reauthenticatePassword = jest
      .fn()
      .mockResolvedValueOnce('fresh-token-1')
      .mockResolvedValueOnce('fresh-token-2');

    const first = await deleteAccount({
      localData: 'delete',
      password: 'secret',
      deps: {
        api,
        reauthenticatePassword,
        signOutQuietly: () => Promise.resolve(),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(first).toEqual({ status: 'incomplete', reason: 'partial', partialBody });
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBe(PASSWORD_USER.uid);
    // No local data deleted yet.
    expect(farmsRepository.getAll()).toHaveLength(2);
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();

    // Even after simulating an app restart (resetting in-memory sync store), requestSync is a no-op.
    const globalFetchSpy = jest.spyOn(global, 'fetch').mockImplementation(jest.fn());
    try {
      useSyncStore.getState().reset();
      await useSyncStore.getState().requestSync();
      expect(globalFetchSpy).not.toHaveBeenCalled();
    } finally {
      globalFetchSpy.mockRestore();
    }

    // Retry re-authenticates and completes deletion.
    const second = await deleteAccount({
      localData: 'delete',
      password: 'secret',
      deps: {
        api,
        reauthenticatePassword,
        signOutQuietly: () => Promise.resolve(),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(second).toEqual({ status: 'deleted', confirmed: true, photosLeft: false });
    expect(reauthenticatePassword).toHaveBeenCalledTimes(2);
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
    expect(farmsRepository.getAll()).toHaveLength(0);
    expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
  });

  it.each(['auth/user-not-found', 'auth/user-token-expired'] as const)(
    'treats %s on retry as success when a lost response left the deletion marker set',
    async (firebaseCode) => {
      seedLocalDatabase();
      const fetchImpl = jest.fn().mockRejectedValueOnce(new TypeError('Network request failed'));
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('token'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });

      const first = await deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api,
          reauthenticatePassword: () => Promise.resolve('fresh-token'),
          signOutQuietly: () => Promise.resolve(),
          checkOnline: () => Promise.resolve(true),
        },
      });

      expect(first).toEqual({ status: 'incomplete', reason: 'network' });
      await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBe(PASSWORD_USER.uid);

      // Retry: server had actually finished deleting Firebase Auth user.
      const second = await deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api,
          reauthenticatePassword: () =>
            Promise.reject(new AuthError('invalid-credential', firebaseCode, firebaseCode)),
          signOutQuietly: () => Promise.resolve(),
          checkOnline: () => Promise.resolve(true),
        },
      });

      expect(second).toEqual({ status: 'deleted', confirmed: false, photosLeft: false });
      await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
      expect(countPending()).toBe(0);
      expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null });
    },
  );

  describe('after a lost response', () => {
    async function loseResponse() {
      seedLocalDatabase();
      await AsyncStorage.setItem(OWNER_UID_KEY, PASSWORD_USER.uid);
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('token'),
        fetchImpl: jest.fn().mockRejectedValue(new TypeError('Network request failed')),
      });
      await deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api,
          reauthenticatePassword: () => Promise.resolve('fresh-token'),
          checkOnline: () => Promise.resolve(true),
        },
      });
    }

    it('finishes without asking for the password when Firebase no longer knows the account', async () => {
      await loseResponse();
      const reauthenticatePassword = jest.fn();

      const outcome = await deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          reauthenticatePassword,
          isAccountGone: () => Promise.resolve(true),
          signOutQuietly: () => Promise.resolve(),
          checkOnline: () => Promise.resolve(true),
          api: { isConfigured: true, request: jest.fn() },
        },
      });

      expect(outcome).toEqual({ status: 'deleted', confirmed: false, photosLeft: false });
      expect(reauthenticatePassword).not.toHaveBeenCalled();
      expect(countPending()).toBe(0);
    });

    it('never uploads the unfinished account data when another account signs in', async () => {
      await loseResponse();
      expect(countPending()).toBeGreaterThan(0);

      await claimLocalData('user-b');

      expect(countPending()).toBe(0);
      expect(farmsRepository.getAll().length).toBeGreaterThan(0);
      // Data created by the new account afterwards is its own and still syncs.
      farmsRepository.create({ name: 'Finca Nueva', region: 'Turrialba' });
      await claimLocalData('user-b');
      expect(countPending()).toBe(1);
    });
  });

  it('sends nothing and keeps sync usable when the deletion marker cannot be saved', async () => {
    seedLocalDatabase();
    const request = jest.fn();
    jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('disk full'));

    const outcome = await deleteAccount({
      localData: 'keep',
      password: 'secret',
      deps: {
        api: { isConfigured: true, request },
        reauthenticatePassword: () => Promise.resolve('fresh-token'),
        checkOnline: () => Promise.resolve(true),
      },
    });

    expect(outcome).toEqual({ status: 'error', code: 'unknown' });
    expect(request).not.toHaveBeenCalled();
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();
  });

  it('re-authenticates Google-only accounts and cancels cleanly when picker is dismissed', async () => {
    useAuthStore.setState({ status: 'signedIn', user: GOOGLE_USER });
    seedLocalDatabase();
    const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
    const api = createApiClient({
      baseUrl: 'http://api.test',
      getToken: () => Promise.resolve('token'),
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    const reauthenticateGoogle = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce('fresh-google-token');
    const signOutQuietly = jest.fn().mockResolvedValue(undefined);

    const cancelled = await deleteAccount({
      localData: 'keep',
      deps: {
        api,
        reauthenticateGoogle,
        signOutQuietly,
        checkOnline: () => Promise.resolve(true),
      },
    });
    expect(cancelled).toEqual({ status: 'cancelled' });
    expect(fetchImpl).not.toHaveBeenCalled();
    await expect(AsyncStorage.getItem(DELETION_PENDING_KEY)).resolves.toBeNull();

    const deleted = await deleteAccount({
      localData: 'keep',
      deps: {
        api,
        reauthenticateGoogle,
        signOutQuietly,
        checkOnline: () => Promise.resolve(true),
      },
    });
    expect(deleted).toEqual({ status: 'deleted', confirmed: true, photosLeft: false });
    expect(signOutQuietly).toHaveBeenCalledWith(true);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('waits for an in-flight sync run before sending DELETE /me and blocks concurrent sync requests', async () => {
    seedLocalDatabase();
    const events: string[] = [];

    let releaseInFlightSync: () => void = () => undefined;
    const originalFetch = global.fetch;
    const syncCalls: string[] = [];

    // Spy on apiClient.isConfigured via a real sync store run.
    const apiClientSpy = jest.spyOn(apiClient, 'request').mockImplementation((path: string) => {
      syncCalls.push(path);
      events.push(`sync:${path}`);
      return new Promise((resolve) => {
        releaseInFlightSync = () => {
          events.push('sync:done');
          resolve({ id: 'ok' } as never);
        };
      });
    });
    const configuredProp = Object.getOwnPropertyDescriptor(apiClient, 'isConfigured');
    Object.defineProperty(apiClient, 'isConfigured', {
      value: true,
      configurable: true,
    });

    try {
      // Kick off an in-flight sync run.
      const syncPromise = useSyncStore.getState().requestSync();
      // Wait for loadDeletionPendingUid microtask so syncAll hits apiClient.request.
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(syncCalls.length).toBeGreaterThanOrEqual(1);

      const deleteFetch = jest.fn().mockImplementation((url: string) => {
        events.push(`delete:${url}`);
        return Promise.resolve(
          jsonResponse(503, {
            status: 'partial',
            erased: ['photos', 'documents', 'auth_user'],
            pending: [],
          }),
        );
      });
      const deleteApi = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('token'),
        fetchImpl: deleteFetch as unknown as typeof fetch,
      });

      const deletionPromise = deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api: deleteApi,
          reauthenticatePassword: () => Promise.resolve('fresh-token'),
          checkOnline: () => Promise.resolve(true),
        },
      });

      // Give deletion a tick: it must still be waiting on the in-flight sync, NOT calling DELETE yet.
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(deleteFetch).not.toHaveBeenCalled();

      // New sync requests while deletion is pausing must be ignored.
      await useSyncStore.getState().requestSync();

      // Release the single in-flight sync step; make any further steps resolve immediately.
      apiClientSpy.mockResolvedValue({ results: [] } as never);
      releaseInFlightSync();

      await syncPromise;
      const outcome = await deletionPromise;
      expect(outcome).toMatchObject({ status: 'incomplete', reason: 'partial' });

      const syncDoneIdx = events.indexOf('sync:done');
      const deleteIdx = events.findIndex((e) => e.startsWith('delete:'));
      expect(syncDoneIdx).toBeGreaterThanOrEqual(0);
      expect(deleteIdx).toBeGreaterThan(syncDoneIdx);

      // While marker exists after 503, requestSync makes zero calls to /farms, /plots, /scans.
      apiClientSpy.mockClear();
      await useSyncStore.getState().requestSync();
      expect(apiClientSpy).not.toHaveBeenCalled();
    } finally {
      apiClientSpy.mockRestore();
      if (configuredProp) {
        Object.defineProperty(apiClient, 'isConfigured', configuredProp);
      }
      global.fetch = originalFetch;
    }
  });
});

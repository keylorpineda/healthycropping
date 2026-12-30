import AsyncStorage from '@react-native-async-storage/async-storage';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import * as syncService from '@/services/sync';
import { LAST_SYNCED_AT_KEY } from '@/services/syncMeta';
import { useAuthStore } from '../auth';
import { useSyncStore } from '../sync';

jest.mock('@/services/api', () => ({ apiClient: { isConfigured: true } }));
jest.mock('@/services/sync', () => {
  const actual = jest.requireActual('@/services/sync');
  return { ...actual, syncAll: jest.fn() };
});
jest.mock('@/db', () => ({ countPending: jest.fn(() => 2) }));

const syncAll = syncService.syncAll as jest.Mock;
const REPORT = { synced: 1, failed: 0, photosUploaded: 0 };

describe('useSyncStore', () => {
  beforeEach(() => {
    setFeatureOverridesForTests({ accounts: true });
    syncAll.mockReset();
    useSyncStore.getState().reset();
    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u1', email: 'a@b.cr', providers: ['password'] },
    });
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  it('does nothing while signed out, but still counts pending changes', async () => {
    useAuthStore.setState({ status: 'signedOut', user: null });
    await useSyncStore.getState().requestSync();

    expect(syncAll).not.toHaveBeenCalled();
    expect(useSyncStore.getState()).toMatchObject({ phase: 'idle', pendingCount: 2 });
  });

  it('goes syncing -> synced and records the time', async () => {
    let finish: (value: typeof REPORT) => void = () => undefined;
    syncAll.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));

    const done = useSyncStore.getState().requestSync();
    expect(useSyncStore.getState().phase).toBe('syncing');
    finish(REPORT);
    await done;

    expect(useSyncStore.getState().phase).toBe('synced');
    expect(useSyncStore.getState().lastSyncedAt).not.toBeNull();
  });

  it('shows offline when the run loses the connection', async () => {
    syncAll.mockRejectedValueOnce(new syncService.SyncInterruptedError('offline'));
    await useSyncStore.getState().requestSync();
    expect(useSyncStore.getState().phase).toBe('offline');
  });

  it('shows an error for server or session failures', async () => {
    syncAll.mockRejectedValueOnce(new syncService.SyncInterruptedError('unauthorized'));
    await useSyncStore.getState().requestSync();
    expect(useSyncStore.getState().phase).toBe('error');
  });

  it('skips the network while offline', async () => {
    useSyncStore.getState().setOnline(false);
    await useSyncStore.getState().requestSync();

    expect(syncAll).not.toHaveBeenCalled();
    expect(useSyncStore.getState().phase).toBe('offline');
  });

  it('shares one run between concurrent requests and runs once more afterwards', async () => {
    syncAll.mockResolvedValue(REPORT);
    const first = useSyncStore.getState().requestSync();
    const second = useSyncStore.getState().requestSync();

    await Promise.all([first, second]);
    expect(syncAll).toHaveBeenCalledTimes(2);
  });

  it('persists the last sync time and loads it on hydrate', async () => {
    syncAll.mockResolvedValueOnce(REPORT);
    await useSyncStore.getState().requestSync();
    const saved = await AsyncStorage.getItem(LAST_SYNCED_AT_KEY);
    expect(saved).toBe(useSyncStore.getState().lastSyncedAt);

    useSyncStore.getState().reset();
    await useSyncStore.getState().hydrate();
    expect(useSyncStore.getState().lastSyncedAt).toBe(saved);
  });
});

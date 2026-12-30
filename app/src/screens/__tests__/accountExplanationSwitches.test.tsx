import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as ImageManipulator from 'expo-image-manipulator';
import * as SQLite from 'expo-sqlite';
import { initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';
import { AppState } from 'react-native';

import { ExplanationCard } from '@/components/explanations';
import { SyncStatusPill } from '@/components/sync';
import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import {
  explanationsRepository,
  farmsRepository,
  initDatabase,
  markSyncResult,
  plotsRepository,
  scansRepository,
  type ExplanationKey,
  type ExplanationsRepository,
} from '@/db';
import i18n from '@/i18n';
import { type InferencePrediction } from '@/ml/types';
import {
  FarmsScreen,
  HistoryScreen,
  HomeScreen,
  ResultScreen,
  ScanDetailScreen,
  SettingsScreen,
} from '@/screens';
import { deleteAccount } from '@/services/accountDeletion';
import { createApiClient, type ApiClient } from '@/services/api';
import { getFirebaseAuth, isAuthConfigured, resetAuthForTests } from '@/services/auth';
import { uploadScanPhoto, UploadError } from '@/services/cloudinary';
import {
  ExplanationError,
  explanationsQueryClient,
  loadExplanation,
  type Explanation,
} from '@/services/explanations';
import { loadPlotNdvi, ndviQueryClient } from '@/services/ndvi';
import { startSyncTriggers } from '@/services/syncTriggers';
import { loadWeatherAlerts, loadWeatherRisk, weatherRiskQueryClient } from '@/services/weatherRisk';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';
import { ThemeProvider } from '@/theme';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

const SIGNED_IN_USER = {
  uid: 'u-legacy-1',
  email: 'ana@finca.cr',
  providers: ['password'],
};

const CONFIDENT_PREDICTION: InferencePrediction = {
  crop: 'coffee',
  predictedClass: 'leaf_rust',
  confidence: 0.94,
  threshold: 0.79,
  isLowConfidence: false,
  severity: 'actNow',
  probabilities: {
    healthy: 0.01,
    leaf_rust: 0.94,
    leaf_miner: 0.02,
    cercospora: 0.01,
    brown_leaf_spot: 0.01,
    red_spider_mite: 0.01,
  },
  rawProbabilities: [0.01, 0.94, 0.02, 0.01, 0.01, 0.01],
  inferenceTimeMs: 42,
};

const EXPLANATION_KEY: ExplanationKey = {
  crop: 'coffee',
  disease_class: 'leaf_rust',
  severity: 'actNow',
  language: 'es',
};

const CACHED_EXPLANATION: Explanation = {
  crop: 'coffee',
  disease_class: 'leaf_rust',
  severity: 'actNow',
  language: 'es',
  covered: true,
  summary: 'La roya requiere monitoreo rápido.',
  next_steps: ['Inspeccione las hojas bajas.'],
  citations: [
    {
      source_title: 'Guía técnica de caficultura',
      publisher: 'ICAFE',
      year: 2020,
      section: 'Roya',
      first_page: 40,
      last_page: 42,
      url: 'https://example.org/icafe.pdf',
    },
  ],
  declined_reason: null,
};

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('accounts and explanations build switches (#229)', () => {
  let fetchSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetFeatureOverridesForTests();
    delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    delete process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
    delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    delete process.env.EXPO_PUBLIC_FEATURE_NDVI;

    await AsyncStorage.clear();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    useSyncStore.getState().reset();
    useAuthStore.setState({ status: 'signedOut', user: null });
    explanationsQueryClient.clear();
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
    await i18n.changeLanguage('es');

    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    } as Response);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    resetFeatureOverridesForTests();
    resetAuthForTests();
    explanationsQueryClient.clear();
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
  });

  describe('accounts switch OFF vs ON (UI)', () => {
    it('hides Account & Sync in Settings and SyncStatusPill on Home when OFF, and shows them when ON', () => {
      farmsRepository.create({ name: 'Finca Pendiente', region: 'Tarrazú' });
      useAuthStore.setState({ status: 'signedIn', user: SIGNED_IN_USER });
      useSyncStore.setState({ phase: 'synced', pendingCount: 1 });

      // OFF
      const settingsOff = renderWithTheme(
        <SettingsScreen onSignIn={jest.fn()} onManageAccount={jest.fn()} />,
      );
      expect(screen.queryByTestId('settings-account-card')).toBeNull();
      expect(screen.queryByTestId('settings-account-status')).toBeNull();
      expect(screen.queryByTestId('settings-sync-now-btn')).toBeNull();
      expect(screen.queryByTestId('settings-sign-in-btn')).toBeNull();
      expect(screen.queryByText(/Cuenta y sincronización/i)).toBeNull();
      expect(screen.queryByText(/sincronizar/i)).toBeNull();
      settingsOff.unmount();

      const homeOff = renderWithTheme(<HomeScreen />);
      expect(screen.queryByTestId('home-sync-pill')).toBeNull();
      homeOff.unmount();

      const pillOff = renderWithTheme(<SyncStatusPill />);
      expect(screen.queryByTestId('sync-status-pill')).toBeNull();
      pillOff.unmount();

      // ON
      setFeatureOverridesForTests({ accounts: true });

      const settingsOn = renderWithTheme(
        <SettingsScreen onSignIn={jest.fn()} onManageAccount={jest.fn()} />,
      );
      expect(screen.getByTestId('settings-account-card')).toBeTruthy();
      expect(screen.getByTestId('settings-account-status')).toHaveTextContent(
        `Sesión iniciada como ${SIGNED_IN_USER.email}`,
      );
      expect(screen.getByTestId('settings-sync-now-btn')).toBeTruthy();
      settingsOn.unmount();

      const homeOn = renderWithTheme(<HomeScreen />);
      expect(screen.getByTestId('home-sync-pill')).toBeTruthy();
      homeOn.unmount();

      const pillOn = renderWithTheme(<SyncStatusPill />);
      expect(screen.getByTestId('sync-status-pill')).toBeTruthy();
      pillOn.unmount();
    });

    it('preserves pending and synced rows from 1.0.0 as visible and editable without sync labels', () => {
      const farm = farmsRepository.create({ name: 'Finca 1.0', region: 'Tarrazú' });
      const plot = plotsRepository.create({
        farm_id: farm.id,
        name: 'Lote Uno',
        crop: 'coffee',
      });
      const pendingScan = scansRepository.create({
        farm_id: farm.id,
        plot_id: plot.id,
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.93,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: '0.1.0',
        local_photo_uri: 'file:///mock/documents/scans/pending.jpg',
      });
      const syncedScan = scansRepository.create({
        farm_id: farm.id,
        plot_id: plot.id,
        crop: 'cacao',
        predicted_class: 'monilia',
        severity: 'watch',
        confidence: 0.87,
        threshold: 0.8,
        is_low_confidence: false,
        model_version: '0.1.1',
        local_photo_uri: 'file:///mock/documents/scans/synced.jpg',
      });
      markSyncResult('farms', farm.id, 'synced', farm.updated_at);
      markSyncResult('plots', plot.id, 'synced', plot.updated_at);
      markSyncResult('scans', syncedScan.id, 'synced', syncedScan.updated_at);

      // History shows both scans and no pending/synced sync status labels.
      const history = renderWithTheme(<HistoryScreen />);
      expect(screen.getByTestId(`scan-item-${pendingScan.id}`)).toBeTruthy();
      expect(screen.getByTestId(`scan-item-${syncedScan.id}`)).toBeTruthy();
      expect(screen.getByTestId(`history-scan-thumb-${pendingScan.id}`)).toBeTruthy();
      expect(screen.getByTestId(`history-scan-thumb-${syncedScan.id}`)).toBeTruthy();
      expect(screen.queryByText(/Pendiente de sincronizar/i)).toBeNull();
      expect(screen.queryByText(/Sincronizado/i)).toBeNull();
      history.unmount();

      // Farms shows existing farm and plot and still lets the user add a new farm.
      const farms = renderWithTheme(<FarmsScreen />);
      expect(screen.getByTestId(`farm-name-${farm.id}`)).toHaveTextContent('Finca 1.0');
      expect(screen.getByTestId(`plot-name-${plot.id}`)).toHaveTextContent('Lote Uno');
      farms.unmount();

      // ScanDetail shows the synced scan with photo, no sync labels, and remains editable.
      const detail = renderWithTheme(<ScanDetailScreen scanId={syncedScan.id} />);
      expect(screen.getByTestId('scan-detail-hero-image')).toBeTruthy();
      expect(screen.getByTestId('scan-detail-location-text')).toHaveTextContent(
        'Finca 1.0 • Lote Uno',
      );
      expect(screen.queryByText(/Pendiente de sincronizar/i)).toBeNull();
      expect(screen.queryByText(/Sincronizado/i)).toBeNull();
      fireEvent.press(screen.getByTestId('scan-detail-assign-btn'));
      expect(screen.getByTestId('assign-location-sheet')).toBeTruthy();
      detail.unmount();

      // Repository updates work on previously synced records.
      const renamed = farmsRepository.update(farm.id, { name: 'Finca Editada' });
      expect(renamed?.name).toBe('Finca Editada');
    });
  });

  describe('accounts switch defense in depth', () => {
    it('keeps Firebase uninitialized and auth store signedOut when accounts is OFF', () => {
      resetAuthForTests({
        apiKey: 'k',
        authDomain: 'demo.firebaseapp.com',
        projectId: 'demo',
        appId: '1:0:android:0',
      });
      useAuthStore.setState({ status: 'loading', user: null });

      expect(isAuthConfigured()).toBe(false);
      expect(getFirebaseAuth()).toBeNull();

      const stop = useAuthStore.getState().start();
      expect(typeof stop).toBe('function');
      expect(useAuthStore.getState()).toMatchObject({ status: 'signedOut', user: null });
      stop();

      expect(initializeApp).not.toHaveBeenCalled();
      expect(initializeAuth).not.toHaveBeenCalled();
    });

    it('turns startSyncTriggers and requestSync into no-ops when accounts is OFF', async () => {
      const appStateSpy = jest.spyOn(AppState, 'addEventListener');
      const netInfoMock = NetInfo.addEventListener as jest.Mock;
      netInfoMock.mockClear();

      const stop = startSyncTriggers();
      expect(typeof stop).toBe('function');
      expect(netInfoMock).not.toHaveBeenCalled();
      expect(appStateSpy).not.toHaveBeenCalled();
      stop();

      useAuthStore.setState({ status: 'signedIn', user: SIGNED_IN_USER });
      farmsRepository.create({ name: 'Finca', region: 'Tarrazú' });
      await useSyncStore.getState().requestSync();

      expect(useSyncStore.getState().phase).toBe('idle');
      expect(fetchSpy).not.toHaveBeenCalled();
      appStateSpy.mockRestore();
    });

    it('gates default apiClient at call time while leaving createApiClient untouched', async () => {
      const origUrl = process.env.EXPO_PUBLIC_API_URL;
      process.env.EXPO_PUBLIC_API_URL = 'http://api.test';
      try {
        let featuresMod!: typeof import('@/constants/features');
        let apiMod!: typeof import('@/services/api');
        let diagMod!: typeof import('@/diagnostics');
        jest.isolateModules(() => {
          featuresMod =
            jest.requireActual<typeof import('@/constants/features')>('@/constants/features');
          diagMod = jest.requireActual<typeof import('@/diagnostics')>('@/diagnostics');
          apiMod = jest.requireActual<typeof import('@/services/api')>('@/services/api');
        });
        try {
          featuresMod.resetFeatureOverridesForTests();
          expect(apiMod.apiClient.isConfigured).toBe(false);
          await expect(apiMod.apiClient.request('/me')).rejects.toMatchObject({
            status: 0,
            code: 'not-configured',
          });
          expect(fetchSpy).not.toHaveBeenCalled();

          // Explicit createApiClient still works in tests even when accounts is OFF.
          const explicitFetch = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ status: 'ok' }),
          } as Response);
          const custom = apiMod.createApiClient({
            baseUrl: 'http://custom.test',
            getToken: () => Promise.resolve(null),
            fetchImpl: explicitFetch as unknown as typeof fetch,
          });
          expect(custom.isConfigured).toBe(true);
          await expect(custom.request('/health')).resolves.toEqual({ status: 'ok' });
          expect(explicitFetch).toHaveBeenCalledTimes(1);

          // Toggling accounts ON enables default apiClient at call time without reload.
          featuresMod.setFeatureOverridesForTests({ accounts: true });
          expect(apiMod.apiClient.isConfigured).toBe(true);
          await expect(apiMod.apiClient.request('/health')).resolves.toEqual({});
          expect(fetchSpy).toHaveBeenCalledTimes(1);

          // Toggling back OFF blocks immediately again.
          featuresMod.setFeatureOverridesForTests({ accounts: false });
          expect(apiMod.apiClient.isConfigured).toBe(false);
          await expect(apiMod.apiClient.request('/health')).rejects.toBeInstanceOf(apiMod.ApiError);
          expect(fetchSpy).toHaveBeenCalledTimes(1);
        } finally {
          featuresMod.resetFeatureOverridesForTests();
          diagMod.diag.stop();
        }
      } finally {
        if (origUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
        else process.env.EXPO_PUBLIC_API_URL = origUrl;
      }
    });

    it('rejects uploadScanPhoto and deleteAccount before any fetch when accounts is OFF', async () => {
      const apiRequest = jest.fn();
      const customApi: ApiClient = {
        isConfigured: true,
        request: apiRequest as ApiClient['request'],
      };

      await expect(
        uploadScanPhoto('scan-1', 'file:///photo.jpg', {
          api: customApi,
          fetchImpl: fetchSpy as unknown as typeof fetch,
        }),
      ).rejects.toBeInstanceOf(UploadError);
      expect(apiRequest).not.toHaveBeenCalled();
      expect(ImageManipulator.manipulateAsync).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();

      useAuthStore.setState({ status: 'signedIn', user: SIGNED_IN_USER });
      const reauth = jest.fn();
      const outcome = await deleteAccount({
        localData: 'keep',
        password: 'secret',
        deps: {
          api: customApi,
          reauthenticatePassword: reauth,
          checkOnline: () => Promise.resolve(true),
        },
      });
      expect(outcome).toEqual({ status: 'error', code: 'not-configured' });
      expect(reauth).not.toHaveBeenCalled();
      expect(apiRequest).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('makes zero network requests from weather and NDVI when accounts is OFF and weather/ndvi are ON', async () => {
      setFeatureOverridesForTests({ weather: true, ndvi: true, accounts: false });
      const farm = farmsRepository.create({ name: 'Finca', region: 'Tarrazú' });
      const plot = plotsRepository.create({
        farm_id: farm.id,
        name: 'Lote Norte',
        crop: 'coffee',
        latitude: 9.6611,
        longitude: -84.0225,
      });

      await expect(loadWeatherRisk(plot)).rejects.toThrow('notConfigured');
      await expect(loadWeatherAlerts([plot])).resolves.toEqual([]);
      await expect(loadPlotNdvi(plot)).rejects.toThrow('notConfigured');
      expect(fetchSpy).not.toHaveBeenCalled();
    });
  });

  describe('explanations switch OFF vs ON', () => {
    it('hides ExplanationCard in ResultScreen and ScanDetailScreen when OFF or when accounts is OFF', async () => {
      explanationsRepository.save(EXPLANATION_KEY, JSON.stringify(CACHED_EXPLANATION));
      const scan = scansRepository.create({
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.94,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: '0.1.0',
        local_photo_uri: 'file:///mock/rust.jpg',
      });

      // Case 1: both OFF
      const resOff = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/rust.jpg"
          prediction={CONFIDENT_PREDICTION}
          scanId={scan.id}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );
      expect(screen.queryByTestId('result-explanation')).toBeNull();
      expect(screen.queryByText(/Explicación con fuentes oficiales/i)).toBeNull();
      resOff.unmount();

      const detailOff = renderWithTheme(<ScanDetailScreen scanId={scan.id} />);
      expect(screen.queryByTestId('scan-detail-explanation')).toBeNull();
      expect(screen.queryByText(/Explicación con fuentes oficiales/i)).toBeNull();
      detailOff.unmount();

      // Case 2: accounts OFF + explanations ON -> still OFF
      setFeatureOverridesForTests({ accounts: false, explanations: true });
      const resAccOff = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/rust.jpg"
          prediction={CONFIDENT_PREDICTION}
          scanId={scan.id}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );
      expect(screen.queryByTestId('result-explanation')).toBeNull();
      resAccOff.unmount();

      const detailAccOff = renderWithTheme(<ScanDetailScreen scanId={scan.id} />);
      expect(screen.queryByTestId('scan-detail-explanation')).toBeNull();
      detailAccOff.unmount();

      // Case 3: both ON -> rendered on both screens
      setFeatureOverridesForTests({ accounts: true, explanations: true });
      const resOn = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/rust.jpg"
          prediction={CONFIDENT_PREDICTION}
          scanId={scan.id}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );
      expect(await screen.findByTestId('result-explanation-summary')).toHaveTextContent(
        CACHED_EXPLANATION.summary as string,
      );
      resOn.unmount();

      const detailOn = renderWithTheme(<ScanDetailScreen scanId={scan.id} />);
      expect(await screen.findByTestId('scan-detail-explanation-summary')).toHaveTextContent(
        CACHED_EXPLANATION.summary as string,
      );
      detailOn.unmount();
    });

    it('rejects loadExplanation without reading or writing cache tables and disables useExplanation', async () => {
      const repoSpy: ExplanationsRepository = {
        get: jest.fn(),
        save: jest.fn(),
        getForScan: jest.fn(),
        linkToScan: jest.fn(),
      };
      const clientRequest = jest.fn();
      const client = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('token'),
        fetchImpl: clientRequest as unknown as typeof fetch,
      });

      // Both OFF
      await expect(
        loadExplanation(EXPLANATION_KEY, {
          client,
          repository: repoSpy,
          isSignedIn: () => true,
          scanId: 'scan-1',
        }),
      ).rejects.toEqual(new ExplanationError('notConfigured'));

      // accounts OFF + explanations ON -> still rejected before any cache/client touch
      setFeatureOverridesForTests({ accounts: false, explanations: true });
      await expect(
        loadExplanation(EXPLANATION_KEY, {
          client,
          repository: repoSpy,
          isSignedIn: () => true,
          scanId: 'scan-1',
        }),
      ).rejects.toEqual(new ExplanationError('notConfigured'));

      expect(repoSpy.get).not.toHaveBeenCalled();
      expect(repoSpy.save).not.toHaveBeenCalled();
      expect(repoSpy.getForScan).not.toHaveBeenCalled();
      expect(repoSpy.linkToScan).not.toHaveBeenCalled();
      expect(clientRequest).not.toHaveBeenCalled();

      // ExplanationCard / useExplanation stays disabled and never calls load
      const loadSpy = jest.fn();
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
      renderWithTheme(
        <ExplanationCard explanationKey={EXPLANATION_KEY} load={loadSpy} queryClient={qc} />,
      );
      expect(screen.queryByTestId('explanation-card')).toBeNull();
      expect(loadSpy).not.toHaveBeenCalled();
      expect(fetchSpy).not.toHaveBeenCalled();
      qc.clear();
    });
  });
});

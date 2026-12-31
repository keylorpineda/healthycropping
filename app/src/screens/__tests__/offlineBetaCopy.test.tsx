import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import {
  type BoundaryPoint,
  farmsRepository,
  initDatabase,
  plotsRepository,
  scansRepository,
} from '@/db';
import i18n, { type SupportedLanguage } from '@/i18n';
import { type InferencePrediction } from '@/ml/types';
import {
  FarmsScreen,
  HistoryScreen,
  HomeScreen,
  OnboardingScreen,
  PhotoRejectedScreen,
  PlotDetailScreen,
  PlotMapScreen,
  ResultScreen,
  ScanDetailScreen,
  SettingsScreen,
} from '@/screens';
import { resetAuthForTests } from '@/services/auth';
import { explanationsQueryClient } from '@/services/explanations';
import { ndviQueryClient } from '@/services/ndvi';
import { weatherRiskQueryClient } from '@/services/weatherRisk';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';
import { ThemeProvider } from '@/theme';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

const SQUARE: BoundaryPoint[] = [
  { latitude: 9.66, longitude: -84.023 },
  { latitude: 9.66, longitude: -84.022 },
  { latitude: 9.661, longitude: -84.022 },
  { latitude: 9.661, longitude: -84.023 },
];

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

const FORBIDDEN_PATTERNS: readonly { label: string; regex: RegExp }[] = [
  { label: 'sincroniz', regex: /sincroniz/i },
  { label: 'sync', regex: /sync/i },
  { label: 'iniciar sesión', regex: /iniciar sesión/i },
  { label: 'sign in', regex: /sign in/i },
  { label: 'crear cuenta', regex: /crear cuenta/i },
  { label: 'nube', regex: /nube/i },
  { label: 'cloud', regex: /cloud/i },
  { label: 'Gemini', regex: /gemini/i },
  { label: 'manuales oficiales', regex: /manuales oficiales/i },
  { label: 'official manuals', regex: /official manuals/i },
  { label: 'clima', regex: /clima/i },
  { label: 'weather', regex: /weather/i },
  { label: 'satelital', regex: /satelital/i },
  { label: 'satellite', regex: /satellite/i },
  { label: 'NDVI', regex: /ndvi/i },
  { label: 'OpenStreetMap', regex: /openstreetmap/i },
  { label: 'Google', regex: /google/i },
];

type JsonNode =
  | string
  | number
  | null
  | JsonNode[]
  | {
      type?: string;
      props?: Record<string, unknown>;
      children?: JsonNode[] | null;
    };

function collectVisibleStrings(node: JsonNode, out: string[] = []): string[] {
  if (node === null || node === undefined) {
    return out;
  }
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) {
      collectVisibleStrings(child, out);
    }
    return out;
  }
  if (typeof node === 'object') {
    const label = node.props?.accessibilityLabel;
    if (typeof label === 'string' && label.length > 0) {
      out.push(label);
    }
    const hint = node.props?.accessibilityHint;
    if (typeof hint === 'string' && hint.length > 0) {
      out.push(hint);
    }
    if (node.children) {
      collectVisibleStrings(node.children, out);
    }
  }
  return out;
}

function assertNoForbiddenCopy(
  screenName: string,
  lang: SupportedLanguage,
  strings: readonly string[],
  allowedExactPhrase?: string,
): void {
  const joined = strings
    .map((entry) => (allowedExactPhrase ? entry.replaceAll(allowedExactPhrase, '') : entry))
    .join('\n');

  const violations = FORBIDDEN_PATTERNS.filter(({ regex }) => regex.test(joined)).map(
    ({ label }) => label,
  );
  expect({ screenName, lang, violations }).toEqual({ screenName, lang, violations: [] });
}

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('offline beta visible copy (#235)', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    resetFeatureOverridesForTests();
    delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    delete process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
    delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;

    await AsyncStorage.clear();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    useSyncStore.getState().reset();
    useAuthStore.setState({ status: 'signedOut', user: null });
    explanationsQueryClient.clear();
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
    resetAuthForTests();
    explanationsQueryClient.clear();
    weatherRiskQueryClient.clear();
    ndviQueryClient.clear();
  });

  it.each<SupportedLanguage>(['es', 'en'])(
    'shows no online-feature promises across all offline-visible screens in %s',
    async (lang) => {
      await i18n.changeLanguage(lang);
      usePreferencesStore.setState({ language: lang });

      // 1. Onboarding (all 3 slides)
      const onboarding = renderWithTheme(
        <OnboardingScreen
          onComplete={jest.fn()}
          onOpenTerms={jest.fn()}
          onOpenPrivacy={jest.fn()}
        />,
      );
      const onboardingStrings: string[] = [];
      onboardingStrings.push(...collectVisibleStrings(onboarding.toJSON() as JsonNode));
      fireEvent.press(screen.getByTestId('onboarding-next-btn'));
      onboardingStrings.push(...collectVisibleStrings(onboarding.toJSON() as JsonNode));
      fireEvent.press(screen.getByTestId('onboarding-next-btn'));
      onboardingStrings.push(...collectVisibleStrings(onboarding.toJSON() as JsonNode));
      assertNoForbiddenCopy('Onboarding', lang, onboardingStrings);
      onboarding.unmount();

      // 2. History (empty)
      const emptyHistory = renderWithTheme(<HistoryScreen />);
      assertNoForbiddenCopy(
        'History (empty)',
        lang,
        collectVisibleStrings(emptyHistory.toJSON() as JsonNode),
      );
      emptyHistory.unmount();

      // Seed one farm, plot, and scan for populated screens.
      const farm = farmsRepository.create({ name: 'Finca Aquiares', region: 'Turrialba' });
      const plot = plotsRepository.create({
        farm_id: farm.id,
        name: 'Lote Norte',
        crop: 'coffee',
        area_ha: 2.5,
        latitude: 9.66,
        longitude: -84.023,
        boundary: SQUARE,
      });
      const scan = scansRepository.create({
        farm_id: farm.id,
        plot_id: plot.id,
        crop: 'coffee',
        predicted_class: 'leaf_rust',
        severity: 'actNow',
        confidence: 0.94,
        threshold: 0.79,
        is_low_confidence: false,
        model_version: '0.1.0',
        local_photo_uri: 'file:///mock/documents/scans/rust.jpg',
        latitude: 9.6605,
        longitude: -84.0225,
      });

      // 3. Home
      const home = renderWithTheme(<HomeScreen onOpenPlot={jest.fn()} onOpenHistory={jest.fn()} />);
      assertNoForbiddenCopy('Home', lang, collectVisibleStrings(home.toJSON() as JsonNode));
      home.unmount();

      // 4. History (with one scan)
      const history = renderWithTheme(<HistoryScreen />);
      assertNoForbiddenCopy(
        'History (with scan)',
        lang,
        collectVisibleStrings(history.toJSON() as JsonNode),
      );
      history.unmount();

      // 5. Farms (with farm and plot)
      const farms = renderWithTheme(<FarmsScreen onOpenPlot={jest.fn()} />);
      assertNoForbiddenCopy('Farms', lang, collectVisibleStrings(farms.toJSON() as JsonNode));
      farms.unmount();

      // 6. PlotDetail
      const plotDetail = renderWithTheme(
        <PlotDetailScreen plotId={plot.id} onOpenMap={jest.fn()} />,
      );
      assertNoForbiddenCopy(
        'PlotDetail',
        lang,
        collectVisibleStrings(plotDetail.toJSON() as JsonNode),
      );
      plotDetail.unmount();

      // 7. PlotMap
      const plotMap = renderWithTheme(<PlotMapScreen plotId={plot.id} onDone={jest.fn()} />);
      assertNoForbiddenCopy('PlotMap', lang, collectVisibleStrings(plotMap.toJSON() as JsonNode));
      plotMap.unmount();

      // 8. Result
      const result = renderWithTheme(
        <ResultScreen
          imageUri="file:///mock/documents/scans/rust.jpg"
          prediction={CONFIDENT_PREDICTION}
          scanId={scan.id}
          onRetake={jest.fn()}
          onDone={jest.fn()}
        />,
      );
      assertNoForbiddenCopy('Result', lang, collectVisibleStrings(result.toJSON() as JsonNode));
      result.unmount();

      // 9. ScanDetail
      const scanDetail = renderWithTheme(<ScanDetailScreen scanId={scan.id} />);
      assertNoForbiddenCopy(
        'ScanDetail',
        lang,
        collectVisibleStrings(scanDetail.toJSON() as JsonNode),
      );
      scanDetail.unmount();

      // 10. Settings (storageLocalOnly is the only allowed mention of cloud/nube)
      const settings = renderWithTheme(
        <SettingsScreen
          onSignIn={jest.fn()}
          onManageAccount={jest.fn()}
          onOpenPrivacy={jest.fn()}
          onOpenTerms={jest.fn()}
          onOpenLicenses={jest.fn()}
          onReplayOnboarding={jest.fn()}
        />,
      );
      const localOnlyCopy = i18n.t('settings.storageLocalOnly');
      expect(screen.getByTestId('settings-storage-local-only')).toHaveTextContent(localOnlyCopy);
      assertNoForbiddenCopy(
        'Settings',
        lang,
        collectVisibleStrings(settings.toJSON() as JsonNode),
        localOnlyCopy,
      );
      settings.unmount();

      // 11. PhotoRejected
      const rejected = renderWithTheme(
        <PhotoRejectedScreen
          crop="coffee"
          imageUri="file:///mock/bad.jpg"
          onRetake={jest.fn()}
          onBack={jest.fn()}
        />,
      );
      assertNoForbiddenCopy(
        'PhotoRejected',
        lang,
        collectVisibleStrings(rejected.toJSON() as JsonNode),
      );
      rejected.unmount();
    },
  );

  it('hides the local-only storage warning in Settings when accounts is enabled', async () => {
    await i18n.changeLanguage('es');
    setFeatureOverridesForTests({ accounts: true });

    renderWithTheme(<SettingsScreen onSignIn={jest.fn()} />);

    expect(screen.queryByTestId('settings-storage-local-only')).toBeNull();
  });
});

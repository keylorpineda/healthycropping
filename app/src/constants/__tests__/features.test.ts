import {
  FEATURES,
  readFeatures,
  resetFeatureOverridesForTests,
  setFeatureOverridesForTests,
  type FeatureName,
} from '../features';

const INDEPENDENT_FEATURES: readonly Exclude<FeatureName, 'explanations'>[] = [
  'weather',
  'ndvi',
  'onlineMapTiles',
  'accounts',
];

const FEATURE_NAMES: readonly FeatureName[] = [
  'weather',
  'ndvi',
  'onlineMapTiles',
  'accounts',
  'explanations',
];

function setFeatureEnv(feature: FeatureName, value: string | undefined): void {
  if (feature === 'weather') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    else process.env.EXPO_PUBLIC_FEATURE_WEATHER = value;
  } else if (feature === 'ndvi') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    else process.env.EXPO_PUBLIC_FEATURE_NDVI = value;
  } else if (feature === 'onlineMapTiles') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
    else process.env.EXPO_PUBLIC_FEATURE_MAP_TILES = value;
  } else if (feature === 'accounts') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    else process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS = value;
  } else {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
    else process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS = value;
  }
}

describe('compile-time feature switches', () => {
  let origWeather: string | undefined;
  let origNdvi: string | undefined;
  let origMapTiles: string | undefined;
  let origAccounts: string | undefined;
  let origExplanations: string | undefined;

  beforeEach(() => {
    resetFeatureOverridesForTests();
    origWeather = process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    origNdvi = process.env.EXPO_PUBLIC_FEATURE_NDVI;
    origMapTiles = process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
    origAccounts = process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    origExplanations = process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
    delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
    delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    delete process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
    setFeatureEnv('weather', origWeather);
    setFeatureEnv('ndvi', origNdvi);
    setFeatureEnv('onlineMapTiles', origMapTiles);
    setFeatureEnv('accounts', origAccounts);
    setFeatureEnv('explanations', origExplanations);
  });

  it('defaults every switch to OFF when env vars are unset', () => {
    expect(readFeatures()).toEqual({
      weather: false,
      ndvi: false,
      onlineMapTiles: false,
      accounts: false,
      explanations: false,
    });
    expect(FEATURES.weather).toBe(false);
    expect(FEATURES.ndvi).toBe(false);
    expect(FEATURES.onlineMapTiles).toBe(false);
    expect(FEATURES.accounts).toBe(false);
    expect(FEATURES.explanations).toBe(false);
  });

  it.each(INDEPENDENT_FEATURES)(
    'treats "0", "true", "" and other non-"1" strings as OFF for %s, and only "1" as ON',
    (feature) => {
      for (const falsyValue of ['0', 'true', '', 'TRUE', 'yes', ' 1 ']) {
        setFeatureEnv(feature, falsyValue);
        expect(FEATURES[feature]).toBe(false);
        expect(readFeatures()[feature]).toBe(false);
      }

      setFeatureEnv(feature, '1');
      expect(FEATURES[feature]).toBe(true);
      expect(readFeatures()[feature]).toBe(true);

      // Other flags stay OFF when only one env var is enabled.
      for (const other of FEATURE_NAMES) {
        if (other !== feature) {
          expect(FEATURES[other]).toBe(false);
        }
      }
    },
  );

  it('requires accounts to be ON for explanations to be enabled', () => {
    // accounts OFF + explanations ON -> explanations stays OFF
    setFeatureEnv('explanations', '1');
    expect(FEATURES.accounts).toBe(false);
    expect(FEATURES.explanations).toBe(false);
    expect(readFeatures().explanations).toBe(false);

    // Same via test overrides
    setFeatureOverridesForTests({ accounts: false, explanations: true });
    expect(FEATURES.explanations).toBe(false);

    resetFeatureOverridesForTests();
    setFeatureEnv('accounts', '1');
    for (const falsyValue of ['0', 'true', '', 'TRUE', 'yes', ' 1 ']) {
      setFeatureEnv('explanations', falsyValue);
      expect(FEATURES.explanations).toBe(false);
      expect(readFeatures().explanations).toBe(false);
    }

    setFeatureEnv('explanations', '1');
    expect(FEATURES.explanations).toBe(true);
    expect(readFeatures().explanations).toBe(true);
  });

  it('supports test overrides and clean reset', () => {
    setFeatureOverridesForTests({
      weather: true,
      ndvi: true,
      accounts: true,
      explanations: true,
    });
    expect(FEATURES.weather).toBe(true);
    expect(FEATURES.ndvi).toBe(true);
    expect(FEATURES.onlineMapTiles).toBe(false);
    expect(FEATURES.accounts).toBe(true);
    expect(FEATURES.explanations).toBe(true);

    resetFeatureOverridesForTests();
    expect(FEATURES.weather).toBe(false);
    expect(FEATURES.ndvi).toBe(false);
    expect(FEATURES.accounts).toBe(false);
    expect(FEATURES.explanations).toBe(false);
  });
});

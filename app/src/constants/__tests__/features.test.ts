import {
  FEATURES,
  readFeatures,
  resetFeatureOverridesForTests,
  setFeatureOverridesForTests,
  type FeatureName,
} from '../features';

const FEATURE_NAMES: readonly FeatureName[] = ['weather', 'ndvi', 'onlineMapTiles'];

function setFeatureEnv(feature: FeatureName, value: string | undefined): void {
  if (feature === 'weather') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    else process.env.EXPO_PUBLIC_FEATURE_WEATHER = value;
  } else if (feature === 'ndvi') {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    else process.env.EXPO_PUBLIC_FEATURE_NDVI = value;
  } else {
    if (value === undefined) delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
    else process.env.EXPO_PUBLIC_FEATURE_MAP_TILES = value;
  }
}

describe('compile-time feature switches', () => {
  let origWeather: string | undefined;
  let origNdvi: string | undefined;
  let origMapTiles: string | undefined;

  beforeEach(() => {
    resetFeatureOverridesForTests();
    origWeather = process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    origNdvi = process.env.EXPO_PUBLIC_FEATURE_NDVI;
    origMapTiles = process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
    delete process.env.EXPO_PUBLIC_FEATURE_WEATHER;
    delete process.env.EXPO_PUBLIC_FEATURE_NDVI;
    delete process.env.EXPO_PUBLIC_FEATURE_MAP_TILES;
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
    setFeatureEnv('weather', origWeather);
    setFeatureEnv('ndvi', origNdvi);
    setFeatureEnv('onlineMapTiles', origMapTiles);
  });

  it('defaults every switch to OFF when env vars are unset', () => {
    expect(readFeatures()).toEqual({
      weather: false,
      ndvi: false,
      onlineMapTiles: false,
    });
    expect(FEATURES.weather).toBe(false);
    expect(FEATURES.ndvi).toBe(false);
    expect(FEATURES.onlineMapTiles).toBe(false);
  });

  it.each(FEATURE_NAMES)(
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

  it('supports test overrides and clean reset', () => {
    setFeatureOverridesForTests({ weather: true, ndvi: true });
    expect(FEATURES.weather).toBe(true);
    expect(FEATURES.ndvi).toBe(true);
    expect(FEATURES.onlineMapTiles).toBe(false);

    resetFeatureOverridesForTests();
    expect(FEATURES.weather).toBe(false);
    expect(FEATURES.ndvi).toBe(false);
  });
});

/**
 * Compile-time feature switches (#220).
 *
 * Each flag is OFF by default and turns ON only when its `EXPO_PUBLIC_FEATURE_*`
 * variable equals the exact string `"1"`. Expo's Babel plugin only inlines literal
 * `process.env.EXPO_PUBLIC_*` reads, so never replace these with dynamic lookups.
 */

export interface Features {
  weather: boolean;
  ndvi: boolean;
  onlineMapTiles: boolean;
}

export type FeatureName = keyof Features;

function isEnabled(value: string | undefined): boolean {
  return value === '1';
}

/** Reads the current compile-time environment flags without test overrides. */
export function readFeatures(): Features {
  return {
    weather: isEnabled(process.env.EXPO_PUBLIC_FEATURE_WEATHER),
    ndvi: isEnabled(process.env.EXPO_PUBLIC_FEATURE_NDVI),
    onlineMapTiles: isEnabled(process.env.EXPO_PUBLIC_FEATURE_MAP_TILES),
  };
}

let overrides: Partial<Features> = {};

/**
 * Active feature flags backed by literal `EXPO_PUBLIC_FEATURE_*` reads.
 * Getters let tests toggle flags via `setFeatureOverridesForTests` or `process.env`
 * without reloading modules.
 */
export const FEATURES: Readonly<Features> = {
  get weather(): boolean {
    return overrides.weather ?? isEnabled(process.env.EXPO_PUBLIC_FEATURE_WEATHER);
  },
  get ndvi(): boolean {
    return overrides.ndvi ?? isEnabled(process.env.EXPO_PUBLIC_FEATURE_NDVI);
  },
  get onlineMapTiles(): boolean {
    return overrides.onlineMapTiles ?? isEnabled(process.env.EXPO_PUBLIC_FEATURE_MAP_TILES);
  },
};

/** Overrides one or more feature flags for tests. */
export function setFeatureOverridesForTests(next: Partial<Features>): void {
  overrides = { ...overrides, ...next };
}

/** Clears all test overrides so `FEATURES` reflects `process.env` again. */
export function resetFeatureOverridesForTests(): void {
  overrides = {};
}

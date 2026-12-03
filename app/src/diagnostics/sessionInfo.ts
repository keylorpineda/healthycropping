import NetInfo from '@react-native-community/netinfo';
import Constants from 'expo-constants';
import * as Localization from 'expo-localization';
import { Appearance, Platform } from 'react-native';

import i18n from '@/i18n';
import { AVAILABLE_CROPS, getCropRegistry, getModelVersion } from '@/ml/registry';
import { usePreferencesStore } from '@/stores/preferences';
import { APP_VERSION } from '@/version';

import { getFreeDiskBytesSafe } from './storage';
import { type DiagData } from './types';

function readPlatformConstants(): Record<string, unknown> {
  const raw: unknown = Platform.constants;
  if (typeof raw === 'object' && raw !== null) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function formatReactNativeVersion(constants: Record<string, unknown>): string | null {
  const rnv = constants.reactNativeVersion;
  if (typeof rnv !== 'object' || rnv === null) {
    return null;
  }
  const v = rnv as Record<string, unknown>;
  if (typeof v.major === 'number' && typeof v.minor === 'number' && typeof v.patch === 'number') {
    return `${v.major}.${v.minor}.${v.patch}`;
  }
  return null;
}

function readStringProp(obj: Record<string, unknown>, key: string): string | null {
  const val = obj[key];
  return typeof val === 'string' && val.length > 0 ? val : null;
}

function readNumberProp(obj: Record<string, unknown>, key: string): number | null {
  const val = obj[key];
  return typeof val === 'number' && Number.isFinite(val) ? val : null;
}

function collectLocale(): string | null {
  try {
    const locales = Localization.getLocales?.();
    const first = locales?.[0];
    if (first?.languageTag) {
      return first.languageTag;
    }
    if (first?.languageCode) {
      return first.regionCode ? `${first.languageCode}-${first.regionCode}` : first.languageCode;
    }
  } catch {
    // Ignore localization errors.
  }
  return null;
}

function collectBundledModels(): Record<string, { version: string; sha256: string | null }> {
  const models: Record<string, { version: string; sha256: string | null }> = {};
  for (const crop of AVAILABLE_CROPS) {
    try {
      const registry = getCropRegistry(crop);
      models[crop] = {
        version: getModelVersion(crop),
        sha256: typeof registry.model_sha256 === 'string' ? registry.model_sha256 : null,
      };
    } catch {
      // Skip unavailable registry entries.
    }
  }
  return models;
}

async function collectNetworkSummary(): Promise<{
  net_type: string | null;
  net_connected: boolean | null;
  net_reachable: boolean | null;
}> {
  try {
    const state = await NetInfo.fetch();
    return {
      net_type: state.type ?? null,
      net_connected: state.isConnected ?? null,
      net_reachable: state.isInternetReachable ?? null,
    };
  } catch {
    return {
      net_type: null,
      net_connected: null,
      net_reachable: null,
    };
  }
}

function collectColorScheme(): string | null {
  try {
    return Appearance.getColorScheme?.() ?? null;
  } catch {
    return null;
  }
}

function collectThemePreference(): string | null {
  try {
    return usePreferencesStore.getState().theme;
  } catch {
    return null;
  }
}

/** Collects device, runtime, storage, network and bundled model metadata for `session_start`. */
export async function collectSessionInfo(): Promise<DiagData> {
  const platformConstants = readPlatformConstants();
  const [freeDiskBytes, network] = await Promise.all([
    getFreeDiskBytesSafe(),
    collectNetworkSummary(),
  ]);

  return {
    app_version: APP_VERSION,
    expo_version: Constants.expoConfig?.version ?? null,
    native_app_version: Constants.nativeAppVersion ?? null,
    native_build_version: Constants.nativeBuildVersion ?? null,
    expo_sdk_version: Constants.expoConfig?.sdkVersion ?? null,
    rn_version: formatReactNativeVersion(platformConstants),
    platform: Platform.OS,
    device_brand: readStringProp(platformConstants, 'Brand'),
    device_manufacturer: readStringProp(platformConstants, 'Manufacturer'),
    device_model: readStringProp(platformConstants, 'Model'),
    android_release: readStringProp(platformConstants, 'Release'),
    android_api: readNumberProp(platformConstants, 'Version'),
    locale: collectLocale(),
    app_language: typeof i18n.language === 'string' ? i18n.language : null,
    color_scheme: collectColorScheme(),
    theme_pref: collectThemePreference(),
    free_disk_bytes: freeDiskBytes,
    ...network,
    models: collectBundledModels(),
  };
}

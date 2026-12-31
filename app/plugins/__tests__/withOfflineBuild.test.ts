import fs from 'fs';
import os from 'os';
import path from 'path';

interface ApkSizePlugin {
  applyProguardRules: (rules: string) => string;
  PROGUARD_MARKER: string;
}

interface ManifestItem {
  $: Record<string, string>;
}

interface TestManifest {
  manifest: { $: Record<string, string>; application: { 'meta-data'?: ManifestItem[] }[] };
}

interface OfflineBuildPlugin {
  removeMlKitMetaData: (manifest: TestManifest) => TestManifest;
  (config: Record<string, unknown>): Record<string, unknown>;
  FEATURE_ENV_VARS: readonly string[];
  GRADLE_MARKER: string;
  GRADLE_END_MARKER: string;
  PROGUARD_MARKER: string;
  PROGUARD_END_MARKER: string;
  MANIFEST_MARKER: string;
  isOfflineBuild: (env?: Record<string, string | undefined>) => boolean;
  applyOfflineExclusions: (gradle: string) => string;
  applyOfflineProguardRules: (rules: string) => string;
  buildOfflineReleaseManifest: () => string;
  syncOfflineReleaseManifest: (platformProjectRoot: string, offline: boolean) => string;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const apkSizePlugin = require('../withApkSize') as ApkSizePlugin;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withOfflineBuild') as OfflineBuildPlugin;

const {
  FEATURE_ENV_VARS,
  GRADLE_MARKER,
  GRADLE_END_MARKER,
  PROGUARD_MARKER,
  MANIFEST_MARKER,
  isOfflineBuild,
  removeMlKitMetaData,
  applyOfflineExclusions,
  applyOfflineProguardRules,
  buildOfflineReleaseManifest,
  syncOfflineReleaseManifest,
} = plugin;

describe('withOfflineBuild config plugin', () => {
  it('exports the config plugin as the default function', () => {
    expect(typeof plugin).toBe('function');
  });

  describe('removeMlKitMetaData', () => {
    it('drops the barcode module request once and keeps other meta-data', () => {
      const other = { $: { 'android:name': 'other', 'android:value': 'x' } };
      const input: TestManifest = {
        manifest: { $: {}, application: [{ 'meta-data': [other] }] },
      };
      const result = removeMlKitMetaData(removeMlKitMetaData(input));
      expect(result.manifest.$['xmlns:tools']).toBe('http://schemas.android.com/tools');
      expect(result.manifest.application[0]?.['meta-data']).toEqual([
        other,
        {
          $: {
            'android:name': 'com.google.mlkit.vision.DEPENDENCIES',
            'tools:node': 'remove',
          },
        },
      ]);
    });

    it('works without existing meta-data', () => {
      const result = removeMlKitMetaData({ manifest: { $: {}, application: [{}] } });
      expect(result.manifest.application[0]?.['meta-data']).toHaveLength(1);
    });
  });

  describe('isOfflineBuild', () => {
    it('returns true when all five switches are absent or not equal to "1"', () => {
      expect(isOfflineBuild({})).toBe(true);
      expect(
        isOfflineBuild({
          EXPO_PUBLIC_FEATURE_ACCOUNTS: '0',
          EXPO_PUBLIC_FEATURE_EXPLANATIONS: 'true',
          EXPO_PUBLIC_FEATURE_WEATHER: '',
          EXPO_PUBLIC_FEATURE_NDVI: 'false',
          EXPO_PUBLIC_FEATURE_MAP_TILES: 'yes',
        }),
      ).toBe(true);
    });

    it.each([
      'EXPO_PUBLIC_FEATURE_ACCOUNTS',
      'EXPO_PUBLIC_FEATURE_EXPLANATIONS',
      'EXPO_PUBLIC_FEATURE_WEATHER',
      'EXPO_PUBLIC_FEATURE_NDVI',
      'EXPO_PUBLIC_FEATURE_MAP_TILES',
    ])('returns false when %s is "1"', (flag) => {
      expect(FEATURE_ENV_VARS).toContain(flag);
      expect(isOfflineBuild({ [flag]: '1' })).toBe(false);
    });
  });

  describe('applyOfflineExclusions', () => {
    const baseGradle = 'android {\n    namespace "com.keylorpineda.healthycropping"\n}\n';

    it('adds configurations.configureEach exclusions for all unused ML Kit and transport artifacts', () => {
      const result = applyOfflineExclusions(baseGradle);
      expect(result.startsWith(baseGradle.trimEnd())).toBe(true);
      expect(result).toContain(GRADLE_MARKER);
      expect(result).toContain(GRADLE_END_MARKER);
      expect(result).toContain('configurations.configureEach {');
      expect(result).toContain("exclude group: 'com.google.mlkit'");
      expect(result).toContain(
        "exclude group: 'com.google.android.gms', module: 'play-services-code-scanner'",
      );
      expect(result).toContain(
        "exclude group: 'com.google.android.gms', module: 'play-services-mlkit-barcode-scanning'",
      );
      expect(result).toContain(
        "exclude group: 'androidx.camera', module: 'camera-mlkit-vision'",
      );
      expect(result).toContain("exclude group: 'com.google.android.datatransport'");
      expect(result).toContain("exclude group: 'com.google.firebase'");
      expect(result).toContain("exclude group: 'com.google.android.odml'");
    });

    it('is idempotent and updates in place without touching trailing content', () => {
      const once = applyOfflineExclusions(baseGradle);
      expect(applyOfflineExclusions(once)).toBe(once);

      const withTail = `${once}// trailing line\n`;
      expect(applyOfflineExclusions(withTail)).toBe(withTail);
    });
  });

  describe('applyOfflineProguardRules', () => {
    it('adds ML Kit -dontwarn rules in their own block while preserving withApkSize rules', () => {
      const afterApkSize = apkSizePlugin.applyProguardRules(
        '-keep class com.swmansion.reanimated.** { *; }\n',
      );
      const result = applyOfflineProguardRules(afterApkSize);

      expect(result).toContain(apkSizePlugin.PROGUARD_MARKER);
      expect(result).toContain('-keep class com.tflite.** { *; }');
      expect(result).toContain('-dontwarn org.tensorflow.lite.gpu.**');
      expect(result).toContain(PROGUARD_MARKER);
      expect(result).toContain('-dontwarn com.google.mlkit.**');
      expect(result).toContain('-dontwarn com.google.android.gms.internal.mlkit_*.**');
      expect(result).toContain('-dontwarn androidx.camera.mlkit.**');
      expect(applyOfflineProguardRules(result)).toBe(result);
    });
  });

  describe('syncOfflineReleaseManifest', () => {
    let tempRoot: string;

    beforeEach(() => {
      tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-offline-build-'));
    });

    afterEach(() => {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    });

    function manifestPath(): string {
      return path.join(tempRoot, 'app', 'src', 'release', 'AndroidManifest.xml');
    }

    it('writes a release manifest removing INTERNET when offline and deletes it when online', () => {
      expect(syncOfflineReleaseManifest(tempRoot, true)).toBe('written');
      const content = fs.readFileSync(manifestPath(), 'utf8');
      expect(content).toBe(buildOfflineReleaseManifest());
      expect(content).toContain(MANIFEST_MARKER);
      expect(content).toContain('xmlns:tools="http://schemas.android.com/tools"');
      expect(content).toContain(
        '<uses-permission android:name="android.permission.INTERNET" tools:node="remove"/>',
      );

      // Idempotent when called again while offline.
      expect(syncOfflineReleaseManifest(tempRoot, true)).toBe('written');
      expect(fs.readFileSync(manifestPath(), 'utf8')).toBe(content);

      // Removes the managed file when any online switch is enabled.
      expect(syncOfflineReleaseManifest(tempRoot, false)).toBe('removed');
      expect(fs.existsSync(manifestPath())).toBe(false);

      // Calling again when absent is a no-op.
      expect(syncOfflineReleaseManifest(tempRoot, false)).toBe('unchanged');
    });

    it('refuses to overwrite an unmanaged release manifest without the plugin marker', () => {
      const target = manifestPath();
      fs.mkdirSync(path.dirname(target), { recursive: true });
      const custom = '<manifest xmlns:android="http://schemas.android.com/apk/res/android"/>\n';
      fs.writeFileSync(target, custom);

      expect(() => syncOfflineReleaseManifest(tempRoot, true)).toThrow(
        /refusing to overwrite unmanaged/,
      );
      expect(fs.readFileSync(target, 'utf8')).toBe(custom);

      // Also leaves the unmanaged file intact when online switches are enabled.
      expect(syncOfflineReleaseManifest(tempRoot, false)).toBe('unchanged');
      expect(fs.readFileSync(target, 'utf8')).toBe(custom);
    });
  });
});

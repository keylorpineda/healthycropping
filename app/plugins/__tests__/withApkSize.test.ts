interface GradleProperty {
  type: string;
  key?: string;
  value?: string;
}

interface ApkSizePlugin {
  (config: Record<string, unknown>): Record<string, unknown>;
  applyAbiSplits: (gradle: string) => string;
  applyProguardRules: (rules: string) => string;
  applyGradleProperties: (properties: GradleProperty[]) => GradleProperty[];
  MARKER: string;
  MINIFY_PROPERTY: string;
  PROGUARD_MARKER: string;
  BARCODE_LIBRARY: string;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withApkSize') as ApkSizePlugin;
const {
  applyAbiSplits,
  applyProguardRules,
  applyGradleProperties,
  MARKER,
  MINIFY_PROPERTY,
  PROGUARD_MARKER,
  BARCODE_LIBRARY,
} = plugin;

function valueOf(properties: GradleProperty[], key: string): string | undefined {
  return properties.find((item) => item.type === 'property' && item.key === key)?.value;
}

describe('withApkSize config plugin', () => {
  it('exports the config plugin as the default function', () => {
    expect(typeof plugin).toBe('function');
  });

  describe('applyAbiSplits', () => {
    const gradle = `def minify = findProperty('${MINIFY_PROPERTY}')\nandroid {\n    namespace "x"\n}\n`;

    it('fails when build.gradle no longer reads the property that turns R8 on', () => {
      expect(() => applyAbiSplits('android {\n}\n')).toThrow(/R8 would stay off/);
    });

    it('adds the opt-in split block with one versionCode per ABI', () => {
      const result = applyAbiSplits(gradle);
      expect(result.startsWith(gradle.trimEnd())).toBe(true);
      expect(result).toContain(MARKER);
      expect(result).toContain("findProperty('healthycropping.abiSplits') == 'true'");
      expect(result).toContain("include 'armeabi-v7a', 'arm64-v8a'");
      expect(result).toContain('universalApk false');
      expect(result).toContain("['armeabi-v7a': 1, 'arm64-v8a': 2]");
      expect(result).toContain('output.versionCodeOverride = variant.versionCode + rank');
    });

    it('gives the Google Play bundle its own versionCode digit', () => {
      const result = applyAbiSplits(gradle);
      expect(result).toContain("findProperty('healthycropping.playBundle') == 'true'");
      expect(result).toContain('android.defaultConfig.versionCode += 3');
    });

    it('is idempotent', () => {
      const once = applyAbiSplits(gradle);
      expect(applyAbiSplits(once)).toBe(once);
    });
  });

  describe('applyProguardRules', () => {
    it('keeps the JNI-bound packages once, after the existing rules', () => {
      const existing = '-keep class com.swmansion.reanimated.** { *; }\n';
      const result = applyProguardRules(existing);
      expect(result.startsWith(existing.trimEnd())).toBe(true);
      expect(result).toContain('-keep class com.tflite.** { *; }');
      expect(result).toContain('-keep class org.maplibre.** { *; }');
      expect(result).toContain('-keep class org.tensorflow.lite.** { *; }');
      expect(result).toContain('-dontwarn org.tensorflow.lite.gpu.**');
      expect(applyProguardRules(result)).toBe(result);
    });

    it('updates its block in place and keeps rules added after it', () => {
      const first = applyProguardRules('-keep class a.** { *; }\n');
      const later = `${first}-keep class later.** { *; }\n`;
      const result = applyProguardRules(later);
      expect(result).toBe(later);
      expect(result).toContain('later.**');
    });

    it('replaces an older copy of the block left by a previous prebuild', () => {
      const stale = `-keep class a.** { *; }\n\n${PROGUARD_MARKER}\n-keep class old.** { *; }\n`;
      const result = applyProguardRules(stale);
      expect(result).not.toContain('old.**');
      expect(result).toContain('-keep class a.** { *; }');
      expect(result).toContain('-dontwarn org.tensorflow.lite.gpu.**');
    });
  });

  describe('applyGradleProperties', () => {
    it('turns on R8 and excludes the barcode library', () => {
      const properties = applyGradleProperties([
        { type: 'property', key: MINIFY_PROPERTY, value: 'false' },
      ]);
      expect(valueOf(properties, MINIFY_PROPERTY)).toBe('true');
      expect(valueOf(properties, 'android.packagingOptions.excludes')).toBe(BARCODE_LIBRARY);
      expect(valueOf(properties, 'android.enableShrinkResourcesInReleaseBuilds')).toBeUndefined();
    });

    it('keeps other excludes and does not repeat the barcode library', () => {
      const properties: GradleProperty[] = [
        { type: 'property', key: 'android.packagingOptions.excludes', value: '**/foo.so' },
      ];
      applyGradleProperties(properties);
      applyGradleProperties(properties);
      expect(valueOf(properties, 'android.packagingOptions.excludes')).toBe(
        `**/foo.so,${BARCODE_LIBRARY}`,
      );
    });
  });
});

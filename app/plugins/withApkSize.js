/**
 * Expo config plugin: keep the release APKs under 80 MB (#180).
 *
 * - R8 minifies release Java/Kotlin code. Resource shrinking stays off: the `.tflite`
 *   files in `res/raw` are looked up by name at runtime, so the shrinker would strip them.
 * - `libbarhopper_v3.so` (ML Kit barcode scanning, pulled in by expo-camera) is left out of
 *   the APK; the app never scans barcodes and expo-camera only loads it for a barcode handler.
 * - With the Gradle property `healthycropping.abiSplits=true` (set by release.yml), the
 *   release build produces one APK per ABI instead of one with both. Each gets its own
 *   `versionCode` (`base * 10 + 1` for armeabi-v7a, `+ 2` for arm64-v8a) so the 64-bit APK
 *   can update a 32-bit install and both stay above earlier single-APK releases.
 */
const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '// healthycropping: per-ABI release APKs';
const PROGUARD_MARKER = '# healthycropping: keep JNI-bound packages';
const BARCODE_LIBRARY = '**/libbarhopper_v3.so';

const SPLITS_BLOCK = `
${MARKER}
if (findProperty('healthycropping.abiSplits') == 'true') {
    android {
        splits {
            abi {
                enable true
                reset()
                include 'armeabi-v7a', 'arm64-v8a'
                universalApk false
            }
        }
    }
    def abiRanks = ['armeabi-v7a': 1, 'arm64-v8a': 2]
    android.applicationVariants.all { variant ->
        variant.outputs.each { output ->
            def rank = abiRanks[output.getFilter(com.android.build.OutputFile.ABI)]
            if (rank != null) {
                output.versionCodeOverride = variant.versionCode * 10 + rank
            }
        }
    }
}
`;

const PROGUARD_RULES = `
${PROGUARD_MARKER}
# Native code finds these classes and methods by name, which R8 cannot see.
-keep class com.tflite.** { *; }
-keep class org.maplibre.** { *; }
-keep class org.tensorflow.lite.** { *; }
# The LiteRT GPU delegate references option classes it does not ship; the app runs on CPU.
-dontwarn org.tensorflow.lite.gpu.**
`;

/**
 * Puts `block` at the end of `text`, replacing an older copy that starts at `marker`, so a
 * prebuild without `--clean` picks up changed rules.
 */
function appendBlock(text, marker, block) {
  const start = text.indexOf(marker);
  const base = start === -1 ? text : text.slice(0, start);
  return `${base.trimEnd()}\n${block}`;
}

/** Appends the ABI split block to the generated app/build.gradle. */
function applyAbiSplits(gradle) {
  return appendBlock(gradle, MARKER, SPLITS_BLOCK);
}

/** Appends the keep rules to proguard-rules.pro. */
function applyProguardRules(rules) {
  return appendBlock(rules, PROGUARD_MARKER, PROGUARD_RULES);
}

/** Sets a gradle.properties entry, replacing an existing one. */
function setProperty(properties, key, value) {
  const existing = properties.find((item) => item.type === 'property' && item.key === key);
  if (existing) {
    existing.value = value;
  } else {
    properties.push({ type: 'property', key, value });
  }
}

/** Turns on R8 and excludes the barcode library, keeping other packaging excludes. */
function applyGradleProperties(properties) {
  setProperty(properties, 'android.enableProguardInReleaseBuilds', 'true');
  const excludes = properties.find(
    (item) => item.type === 'property' && item.key === 'android.packagingOptions.excludes',
  );
  const current = excludes ? excludes.value.split(',').filter(Boolean) : [];
  if (!current.includes(BARCODE_LIBRARY)) {
    current.push(BARCODE_LIBRARY);
  }
  setProperty(properties, 'android.packagingOptions.excludes', current.join(','));
  return properties;
}

function withApkSize(config) {
  config = withGradleProperties(config, (modConfig) => {
    modConfig.modResults = applyGradleProperties(modConfig.modResults);
    return modConfig;
  });
  config = withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error('withApkSize: only Groovy build.gradle files are supported.');
    }
    modConfig.modResults.contents = applyAbiSplits(modConfig.modResults.contents);
    return modConfig;
  });
  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      const file = path.join(modConfig.modRequest.platformProjectRoot, 'app', 'proguard-rules.pro');
      const rules = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
      fs.writeFileSync(file, applyProguardRules(rules));
      return modConfig;
    },
  ]);
}

module.exports = withApkSize;
module.exports.applyAbiSplits = applyAbiSplits;
module.exports.applyProguardRules = applyProguardRules;
module.exports.applyGradleProperties = applyGradleProperties;
module.exports.MARKER = MARKER;
module.exports.PROGUARD_MARKER = PROGUARD_MARKER;
module.exports.BARCODE_LIBRARY = BARCODE_LIBRARY;

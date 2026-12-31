/**
 * Expo config plugin: keep the release APKs under 80 MB (#180).
 *
 * - R8 minifies release Java/Kotlin code. Resource shrinking stays off: the `.tflite`
 *   files in `res/raw` are looked up by name at runtime, so the shrinker would strip them.
 * - `libbarhopper_v3.so` (ML Kit barcode scanning, pulled in by expo-camera) is left out of
 *   the APK; the app never scans barcodes and expo-camera only loads it for a barcode handler.
 * - With the Gradle property `healthycropping.abiSplits=true` (set by release.yml), the
 *   release build produces one APK per ABI instead of one with both. Each gets its own
 *   `versionCode`: withReleaseSigning.js leaves the last digit at 0, and this adds 1 for
 *   armeabi-v7a and 2 for arm64-v8a, so the 64-bit APK can update a 32-bit install and the
 *   next version is higher than both.
 * - With `healthycropping.playBundle=true` (the AAB for Google Play) the last digit is 3, so the
 *   bundle never shares a `versionCode` with an APK published on GitHub.
 */
const {
  withAppBuildGradle,
  withDangerousMod,
  withGradleProperties,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '// healthycropping: per-ABI release APKs';
const END_MARKER = '// healthycropping: end of per-ABI release APKs';
const PROGUARD_MARKER = '# healthycropping: keep JNI-bound packages';
const PROGUARD_END_MARKER = '# healthycropping: end of JNI-bound packages';
// Read by the generated app/build.gradle (renamed from enableProguard... in SDK 54).
const MINIFY_PROPERTY = 'android.enableMinifyInReleaseBuilds';
const BARCODE_LIBRARY = '**/libbarhopper_v3.so';

const SPLITS_BODY = `if (findProperty('healthycropping.playBundle') == 'true') {
    android.defaultConfig.versionCode += 3
}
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
                output.versionCodeOverride = variant.versionCode + rank
            }
        }
    }
}
`;

const PROGUARD_BODY = `# Native code finds these classes and methods by name, which R8 cannot see.
-keep class com.tflite.** { *; }
-keep class org.maplibre.** { *; }
-keep class org.tensorflow.lite.** { *; }
# The LiteRT GPU delegate references option classes it does not ship; the app runs on CPU.
-dontwarn org.tensorflow.lite.gpu.**
`;

/**
 * Writes `body` between `start` and `end` markers. An existing copy is replaced in place
 * (lines after it stay), so a prebuild without `--clean` picks up changed rules; an older
 * copy without the end marker is cut off at its start marker.
 */
function upsertBlock(text, start, end, body) {
  const block = `${start}\n${body}${end}\n`;
  const from = text.indexOf(start);
  if (from === -1) {
    return `${text.trimEnd()}\n\n${block}`;
  }
  const to = text.indexOf(end, from);
  const after = to === -1 ? '' : text.slice(to + end.length).replace(/^\n/, '');
  return `${text.slice(0, from)}${block}${after}`;
}

/** Adds the ABI split block to the generated app/build.gradle. */
function applyAbiSplits(gradle) {
  if (!gradle.includes(MINIFY_PROPERTY)) {
    throw new Error(
      `withApkSize: build.gradle does not read ${MINIFY_PROPERTY}, so R8 would stay off; update the plugin.`,
    );
  }
  return upsertBlock(gradle, MARKER, END_MARKER, SPLITS_BODY);
}

/** Adds the keep rules to proguard-rules.pro. */
function applyProguardRules(rules) {
  return upsertBlock(rules, PROGUARD_MARKER, PROGUARD_END_MARKER, PROGUARD_BODY);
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
  setProperty(properties, MINIFY_PROPERTY, 'true');
  const excludes = properties.find(
    (item) => item.type === 'property' && item.key === 'android.packagingOptions.excludes',
  );
  const current = excludes
    ? excludes.value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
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
module.exports.upsertBlock = upsertBlock;
module.exports.applyAbiSplits = applyAbiSplits;
module.exports.applyProguardRules = applyProguardRules;
module.exports.applyGradleProperties = applyGradleProperties;
module.exports.MARKER = MARKER;
module.exports.MINIFY_PROPERTY = MINIFY_PROPERTY;
module.exports.PROGUARD_MARKER = PROGUARD_MARKER;
module.exports.BARCODE_LIBRARY = BARCODE_LIBRARY;

/**
 * Expo config plugin: strip unused ML Kit / transport dependencies and drop
 * `android.permission.INTERNET` from release manifests when all online switches
 * are off (#235).
 *
 * - `expo-camera` pulls in ML Kit barcode scanning, `play-services-code-scanner`,
 *   `androidx.camera:camera-mlkit-vision`, `datatransport`, and Firebase components
 *   even though the app never scans barcodes (`CameraUtils.isMLKitBarcodeScannerAvailable()`
 *   checks via `Class.forName` and returns false when absent). Excluding them here keeps
 *   them out of every build.
 * - `expo-camera` also declares `com.google.mlkit.vision.DEPENDENCIES`, which asks Google Play
 *   services to install the barcode module; the merged manifest drops it.
 * - ProGuard `-dontwarn` rules are kept in their own marker block so `withApkSize`
 *   rules remain intact.
 * - When every `EXPO_PUBLIC_FEATURE_*` switch is off (anything other than `"1"`), a
 *   managed `android/app/src/release/AndroidManifest.xml` removes `INTERNET` from the
 *   merged release manifest while leaving debug builds (Metro) and `ACCESS_NETWORK_STATE`
 *   untouched. Turning any switch on deletes the managed file. An unmanaged file without
 *   the plugin marker is never overwritten (throws an error).
 */
const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
} = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const { upsertBlock } = require('./withApkSize');

const FEATURE_ENV_VARS = [
  'EXPO_PUBLIC_FEATURE_ACCOUNTS',
  'EXPO_PUBLIC_FEATURE_EXPLANATIONS',
  'EXPO_PUBLIC_FEATURE_WEATHER',
  'EXPO_PUBLIC_FEATURE_NDVI',
  'EXPO_PUBLIC_FEATURE_MAP_TILES',
];

const GRADLE_MARKER = '// healthycropping: exclude unused ML Kit and transport dependencies';
const GRADLE_END_MARKER =
  '// healthycropping: end of unused ML Kit and transport dependencies';

const PROGUARD_MARKER = '# healthycropping: ignore excluded ML Kit barcode classes';
const PROGUARD_END_MARKER = '# healthycropping: end of excluded ML Kit barcode classes';

const MANIFEST_MARKER = '<!-- healthycropping: offline release manifest -->';

const EXCLUSIONS_BODY = `configurations.configureEach {
    exclude group: 'com.google.mlkit'
    exclude group: 'com.google.android.gms', module: 'play-services-code-scanner'
    exclude group: 'com.google.android.gms', module: 'play-services-mlkit-barcode-scanning'
    exclude group: 'androidx.camera', module: 'camera-mlkit-vision'
    exclude group: 'com.google.android.datatransport'
    exclude group: 'com.google.firebase'
    exclude group: 'com.google.android.odml'
}
`;

const PROGUARD_BODY = `# expo-camera probes ML Kit barcode classes with Class.forName; the app never scans barcodes.
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.internal.mlkit_*.**
-dontwarn androidx.camera.mlkit.**
`;

const OFFLINE_RELEASE_MANIFEST = `${MANIFEST_MARKER}
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">
    <uses-permission android:name="android.permission.INTERNET" tools:node="remove"/>
</manifest>
`;

const MLKIT_DEPENDENCIES_KEY = 'com.google.mlkit.vision.DEPENDENCIES';

/** Marks the ML Kit meta-data merged from `expo-camera` for removal; idempotent. */
function removeMlKitMetaData(androidManifest) {
  const { manifest } = androidManifest;
  manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  const application = manifest.application[0];
  const others = (application['meta-data'] ?? []).filter(
    (item) => item.$['android:name'] !== MLKIT_DEPENDENCIES_KEY,
  );
  application['meta-data'] = [
    ...others,
    { $: { 'android:name': MLKIT_DEPENDENCIES_KEY, 'tools:node': 'remove' } },
  ];
  return androidManifest;
}

/** Returns true when none of the five online feature flags is set to `"1"`. */
function isOfflineBuild(env = process.env) {
  return FEATURE_ENV_VARS.every((name) => env[name] !== '1');
}

/** Appends or updates the dependency exclusion block in `android/app/build.gradle`. */
function applyOfflineExclusions(gradle) {
  return upsertBlock(gradle, GRADLE_MARKER, GRADLE_END_MARKER, EXCLUSIONS_BODY);
}

/** Appends or updates the ML Kit `-dontwarn` block in `proguard-rules.pro`. */
function applyOfflineProguardRules(rules) {
  return upsertBlock(rules, PROGUARD_MARKER, PROGUARD_END_MARKER, PROGUARD_BODY);
}

/** Returns the managed release manifest XML that strips `android.permission.INTERNET`. */
function buildOfflineReleaseManifest() {
  return OFFLINE_RELEASE_MANIFEST;
}

/**
 * Writes or removes `android/app/src/release/AndroidManifest.xml` according to `offline`.
 * Never overwrites an unmanaged manifest that lacks `MANIFEST_MARKER`.
 */
function syncOfflineReleaseManifest(platformProjectRoot, offline) {
  const manifestPath = path.join(
    platformProjectRoot,
    'app',
    'src',
    'release',
    'AndroidManifest.xml',
  );
  const exists = fs.existsSync(manifestPath);
  const existing = exists ? fs.readFileSync(manifestPath, 'utf8') : '';
  const hasMarker = existing.includes(MANIFEST_MARKER);

  if (offline) {
    if (exists && !hasMarker) {
      throw new Error(
        `withOfflineBuild: refusing to overwrite unmanaged ${manifestPath} (missing marker).`,
      );
    }
    fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
    fs.writeFileSync(manifestPath, buildOfflineReleaseManifest());
    return 'written';
  }

  if (exists && hasMarker) {
    fs.unlinkSync(manifestPath);
    return 'removed';
  }

  return 'unchanged';
}

function withOfflineBuild(config) {
  config = withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = removeMlKitMetaData(modConfig.modResults);
    return modConfig;
  });
  config = withAppBuildGradle(config, (modConfig) => {
    if (modConfig.modResults.language !== 'groovy') {
      throw new Error('withOfflineBuild: only Groovy build.gradle files are supported.');
    }
    modConfig.modResults.contents = applyOfflineExclusions(modConfig.modResults.contents);
    return modConfig;
  });

  return withDangerousMod(config, [
    'android',
    (modConfig) => {
      const root = modConfig.modRequest.platformProjectRoot;
      const proguardFile = path.join(root, 'app', 'proguard-rules.pro');
      const rules = fs.existsSync(proguardFile) ? fs.readFileSync(proguardFile, 'utf8') : '';
      fs.writeFileSync(proguardFile, applyOfflineProguardRules(rules));

      syncOfflineReleaseManifest(root, isOfflineBuild(process.env));
      return modConfig;
    },
  ]);
}

module.exports = withOfflineBuild;
module.exports.FEATURE_ENV_VARS = FEATURE_ENV_VARS;
module.exports.GRADLE_MARKER = GRADLE_MARKER;
module.exports.GRADLE_END_MARKER = GRADLE_END_MARKER;
module.exports.PROGUARD_MARKER = PROGUARD_MARKER;
module.exports.PROGUARD_END_MARKER = PROGUARD_END_MARKER;
module.exports.MANIFEST_MARKER = MANIFEST_MARKER;
module.exports.removeMlKitMetaData = removeMlKitMetaData;
module.exports.isOfflineBuild = isOfflineBuild;
module.exports.applyOfflineExclusions = applyOfflineExclusions;
module.exports.applyOfflineProguardRules = applyOfflineProguardRules;
module.exports.buildOfflineReleaseManifest = buildOfflineReleaseManifest;
module.exports.syncOfflineReleaseManifest = syncOfflineReleaseManifest;

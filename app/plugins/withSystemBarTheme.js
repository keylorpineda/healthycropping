/**
 * Expo config plugin: keep the Android navigation buttons readable (#250).
 *
 * React Native picks light or dark navigation buttons once, when the activity starts, from the
 * phone's own dark mode setting. When the user picks another theme in the app, the night mode
 * changes but the buttons do not, so they end up almost invisible. This updates them on every
 * configuration change (`uiMode` is already in the activity's `configChanges`).
 */
const { withMainActivity } = require('expo/config-plugins');

const MARKER = '  // healthycropping: navigation buttons follow the app theme';
const METHOD = `${MARKER}
  override fun onConfigurationChanged(newConfig: android.content.res.Configuration) {
    super.onConfigurationChanged(newConfig)
    val nightMask = android.content.res.Configuration.UI_MODE_NIGHT_MASK
    val isNight = (newConfig.uiMode and nightMask) == android.content.res.Configuration.UI_MODE_NIGHT_YES
    androidx.core.view.WindowCompat.getInsetsController(window, window.decorView)
      .isAppearanceLightNavigationBars = !isNight
  }

`;
const ANCHOR = /^class MainActivity : ReactActivity\(\) \{\r?\n/m;

function addSystemBarTheme(contents) {
  if (contents.includes(MARKER)) return contents;
  if (!ANCHOR.test(contents) || contents.includes('fun onConfigurationChanged')) {
    throw new Error('withSystemBarTheme: unexpected MainActivity.kt, review the plugin');
  }
  return contents.replace(ANCHOR, (line) => line + METHOD);
}

function withSystemBarTheme(config) {
  return withMainActivity(config, (mod) => {
    mod.modResults.contents = addSystemBarTheme(mod.modResults.contents);
    return mod;
  });
}

module.exports = withSystemBarTheme;
module.exports.addSystemBarTheme = addSystemBarTheme;

interface SystemBarPlugin {
  addSystemBarTheme: (contents: string) => string;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../withSystemBarTheme') as SystemBarPlugin;

const ACTIVITY = `package com.example

class MainActivity : ReactActivity() {
  override fun getMainComponentName(): String = "main"
}
`;

describe('withSystemBarTheme config plugin (#250)', () => {
  it('updates the navigation buttons on every configuration change', () => {
    const result = plugin.addSystemBarTheme(ACTIVITY);
    expect(result).toContain('super.onConfigurationChanged(newConfig)');
    expect(result).toContain('.isAppearanceLightNavigationBars = !isNight');
    expect(result).toContain('override fun getMainComponentName(): String = "main"');
  });

  it('is idempotent', () => {
    const once = plugin.addSystemBarTheme(ACTIVITY);
    expect(plugin.addSystemBarTheme(once)).toBe(once);
  });

  it('fails when the activity template is not the expected one', () => {
    expect(() => plugin.addSystemBarTheme('class Other {}')).toThrow('unexpected MainActivity.kt');
  });
});

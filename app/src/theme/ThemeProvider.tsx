import React, { createContext, useContext, useEffect, useMemo } from 'react';
import { Appearance, useColorScheme } from 'react-native';

import { usePreferencesStore } from '@/stores/preferences';
import { darkTheme, lightTheme, type Theme } from './theme';

const ThemeContext = createContext<Theme>(lightTheme);

export interface ThemeProviderProps {
  children: React.ReactNode;
  forcedTheme?: 'light' | 'dark';
}

export function ThemeProvider({ children, forcedTheme }: ThemeProviderProps): React.JSX.Element {
  const systemColorScheme = useColorScheme();
  const themePreference = usePreferencesStore((state) => state.theme);

  // Android draws its navigation buttons for the native color scheme, so an in-app theme that
  // differs from the phone setting must reach the native side too (#250).
  useEffect(() => {
    if (forcedTheme) return;
    Appearance.setColorScheme(themePreference === 'system' ? null : themePreference);
  }, [forcedTheme, themePreference]);

  const activeTheme = useMemo<Theme>(() => {
    if (forcedTheme) {
      return forcedTheme === 'dark' ? darkTheme : lightTheme;
    }
    if (themePreference === 'dark') {
      return darkTheme;
    }
    if (themePreference === 'light') {
      return lightTheme;
    }
    return systemColorScheme === 'dark' ? darkTheme : lightTheme;
  }, [forcedTheme, themePreference, systemColorScheme]);

  return <ThemeContext.Provider value={activeTheme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { KineticSplash } from '@/components/brand';
import { startSyncTriggers } from '@/services/syncTriggers';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { fontAssets, ThemeProvider, useReducedMotion, useTheme } from '@/theme';

// Keep the native splash screen visible until bundled fonts finish loading or fail.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

interface NavigationStackProps {
  fontsReady: boolean;
}

function NavigationStack({ fontsReady }: NavigationStackProps): React.JSX.Element {
  const { isDark } = useTheme();
  const reduceMotion = useReducedMotion();
  const preferencesHydrated = usePreferencesStore((state) => state.hydrated);
  const [splashVisible, setSplashVisible] = useState(true);

  const handleSplashFinish = useCallback(() => {
    setSplashVisible(false);
  }, []);

  // Restore language, theme and onboarding state saved on this device (#154).
  useEffect(() => {
    void usePreferencesStore.getState().hydrate();
  }, []);
  // Restore the persisted Firebase session; signed-out users keep full offline access.
  useEffect(() => useAuthStore.getState().start(), []);
  // Push pending local changes on sign-in, reconnect and foreground.
  useEffect(() => startSyncTriggers(), []);

  return (
    <View style={styles.root}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: reduceMotion ? 'none' : 'fade',
        }}
      >
        <Stack.Screen name="index" options={{ title: 'HealthyCropping' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
        <Stack.Screen name="onboarding" options={{ title: 'Onboarding' }} />
        <Stack.Screen name="scan" options={{ title: 'Scan' }} />
        <Stack.Screen name="history" options={{ title: 'History' }} />
        <Stack.Screen name="scan-detail" options={{ title: 'Scan Detail' }} />
        <Stack.Screen name="farms" options={{ title: 'Farms' }} />
        <Stack.Screen name="plot-detail" options={{ title: 'Plot Detail' }} />
        <Stack.Screen name="plot-map" options={{ title: 'Plot Map' }} />
        <Stack.Screen name="sign-in" options={{ title: 'Sign In' }} />
        <Stack.Screen name="sign-up" options={{ title: 'Sign Up' }} />
        <Stack.Screen name="account" options={{ title: 'Account' }} />
      </Stack>
      {splashVisible ? (
        <KineticSplash ready={fontsReady && preferencesHydrated} onFinish={handleSplashFinish} />
      ) : null}
    </View>
  );
}

export default function RootLayout(): React.JSX.Element | null {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Never block startup if font loading fails; fall back to system fonts.
  const fontsReady = fontsLoaded || fontError !== null;

  useEffect(() => {
    if (fontsReady) {
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsReady]);

  if (!fontsReady) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <NavigationStack fontsReady={fontsReady} />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/i18n';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { KineticSplash } from '@/components/brand';
import { FEATURES } from '@/constants/features';
import {
  diag,
  installGlobalErrorHandlers,
  startAppStateMonitor,
  startConnectivityMonitor,
  startPerformanceMonitor,
  useNavigationDiagnostics,
} from '@/diagnostics';
import { retryPendingPhotoCleanup } from '@/services/accountDeletion';
import { clearTemporaryPhotos, purgeDeletedRecords } from '@/services/localCleanup';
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
  const [temporaryPhotosCleared, setTemporaryPhotosCleared] = useState(false);
  const firstRenderLoggedRef = useRef(false);

  useNavigationDiagnostics();

  useEffect(() => {
    if (!firstRenderLoggedRef.current) {
      firstRenderLoggedRef.current = true;
      diag.event('startup_first_render', {
        duration_ms: Math.max(0, Date.now() - diag.getAppStartMs()),
      });
    }
  }, []);

  const handleSplashFinish = useCallback(() => {
    setSplashVisible(false);
    diag.event('startup_splash_done', {
      duration_ms: Math.max(0, Date.now() - diag.getAppStartMs()),
    });
  }, []);

  // Restore language, theme and onboarding state saved on this device (#154).
  useEffect(() => {
    const startMs = Date.now();
    void usePreferencesStore
      .getState()
      .hydrate()
      .then(() => {
        const nowMs = Date.now();
        diag.event('startup_preferences_restored', {
          duration_ms: Math.max(0, nowMs - startMs),
          since_start_ms: Math.max(0, nowMs - diag.getAppStartMs()),
        });
      });
  }, []);
  // Restore the persisted Firebase session; signed-out users keep full offline access.
  useEffect(() => {
    if (!FEATURES.accounts) return;
    return useAuthStore.getState().start();
  }, []);
  // Push pending local changes on sign-in, reconnect and foreground.
  useEffect(() => {
    if (!FEATURES.accounts) return;
    return startSyncTriggers();
  }, []);
  // Remove camera and gallery copies left by earlier sessions (#235). The splash covers the app
  // until this ends, so it can never delete a photo taken in this session (#241).
  useEffect(() => {
    void clearTemporaryPhotos().finally(() => setTemporaryPhotosCleared(true));
  }, []);
  // Finish deleting photos of an erased account (#222), then purge offline tombstones (#235).
  useEffect(() => {
    void retryPendingPhotoCleanup().then(() => purgeDeletedRecords());
  }, []);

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
        <Stack.Protected guard={FEATURES.accounts}>
          <Stack.Screen name="sign-in" options={{ title: 'Sign In' }} />
          <Stack.Screen name="sign-up" options={{ title: 'Sign Up' }} />
          <Stack.Screen name="account" options={{ title: 'Account' }} />
          <Stack.Screen name="delete-account" options={{ title: 'Delete Account' }} />
        </Stack.Protected>
        <Stack.Screen name="licenses" options={{ title: 'Licenses' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy Policy' }} />
        <Stack.Screen name="terms" options={{ title: 'Terms of Use' }} />
      </Stack>
      {splashVisible ? (
        <KineticSplash
          ready={fontsReady && preferencesHydrated && temporaryPhotosCleared}
          onFinish={handleSplashFinish}
        />
      ) : null}
    </View>
  );
}

export default function RootLayout(): React.JSX.Element | null {
  const [fontsLoaded, fontError] = useFonts(fontAssets);
  // Never block startup if font loading fails; fall back to system fonts.
  const fontsReady = fontsLoaded || fontError !== null;
  const fontsLoggedRef = useRef(false);

  useEffect(() => {
    const uninstallHandlers = installGlobalErrorHandlers(diag);
    const stopAppState = startAppStateMonitor(diag);
    const stopConnectivity = startConnectivityMonitor(diag);
    const stopPerformance = startPerformanceMonitor(diag);
    void diag.init();

    return () => {
      stopPerformance();
      stopConnectivity();
      stopAppState();
      uninstallHandlers();
      diag.stop();
    };
  }, []);

  useEffect(() => {
    if (fontsReady) {
      if (!fontsLoggedRef.current) {
        fontsLoggedRef.current = true;
        diag.event('startup_fonts_ready', {
          duration_ms: Math.max(0, Date.now() - diag.getAppStartMs()),
          had_error: fontError !== null,
        });
      }
      void SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsReady, fontError]);

  if (!fontsReady) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ErrorBoundary>
          <NavigationStack fontsReady={fontsReady} />
        </ErrorBoundary>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

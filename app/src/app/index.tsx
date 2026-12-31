import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { HomeScreen, MAIN_TAB_ROUTES, OnboardingScreen } from '@/screens';
import { usePreferencesStore } from '@/stores/preferences';

export default function IndexScreen(): React.JSX.Element {
  const router = useRouter();
  const hasCompletedOnboarding = usePreferencesStore((state) => state.hasCompletedOnboarding);
  const hydrated = usePreferencesStore((state) => state.hydrated);
  // Home stays mounted under the scan flow; read the recent scans again on return (#178).
  // The first focus is the mount, where Home already reads them.
  const [visit, setVisit] = useState(0);
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      setVisit((count) => count + 1);
    }, []),
  );

  // Wait for saved preferences so a returning farmer never sees onboarding flash (#154).
  if (!hydrated) {
    return <View style={{ flex: 1 }} />;
  }

  if (!hasCompletedOnboarding) {
    return (
      <OnboardingScreen
        onOpenTerms={() => router.push('/terms')}
        onOpenPrivacy={() => router.push('/privacy')}
      />
    );
  }

  return (
    <HomeScreen
      refreshKey={visit}
      onOpenSettings={() => router.replace('/settings')}
      onScan={(crop) => router.push({ pathname: '/scan', params: { crop } })}
      onOpenHistory={() => router.replace('/history')}
      onOpenFarms={() => router.replace('/farms')}
      onOpenScanDetail={(id) => router.push({ pathname: '/scan-detail', params: { id } })}
      onOpenPlot={(id) => router.push({ pathname: '/plot-detail', params: { id } })}
      onSelectTab={(tab) => {
        if (tab !== 'home') {
          router.replace(MAIN_TAB_ROUTES[tab]);
        }
      }}
    />
  );
}

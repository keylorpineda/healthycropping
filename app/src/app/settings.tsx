import React from 'react';
import { useRouter } from 'expo-router';

import { MAIN_TAB_ROUTES, SettingsScreen } from '@/screens';

export default function SettingsRoute(): React.JSX.Element {
  const router = useRouter();

  return (
    <SettingsScreen
      onReplayOnboarding={() => router.push('/onboarding')}
      onSignIn={() => router.push('/sign-in')}
      onManageAccount={() => router.push('/account')}
      onOpenPrivacy={() => router.push('/privacy')}
      onOpenTerms={() => router.push('/terms')}
      onOpenLicenses={() => router.push('/licenses')}
      onSelectTab={(tab) => {
        if (tab !== 'settings') {
          router.replace(MAIN_TAB_ROUTES[tab]);
        }
      }}
    />
  );
}

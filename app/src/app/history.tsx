import React from 'react';
import { useRouter } from 'expo-router';

import { HistoryScreen, MAIN_TAB_ROUTES } from '@/screens';

export default function HistoryRoute(): React.JSX.Element {
  const router = useRouter();

  return (
    <HistoryScreen
      onOpenScanDetail={(id) => router.push({ pathname: '/scan-detail', params: { id } })}
      onScanNew={(crop) => router.push({ pathname: '/scan', params: { crop } })}
      onSelectTab={(tab) => {
        if (tab !== 'history') {
          router.replace(MAIN_TAB_ROUTES[tab]);
        }
      }}
    />
  );
}

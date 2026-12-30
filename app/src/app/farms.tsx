import React from 'react';
import { useRouter } from 'expo-router';

import { FarmsScreen, MAIN_TAB_ROUTES } from '@/screens';

export default function FarmsRoute(): React.JSX.Element {
  const router = useRouter();

  return (
    <FarmsScreen
      onOpenPlot={(id) => router.push({ pathname: '/plot-detail', params: { id } })}
      onSelectTab={(tab) => {
        if (tab !== 'farms') {
          router.replace(MAIN_TAB_ROUTES[tab]);
        }
      }}
    />
  );
}

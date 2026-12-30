import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { BottomTabBar, type BottomTabBarItem, Icon } from '@/components/ui';

export type MainTabKey = 'home' | 'farms' | 'history' | 'settings';

export type MainTabRoute = '/' | '/farms' | '/history' | '/settings';

export const MAIN_TAB_ROUTES: Record<MainTabKey, MainTabRoute> = {
  home: '/',
  farms: '/farms',
  history: '/history',
  settings: '/settings',
};

export interface MainTabBarProps {
  activeTab: MainTabKey;
  onSelectTab?: ((tab: MainTabKey) => void) | undefined;
  testID?: string | undefined;
}

/**
 * Shared 4-tab bottom navigation bar wired to the 4 root destinations
 * (Home, Farms, History, Settings) using v7 BottomTabBar primitive.
 */
export function MainTabBar({
  activeTab,
  onSelectTab,
  testID = 'bottom-tab-bar',
}: MainTabBarProps): React.JSX.Element {
  const { t } = useTranslation();

  const items = useMemo<readonly BottomTabBarItem[]>(
    () => [
      {
        key: 'home',
        label: t('nav.home'),
        icon: ({ color, size, active }) => (
          <Icon name={active ? 'home' : 'home-outline'} size={size} color={color} />
        ),
      },
      {
        key: 'farms',
        label: t('nav.farms'),
        icon: ({ color, size, active }) => (
          <Icon name={active ? 'map' : 'map-outline'} size={size} color={color} />
        ),
      },
      {
        key: 'history',
        label: t('nav.history'),
        icon: ({ color, size, active }) => (
          <Icon name={active ? 'clock' : 'clock-outline'} size={size} color={color} />
        ),
      },
      {
        key: 'settings',
        label: t('nav.settings'),
        icon: ({ color, size, active }) => (
          <Icon name={active ? 'cog' : 'cog-outline'} size={size} color={color} />
        ),
      },
    ],
    [t],
  );

  return (
    <BottomTabBar
      items={items}
      activeKey={activeTab}
      onSelect={(key) => {
        onSelectTab?.(key as MainTabKey);
      }}
      testID={testID}
    />
  );
}

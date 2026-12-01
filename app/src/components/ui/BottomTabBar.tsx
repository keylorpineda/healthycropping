import React, { useContext } from 'react';
import { Pressable, type StyleProp, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { fontScaleLimits, fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';

import { Icon, type IconName } from './Icon';

export type BottomTabBarIconRenderer = (props: {
  color: string;
  size: number;
  active: boolean;
}) => React.ReactNode;

export interface BottomTabBarItem {
  key: string;
  label: string;
  icon: IconName | BottomTabBarIconRenderer;
  accessibilityLabel?: string | undefined;
  testID?: string | undefined;
}

export interface BottomTabBarProps {
  items: readonly BottomTabBarItem[];
  activeKey: string;
  onSelect: (key: string) => void;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

/**
 * v7 4-tab bottom navigation bar primitive (Spec Section 3):
 * 64 dp bar height (+ safe-area bottom inset), surface background, 1 px top hairline,
 * 20 dp icons + 11 px labels, primary w700 active / textTertiary w500 inactive.
 */
export function BottomTabBar({
  items,
  activeKey,
  onSelect,
  testID = 'bottom-tab-bar',
  style,
}: BottomTabBarProps): React.JSX.Element {
  const theme = useTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const bottomInset = insets?.bottom ?? 0;

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          minHeight: layoutSpacing.bottomBarHeight + bottomInset,
          backgroundColor: theme.colors.surface,
          borderTopWidth: layoutSpacing.hairlineWidth,
          borderTopColor: theme.colors.hairline,
          paddingTop: layoutSpacing.bottomBarTop,
          paddingHorizontal: layoutSpacing.bottomBarHorizontal,
          paddingBottom: layoutSpacing.bottomBarBottom + bottomInset,
        },
        style,
      ]}
    >
      {items.map((item) => {
        const active = item.key === activeKey;
        const color = active ? theme.colors.primary : theme.colors.textTertiary;
        const labelStyle = active
          ? [theme.typography.tabLabel, withFontFamily('body', fontWeights.bold), { color }]
          : [theme.typography.tabLabel, { color }];

        const handlePress = () => {
          void Haptics.selectionAsync();
          onSelect(item.key);
        };

        return (
          <Pressable
            key={item.key}
            testID={item.testID ?? `${testID}-item-${item.key}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={item.accessibilityLabel ?? item.label}
            onPress={handlePress}
            style={[
              styles.item,
              {
                minHeight: theme.spacing.massive,
                minWidth: theme.spacing.massive,
                gap: layoutSpacing.tabItemGap,
              },
            ]}
          >
            {typeof item.icon === 'function' ? (
              item.icon({ color, size: layoutSpacing.tabIconSize, active })
            ) : (
              <Icon name={item.icon} size={layoutSpacing.tabIconSize} color={color} />
            )}
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={labelStyle}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

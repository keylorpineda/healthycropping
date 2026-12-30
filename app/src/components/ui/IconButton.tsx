import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { palette, useTheme } from '@/theme';

import { Icon, type IconName } from './Icon';

export type IconButtonVariant = 'plain' | 'tonal' | 'onPrimary';

export interface IconButtonProps {
  icon: IconName;
  /** Required: icon-only controls must be named for screen readers. */
  accessibilityLabel: string;
  onPress?: (() => void) | undefined;
  variant?: IconButtonVariant | undefined;
  /** Glyph size; the touch target is always at least 48 x 48 dp. */
  size?: number | undefined;
  color?: string | undefined;
  disabled?: boolean | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'plain',
  size = 24,
  color,
  disabled = false,
  testID,
  style,
}: IconButtonProps): React.JSX.Element {
  const theme = useTheme();

  const background =
    variant === 'tonal'
      ? theme.colors.surfaceSubtle
      : variant === 'onPrimary'
        ? theme.colors.overlay.onPrimarySurface
        : palette.transparent;
  const glyph =
    color ?? (variant === 'onPrimary' ? theme.colors.onPrimary : theme.colors.textPrimary);
  const ripple =
    variant === 'onPrimary' ? theme.colors.overlay.onPrimaryRipple : theme.colors.border;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      hitSlop={4}
      android_ripple={{ color: ripple, borderless: false, radius: 24 }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.72 : 1 },
        style,
      ]}
      testID={testID}
    >
      <Icon name={icon} size={size} color={glyph} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});

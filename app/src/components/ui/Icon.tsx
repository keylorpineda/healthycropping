import React from 'react';
import type { StyleProp, TextStyle } from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';

import { useTheme } from '@/theme';

export type IconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface IconProps {
  name: IconName;
  size?: number | undefined;
  /** Defaults to the primary text color of the active theme. */
  color?: string | undefined;
  style?: StyleProp<TextStyle> | undefined;
  testID?: string | undefined;
}

/**
 * Vector icon primitive. Icons are decorative: the pressable that wraps them owns the
 * accessible label, so the glyph itself is hidden from screen readers.
 */
export function Icon({ name, size = 24, color, style, testID }: IconProps): React.JSX.Element {
  const theme = useTheme();
  return (
    <MaterialCommunityIcons
      name={name}
      size={size}
      color={color ?? theme.colors.textPrimary}
      style={style}
      testID={testID}
      accessible={false}
      importantForAccessibility="no"
      allowFontScaling={false}
    />
  );
}

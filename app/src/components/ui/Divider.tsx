import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { layoutSpacing, useTheme } from '@/theme';

export type DividerOrientation = 'horizontal' | 'vertical';

export interface DividerProps {
  orientation?: DividerOrientation | undefined;
  /** Optional horizontal margin (for horizontal dividers) or vertical margin (for vertical). */
  inset?: number | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

/** 1 px hairline separator using the theme hairline color token. */
export function Divider({
  orientation = 'horizontal',
  inset = 0,
  testID,
  style,
}: DividerProps): React.JSX.Element {
  const theme = useTheme();

  const layoutStyle: ViewStyle =
    orientation === 'vertical'
      ? {
          width: layoutSpacing.hairlineWidth,
          alignSelf: 'stretch',
          marginVertical: inset,
        }
      : {
          height: layoutSpacing.hairlineWidth,
          width: '100%',
          marginHorizontal: inset,
        };

  return (
    <View
      testID={testID}
      accessible={false}
      importantForAccessibility="no"
      style={[layoutStyle, { backgroundColor: theme.colors.hairline }, style]}
    />
  );
}

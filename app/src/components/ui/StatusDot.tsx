import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { layoutSpacing, useTheme } from '@/theme';

export type StatusDotTone = 'act' | 'actNow' | 'watch' | 'healthy';
export type StatusDotSize = 'sm' | 'md' | 6 | 8;

export interface StatusDotProps {
  tone: StatusDotTone;
  /** Diameter in dp: 'sm'/6 for list metadata, 'md'/8 for banners and eyebrows. */
  size?: StatusDotSize | undefined;
  accessibilityLabel?: string | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

/** Semantic status indicator dot (6 or 8 dp circle) using v7 status tokens. */
export function StatusDot({
  tone,
  size = 'sm',
  accessibilityLabel,
  testID,
  style,
}: StatusDotProps): React.JSX.Element {
  const theme = useTheme();

  const diameter =
    size === 'md' || size === 8 ? layoutSpacing.statusDotMd : layoutSpacing.statusDotSm;

  let backgroundColor: string;
  switch (tone) {
    case 'act':
    case 'actNow':
      backgroundColor = theme.colors.status.act.main;
      break;
    case 'watch':
      backgroundColor = theme.colors.status.watch.main;
      break;
    case 'healthy':
      backgroundColor = theme.colors.status.healthy.main;
      break;
  }

  const hasLabel = typeof accessibilityLabel === 'string' && accessibilityLabel.length > 0;

  return (
    <View
      testID={testID}
      accessible={hasLabel}
      accessibilityLabel={hasLabel ? accessibilityLabel : undefined}
      importantForAccessibility={hasLabel ? 'yes' : 'no'}
      style={[
        {
          width: diameter,
          height: diameter,
          borderRadius: theme.radii.pill,
          backgroundColor,
        },
        style,
      ]}
    />
  );
}

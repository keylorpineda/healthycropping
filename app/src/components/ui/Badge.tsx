import React from 'react';
import {
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';

import { fontWeights, useTheme, withFontFamily } from '@/theme';

import { StatusDot, type StatusDotTone } from './StatusDot';

export type BadgeVariant =
  | 'healthy'
  | 'watch'
  | 'act'
  | 'actNow'
  | 'lowConfidence'
  | 'coffee'
  | 'cacao'
  | 'banana'
  | 'neutral';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: React.ReactNode;
  /** Renders a semantic 6 dp status dot for healthy/watch/act variants. */
  dot?: boolean;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

function isStatusDotVariant(variant: BadgeVariant): variant is StatusDotTone {
  return variant === 'healthy' || variant === 'watch' || variant === 'act' || variant === 'actNow';
}

export function Badge({
  label,
  variant = 'neutral',
  size = 'md',
  icon,
  dot = false,
  testID,
  style,
  textStyle,
}: BadgeProps): React.JSX.Element {
  const theme = useTheme();

  // Borderless tonal variant color mapping from theme tokens
  let backgroundColor: string = theme.colors.tonal;
  let textColor: string = theme.colors.textSecondary;

  switch (variant) {
    case 'healthy':
      backgroundColor = theme.colors.status.healthy.background;
      textColor = theme.colors.status.healthy.text;
      break;
    case 'watch':
      backgroundColor = theme.colors.status.watch.background;
      textColor = theme.colors.status.watch.text;
      break;
    case 'act':
    case 'actNow':
      backgroundColor = theme.colors.status.act.background;
      textColor = theme.colors.status.act.text;
      break;
    case 'lowConfidence':
      backgroundColor = theme.colors.tonal;
      textColor = theme.colors.status.lowConfidence.text;
      break;
    case 'coffee':
      backgroundColor = theme.colors.crops.coffee.accentSubtle;
      textColor = theme.colors.crops.coffee.badgeText;
      break;
    case 'cacao':
      backgroundColor = theme.colors.crops.cacao.accentSubtle;
      textColor = theme.colors.crops.cacao.badgeText;
      break;
    case 'banana':
      backgroundColor = theme.colors.crops.banana.accentSubtle;
      textColor = theme.colors.crops.banana.badgeText;
      break;
    case 'neutral':
      backgroundColor = theme.colors.tonal;
      textColor = theme.colors.textSecondary;
      break;
  }

  const isSmall = size === 'sm';
  const paddingHorizontal = isSmall ? theme.spacing.sm : theme.spacing.md;
  const paddingVertical = isSmall ? theme.spacing.xxs : theme.spacing.xs;
  const fontStyle = isSmall ? theme.typography.caption : theme.typography.subhead;

  return (
    <View
      testID={testID}
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[
        styles.base,
        {
          backgroundColor,
          borderRadius: theme.radii.pill,
          paddingHorizontal,
          paddingVertical,
        },
        style,
      ]}
    >
      <View style={[styles.contentRow, { gap: theme.spacing.xs }]}>
        {icon ?? null}
        {!icon && dot && isStatusDotVariant(variant) ? (
          <StatusDot tone={variant} size="sm" testID={testID ? `${testID}-dot` : undefined} />
        ) : null}
        <Text
          style={[
            fontStyle,
            withFontFamily('body', fontWeights.semiBold),
            { color: textColor },
            textStyle,
          ]}
        >
          {label}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

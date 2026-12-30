import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';

import { fontScaleLimits, useTheme } from '@/theme';

import { IconButton } from './IconButton';

export interface AppBarProps {
  title: string;
  /** Optional second line (plot name, date...). Truncated to one line. */
  subtitle?: string | undefined;
  /** Shows a back arrow when set. */
  onBack?: (() => void) | undefined;
  backTestID?: string | undefined;
  /** Up to two trailing actions (IconButton elements). */
  actions?: React.ReactNode | undefined;
  titleTestID?: string | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

/**
 * Screen header used by every pushed screen: 64 dp tall, back arrow on the left, a
 * single-line title that shrinks before it wraps, and actions on the right. Long titles
 * truncate instead of pushing the controls off screen at large font sizes.
 */
export function AppBar({
  title,
  subtitle,
  onBack,
  backTestID,
  actions,
  titleTestID,
  testID,
  style,
}: AppBarProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View
      style={[styles.bar, { paddingLeft: onBack ? theme.spacing.xs : theme.spacing.xl }, style]}
      testID={testID}
    >
      {onBack ? (
        <IconButton
          icon="arrow-left"
          accessibilityLabel={t('common.back')}
          onPress={onBack}
          testID={backTestID}
        />
      ) : null}

      <View style={[styles.titleCol, { marginLeft: onBack ? theme.spacing.xs : 0 }]}>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={fontScaleLimits.heading}
          style={[theme.typography.title3, { color: theme.colors.textPrimary }]}
          testID={titleTestID}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[theme.typography.subhead, { color: theme.colors.textSecondary }]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  titleCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingRight: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

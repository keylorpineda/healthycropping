import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Icon, StatusDot } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import { useWeatherAlerts, type UseWeatherAlertsOptions } from '@/services/weatherRisk';
import { fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';

import { WeatherAttributionLink } from './WeatherAttributionLink';

export interface WeatherAlertBannerProps extends UseWeatherAlertsOptions {
  onOpenPlot?: ((plotId: string) => void) | undefined;
  testID?: string;
}

/**
 * Home banner for the highest moderate or high weather risk across located plots.
 * Styled as a clean borderless tonal row: 8 dp semantic dot, two-line hierarchy
 * (13.5 bold title + 12 text2 subtitle), and trailing text3 chevron.
 */
export function WeatherAlertBanner({
  onOpenPlot,
  testID = 'weather-alert-banner',
  ...options
}: WeatherAlertBannerProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const theme = useTheme();
  const query = useWeatherAlerts(options);

  if (!FEATURES.weather) {
    return null;
  }

  const alerts = query.data ?? [];
  const top = alerts[0];
  if (!top) {
    return null;
  }

  const dotTone = top.level === 'high' ? 'act' : 'watch';
  const message = t('weather.banner', {
    level: t(`weather.bannerLevels.${top.level}`),
    disease: t(`diseases.${top.disease.crop}.${top.disease.disease_class}`),
    plot: top.plot.name,
  });
  const subtitle =
    alerts.length > 1
      ? `${t('weather.bannerMore', { count: alerts.length - 1 })} ${t('weather.bannerNote')}`
      : t('weather.bannerNote');

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: theme.colors.tonal,
          borderRadius: theme.radii.tonalBox,
          paddingVertical: layoutSpacing.tonalBoxVertical,
          paddingHorizontal: layoutSpacing.tonalBoxHorizontal,
          marginBottom: theme.spacing.lg,
        },
      ]}
      testID={testID}
    >
      <Pressable
        onPress={onOpenPlot ? () => onOpenPlot(top.plot.id) : undefined}
        disabled={!onOpenPlot}
        accessibilityRole={onOpenPlot ? 'button' : 'text'}
        accessibilityLabel={message}
        accessibilityHint={onOpenPlot ? t('weather.bannerHint') : undefined}
        style={[
          styles.row,
          {
            minHeight: theme.spacing.massive,
            gap: layoutSpacing.bannerGap,
          },
        ]}
        testID={`${testID}-open`}
      >
        <StatusDot tone={dotTone} size="md" testID={`${testID}-dot`} />
        <View style={styles.textCol}>
          <Text
            style={[theme.typography.alertTitle, { color: theme.colors.textPrimary }]}
            testID={`${testID}-title`}
          >
            {message}
          </Text>
          <Text
            style={[
              theme.typography.eyebrow,
              withFontFamily('body', fontWeights.regular),
              { color: theme.colors.textSecondary, marginTop: theme.spacing.xxs },
            ]}
            testID={`${testID}-subtitle`}
          >
            {subtitle}
          </Text>
        </View>
        <Icon
          name="chevron-right"
          size={layoutSpacing.tabIconSize}
          color={theme.colors.textTertiary}
          testID={`${testID}-chevron`}
        />
      </Pressable>
      <WeatherAttributionLink
        attribution={top.result.risk.attribution}
        testID={`${testID}-attribution`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textCol: {
    flex: 1,
    minWidth: 0,
  },
});

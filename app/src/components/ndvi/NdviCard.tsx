import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Badge, Button, Card, Skeleton, type BadgeVariant } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import { type Plot } from '@/db';
import {
  plotGeometryKey,
  usePlotNdvi,
  type NdviMonth,
  type UsePlotNdviOptions,
} from '@/services/ndvi';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

import { barFraction, summarizeVigor, vigorLevel, type VigorLevel, type VigorTrend } from './vigor';

const LEVEL_BADGE: Record<VigorLevel, BadgeVariant> = {
  low: 'actNow',
  moderate: 'watch',
  high: 'healthy',
};

const TREND_BADGE: Record<VigorTrend, BadgeVariant> = {
  below: 'actNow',
  normal: 'neutral',
  above: 'healthy',
};

const CHART_HEIGHT = 120;

export interface NdviCardProps extends UsePlotNdviOptions {
  plot: Plot;
  testID?: string;
}

function monthLabel(month: string, locale: string, style: 'short' | 'long'): string {
  const [year, number] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 1970, (number ?? 1) - 1, 15));
  return date.toLocaleDateString(locale, {
    month: style,
    ...(style === 'long' ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  });
}

/** 12-month Sentinel-2 NDVI bars with a canopy vigor badge for Plot Detail (#82). */
export function NdviCard({
  plot,
  testID = 'ndvi-card',
  ...options
}: NdviCardProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const ndviEnabled = FEATURES.ndvi;
  const located = plotGeometryKey(plot) !== null;
  const { query, refresh } = usePlotNdvi(ndviEnabled && located ? plot : null, options);

  if (!ndviEnabled) {
    return null;
  }
  const locale = i18n.language === 'en' ? 'en-US' : 'es-CR';

  const muted = [theme.typography.cardBody, { color: theme.colors.textSecondary }];
  const caption = [theme.typography.caption, { color: theme.colors.textSecondary, lineHeight: 16 }];
  const nestedControlBg = theme.isDark ? theme.colors.background : theme.colors.surface;

  const describeMonth = (month: NdviMonth): string => {
    const name = monthLabel(month.month, locale, 'long');
    if (month.status === 'ok' && month.ndvi !== null) {
      return t('ndvi.monthValue', { month: name, value: month.ndvi.toFixed(2) });
    }
    return t(`ndvi.monthStatus.${month.status === 'no_data' ? 'noData' : 'cloudy'}`, {
      month: name,
    });
  };

  let body: React.ReactNode;
  if (!located) {
    body = (
      <Text
        maxFontSizeMultiplier={fontScaleLimits.body}
        style={muted}
        testID={`${testID}-no-location`}
      >
        {t('ndvi.errors.noLocation')}
      </Text>
    );
  } else if (query.isPending) {
    body = (
      <View testID={`${testID}-loading`} accessibilityLabel={t('ndvi.loading')}>
        <Skeleton height={CHART_HEIGHT} />
      </View>
    );
  } else if (query.isError) {
    const reason = query.error.reason;
    const canRetry = reason === 'offline' || reason === 'unavailable' || reason === 'rateLimited';
    body = (
      <View testID={`${testID}-error-${reason}`}>
        <Text maxFontSizeMultiplier={fontScaleLimits.body} style={muted}>
          {t(`ndvi.errors.${reason}`)}
        </Text>
        {canRetry && (
          <View style={styles.action}>
            <Button
              title={t('common.retry')}
              onPress={refresh}
              variant="tonal"
              size="sm"
              style={{ backgroundColor: nestedControlBg }}
              testID={`${testID}-retry-btn`}
            />
          </View>
        )}
      </View>
    );
  } else {
    const { ndvi, source, fetchedAt } = query.data;
    const summary = summarizeVigor(ndvi.months);
    const chartLabel = t('ndvi.chartLabel', {
      months: ndvi.months.map(describeMonth).join('. '),
    });
    body = (
      <View testID={`${testID}-content`}>
        {summary ? (
          <View style={styles.summary} testID={`${testID}-summary`}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.ndviValue, { color: theme.colors.primary }]}
            >
              {summary.latest.ndvi.toFixed(2)}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.xxs },
              ]}
            >
              {t('ndvi.latest', {
                month: monthLabel(summary.latest.month, locale, 'long'),
                value: summary.latest.ndvi.toFixed(2),
              })}
            </Text>
            <View style={styles.badges}>
              <Badge
                label={t(`ndvi.levels.${summary.level}`)}
                variant={LEVEL_BADGE[summary.level]}
                size="sm"
                dot
                testID={`${testID}-level`}
              />
              {summary.trend && (
                <Badge
                  label={t(`ndvi.trends.${summary.trend}`)}
                  variant={TREND_BADGE[summary.trend]}
                  size="sm"
                  style={
                    summary.trend === 'normal' ? { backgroundColor: nestedControlBg } : undefined
                  }
                  testID={`${testID}-trend`}
                />
              )}
            </View>
          </View>
        ) : (
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={muted}
            testID={`${testID}-no-clear-month`}
          >
            {t('ndvi.noClearMonth')}
          </Text>
        )}

        {/* Static bars (no animation), so reduced-motion settings need no special case. */}
        <View
          style={[
            styles.chart,
            {
              borderBottomWidth: layoutSpacing.hairlineWidth,
              borderBottomColor: theme.colors.hairline,
            },
          ]}
          accessible
          accessibilityRole="image"
          accessibilityLabel={chartLabel}
          testID={`${testID}-chart`}
        >
          {ndvi.months.map((month) => {
            const clear = month.status === 'ok' && month.ndvi !== null;
            const level = clear ? vigorLevel(month.ndvi ?? 0) : null;
            const barColor =
              level === 'low'
                ? theme.colors.status.act.main
                : level === 'moderate'
                  ? theme.colors.status.watch.main
                  : theme.colors.primary;
            return (
              <View key={month.month} style={styles.column} testID={`${testID}-bar-${month.month}`}>
                <View style={styles.barArea}>
                  {clear ? (
                    <View
                      style={[
                        styles.bar,
                        {
                          height: `${barFraction(month.ndvi ?? 0) * 100}%`,
                          backgroundColor: barColor,
                          borderTopLeftRadius: theme.radii.ndviBar,
                          borderTopRightRadius: theme.radii.ndviBar,
                        },
                      ]}
                    />
                  ) : (
                    <View
                      style={[
                        styles.bar,
                        styles.emptyBar,
                        {
                          borderColor: theme.colors.borderStrong,
                          borderTopLeftRadius: theme.radii.ndviBar,
                          borderTopRightRadius: theme.radii.ndviBar,
                        },
                      ]}
                    />
                  )}
                </View>
                <Text
                  style={[caption, styles.monthText]}
                  importantForAccessibility="no"
                  accessible={false}
                >
                  {monthLabel(month.month, locale, 'short').slice(0, 1).toUpperCase()}
                </Text>
              </View>
            );
          })}
        </View>
        <Text maxFontSizeMultiplier={fontScaleLimits.body} style={[caption, styles.note]}>
          {t('ndvi.legend')}
        </Text>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[caption, styles.note]}
          testID={`${testID}-disclaimer`}
        >
          {t('ndvi.disclaimer')}
        </Text>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={caption}
          testID={`${testID}-fetched-at`}
        >
          {t(source === 'cache' ? 'weather.savedAt' : 'weather.updatedAt', {
            date: new Date(fetchedAt).toLocaleString(locale),
          })}
        </Text>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={caption}
          testID={`${testID}-attribution`}
        >
          {ndvi.attribution}
        </Text>
        <View style={styles.action}>
          <Button
            title={t('weather.refresh')}
            onPress={refresh}
            variant="tonal"
            size="sm"
            style={{ backgroundColor: nestedControlBg }}
            testID={`${testID}-refresh-btn`}
          />
        </View>
      </View>
    );
  }

  return (
    <Card variant="tonal" style={styles.card} testID={testID}>
      <Text
        maxFontSizeMultiplier={fontScaleLimits.heading}
        style={[theme.typography.sectionTitle, styles.heading, { color: theme.colors.textPrimary }]}
      >
        {t('ndvi.title')}
      </Text>
      {body}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
  },
  heading: {
    marginBottom: 10,
  },
  action: {
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  summary: {
    marginBottom: 12,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingBottom: 4,
  },
  column: {
    flex: 1,
    alignItems: 'center',
  },
  barArea: {
    height: CHART_HEIGHT,
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  bar: {
    width: '70%',
  },
  emptyBar: {
    height: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  monthText: {
    marginTop: 4,
  },
  note: {
    marginTop: 8,
  },
});

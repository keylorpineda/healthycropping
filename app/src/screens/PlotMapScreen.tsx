import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PlotMap } from '@/components/map';
import { AppBar, Button, Card, EmptyState } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import {
  type BoundaryError,
  type BoundaryPoint,
  boundaryAreaHa,
  boundaryCenter,
  parseBoundaryGeoJson,
  plotsRepository,
  validateBoundary,
} from '@/db';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

export interface PlotMapScreenProps {
  plotId: string;
  /** Called after saving or cancelling. */
  onDone?: () => void;
  testID?: string;
}

/** Draws a plot boundary on OpenStreetMap: every tap adds a vertex (#41). */
export function PlotMapScreen({
  plotId,
  onDone,
  testID = 'plot-map-screen',
}: PlotMapScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  const [plot] = useState(() => plotsRepository.getById(plotId));
  const [points, setPoints] = useState<BoundaryPoint[]>(
    () => parseBoundaryGeoJson(plot?.boundary_geojson) ?? [],
  );
  const [error, setError] = useState<BoundaryError | null>(null);

  const header = (
    <AppBar
      title={plot?.name ?? t('plotMap.title')}
      onBack={onDone}
      backTestID="plot-map-back-btn"
    />
  );

  if (!plot || plot.deleted_at !== null) {
    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
        {header}
        <View style={[styles.emptyWrap, { paddingHorizontal: layoutSpacing.screenHorizontal }]}>
          <Card variant="tonal">
            <EmptyState
              title={t('plotDetail.notFound')}
              description={t('plotDetail.notFoundDescription')}
              testID="plot-map-not-found"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const center =
    plot.latitude !== null && plot.longitude !== null
      ? { latitude: plot.latitude, longitude: plot.longitude }
      : null;

  // Without tiles, an unlocated plan opens at country scale and any drawn area is meaningless (#241).
  if (!FEATURES.onlineMapTiles && !center && plot.boundary_geojson === null) {
    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
        {header}
        <View style={[styles.emptyWrap, { paddingHorizontal: layoutSpacing.screenHorizontal }]}>
          <Card variant="tonal">
            <EmptyState
              title={t('plotMap.needsLocation')}
              description={t('plotMap.needsLocationDescription')}
              testID="plot-map-needs-location"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  const addPoint = (point: BoundaryPoint) => {
    setPoints((current) => [...current, point]);
    setError(null);
  };

  const save = () => {
    const problem = validateBoundary(points);
    if (problem) {
      setError(problem);
      return;
    }
    // A boundary also gives the plot a weather point when it had none (#79).
    const middle = center ? null : boundaryCenter(points);
    plotsRepository.update(plot.id, {
      boundary: points,
      ...(middle ? { latitude: middle.latitude, longitude: middle.longitude } : {}),
    });
    onDone?.();
  };

  const removeBoundary = () => {
    plotsRepository.update(plot.id, { boundary: null });
    onDone?.();
  };

  const area = points.length >= 3 ? boundaryAreaHa(points) : null;
  const hint = error
    ? t(`plotMap.errors.${error}`)
    : area !== null
      ? t('plotMap.area', { area: area.toFixed(2) })
      : t('plotMap.hint');

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {header}
      <PlotMap
        boundary={points}
        center={center}
        onPressPoint={addPoint}
        accessibilityLabel={t('plotMap.mapLabel', { count: points.length })}
        style={[
          styles.map,
          {
            marginHorizontal: layoutSpacing.screenHorizontal,
            borderRadius: theme.radii.tonalBox,
          },
        ]}
      />
      <View
        style={[
          styles.footer,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            borderTopWidth: layoutSpacing.hairlineWidth,
            borderTopColor: theme.colors.hairline,
            backgroundColor: theme.colors.background,
          },
        ]}
      >
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[
            theme.typography.cardBody,
            { color: error ? theme.colors.status.act.main : theme.colors.textSecondary },
          ]}
          accessibilityLiveRegion="polite"
          testID="plot-map-hint"
        >
          {hint}
        </Text>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.control}
          style={[theme.typography.eyebrow, styles.count, { color: theme.colors.textSecondary }]}
          testID="plot-map-count"
        >
          {t('plotMap.points', { count: points.length })}
        </Text>
        <View style={styles.buttons}>
          <Button
            title={t('plotMap.undo')}
            onPress={() => {
              setPoints((current) => current.slice(0, -1));
              setError(null);
            }}
            variant="tonal"
            size="sm"
            disabled={points.length === 0}
            testID="plot-map-undo-btn"
          />
          <View style={styles.gap} />
          <Button
            title={t('plotMap.clear')}
            onPress={() => {
              setPoints([]);
              setError(null);
            }}
            variant="tonal"
            size="sm"
            disabled={points.length === 0}
            testID="plot-map-clear-btn"
          />
          <View style={styles.gap} />
          <Button
            title={t('farms.save')}
            onPress={save}
            variant="primary"
            size="sm"
            testID="plot-map-save-btn"
          />
        </View>
        {plot.boundary_geojson !== null && (
          <View style={styles.buttons}>
            <Button
              title={t('plotMap.remove')}
              onPress={removeBoundary}
              variant="text"
              size="sm"
              testID="plot-map-remove-btn"
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  emptyWrap: {
    marginTop: 20,
  },
  map: {
    flex: 1,
    overflow: 'hidden',
    marginBottom: 12,
  },
  footer: {
    paddingTop: 12,
    paddingBottom: 20,
  },
  count: {
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  buttons: {
    flexDirection: 'row',
    marginTop: 12,
  },
  gap: {
    width: 8,
  },
});

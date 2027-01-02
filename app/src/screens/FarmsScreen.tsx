import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Button, CropGlyph, Card, Chip, EmptyState, Icon, Sheet } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import {
  farmsRepository,
  parseAreaHa,
  parsePlotLocation,
  plotsRepository,
  type Farm,
  type Plot,
  type PlotLocationError,
} from '@/db';
import { fontScaleLimits, fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';
import { type SupportedCrop } from '@/version';

import { MainTabBar, type MainTabKey } from './MainTabBar';

export interface FarmsScreenProps {
  onBack?: () => void;
  /** Opens Plot Detail (location and weather risk). */
  onOpenPlot?: (plotId: string) => void;
  /** Bottom tab bar selection handler. */
  onSelectTab?: (tab: MainTabKey) => void;
  testID?: string;
}

const PLOT_THUMB_SIZE = 44;
const FAB_MIN_HEIGHT = 48;
const LIST_BOTTOM_CLEARANCE = 96;

export function FarmsScreen({
  onBack,
  onOpenPlot,
  onSelectTab,
  testID = 'farms-screen',
}: FarmsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useContext(SafeAreaInsetsContext);
  const bottomInset = insets?.bottom ?? 0;

  const [farms, setFarms] = useState<Farm[]>([]);
  const [plotsByFarm, setPlotsByFarm] = useState<Record<string, Plot[]>>({});

  // Add Farm Sheet
  const [isAddFarmVisible, setIsAddFarmVisible] = useState<boolean>(false);
  const [newFarmName, setNewFarmName] = useState<string>('');
  const [newFarmRegion, setNewFarmRegion] = useState<string>('');
  const [newFarmAltitude, setNewFarmAltitude] = useState<string>('');
  const [farmSaveAttempted, setFarmSaveAttempted] = useState<boolean>(false);

  // Add Plot Sheet
  const [isAddPlotVisible, setIsAddPlotVisible] = useState<boolean>(false);
  const [activeFarmForPlot, setActiveFarmForPlot] = useState<Farm | null>(null);
  const [newPlotName, setNewPlotName] = useState<string>('');
  const [newPlotCrop, setNewPlotCrop] = useState<SupportedCrop>('coffee');
  const [newPlotArea, setNewPlotArea] = useState<string>('');
  const [newPlotLatitude, setNewPlotLatitude] = useState<string>('');
  const [newPlotLongitude, setNewPlotLongitude] = useState<string>('');
  const [plotSaveAttempted, setPlotSaveAttempted] = useState<boolean>(false);
  const [plotLocationError, setPlotLocationError] = useState<PlotLocationError | null>(null);

  const loadFarmsAndPlots = () => {
    const loadedFarms = farmsRepository.getAll();
    setFarms(loadedFarms);

    const plotsMap: Record<string, Plot[]> = {};
    for (const f of loadedFarms) {
      plotsMap[f.id] = plotsRepository.getByFarm(f.id);
    }
    setPlotsByFarm(plotsMap);
  };

  useEffect(() => {
    loadFarmsAndPlots();
  }, []);

  const totalPlots = useMemo(
    () => Object.values(plotsByFarm).reduce((sum, list) => sum + list.length, 0),
    [plotsByFarm],
  );

  const handleCreateFarm = () => {
    if (!newFarmName.trim() || !newFarmRegion.trim()) {
      setFarmSaveAttempted(true);
      return;
    }

    const altitude = newFarmAltitude ? parseInt(newFarmAltitude, 10) : null;
    farmsRepository.create({
      name: newFarmName,
      region: newFarmRegion,
      altitude_m: altitude,
    });

    setNewFarmName('');
    setNewFarmRegion('');
    setNewFarmAltitude('');
    setFarmSaveAttempted(false);
    setIsAddFarmVisible(false);
    loadFarmsAndPlots();
  };

  const handleDeleteFarm = (id: string, name: string) => {
    Alert.alert(t('farms.deleteFarm'), `${t('common.confirm')} ${name}?`, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          farmsRepository.delete(id);
          loadFarmsAndPlots();
        },
      },
    ]);
  };

  const handleOpenAddPlot = (farm: Farm) => {
    setActiveFarmForPlot(farm);
    setPlotSaveAttempted(false);
    setNewPlotName('');
    setNewPlotCrop('coffee');
    setNewPlotArea('');
    setNewPlotLatitude('');
    setNewPlotLongitude('');
    setPlotLocationError(null);
    setIsAddPlotVisible(true);
  };

  const handleCreatePlot = () => {
    if (!activeFarmForPlot) return;
    if (!newPlotName.trim()) {
      setPlotSaveAttempted(true);
      return;
    }

    const location = parsePlotLocation(newPlotLatitude, newPlotLongitude);
    if (!location.ok) {
      setPlotLocationError(location.error);
      return;
    }

    plotsRepository.create({
      farm_id: activeFarmForPlot.id,
      name: newPlotName,
      crop: newPlotCrop,
      area_ha: parseAreaHa(newPlotArea),
      latitude: location.latitude,
      longitude: location.longitude,
    });

    setIsAddPlotVisible(false);
    setActiveFarmForPlot(null);
    loadFarmsAndPlots();
  };

  const handleDeletePlot = (plotId: string, name: string) => {
    Alert.alert(t('farms.deletePlot'), `${t('common.confirm')} ${name}?`, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          plotsRepository.delete(plotId);
          loadFarmsAndPlots();
        },
      },
    ]);
  };

  const nestedControlBg = theme.isDark ? theme.colors.background : theme.colors.surface;
  const fabBottom = layoutSpacing.bottomBarHeight + bottomInset + theme.spacing.lg;

  const inputStyle = [
    theme.typography.body,
    styles.input,
    {
      color: theme.colors.textPrimary,
      backgroundColor: theme.colors.tonal,
      borderColor: theme.colors.hairline,
      borderRadius: theme.radii.button,
    },
  ];

  const renderFarmItem = ({ item }: { item: Farm }) => {
    const plots = plotsByFarm[item.id] || [];

    return (
      <Card variant="tonal" style={styles.farmCard} testID={`farm-card-${item.id}`}>
        <View style={styles.farmHeader}>
          <View style={styles.farmHeaderText}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.farmTitle, { color: theme.colors.textPrimary }]}
              testID={`farm-name-${item.id}`}
            >
              {item.name}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.xxs },
              ]}
            >
              {`${item.region}${item.altitude_m ? ` · ${item.altitude_m} m s.n.m.` : ''}`}
            </Text>
          </View>

          <Pressable
            onPress={() => handleDeleteFarm(item.id, item.name)}
            style={styles.iconButton}
            accessibilityRole="button"
            accessibilityLabel={`${t('common.delete')} ${item.name}`}
            testID={`delete-farm-${item.id}`}
          >
            <Icon name="trash-can-outline" size={20} color={theme.colors.textTertiary} />
          </Pressable>
        </View>

        {/* Plots List */}
        <View style={styles.plotsSection}>
          <View style={styles.plotsSectionHeader}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.chipLabel, { color: theme.colors.textSecondary }]}
            >
              {t('farms.plotsTotal', { count: plots.length })}
            </Text>
            <Button
              title={t('farms.addPlot')}
              onPress={() => handleOpenAddPlot(item)}
              variant="tonal"
              size="sm"
              style={{ backgroundColor: nestedControlBg }}
              testID={`add-plot-btn-${item.id}`}
            />
          </View>

          {plots.map((p) => (
            <View
              key={p.id}
              style={[
                styles.plotRow,
                {
                  borderTopWidth: layoutSpacing.hairlineWidth,
                  borderTopColor: theme.colors.hairline,
                },
              ]}
              testID={`plot-row-${p.id}`}
            >
              <Pressable
                onPress={onOpenPlot ? () => onOpenPlot(p.id) : undefined}
                disabled={!onOpenPlot}
                accessibilityRole={onOpenPlot ? 'button' : undefined}
                accessibilityHint={
                  onOpenPlot
                    ? t(FEATURES.weather ? 'farms.openPlotHintWeather' : 'farms.openPlotHint')
                    : undefined
                }
                android_ripple={onOpenPlot ? { color: theme.colors.hairline } : undefined}
                style={styles.plotInfoRow}
                testID={`open-plot-${p.id}`}
              >
                <View
                  style={[
                    styles.plotThumbWrap,
                    {
                      borderRadius: theme.radii.thumbSm,
                      backgroundColor: nestedControlBg,
                    },
                  ]}
                >
                  <CropGlyph crop={p.crop} size={28} />
                </View>

                <View style={styles.plotTextCol}>
                  <Text
                    numberOfLines={1}
                    maxFontSizeMultiplier={fontScaleLimits.body}
                    style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
                    testID={`plot-name-${p.id}`}
                  >
                    {p.name}
                  </Text>
                  <View style={styles.plotMetaRow}>
                    <Text
                      numberOfLines={1}
                      maxFontSizeMultiplier={fontScaleLimits.control}
                      style={[
                        theme.typography.eyebrow,
                        withFontFamily('body', fontWeights.regular),
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {t(`crops.${p.crop}`)}
                    </Text>
                    {p.area_ha !== null && (
                      <>
                        <Text
                          importantForAccessibility="no"
                          accessible={false}
                          style={[
                            theme.typography.eyebrow,
                            withFontFamily('body', fontWeights.regular),
                            { color: theme.colors.textSecondary },
                          ]}
                        >
                          {' · '}
                        </Text>
                        <Text
                          numberOfLines={1}
                          maxFontSizeMultiplier={fontScaleLimits.control}
                          style={[
                            theme.typography.eyebrow,
                            withFontFamily('body', fontWeights.regular),
                            { color: theme.colors.textSecondary },
                          ]}
                          testID={`plot-area-${p.id}`}
                        >
                          {`${p.area_ha} ha`}
                        </Text>
                      </>
                    )}
                  </View>
                </View>

                {onOpenPlot ? (
                  <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
                ) : null}
              </Pressable>

              <Pressable
                onPress={() => handleDeletePlot(p.id, p.name)}
                style={styles.smallDeleteBtn}
                accessibilityRole="button"
                accessibilityLabel={`${t('common.delete')} ${p.name}`}
                testID={`delete-plot-${p.id}`}
              >
                <Icon name="close" size={18} color={theme.colors.textTertiary} />
              </Pressable>
            </View>
          ))}
        </View>
      </Card>
    );
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {/* Add Farm Sheet */}
      <Sheet
        visible={isAddFarmVisible}
        onClose={() => {
          setFarmSaveAttempted(false);
          setIsAddFarmVisible(false);
        }}
        title={t('farms.addFarm')}
        testID="add-farm-sheet"
      >
        <View style={styles.sheetForm}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.farmName')}
          </Text>
          <TextInput
            value={newFarmName}
            onChangeText={setNewFarmName}
            accessibilityLabel={t('farms.farmName')}
            placeholder={t('farms.placeholders.farmName')}
            placeholderTextColor={theme.colors.textTertiary}
            style={inputStyle}
            testID="new-farm-name-input"
          />

          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabelSpaced,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.region')}
          </Text>
          <TextInput
            value={newFarmRegion}
            onChangeText={setNewFarmRegion}
            accessibilityLabel={t('farms.region')}
            placeholder={t('farms.placeholders.region')}
            placeholderTextColor={theme.colors.textTertiary}
            style={inputStyle}
            testID="new-farm-region-input"
          />

          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabelSpaced,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.altitude')}
          </Text>
          <TextInput
            value={newFarmAltitude}
            onChangeText={(text) => setNewFarmAltitude(text.replace(/\D/g, '').slice(0, 4))}
            accessibilityLabel={t('farms.altitude')}
            placeholder={t('farms.placeholders.altitude')}
            keyboardType="numeric"
            placeholderTextColor={theme.colors.textTertiary}
            style={inputStyle}
            testID="new-farm-altitude-input"
          />

          {farmSaveAttempted && (!newFarmName.trim() || !newFarmRegion.trim()) ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              accessibilityLiveRegion="polite"
              style={[theme.typography.eyebrow, { color: theme.colors.status.act.main }]}
              testID="new-farm-required-error"
            >
              {t('farms.requiredFarm')}
            </Text>
          ) : null}

          <View style={styles.sheetSubmit}>
            <Button
              title={t('farms.save')}
              onPress={handleCreateFarm}
              variant="primary"
              size="footer"
              fullWidth
              testID="submit-new-farm-btn"
            />
          </View>
        </View>
      </Sheet>

      {/* Add Plot Sheet */}
      <Sheet
        visible={isAddPlotVisible}
        onClose={() => setIsAddPlotVisible(false)}
        title={`${t('farms.addPlot')} (${activeFarmForPlot?.name ?? ''})`}
        testID="add-plot-sheet"
      >
        <View style={styles.sheetForm}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.plotName')}
          </Text>
          <TextInput
            value={newPlotName}
            onChangeText={setNewPlotName}
            accessibilityLabel={t('farms.plotName')}
            placeholder={t('farms.placeholders.plotName')}
            placeholderTextColor={theme.colors.textTertiary}
            style={inputStyle}
            testID="new-plot-name-input"
          />

          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabelCrop,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.selectCrop')}
          </Text>
          <View style={styles.cropChipsRow}>
            <Chip
              label={t('crops.coffee')}
              crop="coffee"
              selected={newPlotCrop === 'coffee'}
              onPress={() => setNewPlotCrop('coffee')}
              testID="plot-crop-coffee"
            />
            <Chip
              label={t('crops.cacao')}
              crop="cacao"
              selected={newPlotCrop === 'cacao'}
              onPress={() => setNewPlotCrop('cacao')}
              testID="plot-crop-cacao"
            />
            <Chip
              label={t('crops.banana')}
              crop="banana"
              selected={newPlotCrop === 'banana'}
              onPress={() => setNewPlotCrop('banana')}
              testID="plot-crop-banana"
            />
          </View>

          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.fieldLabel,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('farms.areaHa')}
          </Text>
          <TextInput
            value={newPlotArea}
            onChangeText={setNewPlotArea}
            accessibilityLabel={t('farms.areaHa')}
            placeholder={t('farms.placeholders.area')}
            keyboardType="decimal-pad"
            placeholderTextColor={theme.colors.textTertiary}
            style={inputStyle}
            testID="new-plot-area-input"
          />

          <View style={styles.locationRow}>
            {(
              [
                ['latitude', newPlotLatitude, setNewPlotLatitude, t('farms.placeholders.latitude')],
                [
                  'longitude',
                  newPlotLongitude,
                  setNewPlotLongitude,
                  t('farms.placeholders.longitude'),
                ],
              ] as const
            ).map(([field, value, setValue, placeholder]) => (
              <View key={field} style={styles.locationField}>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[
                    theme.typography.eyebrow,
                    styles.fieldLabelSpaced,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  {t(`farms.${field}`)}
                </Text>
                <TextInput
                  value={value}
                  onChangeText={(text) => {
                    setValue(text);
                    setPlotLocationError(null);
                  }}
                  accessibilityLabel={t(`farms.${field}`)}
                  placeholder={placeholder}
                  keyboardType="numbers-and-punctuation"
                  placeholderTextColor={theme.colors.textTertiary}
                  style={inputStyle}
                  testID={`new-plot-${field}-input`}
                />
              </View>
            ))}
          </View>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.caption,
              styles.locationHint,
              {
                color: plotLocationError
                  ? theme.colors.status.act.main
                  : theme.colors.textSecondary,
              },
            ]}
            accessibilityLiveRegion={plotLocationError ? 'polite' : 'none'}
            testID="new-plot-location-hint"
          >
            {t(
              plotLocationError
                ? `farms.${plotLocationError}`
                : FEATURES.weather
                  ? 'farms.locationHintWeather'
                  : 'farms.locationHint',
            )}
          </Text>

          {plotSaveAttempted && !newPlotName.trim() ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              accessibilityLiveRegion="polite"
              style={[theme.typography.eyebrow, { color: theme.colors.status.act.main }]}
              testID="new-plot-required-error"
            >
              {t('farms.requiredPlot')}
            </Text>
          ) : null}

          <View style={styles.sheetSubmit}>
            <Button
              title={t('farms.save')}
              onPress={handleCreatePlot}
              variant="primary"
              size="footer"
              fullWidth
              testID="submit-new-plot-btn"
            />
          </View>
        </View>
      </Sheet>

      {/* Screen Header */}
      <AppBar
        title={t('farms.title')}
        titleTestID="farms-title"
        onBack={onBack}
        backTestID="farms-back-btn"
        actions={
          farms.length > 0 ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.chipLabel,
                styles.summaryCount,
                { color: theme.colors.textSecondary, marginRight: theme.spacing.sm },
              ]}
              testID="farms-summary-count"
            >
              {`${t('farms.farmsTotal', { count: farms.length })} · ${t('farms.plotsTotal', { count: totalPlots })}`}
            </Text>
          ) : undefined
        }
      />

      {/* Farms List / Empty State */}
      <FlatList
        data={farms}
        keyExtractor={(item) => item.id}
        renderItem={renderFarmItem}
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingBottom: LIST_BOTTOM_CLEARANCE,
          },
        ]}
        testID="farms-list"
        ListEmptyComponent={
          <Card variant="tonal" style={styles.emptyContainer}>
            <EmptyState
              title={t('farms.noFarms')}
              description={t('farms.noFarmsDescription')}
              actionLabel={t('farms.addFarm')}
              onAction={() => setIsAddFarmVisible(true)}
              testID="farms-empty-state"
            />
          </Card>
        }
      />

      {/* Floating New Farm Button positioned bottom-right above the tab bar */}
      <Pressable
        onPress={() => setIsAddFarmVisible(true)}
        accessibilityRole="button"
        accessibilityLabel={t('farms.addFarm')}
        android_ripple={{ color: theme.colors.overlay.onPrimaryRipple }}
        style={[
          styles.fab,
          {
            bottom: fabBottom,
            right: layoutSpacing.screenHorizontal,
            backgroundColor: theme.colors.primary,
            borderRadius: theme.radii.pill,
          },
          theme.elevation.brandAction,
        ]}
        testID="header-add-farm-btn"
      >
        <Icon name="plus" size={18} color={theme.colors.onPrimary} />
        <Text
          maxFontSizeMultiplier={fontScaleLimits.control}
          style={[
            theme.typography.compactAction,
            withFontFamily('body', fontWeights.semiBold),
            { color: theme.colors.onPrimary },
          ]}
        >
          {t('farms.addFarm')}
        </Text>
      </Pressable>

      <MainTabBar activeTab="farms" onSelectTab={onSelectTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingTop: 8,
  },
  summaryCount: {
    fontVariant: ['tabular-nums'],
  },
  farmCard: {
    marginBottom: 15,
  },
  farmHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  farmHeaderText: {
    flex: 1,
    minWidth: 0,
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  plotsSection: {
    marginTop: 2,
  },
  plotsSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 10,
  },
  plotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  plotInfoRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: 12,
  },
  plotThumbWrap: {
    width: PLOT_THUMB_SIZE,
    height: PLOT_THUMB_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexShrink: 0,
  },
  plotTextCol: {
    flex: 1,
    minWidth: 0,
  },
  plotMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  smallDeleteBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: FAB_MIN_HEIGHT,
    minWidth: FAB_MIN_HEIGHT,
    paddingHorizontal: 18,
    gap: 8,
  },
  sheetForm: {
    paddingVertical: 8,
  },
  fieldLabel: {
    marginBottom: 4,
  },
  fieldLabelSpaced: {
    marginTop: 12,
    marginBottom: 4,
  },
  fieldLabelCrop: {
    marginTop: 12,
    marginBottom: 8,
  },
  cropChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  locationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  locationField: {
    flex: 1,
  },
  locationHint: {
    marginTop: 6,
  },
  sheetSubmit: {
    marginTop: 20,
  },
  input: {
    minHeight: 48,
    paddingVertical: 8,
    borderWidth: layoutSpacing.hairlineWidth,
    paddingHorizontal: 12,
  },
  emptyContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
});

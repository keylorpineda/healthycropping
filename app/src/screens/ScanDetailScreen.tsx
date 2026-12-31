import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExplanationCard } from '@/components/explanations';
import {
  Button,
  Card,
  Chip,
  Divider,
  Icon,
  ProgressMeter,
  Sheet,
  StatusDot,
} from '@/components/ui';
import { FEATURES } from '@/constants/features';
import {
  farmsRepository,
  plotsRepository,
  scansRepository,
  type Farm,
  type Plot,
  type Scan,
} from '@/db';
import { diag } from '@/diagnostics';
import { explanationKeyFor } from '@/services/explanations';
import { usePreferencesStore } from '@/stores/preferences';
import { fontScaleLimits, fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';

export interface ScanDetailScreenProps {
  scanId: string;
  onBack?: () => void;
  onDelete?: () => void;
  testID?: string;
}

const HERO_HEIGHT = 160;

function splitDiseaseTitle(fullTitle: string): {
  commonName: string;
  scientificName: string | null;
} {
  const match = /^(.+?)\s*\(([^()]+)\)\s*$/.exec(fullTitle);
  if (!match || !match[1] || !match[2]) {
    return { commonName: fullTitle, scientificName: null };
  }
  return { commonName: match[1].trim(), scientificName: match[2].trim() };
}

function getConfidenceBandKey(confidence: number): string {
  if (confidence >= 0.85) return 'result.confidenceHigh';
  if (confidence >= 0.65) return 'result.confidenceMedium';
  return 'result.confidenceLow';
}

export function ScanDetailScreen({
  scanId,
  onBack,
  onDelete,
  testID = 'scan-detail-screen',
}: ScanDetailScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = usePreferencesStore((state) => state.language);

  const [scan, setScan] = useState<Scan | null>(null);
  const [farm, setFarm] = useState<Farm | null>(null);
  const [plot, setPlot] = useState<Plot | null>(null);
  const [showPossibilities, setShowPossibilities] = useState<boolean>(false);

  // Location Assignment Sheet state
  const [isAssignSheetVisible, setIsAssignSheetVisible] = useState<boolean>(false);
  const [allFarms, setAllFarms] = useState<Farm[]>([]);
  const [availablePlots, setAvailablePlots] = useState<Plot[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);

  const loadScanData = () => {
    const loadedScan = scansRepository.getById(scanId);
    setScan(loadedScan);

    if (loadedScan?.farm_id) {
      setFarm(farmsRepository.getById(loadedScan.farm_id));
    } else {
      setFarm(null);
    }

    if (loadedScan?.plot_id) {
      setPlot(plotsRepository.getById(loadedScan.plot_id));
    } else {
      setPlot(null);
    }
  };

  useEffect(() => {
    const loadedScan = scansRepository.getById(scanId);
    diag.event('scan_detail_open', {
      scan_id: scanId,
      found: loadedScan !== null,
      crop: loadedScan?.crop ?? null,
    });
    loadScanData();
  }, [scanId]);

  const handleOpenAssignSheet = () => {
    const loadedFarms = farmsRepository.getAll();
    setAllFarms(loadedFarms);

    const initialFarmId = scan?.farm_id ?? loadedFarms[0]?.id ?? null;
    setSelectedFarmId(initialFarmId);

    if (initialFarmId) {
      setAvailablePlots(plotsRepository.getByFarm(initialFarmId));
    } else {
      setAvailablePlots([]);
    }

    setSelectedPlotId(scan?.plot_id ?? null);
    setIsAssignSheetVisible(true);
  };

  const handleSelectFarm = (farmId: string) => {
    setSelectedFarmId(farmId);
    const plots = plotsRepository.getByFarm(farmId);
    setAvailablePlots(plots);
    setSelectedPlotId(null);
  };

  const handleSaveLocation = () => {
    if (scan) {
      scansRepository.updateLocation(scan.id, selectedFarmId, selectedPlotId);
      diag.event('scan_detail_action', {
        action: 'assign_location',
        scan_id: scan.id,
        farm_id: selectedFarmId,
        plot_id: selectedPlotId,
      });
      setIsAssignSheetVisible(false);
      loadScanData();
    }
  };

  const handleBack = () => {
    diag.event('scan_detail_action', {
      action: 'back',
      scan_id: scanId,
    });
    onBack?.();
  };

  const handleDelete = () => {
    if (scan) {
      scansRepository.delete(scan.id);
      diag.event('scan_detail_action', {
        action: 'delete',
        scan_id: scan.id,
      });
      onDelete?.();
      onBack?.();
    }
  };

  if (!scan) {
    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
        <View style={[styles.topBar, { paddingHorizontal: layoutSpacing.screenHorizontal }]}>
          {onBack ? (
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              style={styles.backButton}
              testID="scan-detail-back-btn"
            >
              <Icon name="arrow-left" size={22} color={theme.colors.textPrimary} />
            </Pressable>
          ) : null}
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            accessibilityRole="header"
            style={[
              theme.typography.appBarTitle,
              styles.topBarTitle,
              { color: theme.colors.textPrimary },
            ]}
            testID="scan-detail-title"
          >
            {t('scanDetail.title')}
          </Text>
        </View>
        <View style={styles.notFound}>
          <Text style={[theme.typography.body, { color: theme.colors.textSecondary }]}>
            {t('history.noScansTitle')}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  const diseaseKey = `diseases.${scan.crop}.${scan.predicted_class}`;
  const translatedName = t(diseaseKey);
  const fullDisplayTitle = translatedName !== diseaseKey ? translatedName : scan.predicted_class;
  const { commonName, scientificName } = splitDiseaseTitle(fullDisplayTitle);

  const urgencyColor =
    scan.severity === 'healthy'
      ? theme.colors.status.healthy.main
      : scan.severity === 'actNow'
        ? theme.colors.status.act.main
        : theme.colors.status.watch.main;

  const statusLabel =
    scan.severity === 'healthy'
      ? t('result.statusHealthy')
      : scan.severity === 'actNow'
        ? t('result.statusActNow')
        : t('result.statusWatch');

  const adviceText =
    scan.severity === 'healthy'
      ? t('result.adviceHealthy')
      : scan.severity === 'actNow'
        ? t('result.adviceActNow')
        : t('result.adviceWatch');

  const confidenceBandLabel = t(getConfidenceBandKey(scan.confidence));

  let probabilities: Record<string, number> = {};
  // On-device model time, stored by the scan flow; shown for field benchmarks (#75).
  let inferenceTimeMs: number | null = null;
  let modelRunMs: number | null = null;
  if (scan.explanation_json) {
    try {
      const parsed = JSON.parse(scan.explanation_json);
      if (parsed.probabilities) {
        probabilities = parsed.probabilities;
      }
      if (typeof parsed.inferenceTimeMs === 'number' && parsed.inferenceTimeMs > 0) {
        inferenceTimeMs = parsed.inferenceTimeMs;
      }
      if (typeof parsed.modelRunMs === 'number' && parsed.modelRunMs >= 0) {
        modelRunMs = parsed.modelRunMs;
      }
    } catch {
      // Ignored
    }
  }

  const sortedProbabilities = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {/* Assign Farm & Plot Sheet */}
      <Sheet
        visible={isAssignSheetVisible}
        onClose={() => setIsAssignSheetVisible(false)}
        title={t('scanDetail.assignFarm')}
        closeLabel={t('common.close')}
        testID="assign-location-sheet"
      >
        <View style={styles.sheetContent}>
          {allFarms.length === 0 ? (
            <Text
              style={[
                theme.typography.body,
                { color: theme.colors.textSecondary, marginBottom: 16 },
              ]}
            >
              {t('farms.noFarms')}
            </Text>
          ) : (
            <>
              <Text
                style={[
                  theme.typography.alertTitle,
                  { color: theme.colors.textPrimary, marginBottom: 8 },
                ]}
              >
                {t('scanDetail.farm')}
              </Text>
              <View style={styles.chipRow}>
                {allFarms.map((f) => (
                  <View key={f.id} style={styles.chipItem}>
                    <Chip
                      label={f.name}
                      selected={selectedFarmId === f.id}
                      onPress={() => handleSelectFarm(f.id)}
                      testID={`select-farm-${f.id}`}
                    />
                  </View>
                ))}
              </View>

              {availablePlots.length > 0 && (
                <>
                  <Text
                    style={[
                      theme.typography.alertTitle,
                      { color: theme.colors.textPrimary, marginTop: 12, marginBottom: 8 },
                    ]}
                  >
                    {t('scanDetail.plot')}
                  </Text>
                  <View style={styles.chipRow}>
                    {availablePlots.map((p) => (
                      <View key={p.id} style={styles.chipItem}>
                        <Chip
                          label={p.name}
                          crop={p.crop}
                          selected={selectedPlotId === p.id}
                          onPress={() => setSelectedPlotId(p.id)}
                          testID={`select-plot-${p.id}`}
                        />
                      </View>
                    ))}
                  </View>
                </>
              )}
            </>
          )}

          <View style={styles.sheetFooter}>
            <Button
              title={t('common.confirm')}
              onPress={handleSaveLocation}
              variant="primary"
              size="footer"
              fullWidth
              testID="confirm-location-btn"
            />
          </View>
        </View>
      </Sheet>

      {/* Clean Header: Back + Title + Crop Name Right (no offline/local pills) */}
      <View style={[styles.topBar, { paddingHorizontal: layoutSpacing.screenHorizontal }]}>
        <View style={styles.topBarLeft}>
          {onBack ? (
            <Pressable
              onPress={handleBack}
              accessibilityRole="button"
              accessibilityLabel={t('common.back')}
              style={styles.backButton}
              testID="scan-detail-back-btn"
            >
              <Icon name="arrow-left" size={22} color={theme.colors.textPrimary} />
            </Pressable>
          ) : null}
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.heading}
            accessibilityRole="header"
            style={[
              theme.typography.appBarTitle,
              styles.topBarTitle,
              { color: theme.colors.textPrimary },
            ]}
            testID="scan-detail-title"
          >
            {t('scanDetail.title')}
          </Text>
        </View>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.control}
          style={[theme.typography.chipLabel, { color: theme.colors.textSecondary }]}
          testID="scan-detail-crop-label"
        >
          {t(`crops.${scan.crop}`)}
        </Text>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingTop: layoutSpacing.scrollTop,
            paddingBottom: layoutSpacing.scrollBottom,
            gap: layoutSpacing.scrollGap,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Photo: height 160, radius 20 */}
        <View
          style={[
            styles.heroCard,
            {
              borderRadius: theme.radii.hero,
              backgroundColor: theme.colors.tonal,
            },
          ]}
        >
          <ExpoImage
            source={{ uri: scan.local_photo_uri }}
            style={styles.heroImage}
            contentFit="cover"
            cachePolicy="none"
            accessible
            accessibilityRole="image"
            accessibilityLabel={t('result.photoLabel', { disease: fullDisplayTitle })}
            testID="scan-detail-hero-image"
          />
        </View>

        {/* Open Diagnosis Block (v7 Spec 2.5 language) */}
        <View style={styles.diagnosisBlock} testID="scan-detail-diagnosis-card">
          <View style={styles.eyebrowRow}>
            <StatusDot tone={scan.severity} size="md" testID="scan-detail-status-dot" />
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.statusEyebrow, { color: urgencyColor }]}
              testID="scan-detail-status-badge"
            >
              {statusLabel}
            </Text>
          </View>

          <View style={styles.titleBlock}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.diseaseTitle, { color: theme.colors.textPrimary }]}
              testID="scan-detail-disease-name"
            >
              {commonName}
            </Text>
            {scientificName ? (
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[
                  theme.typography.cardBody,
                  withFontFamily('body', 'italic'),
                  { color: theme.colors.textSecondary },
                ]}
                testID="scan-detail-scientific-name"
              >
                {scientificName}
              </Text>
            ) : null}
          </View>

          <ProgressMeter
            value={scan.confidence}
            label={confidenceBandLabel}
            severityVariant={scan.severity}
            size="sm"
            testID="scan-detail-progress-meter"
          />
        </View>

        {/* "Qué hacer hoy" tonal card + collapsible probabilities */}
        <Card variant="tonal">
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.compactAction,
              withFontFamily('body', fontWeights.bold),
              styles.cardHeading,
              { color: theme.colors.textPrimary },
            ]}
          >
            {t('result.whatToDoToday')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
            testID="scan-detail-advice-text"
          >
            {adviceText}
          </Text>

          {sortedProbabilities.length > 0 ? (
            <>
              <Divider style={styles.possibilitiesDivider} />
              <Pressable
                onPress={() => setShowPossibilities((prev) => !prev)}
                accessibilityRole="button"
                accessibilityLabel={t('result.otherPossibilities')}
                accessibilityState={{ expanded: showPossibilities }}
                style={styles.possibilitiesToggle}
                testID="scan-detail-possibilities-toggle"
              >
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.chipLabel, { color: theme.colors.primary }]}
                >
                  {t('result.otherPossibilities')}
                </Text>
                <Icon
                  name={showPossibilities ? 'chevron-down' : 'chevron-right'}
                  size={18}
                  color={theme.colors.textTertiary}
                />
              </Pressable>

              {showPossibilities ? (
                <View style={styles.possibilitiesList} testID="scan-detail-possibilities-list">
                  {sortedProbabilities.map(([key, prob]) => {
                    const classKey = `diseases.${scan.crop}.${key}`;
                    const translated = t(classKey);
                    const rawName = translated !== classKey ? translated : key;
                    const { commonName: itemName } = splitDiseaseTitle(rawName);
                    const isTop = key === scan.predicted_class;
                    return (
                      <View key={key} style={styles.probRow}>
                        <Text
                          numberOfLines={1}
                          maxFontSizeMultiplier={fontScaleLimits.body}
                          style={[
                            theme.typography.eyebrow,
                            withFontFamily('body', isTop ? fontWeights.bold : fontWeights.regular),
                            styles.probName,
                            {
                              color: isTop ? theme.colors.textPrimary : theme.colors.textSecondary,
                            },
                          ]}
                        >
                          {itemName}
                        </Text>
                        <Text
                          maxFontSizeMultiplier={fontScaleLimits.control}
                          style={[
                            theme.typography.eyebrow,
                            withFontFamily('body', isTop ? fontWeights.bold : fontWeights.medium),
                            styles.tabular,
                            { color: isTop ? urgencyColor : theme.colors.textSecondary },
                          ]}
                        >
                          {`${Math.round(prob * 100)}%`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </>
          ) : null}
        </Card>

        {/* Grounded Gemini RAG Explanation */}
        {FEATURES.explanations ? (
          <ExplanationCard
            explanationKey={explanationKeyFor(
              {
                crop: scan.crop,
                predictedClass: scan.predicted_class,
                severity: scan.severity,
                isLowConfidence: Boolean(scan.is_low_confidence),
              },
              language,
            )}
            testID="scan-detail-explanation"
            scanId={scan.id}
          />
        ) : null}

        {/* Location Assignment Card (tonal, borderless) */}
        <Card variant="tonal" testID="scan-detail-location-card">
          <Text
            style={[
              theme.typography.alertTitle,
              styles.cardHeading,
              { color: theme.colors.textPrimary },
            ]}
          >
            {t('scanDetail.location')}
          </Text>

          <Text
            style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
            testID="scan-detail-location-text"
          >
            {farm ? `${farm.name}${plot ? ` • ${plot.name}` : ''}` : t('scanDetail.noFarmAssigned')}
          </Text>

          <View style={styles.assignAction}>
            <Button
              title={t('scanDetail.assignFarm')}
              onPress={handleOpenAssignSheet}
              variant="tonal"
              size="md"
              style={{ backgroundColor: theme.colors.surface }}
              testID="scan-detail-assign-btn"
            />
          </View>
        </Card>

        {/* Metadata Card (tonal, borderless) */}
        <Card variant="tonal">
          <Text
            style={[
              theme.typography.alertTitle,
              styles.cardHeading,
              { color: theme.colors.textPrimary },
            ]}
          >
            {t('scanDetail.modelInfo')}
          </Text>
          <Text style={[theme.typography.eyebrow, { color: theme.colors.textSecondary }]}>
            {`${t('scanDetail.modelInfo')}: ${scan.model_version}`}
          </Text>
          {inferenceTimeMs !== null && (
            <Text
              style={[
                theme.typography.eyebrow,
                styles.metaLine,
                { color: theme.colors.textSecondary },
              ]}
              testID="scan-detail-inference-time"
            >
              {modelRunMs !== null
                ? t('scanDetail.inferenceTimeSplit', { ms: inferenceTimeMs, model: modelRunMs })
                : t('scanDetail.inferenceTime', { ms: inferenceTimeMs })}
            </Text>
          )}
          <Text
            style={[
              theme.typography.eyebrow,
              styles.metaLine,
              { color: theme.colors.textTertiary },
            ]}
          >
            {`${t('scanDetail.scannedAt')}: ${new Date(scan.scanned_at).toLocaleString()}`}
          </Text>
        </Card>

        {/* Delete Scan Action */}
        <Button
          title={t('scanDetail.deleteScan')}
          onPress={handleDelete}
          variant="text"
          size="md"
          textStyle={{ color: theme.colors.status.act.main }}
          testID="scan-detail-delete-btn"
        />

        {/* Agronomic Disclaimer (tonal, borderless) */}
        <Card variant="tonal" testID="scan-detail-disclaimer-box">
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.eyebrow,
              withFontFamily('body', fontWeights.regular),
              styles.disclaimerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('common.disclaimer')}
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingTop: 4,
    gap: 8,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  topBarTitle: {
    flexShrink: 1,
  },
  backButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -12,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    width: '100%',
    height: HERO_HEIGHT,
    overflow: 'hidden',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  diagnosisBlock: {
    gap: 8,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  titleBlock: {
    gap: 2,
  },
  cardHeading: {
    marginBottom: 4,
  },
  possibilitiesDivider: {
    marginTop: 10,
  },
  possibilitiesToggle: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  possibilitiesList: {
    gap: 6,
    paddingBottom: 4,
  },
  probRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  probName: {
    flex: 1,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  assignAction: {
    marginTop: 12,
  },
  metaLine: {
    marginTop: 4,
  },
  sheetContent: {
    paddingVertical: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  chipItem: {
    marginRight: 8,
    marginBottom: 8,
  },
  sheetFooter: {
    marginTop: 20,
  },
  disclaimerText: {
    lineHeight: 18,
  },
});

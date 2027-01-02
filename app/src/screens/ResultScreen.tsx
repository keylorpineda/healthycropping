import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Image as ExpoImage } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExplanationCard } from '@/components/explanations';
import {
  Button,
  CROP_IMAGE_SOURCES,
  Card,
  Divider,
  Icon,
  ProgressMeter,
  StatusDot,
} from '@/components/ui';
import { FEATURES } from '@/constants/features';
import { diag } from '@/diagnostics';
import { type InferencePrediction } from '@/ml/types';
import { explanationKeyFor } from '@/services/explanations';
import { usePreferencesStore } from '@/stores/preferences';
import {
  fontScaleLimits,
  fontSizes,
  fontWeights,
  layoutSpacing,
  lineHeights,
  useTheme,
  withFontFamily,
} from '@/theme';

export interface ResultScreenProps {
  imageUri: string;
  prediction: InferencePrediction;
  /**
   * Saved scan, so its explanation copy stays readable offline from Scan Detail.
   * `null` means the scan is still being saved: the explanation waits for it instead
   * of being requested twice. Omit it when there is no scan to link.
   */
  scanId?: string | null;
  onRetake: () => void;
  onDone: () => void;
  testID?: string;
}

const HERO_HEIGHT = 160;
const COMPARISON_HEIGHT = 126;
const COMPARISON_BADGE_SIZE = 24;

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

export function ResultScreen({
  imageUri,
  prediction,
  scanId,
  onRetake,
  onDone,
  testID = 'result-screen',
}: ResultScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = usePreferencesStore((state) => state.language);
  const [showPossibilities, setShowPossibilities] = useState<boolean>(false);

  const {
    crop,
    predictedClass,
    confidence,
    isLowConfidence,
    severity,
    probabilities,
    qualityIssue,
  } = prediction;

  useEffect(() => {
    diag.event('result_view', {
      crop,
      predicted_class: predictedClass,
      severity,
      confidence,
      abstained: isLowConfidence,
      scan_id: scanId ?? null,
    });
  }, [crop, predictedClass, severity, confidence, isLowConfidence, scanId]);

  const handleRetakePress = () => {
    diag.event('result_action', {
      action: 'retake',
      crop,
      abstained: isLowConfidence,
      scan_id: scanId ?? null,
    });
    onRetake();
  };

  const handleDonePress = () => {
    diag.event('result_action', {
      action: 'back',
      crop,
      abstained: isLowConfidence,
      scan_id: scanId ?? null,
    });
    onDone();
  };

  useEffect(() => {
    // Trigger tactile haptics matching diagnosis
    if (isLowConfidence) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } else if (severity === 'healthy') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (severity === 'actNow') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  }, [isLowConfidence, severity]);

  const diseaseKey = `diseases.${crop}.${predictedClass}`;
  const translatedDiseaseName = t(diseaseKey);
  const fullDisplayTitle =
    translatedDiseaseName !== diseaseKey ? translatedDiseaseName : predictedClass;
  const { commonName, scientificName } = splitDiseaseTitle(fullDisplayTitle);

  const cropLabel = t(`crops.${crop}`);

  if (isLowConfidence) {
    // Only blame the photo when the quality check did; otherwise the model was unsure.
    const lowConfidenceKey = qualityIssue ? 'lowConfidence' : 'unsure';
    const steps = [
      {
        num: '01',
        title: t(`result.lowConfidenceSteps.step1Title.${crop}`),
        subtitle: t(`result.lowConfidenceSteps.step1Subtitle.${crop}`),
      },
      {
        num: '02',
        title: t('result.lowConfidenceSteps.step2Title'),
        subtitle: t('result.lowConfidenceSteps.step2Subtitle'),
      },
      {
        num: '03',
        title: t('result.lowConfidenceSteps.step3Title'),
        subtitle: t('result.lowConfidenceSteps.step3Subtitle'),
      },
    ];

    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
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
          {/* Low-confidence header: "Resultado" + crop (Spec 2.6) */}
          <View style={styles.topHeader}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.cardBody,
                withFontFamily('body', fontWeights.semiBold),
                { color: theme.colors.textSecondary },
              ]}
              testID="result-header-title"
            >
              {t('result.lowConfidenceHeader')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.cardBody,
                withFontFamily('body', fontWeights.semiBold),
                { color: theme.colors.textSecondary },
              ]}
              testID="result-crop-label"
            >
              {cropLabel}
            </Text>
          </View>

          {/* Editorial heading & subtitle */}
          <View style={styles.lowConfHeading}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              accessibilityRole="header"
              style={[theme.typography.screenTitle, { color: theme.colors.textPrimary }]}
              testID="result-low-confidence-title"
            >
              {t(`result.${lowConfidenceKey}Title`)}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.callout, { color: theme.colors.textSecondary }]}
              testID="result-low-confidence-subtitle"
            >
              {t(`result.${lowConfidenceKey}Subtitle`)}
            </Text>
          </View>

          {/* 2-column visual comparison (Spec 2.6) */}
          <View style={styles.comparisonRow} testID="result-low-confidence-comparison">
            <View style={styles.comparisonCol}>
              <View
                style={[
                  styles.comparisonFrame,
                  {
                    borderRadius: theme.radii.tonalBox,
                    backgroundColor: theme.colors.tonal,
                  },
                ]}
              >
                <ExpoImage
                  source={{ uri: imageUri }}
                  style={styles.comparisonImage}
                  contentFit="cover"
                  cachePolicy="none"
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={t('result.photoLabel', { disease: fullDisplayTitle })}
                  testID="result-hero-image"
                />
                <View
                  style={[
                    styles.comparisonBadge,
                    {
                      backgroundColor: theme.colors.status.act.main,
                      borderRadius: theme.radii.pill,
                    },
                  ]}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  testID="result-comparison-bad-badge"
                >
                  <Icon name="close" size={14} color={theme.colors.overlay.badgeIcon} />
                </View>
              </View>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.eyebrow, { color: theme.colors.textSecondary }]}
                testID="result-comparison-bad-caption"
              >
                {t('result.comparisonBad')}
              </Text>
            </View>

            <View style={styles.comparisonCol}>
              <View
                style={[
                  styles.comparisonFrame,
                  {
                    borderRadius: theme.radii.tonalBox,
                    backgroundColor: theme.colors.tonal,
                  },
                ]}
              >
                <ExpoImage
                  source={CROP_IMAGE_SOURCES[crop]}
                  style={styles.comparisonImage}
                  contentFit="cover"
                  accessible
                  accessibilityRole="image"
                  accessibilityLabel={t('result.comparisonGood')}
                  testID="result-comparison-good-image"
                />
                <View
                  style={[
                    styles.comparisonBadge,
                    {
                      backgroundColor: theme.colors.status.healthy.main,
                      borderRadius: theme.radii.pill,
                    },
                  ]}
                  accessible={false}
                  importantForAccessibility="no-hide-descendants"
                  testID="result-comparison-good-badge"
                >
                  <Icon name="check" size={14} color={theme.colors.overlay.badgeIcon} />
                </View>
              </View>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.eyebrow, { color: theme.colors.status.healthy.main }]}
                testID="result-comparison-good-caption"
              >
                {t('result.comparisonGood')}
              </Text>
            </View>
          </View>

          {/* 3 unboxed numbered guidance rows with hairline separators */}
          <View testID="result-low-confidence-steps">
            {steps.map((step, index) => (
              <View key={step.num}>
                <Divider />
                <View style={styles.stepRow} testID={`result-low-confidence-step-${index + 1}`}>
                  <Text
                    maxFontSizeMultiplier={fontScaleLimits.control}
                    style={[
                      withFontFamily('display', fontWeights.bold),
                      styles.stepNumber,
                      { color: theme.colors.primary },
                    ]}
                  >
                    {step.num}
                  </Text>
                  <View style={styles.stepTextCol}>
                    <Text
                      maxFontSizeMultiplier={fontScaleLimits.body}
                      style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
                    >
                      {step.title}
                    </Text>
                    <Text
                      maxFontSizeMultiplier={fontScaleLimits.body}
                      style={[
                        theme.typography.chipLabel,
                        withFontFamily('body', fontWeights.regular),
                        { color: theme.colors.textSecondary },
                      ]}
                    >
                      {step.subtitle}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
            <Divider />
          </View>

          {/* Mandatory Agronomic Disclaimer */}
          <Card variant="tonal" testID="result-disclaimer-box">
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

        {/* Fixed vertical footer (Spec 2.6): 52 dp primary + text button */}
        <View
          style={[
            styles.lowConfFooter,
            {
              borderTopWidth: layoutSpacing.hairlineWidth,
              borderTopColor: theme.colors.hairline,
              backgroundColor: theme.colors.background,
              paddingTop: layoutSpacing.lowconfFooterTop,
              paddingHorizontal: layoutSpacing.screenHorizontal,
              paddingBottom: layoutSpacing.lowconfFooterBottom,
              gap: layoutSpacing.lowconfFooterGap,
            },
          ]}
          testID="result-low-confidence-footer"
        >
          <Button
            title={t('result.retake')}
            onPress={handleRetakePress}
            variant="primary"
            size="footer"
            fullWidth
            testID="result-low-confidence-retake-btn"
          />
          <Button
            title={t('result.backToHome')}
            onPress={handleDonePress}
            variant="text"
            size="sm"
            fullWidth
            testID="result-low-confidence-home-btn"
          />
        </View>
      </SafeAreaView>
    );
  }

  // Confident prediction (Spec 2.5)
  const urgencyColor =
    severity === 'healthy'
      ? theme.colors.status.healthy.main
      : severity === 'actNow'
        ? theme.colors.status.act.main
        : theme.colors.status.watch.main;

  const statusLabel =
    severity === 'healthy'
      ? t('result.statusHealthy')
      : severity === 'actNow'
        ? t('result.statusActNow')
        : t('result.statusWatch');

  const adviceText =
    severity === 'healthy'
      ? t('result.adviceHealthy')
      : severity === 'actNow'
        ? t('result.adviceActNow')
        : t('result.adviceWatch');

  const confidenceBandLabel = t(getConfidenceBandKey(confidence));
  const sortedProbabilities = Object.entries(probabilities).sort((a, b) => b[1] - a[1]);

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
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
        {/* Clean Header: "Diagnóstico" + crop name right (no offline/local pills) */}
        <View style={styles.topHeader}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            accessibilityRole="header"
            style={[theme.typography.appBarTitle, { color: theme.colors.textPrimary }]}
            testID="result-header-title"
          >
            {t('result.headerDiagnosis')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[theme.typography.chipLabel, { color: theme.colors.textSecondary }]}
            testID="result-crop-label"
          >
            {cropLabel}
          </Text>
        </View>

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
            source={{ uri: imageUri }}
            style={styles.heroImage}
            contentFit="cover"
            cachePolicy="none"
            accessible
            accessibilityRole="image"
            accessibilityLabel={t('result.photoLabel', { disease: fullDisplayTitle })}
            testID="result-hero-image"
          />
        </View>

        {/* Open Diagnosis Block (Spec 2.5) */}
        <View style={styles.diagnosisBlock} testID="result-prediction-card">
          <View style={styles.eyebrowRow}>
            <StatusDot tone={severity} size="md" testID="result-status-dot" />
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.statusEyebrow, { color: urgencyColor }]}
              testID="result-status-badge"
            >
              {statusLabel}
            </Text>
          </View>

          <View style={styles.titleBlock}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.diseaseTitle, { color: theme.colors.textPrimary }]}
              testID="result-disease-name"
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
                testID="result-scientific-name"
              >
                {scientificName}
              </Text>
            ) : null}
          </View>

          <ProgressMeter
            value={confidence}
            label={confidenceBandLabel}
            severityVariant={severity}
            size="sm"
            testID="result-confidence-meter"
          />
        </View>

        {/* "Qué hacer hoy" tonal card + collapsible "Ver otras posibilidades" */}
        <Card variant="tonal" testID="result-advice-card">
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
            testID="result-advice-text"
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
                testID="result-possibilities-toggle"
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
                <View style={styles.possibilitiesList} testID="result-possibilities-list">
                  {sortedProbabilities.map(([key, prob]) => {
                    const classKey = `diseases.${crop}.${key}`;
                    const translated = t(classKey);
                    const rawName = translated !== classKey ? translated : key;
                    const { commonName: itemName } = splitDiseaseTitle(rawName);
                    const isTop = key === predictedClass;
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
                            {
                              color: isTop ? urgencyColor : theme.colors.textSecondary,
                            },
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

        {/* Grounded Gemini RAG Explanation with interactive citations */}
        {FEATURES.explanations ? (
          <ExplanationCard
            explanationKey={scanId === null ? null : explanationKeyFor(prediction, language)}
            testID="result-explanation"
            {...(scanId ? { scanId } : {})}
          />
        ) : null}

        {/* Mandatory Agronomic Disclaimer (borderless tonal card) */}
        <Card variant="tonal" testID="result-disclaimer-box">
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

      {/* Fixed Footer (Spec 2.5): 1fr / 1.35fr grid, gap 10, 52 dp */}
      <View
        style={[
          styles.footerRow,
          {
            borderTopWidth: layoutSpacing.hairlineWidth,
            borderTopColor: theme.colors.hairline,
            backgroundColor: theme.colors.background,
            paddingTop: layoutSpacing.scrollTop,
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingBottom: layoutSpacing.scrollBottom,
            gap: layoutSpacing.resultFooterGap,
          },
        ]}
        testID="result-footer"
      >
        <View style={styles.footerSecondaryCol}>
          <Button
            title={t('result.retakeShort')}
            onPress={handleRetakePress}
            variant="tonal"
            size="footer"
            fullWidth
            testID="result-retake-btn"
          />
        </View>
        <View style={styles.footerPrimaryCol}>
          <Button
            title={t('result.done')}
            onPress={handleDonePress}
            variant="primary"
            size="footer"
            fullWidth
            testID="result-done-btn"
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  disclaimerText: {
    lineHeight: 18,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  footerSecondaryCol: {
    flex: 1,
  },
  footerPrimaryCol: {
    flex: 1.35,
  },
  lowConfHeading: {
    gap: 6,
  },
  comparisonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  comparisonCol: {
    flex: 1,
    gap: 6,
  },
  comparisonFrame: {
    width: '100%',
    height: COMPARISON_HEIGHT,
    overflow: 'hidden',
    position: 'relative',
  },
  comparisonImage: {
    width: '100%',
    height: '100%',
  },
  comparisonBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: COMPARISON_BADGE_SIZE,
    height: COMPARISON_BADGE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    gap: 13,
  },
  stepNumber: {
    fontSize: fontSizes.buttonLabel,
    lineHeight: lineHeights.itemTitle,
    fontVariant: ['tabular-nums'],
    minWidth: 24,
  },
  stepTextCol: {
    flex: 1,
    gap: 2,
  },
  lowConfFooter: {
    width: '100%',
  },
});

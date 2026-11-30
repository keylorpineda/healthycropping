import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Badge,
  type BadgeVariant,
  BrandMark,
  Button,
  CropGlyph,
  Icon,
  type IconName,
  ProgressMeter,
} from '@/components/ui';
import { usePreferencesStore } from '@/stores/preferences';
import { fontScaleLimits, useTheme } from '@/theme';

export interface OnboardingScreenProps {
  onComplete?: () => void;
  testID?: string;
}

const SLIDE_COUNT = 3;

interface SlideCopy {
  badge: string;
  badgeVariant: BadgeVariant;
  title: string;
  description: string;
}

export function OnboardingScreen({
  onComplete,
  testID = 'onboarding-screen',
}: OnboardingScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const setHasCompletedOnboarding = usePreferencesStore((state) => state.setHasCompletedOnboarding);

  const [activeSlide, setActiveSlide] = useState<number>(0);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState<boolean>(false);

  const isLast = activeSlide === SLIDE_COUNT - 1;

  const handleFinish = () => {
    setHasCompletedOnboarding(true);
    onComplete?.();
  };

  const handleNext = () => {
    if (!isLast) {
      setActiveSlide((prev) => prev + 1);
    } else {
      handleFinish();
    }
  };

  const slides: [SlideCopy, SlideCopy, SlideCopy] = [
    {
      badge: t('onboarding.slide1Badge'),
      badgeVariant: 'healthy',
      title: t('onboarding.slide1Title'),
      description: t('onboarding.slide1Description'),
    },
    {
      badge: t('onboarding.slide2Badge'),
      badgeVariant: 'neutral',
      title: t('onboarding.slide2Title'),
      description: t('onboarding.slide2Description'),
    },
    {
      badge: t('onboarding.slide3Badge'),
      badgeVariant: 'watch',
      title: t('onboarding.slide3Title'),
      description: t('onboarding.slide3Description'),
    },
  ];
  const slide = slides[activeSlide] ?? slides[0];

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {/* Top bar: brand + skip */}
      <View style={styles.topBar}>
        <BrandMark size={32} />
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={fontScaleLimits.heading}
          style={[theme.typography.headline, styles.brandName, { color: theme.colors.textPrimary }]}
        >
          {t('common.appName')}
        </Text>
        {!isLast ? (
          <Pressable
            onPress={() => setActiveSlide(SLIDE_COUNT - 1)}
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.skip')}
            style={styles.skipButton}
            testID="onboarding-skip-btn"
          >
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.subheadMedium, { color: theme.colors.textSecondary }]}
            >
              {t('onboarding.skip')}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.skipButton} />
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        key={activeSlide}
      >
        <View style={styles.slide} testID={`onboarding-slide-${activeSlide}`}>
          <Illustration slide={activeSlide} />

          <Badge label={slide.badge} variant={slide.badgeVariant} style={styles.badge} />
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[theme.typography.title1, styles.title, { color: theme.colors.textPrimary }]}
            testID={`slide-${activeSlide + 1}-title`}
          >
            {slide.title}
          </Text>
          {/* The last slide shows the full disclaimer instead of the short summary. */}
          {!isLast ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.body,
                styles.description,
                { color: theme.colors.textSecondary },
              ]}
            >
              {slide.description}
            </Text>
          ) : null}

          {isLast ? (
            <>
              <View
                style={[
                  styles.disclaimerBox,
                  {
                    backgroundColor: theme.colors.status.watch.background,
                    borderColor: theme.colors.status.watch.border,
                    borderRadius: theme.radii.lg,
                  },
                ]}
                testID="onboarding-disclaimer-box"
              >
                <Icon
                  name="alert-circle-outline"
                  size={20}
                  color={theme.colors.status.watch.text}
                />
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[
                    theme.typography.subhead,
                    styles.disclaimerText,
                    { color: theme.colors.status.watch.text },
                  ]}
                >
                  {t('common.disclaimer')}
                </Text>
              </View>

              <Pressable
                onPress={() => setDisclaimerAccepted((prev) => !prev)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: disclaimerAccepted }}
                accessibilityLabel={t('onboarding.acceptDisclaimer')}
                android_ripple={{ color: theme.colors.border }}
                style={[
                  styles.checkboxRow,
                  {
                    borderRadius: theme.radii.lg,
                    borderColor: disclaimerAccepted ? theme.colors.primary : theme.colors.border,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                testID="onboarding-disclaimer-checkbox"
              >
                <View
                  style={[
                    styles.checkboxSquare,
                    {
                      borderColor: disclaimerAccepted
                        ? theme.colors.primary
                        : theme.colors.controlBorder,
                      backgroundColor: disclaimerAccepted ? theme.colors.primary : 'transparent',
                    },
                  ]}
                >
                  {disclaimerAccepted ? (
                    <Icon name="check" size={16} color={theme.colors.onPrimary} />
                  ) : null}
                </View>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[
                    theme.typography.callout,
                    styles.checkboxLabel,
                    { color: theme.colors.textPrimary },
                  ]}
                >
                  {t('onboarding.acceptDisclaimer')}
                </Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </ScrollView>

      {/* Footer: progress + primary action */}
      <View style={[styles.footer, { borderTopColor: theme.colors.borderSubtle }]}>
        <View
          style={styles.indicatorRow}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={t('onboarding.progress', {
            current: activeSlide + 1,
            total: SLIDE_COUNT,
          })}
          testID="onboarding-dots"
        >
          {Array.from({ length: SLIDE_COUNT }, (_, idx) => (
            <View
              key={idx}
              testID={`dot-${idx}`}
              importantForAccessibility="no"
              style={[
                styles.dot,
                {
                  backgroundColor:
                    idx === activeSlide ? theme.colors.primary : theme.colors.borderStrong,
                  width: idx === activeSlide ? 24 : 8,
                },
              ]}
            />
          ))}
        </View>

        {!isLast ? (
          <Button
            title={t('onboarding.next')}
            onPress={handleNext}
            variant="primary"
            size="lg"
            fullWidth
            icon={<Icon name="arrow-right" size={20} color={theme.colors.onPrimary} />}
            iconPosition="right"
            testID="onboarding-next-btn"
          />
        ) : (
          <Button
            title={t('onboarding.getStarted')}
            onPress={handleFinish}
            variant="primary"
            size="lg"
            fullWidth
            disabled={!disclaimerAccepted}
            testID="onboarding-start-btn"
          />
        )}
      </View>
    </SafeAreaView>
  );
}

/** Decorative art per slide; hidden from screen readers (the text carries the meaning). */
function Illustration({ slide }: { slide: number }): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  const halo = (children: React.ReactNode, icon?: IconName) => (
    <View style={[styles.haloOuter, { backgroundColor: theme.colors.surfaceSubtle }]}>
      <View
        style={[styles.haloInner, { backgroundColor: theme.colors.surface }, theme.elevation.md]}
      >
        {icon ? <Icon name={icon} size={56} color={theme.colors.primaryLight} /> : children}
      </View>
    </View>
  );

  if (slide === 0) {
    return (
      <View style={styles.art} importantForAccessibility="no-hide-descendants">
        {halo(<BrandMark size={88} />)}
        <View style={styles.cropRow}>
          {(['coffee', 'cacao', 'banana'] as const).map((crop) => (
            <View key={crop} style={styles.cropItem}>
              <CropGlyph crop={crop} size={24} badge />
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[
                  theme.typography.caption,
                  styles.cropLabel,
                  { color: theme.colors.textSecondary },
                ]}
              >
                {t(`crops.${crop}`)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  if (slide === 1) {
    return (
      <View style={styles.art} importantForAccessibility="no-hide-descendants">
        {halo(null, 'shield-check-outline')}
        <View
          style={[
            styles.meterCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.lg,
            },
          ]}
        >
          <ProgressMeter
            value={0.88}
            label={t('onboarding.calibratedConfidence')}
            severityVariant="healthy"
          />
        </View>
      </View>
    );
  }

  // Last slide: compact art so the disclaimer and its checkbox fit above the fold.
  return (
    <View style={styles.art} importantForAccessibility="no-hide-descendants">
      <View style={[styles.haloCompact, { backgroundColor: theme.colors.surfaceSubtle }]}>
        <Icon name="sprout-outline" size={40} color={theme.colors.primaryLight} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    paddingLeft: 20,
    paddingRight: 8,
  },
  brandName: {
    flex: 1,
    minWidth: 0,
    marginLeft: 10,
    fontWeight: '700',
  },
  skipButton: {
    minHeight: 48,
    minWidth: 64,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  slide: {
    alignItems: 'center',
  },
  art: {
    alignItems: 'center',
    marginBottom: 28,
  },
  haloOuter: {
    width: 176,
    height: 176,
    borderRadius: 88,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloCompact: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  haloInner: {
    width: 128,
    height: 128,
    borderRadius: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropRow: {
    flexDirection: 'row',
    marginTop: 20,
  },
  cropItem: {
    alignItems: 'center',
    marginHorizontal: 14,
  },
  cropLabel: {
    marginTop: 6,
  },
  meterCard: {
    alignSelf: 'stretch',
    width: 280,
    maxWidth: '100%',
    marginTop: 20,
    padding: 16,
    borderWidth: 1,
  },
  badge: {
    marginBottom: 12,
  },
  title: {
    textAlign: 'center',
    marginBottom: 10,
  },
  description: {
    textAlign: 'center',
    maxWidth: 420,
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    marginTop: 24,
    padding: 14,
    borderWidth: 1,
  },
  disclaimerText: {
    flex: 1,
    marginLeft: 10,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    minHeight: 56,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  checkboxSquare: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  checkboxLabel: {
    flex: 1,
    fontWeight: '600',
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 16,
  },
  indicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  dot: {
    height: 8,
    borderRadius: 4,
    marginHorizontal: 4,
  },
});

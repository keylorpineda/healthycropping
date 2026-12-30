import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CropPicker } from '@/components/crops';
import { SyncStatusPill } from '@/components/sync';
import {
  BrandMark,
  Button,
  CROP_IMAGE_SOURCES,
  Card,
  EmptyState,
  Icon,
  StatusDot,
  Toast,
} from '@/components/ui';
import { WeatherAlertBanner } from '@/components/weather';
import { FEATURES } from '@/constants/features';
import { type Scan, scansRepository } from '@/db';
import { fontScaleLimits, fontWeights, layoutSpacing, useTheme, withFontFamily } from '@/theme';
import { type SupportedCrop } from '@/version';

import { MainTabBar, type MainTabKey } from './MainTabBar';

export interface HomeScreenProps {
  onOpenSettings?: () => void;
  onScan?: (crop: SupportedCrop) => void;
  onOpenHistory?: () => void;
  onOpenFarms?: () => void;
  onOpenScanDetail?: (scanId: string) => void;
  /** Opens Plot Detail from the weather alert banner. */
  onOpenPlot?: (plotId: string) => void;
  /** Bottom tab bar selection handler (uses router.replace in route wrappers). */
  onSelectTab?: (tab: MainTabKey) => void;
  /** Changes every time the route regains focus, so the recent scans are read again. */
  refreshKey?: number;
  testID?: string;
}

const RECENT_LIMIT = 3;
const LOGO_BOX_SIZE = 34;
const LOGO_MARK_SIZE = 19;
const THUMB_SIZE = 60;

function formatRelativeDate(
  isoString: string,
  t: (key: string) => string,
  language: string,
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / (24 * 60 * 60 * 1000));

  if (diffDays === 0) {
    return t('home.dateToday');
  }
  if (diffDays === 1) {
    return t('home.dateYesterday');
  }
  return date.toLocaleDateString(language === 'en' ? 'en-US' : 'es-CR', {
    day: 'numeric',
    month: 'short',
  });
}

export function HomeScreen({
  onOpenSettings,
  onScan,
  onOpenHistory,
  onOpenFarms,
  onOpenScanDetail,
  onOpenPlot,
  onSelectTab,
  refreshKey,
  testID = 'home-screen',
}: HomeScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const theme = useTheme();

  const [selectedCrop, setSelectedCrop] = useState<SupportedCrop>('coffee');
  const [toastVisible, setToastVisible] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string>('');
  const [recentScans, setRecentScans] = useState<Scan[]>([]);

  useEffect(() => {
    try {
      setRecentScans(scansRepository.getAll().slice(0, RECENT_LIMIT));
    } catch {
      // Ignored if db not initialized yet in specific test contexts
    }
  }, [refreshKey]);

  const handleScanPress = () => {
    if (onScan) {
      onScan(selectedCrop);
    } else {
      setToastMessage(`${t('common.analyzing')} (${t(`crops.${selectedCrop}`)})`);
      setToastVisible(true);
    }
  };

  const handleSelectTab = (tab: MainTabKey) => {
    if (onSelectTab) {
      onSelectTab(tab);
      return;
    }
    if (tab === 'farms') onOpenFarms?.();
    if (tab === 'history') onOpenHistory?.();
    if (tab === 'settings') onOpenSettings?.();
  };

  const handleSeeAllPress = () => {
    if (onOpenHistory) {
      onOpenHistory();
    } else {
      onSelectTab?.('history');
    }
  };

  const scanCtaLabel = t(`home.scanCta.${selectedCrop}`);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <Toast
        visible={toastVisible}
        message={toastMessage}
        variant="info"
        durationMs={3000}
        onDismiss={() => setToastVisible(false)}
        testID="home-toast"
      />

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
        {/* Brand-only app bar (Spec 2.2); SyncStatusPill renders only actionable states */}
        <View style={styles.brandBar}>
          <View style={[styles.brandLockup, { gap: layoutSpacing.buttonGap }]}>
            <View
              style={[
                styles.logoBox,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.logo,
                },
              ]}
              testID="home-brand-badge"
            >
              <BrandMark
                size={LOGO_MARK_SIZE}
                variant="mono"
                color={theme.colors.onPrimary}
                testID="home-brand-mark"
              />
            </View>
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.heading}
              accessibilityRole="header"
              style={[theme.typography.appBarTitle, { color: theme.colors.textPrimary }]}
              testID="home-title"
            >
              {t('common.appName')}
            </Text>
          </View>
          {FEATURES.accounts ? <SyncStatusPill testID="home-sync-pill" /> : null}
        </View>

        {FEATURES.weather ? <WeatherAlertBanner onOpenPlot={onOpenPlot} /> : null}

        {/* Crop selection */}
        <View style={styles.cropSection}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[
              theme.typography.sectionPrompt,
              styles.cropPrompt,
              { color: theme.colors.textPrimary },
            ]}
            testID="home-crop-selector-title"
          >
            {t('home.selectCrop')}
          </Text>
          <CropPicker value={selectedCrop} onChange={setSelectedCrop} />
        </View>

        {/* Recent scans */}
        <View style={styles.recentSection}>
          <View style={styles.sectionHeader}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[
                theme.typography.sectionTitle,
                styles.flexText,
                { color: theme.colors.textPrimary },
              ]}
              testID="home-recent-scans-title"
            >
              {t('home.recentScans')}
            </Text>
            {onOpenHistory || onSelectTab ? (
              <Pressable
                onPress={handleSeeAllPress}
                accessibilityRole="button"
                accessibilityLabel={t('home.seeAllScans')}
                style={[styles.seeAllBtn, { minHeight: theme.spacing.massive }]}
                testID="home-view-history-btn"
              >
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.chipLabel, { color: theme.colors.primary }]}
                >
                  {t('home.seeAllScans')}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {recentScans.length === 0 ? (
            <Card variant="tonal">
              <EmptyState
                title={t('home.noScansTitle')}
                description={t('home.noScansDescription')}
                actionLabel={t('home.scanAction')}
                onAction={handleScanPress}
                testID="home-empty-state"
              />
            </Card>
          ) : (
            <View testID="home-recent-list">
              {recentScans.map((scan) => (
                <RecentScanRow
                  key={scan.id}
                  scan={scan}
                  language={i18n.language}
                  onPress={() => onOpenScanDetail?.(scan.id)}
                />
              ))}
            </View>
          )}
        </View>

        {/* Non-replacement agronomic disclaimer */}
        <View
          style={[
            styles.disclaimer,
            {
              backgroundColor: theme.colors.tonal,
              borderRadius: theme.radii.tonalBox,
              paddingVertical: layoutSpacing.tonalBoxVertical,
              paddingHorizontal: layoutSpacing.tonalBoxHorizontal,
            },
          ]}
          testID="home-disclaimer-box"
        >
          <Icon name="information-outline" size={18} color={theme.colors.textTertiary} />
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.cardBody,
              styles.disclaimerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('common.disclaimer')}
          </Text>
        </View>
      </ScrollView>

      {/* Primary CTA fixed in the lower thumb zone directly above the bottom tab bar */}
      <View
        style={[
          styles.ctaFooter,
          {
            borderTopWidth: layoutSpacing.hairlineWidth,
            borderTopColor: theme.colors.hairline,
            backgroundColor: theme.colors.background,
            paddingTop: layoutSpacing.homeFooterTop,
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingBottom: layoutSpacing.homeFooterBottom,
          },
        ]}
        testID="home-cta-footer"
      >
        <Button
          title={scanCtaLabel}
          accessibilityLabel={scanCtaLabel}
          onPress={handleScanPress}
          variant="primary"
          size="footer"
          fullWidth
          icon={<Icon name="camera-outline" size={20} color={theme.colors.onPrimary} />}
          testID="home-scan-cta-btn"
        />
      </View>

      <MainTabBar activeTab="home" onSelectTab={handleSelectTab} />
    </SafeAreaView>
  );
}

interface RecentScanRowProps {
  scan: Scan;
  language: string;
  onPress: () => void;
}

function RecentScanRow({ scan, language, onPress }: RecentScanRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const [photoFailed, setPhotoFailed] = useState(false);

  const diseaseKey = `diseases.${scan.crop}.${scan.predicted_class}`;
  const translated = t(diseaseKey);
  const title = translated !== diseaseKey ? translated : scan.predicted_class;
  const cropLabel = t(`crops.${scan.crop}`);
  const statusLabel =
    scan.severity === 'healthy'
      ? t('status.healthy')
      : scan.severity === 'actNow'
        ? t('status.actNow')
        : t('status.watch');
  const urgencyColor =
    scan.severity === 'healthy'
      ? theme.colors.status.healthy.main
      : scan.severity === 'actNow'
        ? theme.colors.status.act.main
        : theme.colors.status.watch.main;
  const confidencePct = Math.round(scan.confidence * 100);
  const relDate = formatRelativeDate(scan.scanned_at, t, language);
  const metaTail = relDate
    ? `${statusLabel} · ${cropLabel} · ${relDate}`
    : `${statusLabel} · ${cropLabel}`;

  const hasPhoto = Boolean(scan.local_photo_uri) && !photoFailed;
  const imageSource = hasPhoto ? { uri: scan.local_photo_uri } : CROP_IMAGE_SOURCES[scan.crop];

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('home.recentScanLabel', {
        disease: title,
        crop: cropLabel,
        status: statusLabel,
        confidence: confidencePct,
      })}
      android_ripple={{ color: theme.colors.hairline }}
      style={[
        styles.scanRow,
        {
          borderTopWidth: layoutSpacing.hairlineWidth,
          borderTopColor: theme.colors.hairline,
        },
      ]}
      testID={`home-scan-card-${scan.id}`}
    >
      <View
        style={[
          styles.thumbWrap,
          {
            borderRadius: theme.radii.button,
            backgroundColor: theme.colors.tonal,
          },
        ]}
      >
        <Image
          source={imageSource}
          placeholder={CROP_IMAGE_SOURCES[scan.crop]}
          contentFit="cover"
          style={styles.thumbImage}
          onError={() => setPhotoFailed(true)}
          accessible={false}
          testID={`home-scan-thumb-${scan.id}`}
        />
      </View>

      <View style={styles.scanText}>
        <Text
          numberOfLines={1}
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[theme.typography.bodyBold, { color: theme.colors.textPrimary }]}
        >
          {title}
        </Text>
        <View style={styles.scanMeta}>
          <StatusDot tone={scan.severity} size="sm" testID={`home-scan-dot-${scan.id}`} />
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.chipLabel,
              withFontFamily('body', fontWeights.regular),
              styles.metaText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {metaTail}
          </Text>
        </View>
      </View>

      <View style={styles.scanTrailing}>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.control}
          style={[
            theme.typography.compactAction,
            withFontFamily('body', fontWeights.bold),
            styles.tabularPct,
            { color: urgencyColor },
          ]}
          testID={`home-scan-pct-${scan.id}`}
        >
          {`${confidencePct}%`}
        </Text>
        <Icon name="chevron-right" size={18} color={theme.colors.textTertiary} />
      </View>
    </Pressable>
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
  brandBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 40,
  },
  brandLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  logoBox: {
    width: LOGO_BOX_SIZE,
    height: LOGO_BOX_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cropSection: {
    gap: 10,
  },
  cropPrompt: {
    marginBottom: 0,
  },
  recentSection: {
    marginTop: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  flexText: {
    flex: 1,
    minWidth: 0,
  },
  seeAllBtn: {
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  scanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 11,
    paddingHorizontal: 0,
    gap: 12,
  },
  thumbWrap: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    overflow: 'hidden',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  scanText: {
    flex: 1,
    minWidth: 0,
  },
  scanMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
  },
  scanTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  tabularPct: {
    fontVariant: ['tabular-nums'],
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 4,
  },
  disclaimerText: {
    flex: 1,
    marginLeft: 10,
  },
  ctaFooter: {
    width: '100%',
  },
});

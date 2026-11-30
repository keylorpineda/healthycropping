import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CropPicker } from '@/components/crops';
import { SyncStatusPill } from '@/components/sync';
import { WeatherAlertBanner } from '@/components/weather';
import {
  Badge,
  BrandMark,
  Button,
  CropGlyph,
  EmptyState,
  Icon,
  IconButton,
  type IconName,
  Toast,
} from '@/components/ui';
import { type Scan, scansRepository } from '@/db';
import { fontScaleLimits, useTheme } from '@/theme';
import { type SupportedCrop } from '@/version';

export interface HomeScreenProps {
  onOpenSettings?: () => void;
  onScan?: (crop: SupportedCrop) => void;
  onOpenHistory?: () => void;
  onOpenFarms?: () => void;
  onOpenScanDetail?: (scanId: string) => void;
  /** Opens Plot Detail from the weather alert banner. */
  onOpenPlot?: (plotId: string) => void;
  testID?: string;
}

const RECENT_LIMIT = 3;

export function HomeScreen({
  onOpenSettings,
  onScan,
  onOpenHistory,
  onOpenFarms,
  onOpenScanDetail,
  onOpenPlot,
  testID = 'home-screen',
}: HomeScreenProps): React.JSX.Element {
  const { t } = useTranslation();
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
  }, []);

  const handleScanPress = () => {
    if (onScan) {
      onScan(selectedCrop);
    } else {
      setToastMessage(`${t('common.analyzing')} (${t(`crops.${selectedCrop}`)})`);
      setToastVisible(true);
    }
  };

  const cropLabel = t(`crops.${selectedCrop}`);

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

      {/* Top bar: brand on the left, settings on the right; nothing else competes for the row. */}
      <View style={styles.topBar}>
        <BrandMark size={40} />
        <View style={styles.brandCol}>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.heading}
            accessibilityRole="header"
            style={[theme.typography.title3, styles.brandName, { color: theme.colors.textPrimary }]}
            testID="home-title"
          >
            {t('common.appName')}
          </Text>
          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[theme.typography.subhead, { color: theme.colors.textSecondary }]}
            testID="home-tagline"
          >
            {t('common.tagline')}
          </Text>
        </View>
        <IconButton
          icon="cog-outline"
          accessibilityLabel={t('settings.title')}
          onPress={onOpenSettings}
          testID="home-settings-btn"
        />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.statusRow}>
          <SyncStatusPill testID="home-sync-pill" />
        </View>

        <WeatherAlertBanner onOpenPlot={onOpenPlot} />

        {/* Crop selection */}
        <Text
          maxFontSizeMultiplier={fontScaleLimits.heading}
          style={[
            theme.typography.headline,
            styles.sectionTitle,
            { color: theme.colors.textPrimary },
          ]}
          testID="home-crop-selector-title"
        >
          {t('home.selectCrop')}
        </Text>
        <CropPicker value={selectedCrop} onChange={setSelectedCrop} />

        {/* Primary action */}
        <View
          style={[
            styles.hero,
            { backgroundColor: theme.colors.primary, borderRadius: theme.radii.xl },
            theme.elevation.md,
          ]}
          testID="home-scan-card"
        >
          <View style={styles.heroDecor} pointerEvents="none">
            <CropGlyph crop={selectedCrop} size={132} color="rgba(255,255,255,0.07)" />
          </View>
          <View style={styles.heroHeader}>
            <View style={styles.heroIcon}>
              <Icon name="camera-iris" size={26} color={theme.colors.onPrimary} />
            </View>
            <View style={styles.heroTextCol}>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.heading}
                style={[theme.typography.title2, { color: theme.colors.onPrimary }]}
              >
                {t('home.scanTitle', { crop: cropLabel })}
              </Text>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[theme.typography.callout, styles.heroHint]}
              >
                {t('home.scanHint')}
              </Text>
            </View>
          </View>
          <Button
            title={t('home.takePhoto')}
            accessibilityLabel={t('home.scanTitle', { crop: cropLabel })}
            onPress={handleScanPress}
            size="lg"
            fullWidth
            icon={<Icon name="camera-outline" size={22} color={theme.colors.primary} />}
            style={{ backgroundColor: theme.colors.surface }}
            textStyle={{ color: theme.colors.primary }}
            testID="home-scan-cta-btn"
          />
        </View>

        {/* Shortcuts */}
        {onOpenFarms || onOpenHistory ? (
          <View style={styles.shortcutsRow}>
            {onOpenFarms ? (
              <Shortcut
                icon="barn"
                title={t('farms.title')}
                onPress={onOpenFarms}
                testID="home-farms-btn"
              />
            ) : null}
            {onOpenFarms && onOpenHistory ? <View style={{ width: theme.spacing.md }} /> : null}
            {onOpenHistory ? (
              <Shortcut
                icon="history"
                title={t('history.title')}
                onPress={onOpenHistory}
                testID="home-history-btn"
              />
            ) : null}
          </View>
        ) : null}

        {/* Recent scans */}
        <View style={styles.sectionHeader}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[
              theme.typography.headline,
              styles.flexText,
              { color: theme.colors.textPrimary },
            ]}
            testID="home-recent-scans-title"
          >
            {t('home.recentScans')}
          </Text>
          <Badge
            label={`${recentScans.length}`}
            variant="neutral"
            size="sm"
            testID="home-recent-scans-count"
          />
        </View>

        {recentScans.length === 0 ? (
          <View
            style={[
              styles.emptyBox,
              {
                borderColor: theme.colors.border,
                borderRadius: theme.radii.lg,
                backgroundColor: theme.colors.surface,
              },
            ]}
          >
            <EmptyState
              title={t('home.noScansTitle')}
              description={t('home.noScansDescription')}
              actionLabel={t('home.scanAction')}
              onAction={handleScanPress}
              testID="home-empty-state"
            />
          </View>
        ) : (
          <View
            style={[
              styles.list,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.border,
                borderRadius: theme.radii.lg,
              },
            ]}
          >
            {recentScans.map((scan, index) => (
              <RecentScanRow
                key={scan.id}
                scan={scan}
                divider={index > 0}
                onPress={() => onOpenScanDetail?.(scan.id)}
              />
            ))}
            {onOpenHistory ? (
              <Pressable
                onPress={onOpenHistory}
                accessibilityRole="button"
                accessibilityLabel={t('home.seeAllScans')}
                android_ripple={{ color: theme.colors.border }}
                style={[styles.seeAll, { borderTopColor: theme.colors.borderSubtle }]}
                testID="home-view-history-btn"
              >
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.subheadMedium, { color: theme.colors.primaryLight }]}
                >
                  {t('home.seeAllScans')}
                </Text>
                <Icon name="chevron-right" size={18} color={theme.colors.primaryLight} />
              </Pressable>
            ) : null}
          </View>
        )}

        {/* Non-replacement agronomic disclaimer */}
        <View
          style={[
            styles.disclaimer,
            { backgroundColor: theme.colors.surfaceSubtle, borderRadius: theme.radii.lg },
          ]}
          testID="home-disclaimer-box"
        >
          <Icon name="information-outline" size={18} color={theme.colors.textTertiary} />
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.subhead,
              styles.disclaimerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('common.disclaimer')}
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface ShortcutProps {
  icon: IconName;
  title: string;
  onPress: () => void;
  testID: string;
}

function Shortcut({ icon, title, onPress, testID }: ShortcutProps): React.JSX.Element {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      android_ripple={{ color: theme.colors.border }}
      style={({ pressed }) => [
        styles.shortcut,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.border,
          borderRadius: theme.radii.lg,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
      testID={testID}
    >
      <View style={styles.shortcutTop}>
        <View style={[styles.shortcutIcon, { backgroundColor: theme.colors.surfaceSubtle }]}>
          <Icon name={icon} size={22} color={theme.colors.primaryLight} />
        </View>
        <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
      </View>
      <Text
        numberOfLines={2}
        maxFontSizeMultiplier={fontScaleLimits.control}
        style={[theme.typography.bodyMedium, { color: theme.colors.textPrimary }]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

interface RecentScanRowProps {
  scan: Scan;
  divider: boolean;
  onPress: () => void;
}

function RecentScanRow({ scan, divider, onPress }: RecentScanRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  const diseaseKey = `diseases.${scan.crop}.${scan.predicted_class}`;
  const translated = t(diseaseKey);
  const title = translated !== diseaseKey ? translated : scan.predicted_class;
  const cropLabel = t(`crops.${scan.crop}`);
  const statusLabel =
    scan.severity === 'healthy'
      ? t('result.statusHealthy')
      : scan.severity === 'actNow'
        ? t('result.statusActNow')
        : t('result.statusWatch');
  const confidencePct = Math.round(scan.confidence * 100);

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
      android_ripple={{ color: theme.colors.border }}
      style={[
        styles.scanRow,
        divider
          ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border }
          : null,
      ]}
      testID={`home-scan-card-${scan.id}`}
    >
      <CropGlyph crop={scan.crop} size={22} badge />
      <View style={styles.scanText}>
        <Text
          numberOfLines={2}
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[theme.typography.bodyMedium, { color: theme.colors.textPrimary }]}
        >
          {title}
        </Text>
        <View style={styles.scanMeta}>
          <Badge label={statusLabel} variant={scan.severity} size="sm" />
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[theme.typography.subheadMedium, { color: theme.colors.textSecondary }]}
          >
            {`${confidencePct} %`}
          </Text>
        </View>
      </View>
      <Icon name="chevron-right" size={20} color={theme.colors.textTertiary} />
    </Pressable>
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
  brandCol: {
    flex: 1,
    minWidth: 0,
    marginLeft: 12,
  },
  brandName: {
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 40,
  },
  statusRow: {
    flexDirection: 'row',
    marginBottom: 16,
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 12,
  },
  hero: {
    marginTop: 20,
    padding: 20,
    overflow: 'hidden',
  },
  heroDecor: {
    position: 'absolute',
    right: -24,
    top: -18,
    transform: [{ rotate: '-12deg' }],
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 20,
  },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  heroTextCol: {
    flex: 1,
    minWidth: 0,
  },
  heroHint: {
    color: 'rgba(255,255,255,0.82)',
    marginTop: 4,
  },
  shortcutsRow: {
    flexDirection: 'row',
    marginTop: 16,
  },
  shortcut: {
    flex: 1,
    minHeight: 104,
    padding: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  shortcutTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  shortcutIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flexText: {
    flex: 1,
    minWidth: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 12,
  },
  emptyBox: {
    borderWidth: 1,
    padding: 12,
  },
  list: {
    borderWidth: 1,
    overflow: 'hidden',
  },
  scanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  scanText: {
    flex: 1,
    minWidth: 0,
    marginHorizontal: 12,
  },
  scanMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 6,
  },
  seeAll: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  disclaimer: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 28,
    padding: 14,
  },
  disclaimerText: {
    flex: 1,
    marginLeft: 10,
  },
});

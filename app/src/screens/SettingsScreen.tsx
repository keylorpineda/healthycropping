import React, { useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Badge, BrandMark, Button, Card, Chip, Divider } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import { SOURCE_CODE_URL } from '@/constants/legal';
import { type SupportedLanguage } from '@/i18n';
import { MODEL_REGISTRIES, PHOTO_GATE_REGISTRY } from '@/ml/registry';
import { toAuthError } from '@/services/auth';
import { isScanLocationEnabled, setScanLocationEnabled } from '@/services/scanLocation';
import { useAuthStore } from '@/stores/auth';
import { type ThemePreference, usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';
import { APP_VERSION } from '@/version';

import { confirmSignOut } from './confirmSignOut';
import { DiagnosticsCard } from './DiagnosticsCard';
import { MainTabBar, type MainTabKey } from './MainTabBar';

export interface SettingsScreenProps {
  onBack?: () => void;
  onReplayOnboarding?: () => void;
  onSignIn?: () => void;
  onManageAccount?: () => void;
  onOpenPrivacy?: () => void;
  onOpenTerms?: () => void;
  onOpenLicenses?: () => void;
  /** Bottom tab bar selection handler. */
  onSelectTab?: (tab: MainTabKey) => void;
  testID?: string;
}

const LOGO_BOX_SIZE = 34;
const LOGO_MARK_SIZE = 19;
const DIAGNOSTICS_REVEAL_TAPS = 5;

function formatInstalledModelsSize(): string | null {
  const cropBytes = Object.values(MODEL_REGISTRIES).reduce(
    (sum, entry) => sum + (entry?.model_size_bytes ?? 0),
    0,
  );
  const totalBytes = cropBytes + PHOTO_GATE_REGISTRY.model_size_bytes;
  if (totalBytes <= 0) {
    return null;
  }
  const mb = Math.max(1, Math.round(totalBytes / (1024 * 1024)));
  return `${mb} MB`;
}

export function SettingsScreen({
  onBack,
  onReplayOnboarding,
  onSignIn,
  onManageAccount,
  onOpenPrivacy,
  onOpenTerms,
  onOpenLicenses,
  onSelectTab,
  testID = 'settings-screen',
}: SettingsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  const currentTheme = usePreferencesStore((state) => state.theme);
  const setTheme = usePreferencesStore((state) => state.setTheme);

  const currentLang = usePreferencesStore((state) => state.language);
  const setLanguage = usePreferencesStore((state) => state.setLanguage);

  const authUser = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const syncPhase = useSyncStore((state) => state.phase);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const lastSyncedAt = useSyncStore((state) => state.lastSyncedAt);
  const requestSync = useSyncStore((state) => state.requestSync);
  const refreshPending = useSyncStore((state) => state.refreshPending);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [scanLocation, setScanLocation] = useState<boolean>(false);
  const [locationDenied, setLocationDenied] = useState<boolean>(false);
  const [versionTaps, setVersionTaps] = useState<number>(0);
  const [sourceLinkFailed, setSourceLinkFailed] = useState<boolean>(false);
  const diagnosticsVisible = versionTaps >= DIAGNOSTICS_REVEAL_TAPS;

  const handleOpenSource = () => {
    setSourceLinkFailed(false);
    void Promise.resolve()
      .then(() => Linking.openURL(SOURCE_CODE_URL))
      .catch(() => setSourceLinkFailed(true));
  };

  const installedSize = useMemo(() => formatInstalledModelsSize(), []);

  useEffect(() => {
    if (FEATURES.accounts) {
      refreshPending();
    }
  }, [refreshPending]);

  useEffect(() => {
    let active = true;
    void isScanLocationEnabled().then((enabled) => {
      if (active) setScanLocation(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  const toggleScanLocation = (enabled: boolean) => {
    setLocationDenied(false);
    setScanLocationEnabled(enabled)
      .then((result) => {
        setScanLocation(result);
        setLocationDenied(enabled && !result);
      })
      .catch(() => setLocationDenied(enabled));
  };

  const handleSignOut = () =>
    confirmSignOut(t, () => {
      setSignOutError(null);
      signOut().catch((error: unknown) =>
        setSignOutError(`auth.errors.${toAuthError(error).code}`),
      );
    });

  const lastSyncedLabel = lastSyncedAt
    ? t('settings.lastSynced', {
        time: new Date(lastSyncedAt).toLocaleString(currentLang === 'en' ? 'en-US' : 'es-CR', {
          dateStyle: 'medium',
          timeStyle: 'short',
        }),
      })
    : t('settings.neverSynced');

  const themeOptions: { key: ThemePreference; label: string }[] = [
    { key: 'system', label: t('settings.themeSystem') },
    { key: 'light', label: t('settings.themeLight') },
    { key: 'dark', label: t('settings.themeDark') },
  ];

  const languageOptions: { key: SupportedLanguage; label: string }[] = [
    { key: 'es', label: 'Español (es)' },
    { key: 'en', label: 'English (en)' },
  ];

  const nestedControlBg = theme.isDark ? theme.colors.background : theme.colors.surface;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      {/* Header */}
      <AppBar
        title={t('settings.title')}
        titleTestID="settings-title"
        onBack={onBack}
        backTestID="settings-back-btn"
      />

      <ScrollView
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
        {/* Appearance Section */}
        <Card variant="tonal" style={styles.card}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.statusEyebrow,
              styles.eyebrow,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('settings.appearance')}
          </Text>

          <View style={styles.chipsRow} testID="theme-selector-row">
            {themeOptions.map((opt) => {
              const selected = currentTheme === opt.key;
              return (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  tone="inverse"
                  selected={selected}
                  onPress={() => setTheme(opt.key)}
                  style={selected ? undefined : { backgroundColor: nestedControlBg }}
                  testID={`theme-chip-${opt.key}`}
                />
              );
            })}
          </View>
        </Card>

        {/* Language Section */}
        <Card variant="tonal" style={styles.card}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.statusEyebrow,
              styles.eyebrow,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('settings.language')}
          </Text>

          <View style={styles.chipsRow} testID="language-selector-row">
            {languageOptions.map((opt) => {
              const selected = currentLang === opt.key;
              return (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  tone="inverse"
                  selected={selected}
                  onPress={() => setLanguage(opt.key)}
                  style={selected ? undefined : { backgroundColor: nestedControlBg }}
                  testID={`lang-chip-${opt.key}`}
                />
              );
            })}
          </View>
        </Card>

        {/* Scan location (#77) */}
        <Card variant="tonal" style={styles.card}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[
              theme.typography.itemTitle,
              styles.cardHeading,
              { color: theme.colors.textPrimary },
            ]}
          >
            {t('settings.scanLocation')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.cardBody,
              styles.cardDescription,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('settings.scanLocationDescription')}
          </Text>
          <View style={styles.chipsRow} testID="scan-location-row">
            <Chip
              label={t('settings.scanLocationOff')}
              tone="inverse"
              selected={!scanLocation}
              onPress={() => toggleScanLocation(false)}
              style={!scanLocation ? undefined : { backgroundColor: nestedControlBg }}
              testID="scan-location-chip-off"
            />
            <Chip
              label={t('settings.scanLocationOn')}
              tone="inverse"
              selected={scanLocation}
              onPress={() => toggleScanLocation(true)}
              style={scanLocation ? undefined : { backgroundColor: nestedControlBg }}
              testID="scan-location-chip-on"
            />
          </View>
          {locationDenied && (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.caption,
                styles.errorNote,
                { color: theme.colors.status.act.main },
              ]}
              accessibilityLiveRegion="polite"
              testID="scan-location-denied"
            >
              {t('settings.scanLocationDenied')}
            </Text>
          )}
        </Card>

        {/* Storage Section */}
        <Card variant="tonal" style={styles.card} testID="settings-storage-card">
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[
              theme.typography.itemTitle,
              styles.cardHeading,
              { color: theme.colors.textPrimary },
            ]}
            testID="settings-storage-title"
          >
            {t('settings.storageTitle')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
            testID="settings-storage-description"
          >
            {installedSize
              ? t('settings.storageWithSize', { size: installedSize })
              : t('settings.storageWithoutSize')}
          </Text>
          {!FEATURES.accounts ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
              ]}
              testID="settings-storage-local-only"
            >
              {t('settings.storageLocalOnly')}
            </Text>
          ) : null}
        </Card>

        {/* Account & Sync Section */}
        {FEATURES.accounts ? (
          <Card variant="tonal" style={styles.card} testID="settings-account-card">
            <Text
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[
                theme.typography.itemTitle,
                styles.cardHeading,
                { color: theme.colors.textPrimary },
              ]}
            >
              {t('settings.accountSection')}
            </Text>

            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
              testID="settings-account-status"
            >
              {authUser
                ? t('settings.accountSignedIn', { email: authUser.email ?? '' })
                : t('settings.accountPlaceholder')}
            </Text>

            {authUser ? (
              <View style={styles.accountDetails} testID="settings-sync-details">
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.caption, { color: theme.colors.textSecondary }]}
                  testID="settings-last-synced"
                >
                  {lastSyncedLabel}
                </Text>
                <Text
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.caption, { color: theme.colors.textSecondary }]}
                  testID="settings-pending-count"
                >
                  {pendingCount > 0
                    ? t('sync.pending', { count: pendingCount })
                    : t('settings.nothingPending')}
                </Text>
                <Button
                  title={t('settings.syncNow')}
                  onPress={() => void requestSync()}
                  loading={syncPhase === 'syncing'}
                  disabled={syncPhase === 'syncing'}
                  variant="primary"
                  size="md"
                  fullWidth
                  style={styles.actionSpacing}
                  testID="settings-sync-now-btn"
                />
                {onManageAccount ? (
                  <Button
                    title={t('settings.accountManage')}
                    onPress={onManageAccount}
                    variant="tonal"
                    size="md"
                    fullWidth
                    style={[styles.secondaryActionSpacing, { backgroundColor: nestedControlBg }]}
                    testID="settings-manage-account-btn"
                  />
                ) : null}
                <Button
                  title={t('auth.signOut')}
                  onPress={handleSignOut}
                  variant="text"
                  size="md"
                  fullWidth
                  style={styles.secondaryActionSpacing}
                  testID="settings-sign-out-btn"
                />
                {signOutError ? (
                  <Text
                    accessibilityRole="alert"
                    maxFontSizeMultiplier={fontScaleLimits.body}
                    style={[
                      theme.typography.caption,
                      styles.errorNote,
                      { color: theme.colors.status.act.main },
                    ]}
                    testID="settings-sign-out-error"
                  >
                    {t(signOutError)}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {!authUser && onSignIn ? (
              <Button
                title={t('settings.accountSignIn')}
                onPress={onSignIn}
                variant="primary"
                size="md"
                fullWidth
                style={styles.actionSpacing}
                testID="settings-sign-in-btn"
              />
            ) : null}
          </Card>
        ) : null}

        {/* About & Credits Section */}
        <Card variant="tonal" style={styles.card}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.statusEyebrow,
              styles.eyebrow,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('settings.about')}
          </Text>

          <View style={styles.brandRow}>
            <View
              style={[
                styles.logoBox,
                {
                  backgroundColor: theme.colors.primary,
                  borderRadius: theme.radii.logo,
                },
              ]}
            >
              <BrandMark size={LOGO_MARK_SIZE} variant="mono" color={theme.colors.onPrimary} />
            </View>
            <View style={styles.brandText}>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.heading}
                style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
              >
                {t('common.appName')}
              </Text>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[theme.typography.eyebrow, { color: theme.colors.textSecondary }]}
              >
                {`${t('settings.author')}: Jefferson Abarca, Keylor Pineda`}
              </Text>
            </View>
            <Pressable
              accessible={false}
              onPress={() => setVersionTaps((count) => count + 1)}
              testID="settings-version-row"
            >
              <Badge
                label={`v${APP_VERSION}`}
                variant="neutral"
                size="sm"
                style={{ backgroundColor: nestedControlBg }}
              />
            </Pressable>
          </View>

          <Divider style={styles.sectionDivider} />

          <View style={styles.aboutBlock}>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.alertTitle, { color: theme.colors.textPrimary }]}
            >
              {t('settings.modelTitle')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
              testID="settings-model-details"
            >
              {t('settings.modelDetails', {
                coffee: MODEL_REGISTRIES.coffee?.version,
                cacao: MODEL_REGISTRIES.cacao?.version,
                banana: MODEL_REGISTRIES.banana?.version,
              })}
            </Text>
          </View>

          {onOpenPrivacy ? (
            <View style={styles.actionSpacing}>
              <Button
                title={t('settings.privacyButton')}
                onPress={onOpenPrivacy}
                variant="tonal"
                size="md"
                style={{ backgroundColor: nestedControlBg }}
                testID="settings-privacy-btn"
              />
            </View>
          ) : null}

          {onOpenTerms ? (
            <View style={styles.actionSpacing}>
              <Button
                title={t('settings.termsButton')}
                onPress={onOpenTerms}
                variant="tonal"
                size="md"
                style={{ backgroundColor: nestedControlBg }}
                testID="settings-terms-btn"
              />
            </View>
          ) : null}

          {onOpenLicenses ? (
            <View style={styles.actionSpacing}>
              <Button
                title={t('settings.licensesButton')}
                onPress={onOpenLicenses}
                variant="tonal"
                size="md"
                style={{ backgroundColor: nestedControlBg }}
                testID="settings-licenses-btn"
              />
            </View>
          ) : null}

          <View style={styles.actionSpacing}>
            <Button
              title={t('settings.sourceButton')}
              onPress={handleOpenSource}
              variant="tonal"
              size="md"
              style={{ backgroundColor: nestedControlBg }}
              testID="settings-source-btn"
            />
            {sourceLinkFailed ? (
              <Text
                selectable
                accessibilityLiveRegion="polite"
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[
                  theme.typography.caption,
                  styles.errorNote,
                  { color: theme.colors.textSecondary },
                ]}
                testID="settings-source-url-fallback"
              >
                {t('settings.sourceOpenFailed', { url: SOURCE_CODE_URL })}
              </Text>
            ) : null}
          </View>

          {onReplayOnboarding ? (
            <View style={styles.actionSpacing}>
              <Button
                title={t('settings.replayOnboarding')}
                onPress={onReplayOnboarding}
                variant="tonal"
                size="md"
                style={{ backgroundColor: nestedControlBg }}
                testID="settings-replay-onboarding-btn"
              />
            </View>
          ) : null}
        </Card>

        {diagnosticsVisible ? <DiagnosticsCard /> : null}

        {/* Mandatory Agronomic Disclaimer */}
        <Card variant="tonal" testID="settings-disclaimer-box">
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.caption,
              styles.disclaimerText,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('common.disclaimer')}
          </Text>
        </Card>
      </ScrollView>

      <MainTabBar activeTab="settings" onSelectTab={onSelectTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  card: {
    padding: 16,
  },
  eyebrow: {
    marginBottom: 10,
  },
  cardHeading: {
    marginBottom: 4,
  },
  cardDescription: {
    marginBottom: 10,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  errorNote: {
    marginTop: 8,
  },
  accountDetails: {
    marginTop: 10,
    gap: 4,
  },
  actionSpacing: {
    marginTop: 12,
  },
  secondaryActionSpacing: {
    marginTop: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBox: {
    width: LOGO_BOX_SIZE,
    height: LOGO_BOX_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandText: {
    flex: 1,
    minWidth: 0,
  },
  sectionDivider: {
    marginVertical: 12,
  },
  aboutBlock: {
    marginBottom: 10,
  },
  disclaimerText: {
    lineHeight: 18,
  },
});

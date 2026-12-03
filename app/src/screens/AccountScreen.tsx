import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Button, Card } from '@/components/ui';
import { GOOGLE_PROVIDER_ID, isGoogleSignInConfigured, toAuthError } from '@/services/auth';
import { useAuthStore } from '@/stores/auth';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

import { confirmSignOut } from './confirmSignOut';

export interface AccountScreenProps {
  onBack?: () => void;
  onSignedOut?: () => void;
  testID?: string;
}

/** Minimal account management: shows the signed-in email and signs out. */
export function AccountScreen({
  onBack,
  onSignedOut,
  testID = 'account-screen',
}: AccountScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const user = useAuthStore((state) => state.user);
  const signOut = useAuthStore((state) => state.signOut);
  const linkGoogle = useAuthStore((state) => state.linkGoogle);
  const googleLinked = user?.providers.includes(GOOGLE_PROVIDER_ID) ?? false;

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nestedControlBg = theme.isDark ? theme.colors.background : theme.colors.surface;

  const handleSignOut = async () => {
    setBusy(true);
    setError(null);
    try {
      await signOut();
      onSignedOut?.();
    } catch (err) {
      setError(`auth.errors.${toAuthError(err).code}`);
    } finally {
      setBusy(false);
    }
  };

  const handleLinkGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      await linkGoogle();
    } catch (err) {
      setError(`auth.errors.${toAuthError(err).code}`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <AppBar title={t('auth.accountTitle')} onBack={onBack} backTestID="account-back-btn" />

      <View
        style={[
          styles.content,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingTop: layoutSpacing.scrollTop,
          },
        ]}
      >
        <Card variant="tonal" style={styles.card}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[theme.typography.eyebrow, { color: theme.colors.textSecondary }]}
          >
            {t('auth.signedInAs')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[
              theme.typography.sectionTitle,
              { color: theme.colors.textPrimary, marginTop: theme.spacing.xxs },
            ]}
            testID="account-email"
          >
            {user?.email ?? '—'}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.cardBody,
              { color: theme.colors.textSecondary, marginTop: theme.spacing.md },
            ]}
          >
            {t('auth.accountNote')}
          </Text>
          {googleLinked ? (
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.md },
              ]}
              testID="account-google-linked"
            >
              {t('auth.googleLinked')}
            </Text>
          ) : isGoogleSignInConfigured() ? (
            <Button
              title={t('auth.linkGoogle')}
              onPress={() => void handleLinkGoogle()}
              variant="tonal"
              loading={busy}
              disabled={busy}
              fullWidth
              style={{ marginTop: theme.spacing.md, backgroundColor: nestedControlBg }}
              testID="account-link-google-btn"
            />
          ) : null}
        </Card>

        {error ? (
          <Text
            accessibilityRole="alert"
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.cardBody,
              { color: theme.colors.status.act.main, marginTop: theme.spacing.md },
            ]}
            testID="account-error"
          >
            {t(error)}
          </Text>
        ) : null}

        <Button
          title={t('auth.signOut')}
          onPress={() => confirmSignOut(t, () => void handleSignOut())}
          variant="danger"
          size="footer"
          loading={busy}
          disabled={busy}
          fullWidth
          style={{ marginTop: theme.spacing.xxl }}
          testID="account-sign-out-btn"
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  card: {
    padding: 16,
  },
});

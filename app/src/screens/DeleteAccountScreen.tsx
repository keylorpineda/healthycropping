import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar, Button, Card, EmptyState, Icon, TextField } from '@/components/ui';
import {
  deleteAccount,
  loadDeletionPendingUid,
  type DeleteAccountDeps,
  type LocalDataChoice,
} from '@/services/accountDeletion';
import { PASSWORD_PROVIDER_ID } from '@/services/auth';
import { useAuthStore } from '@/stores/auth';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

export interface DeleteAccountScreenProps {
  onBack?: () => void;
  /** Called when the user confirms the post-deletion screen and returns to Home. */
  onDone?: () => void;
  /** Optional dependency overrides for tests. */
  deps?: DeleteAccountDeps;
  testID?: string;
}

const SERVER_ITEMS = ['account', 'photos', 'farms', 'plots', 'scans'] as const;

interface RadioOptionProps {
  title: string;
  description: string;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  testID: string;
}

function LocalDataOption({
  title,
  description,
  selected,
  disabled,
  onSelect,
  testID,
}: RadioOptionProps): React.JSX.Element {
  const theme = useTheme();
  const nestedBg = theme.isDark ? theme.colors.background : theme.colors.surface;

  return (
    <Pressable
      onPress={onSelect}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={`${title}. ${description}`}
      accessibilityState={{ checked: selected, selected, disabled }}
      style={[
        styles.optionRow,
        {
          minHeight: theme.spacing.massive,
          borderRadius: theme.radii.button,
          borderWidth: layoutSpacing.hairlineWidth,
          borderColor: selected ? theme.colors.primary : theme.colors.controlBorder,
          backgroundColor: nestedBg,
          padding: theme.spacing.md,
          opacity: disabled ? 0.6 : 1,
        },
      ]}
      testID={testID}
    >
      <View
        style={[
          styles.radioOuter,
          {
            borderColor: selected ? theme.colors.primary : theme.colors.controlBorder,
            borderRadius: theme.radii.pill,
          },
        ]}
        accessible={false}
      >
        {selected ? (
          <View
            style={[
              styles.radioInner,
              {
                backgroundColor: theme.colors.primary,
                borderRadius: theme.radii.pill,
              },
            ]}
          />
        ) : null}
      </View>
      <View style={styles.optionText}>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
        >
          {title}
        </Text>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[
            theme.typography.cardBody,
            { color: theme.colors.textSecondary, marginTop: theme.spacing.xxs },
          ]}
        >
          {description}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Self-service account deletion flow (#222): explains permanent server erasure, offers an
 * explicit on-screen choice for local phone data (keep by default), requires fresh
 * re-authentication (password or Google), handles partial/incomplete retries, and returns Home.
 */
export function DeleteAccountScreen({
  onBack,
  onDone,
  deps,
  testID = 'delete-account-screen',
}: DeleteAccountScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const user = useAuthStore((state) => state.user);

  const [localData, setLocalData] = useState<LocalDataChoice>('keep');
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [incomplete, setIncomplete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [completedChoice, setCompletedChoice] = useState<LocalDataChoice | null>(null);
  const submittingRef = useRef(false);
  const [confirmed, setConfirmed] = useState(true);
  const [photosLeft, setPhotosLeft] = useState(false);

  const hasPasswordProvider = user?.providers.includes(PASSWORD_PROVIDER_ID) ?? false;

  useEffect(() => {
    let active = true;
    if (!user) {
      return undefined;
    }
    void loadDeletionPendingUid().then((pendingUid) => {
      if (active && pendingUid === user.uid) {
        setIncomplete(true);
      }
    });
    return () => {
      active = false;
    };
  }, [user]);

  useEffect(() => {
    return () => {
      setPassword('');
    };
  }, []);

  const handleSubmit = async () => {
    if (submittingRef.current || busy || !user) {
      return;
    }
    if (hasPasswordProvider && password.length === 0) {
      setPasswordError(t('deleteAccount.passwordRequired'));
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setPasswordError(null);
    setErrorKey(null);
    const enteredPassword = password;

    try {
      const outcome = await deleteAccount({
        localData,
        ...(hasPasswordProvider ? { password: enteredPassword } : {}),
        ...(deps ? { deps } : {}),
      });

      if (outcome.status === 'deleted') {
        setIncomplete(false);
        setConfirmed(outcome.confirmed);
        setPhotosLeft(outcome.photosLeft);
        setCompletedChoice(localData);
      } else if (outcome.status === 'incomplete') {
        setIncomplete(true);
      } else if (outcome.status === 'error') {
        setErrorKey(`deleteAccount.errors.${outcome.code}`);
      }
      // `cancelled`: Google picker dismissed -> stay cleanly on screen without error.
    } finally {
      setPassword('');
      setBusy(false);
      submittingRef.current = false;
    }
  };

  if (completedChoice !== null) {
    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
        <View
          style={[styles.successContainer, { paddingHorizontal: layoutSpacing.screenHorizontal }]}
          testID="delete-account-success"
        >
          <Card variant="tonal" style={styles.successCard}>
            <Icon name="check-circle-outline" size={48} color={theme.colors.status.healthy.main} />
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[
                theme.typography.screenTitle,
                styles.successTitle,
                { color: theme.colors.textPrimary, marginTop: theme.spacing.md },
              ]}
              testID="delete-account-success-title"
            >
              {t(confirmed ? 'deleteAccount.successTitle' : 'deleteAccount.unconfirmedTitle')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                styles.successBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
              ]}
              testID="delete-account-success-body"
            >
              {t(
                !confirmed
                  ? 'deleteAccount.successUnconfirmed'
                  : completedChoice === 'delete'
                    ? photosLeft
                      ? 'deleteAccount.successPhotosLeft'
                      : 'deleteAccount.successDeletedLocal'
                    : 'deleteAccount.successKeptLocal',
              )}
            </Text>
            {photosLeft && !confirmed ? (
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[
                  theme.typography.cardBody,
                  styles.successBody,
                  { color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
                ]}
                testID="delete-account-photos-left"
              >
                {t('deleteAccount.photosLeft')}
              </Text>
            ) : null}
            <Button
              title={t('deleteAccount.goHome')}
              onPress={() => onDone?.()}
              variant="primary"
              size="footer"
              fullWidth
              style={{ marginTop: theme.spacing.xxl }}
              testID="delete-account-done-btn"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView
        style={[styles.root, { backgroundColor: theme.colors.background }]}
        testID={testID}
      >
        <AppBar
          title={t('deleteAccount.title')}
          onBack={onBack}
          backTestID="delete-account-back-btn"
        />
        <View style={[styles.signedOutWrap, { paddingHorizontal: layoutSpacing.screenHorizontal }]}>
          <Card variant="tonal">
            <EmptyState
              title={t('deleteAccount.signedOutTitle')}
              description={t('deleteAccount.signedOutBody')}
              testID="delete-account-signed-out"
            />
          </Card>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <AppBar
        title={t('deleteAccount.title')}
        onBack={busy ? undefined : onBack}
        backTestID="delete-account-back-btn"
      />
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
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
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {incomplete ? (
            <Card
              variant="tonal"
              style={[
                styles.card,
                {
                  backgroundColor: theme.colors.status.watch.background,
                  borderWidth: layoutSpacing.hairlineWidth,
                  borderColor: theme.colors.status.watch.border,
                },
              ]}
              testID="delete-account-incomplete-banner"
            >
              <Text
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
                maxFontSizeMultiplier={fontScaleLimits.heading}
                style={[theme.typography.sectionTitle, { color: theme.colors.status.watch.text }]}
                testID="delete-account-incomplete-title"
              >
                {t('deleteAccount.incompleteTitle')}
              </Text>
              <Text
                maxFontSizeMultiplier={fontScaleLimits.body}
                style={[
                  theme.typography.cardBody,
                  { color: theme.colors.textPrimary, marginTop: theme.spacing.xs },
                ]}
              >
                {t('deleteAccount.incompleteBody')}
              </Text>
            </Card>
          ) : null}

          <Card
            variant="tonal"
            style={[
              styles.card,
              {
                backgroundColor: theme.colors.status.act.background,
                borderWidth: layoutSpacing.hairlineWidth,
                borderColor: theme.colors.status.act.border,
              },
            ]}
            testID="delete-account-warning-card"
          >
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.sectionTitle, { color: theme.colors.status.act.text }]}
            >
              {t('deleteAccount.warningTitle')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textPrimary, marginTop: theme.spacing.xs },
              ]}
            >
              {t('deleteAccount.warningBody')}
            </Text>
            <View style={{ marginTop: theme.spacing.sm, gap: theme.spacing.xs }}>
              {SERVER_ITEMS.map((item) => (
                <Text
                  key={item}
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[theme.typography.cardBody, { color: theme.colors.textPrimary }]}
                >
                  {`• ${t(`deleteAccount.serverItems.${item}`)}`}
                </Text>
              ))}
            </View>
          </Card>

          <Card variant="tonal" style={styles.card} testID="delete-account-local-card">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.sectionTitle, { color: theme.colors.textPrimary }]}
            >
              {t('deleteAccount.localDataTitle')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
              ]}
            >
              {t('deleteAccount.localDataSubtitle')}
            </Text>
            <View
              accessibilityRole="radiogroup"
              style={{ marginTop: theme.spacing.md, gap: theme.spacing.sm }}
            >
              <LocalDataOption
                title={t('deleteAccount.keepLocalTitle')}
                description={t('deleteAccount.keepLocalDescription')}
                selected={localData === 'keep'}
                disabled={busy}
                onSelect={() => setLocalData('keep')}
                testID="delete-account-option-keep"
              />
              <LocalDataOption
                title={t('deleteAccount.deleteLocalTitle')}
                description={t('deleteAccount.deleteLocalDescription')}
                selected={localData === 'delete'}
                disabled={busy}
                onSelect={() => setLocalData('delete')}
                testID="delete-account-option-delete"
              />
            </View>
          </Card>

          <Card variant="tonal" style={styles.card} testID="delete-account-reauth-card">
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.sectionTitle, { color: theme.colors.textPrimary }]}
            >
              {t('deleteAccount.reauthTitle')}
            </Text>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
              ]}
            >
              {t(
                hasPasswordProvider
                  ? 'deleteAccount.reauthPasswordHint'
                  : 'deleteAccount.reauthGoogleHint',
              )}
            </Text>
            {hasPasswordProvider ? (
              <TextField
                label={t('auth.password')}
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (passwordError) setPasswordError(null);
                  if (errorKey) setErrorKey(null);
                }}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                textContentType="password"
                returnKeyType="done"
                onSubmitEditing={() => void handleSubmit()}
                editable={!busy}
                error={passwordError}
                style={{ marginTop: theme.spacing.md, marginBottom: 0 }}
                testID="delete-account-password-input"
              />
            ) : null}
          </Card>

          {errorKey ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.cardBody, { color: theme.colors.status.act.main }]}
              testID="delete-account-error"
            >
              {t(errorKey)}
            </Text>
          ) : null}

          <Button
            title={t(incomplete ? 'deleteAccount.retryButton' : 'deleteAccount.submitButton')}
            onPress={() => void handleSubmit()}
            variant="danger"
            size="footer"
            loading={busy}
            disabled={busy}
            fullWidth
            testID="delete-account-submit-btn"
          />
        </ScrollView>
      </KeyboardAvoidingView>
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
  optionRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    flexShrink: 0,
  },
  radioInner: {
    width: 10,
    height: 10,
  },
  optionText: {
    flex: 1,
    minWidth: 0,
  },
  signedOutWrap: {
    marginTop: 20,
  },
  successContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  successCard: {
    padding: 24,
    alignItems: 'center',
  },
  successTitle: {
    textAlign: 'center',
  },
  successBody: {
    textAlign: 'center',
  },
});

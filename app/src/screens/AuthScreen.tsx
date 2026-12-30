import React, { useState } from 'react';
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

import { Button, Card, TextField } from '@/components/ui';
import { isGoogleSignInConfigured, pendingGoogleLinkEmail, toAuthError } from '@/services/auth';
import { useAuthStore } from '@/stores/auth';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

export type AuthMode = 'signIn' | 'signUp';

/** Firebase accepts passwords of 6+ characters; the app enforces the same floor. */
export const MIN_PASSWORD_LENGTH = 6;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface CredentialErrors {
  email?: string;
  password?: string;
  confirm?: string;
}

/** Validate the form locally and return i18n keys for each invalid field. */
export function validateCredentials(
  mode: AuthMode,
  email: string,
  password: string,
  confirm: string,
): CredentialErrors {
  const errors: CredentialErrors = {};
  if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = 'auth.validation.emailInvalid';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = 'auth.validation.passwordTooShort';
  }
  if (mode === 'signUp' && confirm !== password) {
    errors.confirm = 'auth.validation.passwordMismatch';
  }
  return errors;
}

export interface AuthScreenProps {
  mode: AuthMode;
  onSuccess?: () => void;
  onSkip?: () => void;
  onSwitchMode?: () => void;
  testID?: string;
}

export function AuthScreen({
  mode,
  onSuccess,
  onSkip,
  onSwitchMode,
  testID = 'auth-screen',
}: AuthScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const signIn = useAuthStore((state) => state.signIn);
  const signUp = useAuthStore((state) => state.signUp);
  const signInWithGoogle = useAuthStore((state) => state.signInWithGoogle);
  const googleAvailable = isGoogleSignInConfigured();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<CredentialErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isSignUp = mode === 'signUp';
  const nestedControlBg = theme.isDark ? theme.colors.background : theme.colors.surface;

  const handleSubmit = async () => {
    const errors = validateCredentials(mode, email, password, confirm);
    setFieldErrors(errors);
    setSubmitError(null);
    if (Object.keys(errors).length > 0) {
      return;
    }
    setSubmitting(true);
    try {
      await (isSignUp ? signUp(email, password) : signIn(email, password));
      onSuccess?.();
    } catch (error) {
      setSubmitError(`auth.errors.${toAuthError(error).code}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setSubmitError(null);
    setSubmitting(true);
    try {
      if (await signInWithGoogle()) {
        onSuccess?.();
      }
    } catch (error) {
      const authError = toAuthError(error);
      // The Google account's email already has a password: sign in with it to link both.
      const pendingEmail = authError.code === 'account-exists' ? pendingGoogleLinkEmail() : null;
      if (pendingEmail) setEmail(pendingEmail);
      setSubmitError(`auth.errors.${authError.code}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={[
            styles.content,
            {
              paddingHorizontal: layoutSpacing.screenHorizontal,
              paddingVertical: theme.spacing.xxl,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={fontScaleLimits.heading}
            style={[theme.typography.screenTitle, { color: theme.colors.textPrimary }]}
            testID="auth-title"
          >
            {t(isSignUp ? 'auth.signUpTitle' : 'auth.signInTitle')}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[
              theme.typography.callout,
              {
                color: theme.colors.textSecondary,
                marginTop: theme.spacing.xs,
                marginBottom: theme.spacing.xxl,
              },
            ]}
          >
            {t(isSignUp ? 'auth.signUpSubtitle' : 'auth.signInSubtitle')}
          </Text>

          <TextField
            label={t('auth.email')}
            value={email}
            onChangeText={setEmail}
            placeholder={t('auth.emailPlaceholder')}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            editable={!submitting}
            error={fieldErrors.email ? t(fieldErrors.email) : null}
            testID="auth-email-input"
          />
          <TextField
            label={t('auth.password')}
            hint={t('auth.passwordHint')}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoComplete={isSignUp ? 'new-password' : 'current-password'}
            textContentType={isSignUp ? 'newPassword' : 'password'}
            returnKeyType={isSignUp ? 'next' : 'done'}
            onSubmitEditing={isSignUp ? undefined : () => void handleSubmit()}
            editable={!submitting}
            error={fieldErrors.password ? t(fieldErrors.password) : null}
            testID="auth-password-input"
          />
          {isSignUp ? (
            <TextField
              label={t('auth.confirmPassword')}
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="done"
              onSubmitEditing={() => void handleSubmit()}
              editable={!submitting}
              error={fieldErrors.confirm ? t(fieldErrors.confirm) : null}
              testID="auth-confirm-input"
            />
          ) : null}

          {submitError ? (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.status.act.main, marginBottom: theme.spacing.md },
              ]}
              testID="auth-submit-error"
            >
              {t(submitError)}
            </Text>
          ) : null}

          <Button
            title={t(isSignUp ? 'auth.signUp' : 'auth.signIn')}
            onPress={() => void handleSubmit()}
            loading={submitting}
            disabled={submitting}
            fullWidth
            size="footer"
            testID="auth-submit-btn"
          />

          {googleAvailable ? (
            <View style={{ marginTop: theme.spacing.md }}>
              <Button
                title={t('auth.continueWithGoogle')}
                onPress={() => void handleGoogle()}
                variant="tonal"
                loading={submitting}
                disabled={submitting}
                fullWidth
                size="footer"
                testID="auth-google-btn"
              />
            </View>
          ) : null}

          {onSwitchMode ? (
            <Pressable
              onPress={onSwitchMode}
              accessibilityRole="link"
              accessibilityLabel={t(isSignUp ? 'auth.toSignIn' : 'auth.toSignUp')}
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              style={styles.link}
              testID="auth-switch-mode-btn"
            >
              <Text
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.compactAction, { color: theme.colors.primary }]}
              >
                {t(isSignUp ? 'auth.toSignIn' : 'auth.toSignUp')}
              </Text>
            </Pressable>
          ) : null}

          <Card
            variant="tonal"
            style={[styles.offlineCard, { marginTop: theme.spacing.xxl }]}
            testID="auth-offline-note"
          >
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                { color: theme.colors.textSecondary, marginBottom: onSkip ? theme.spacing.md : 0 },
              ]}
            >
              {t('auth.offlineNote')}
            </Text>
            {onSkip ? (
              <Button
                title={t('auth.skip')}
                onPress={onSkip}
                variant="tonal"
                disabled={submitting}
                fullWidth
                style={{ backgroundColor: nestedControlBg }}
                testID="auth-skip-btn"
              />
            ) : null}
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export type SignInScreenProps = Omit<AuthScreenProps, 'mode'>;

export function SignInScreen(props: SignInScreenProps): React.JSX.Element {
  return <AuthScreen mode="signIn" testID="sign-in-screen" {...props} />;
}

export function SignUpScreen(props: SignInScreenProps): React.JSX.Element {
  return <AuthScreen mode="signUp" testID="sign-up-screen" {...props} />;
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  link: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  offlineCard: {
    padding: 16,
  },
});

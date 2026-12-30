import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Icon } from '@/components/ui';
import { diag, type DiagnosticsLogger } from '@/diagnostics';
import { layoutSpacing, useTheme } from '@/theme';

export interface ErrorBoundaryProps {
  children: React.ReactNode;
  logger?: DiagnosticsLogger;
  onReset?: () => void;
  testID?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

interface ErrorFallbackProps {
  onReset: () => void;
  testID?: string | undefined;
}

function ErrorFallback({
  onReset,
  testID = 'error-boundary-fallback',
}: ErrorFallbackProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <View
        style={[
          styles.content,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            gap: theme.spacing.lg,
          },
        ]}
      >
        <View
          style={[
            styles.iconBadge,
            {
              backgroundColor: theme.colors.status.act.background,
              borderRadius: theme.radii.pill,
            },
          ]}
        >
          <Icon name="alert-circle-outline" size={36} color={theme.colors.status.act.main} />
        </View>

        <Text
          accessibilityRole="header"
          style={[
            theme.typography.screenTitle,
            styles.centered,
            { color: theme.colors.textPrimary },
          ]}
        >
          {t('errorBoundary.title')}
        </Text>

        <Text
          style={[theme.typography.body, styles.centered, { color: theme.colors.textSecondary }]}
        >
          {t('errorBoundary.description')}
        </Text>

        <View style={styles.actions}>
          <Button
            title={t('errorBoundary.retry')}
            onPress={onReset}
            variant="primary"
            size="footer"
            fullWidth
            testID="error-boundary-retry-btn"
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

/**
 * Root React ErrorBoundary that captures render/lifecycle crashes, logs their stack trace
 * to offline diagnostics, and shows a localized recovery screen without closing the app.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const logger = this.props.logger ?? diag;
    try {
      logger.error('react_error_boundary', error, {
        component_stack: info.componentStack ?? '',
      });
      void logger.flush();
    } catch {
      // Diagnostics must never throw inside componentDidCatch.
    }
  }

  private readonly handleReset = (): void => {
    const logger = this.props.logger ?? diag;
    try {
      logger.event('error_boundary_reset');
    } catch {
      // Never throw.
    }
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  override render(): React.JSX.Element | React.ReactNode {
    if (this.state.hasError) {
      return <ErrorFallback onReset={this.handleReset} testID={this.props.testID} />;
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadge: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    textAlign: 'center',
  },
  actions: {
    width: '100%',
    marginTop: 8,
  },
});

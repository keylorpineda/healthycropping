import React, { useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card } from '@/components/ui';
import { diag, exportDiagnosticLogs } from '@/diagnostics';
import { fontScaleLimits, useTheme } from '@/theme';

/** Hidden maintenance block in Settings > About; revealed by tapping the version 5 times. */
export function DiagnosticsCard(): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const [enabled, setEnabled] = useState<boolean>(() => diag.isEnabled());
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<boolean>(false);

  const toggle = (next: boolean) => {
    diag.setEnabled(next);
    setEnabled(next);
  };

  const exportLogs = () => {
    setBusy(true);
    setMessage(null);
    void exportDiagnosticLogs().then((result) => {
      setBusy(false);
      setMessage(result === 'shared' ? null : t(`settings.diagnostics.result.${result}`));
    });
  };

  const deleteLogs = () =>
    Alert.alert(
      t('settings.diagnostics.deleteConfirmTitle'),
      t('settings.diagnostics.deleteBody'),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void diag.clearLogs().then(() => setMessage(t('settings.diagnostics.deleted')));
          },
        },
      ],
    );

  return (
    <Card variant="tonal" style={styles.card} testID="settings-diagnostics-card">
      <Text
        maxFontSizeMultiplier={fontScaleLimits.heading}
        style={[theme.typography.itemTitle, { color: theme.colors.textPrimary }]}
      >
        {t('settings.diagnostics.title')}
      </Text>
      <Text
        maxFontSizeMultiplier={fontScaleLimits.body}
        style={[theme.typography.cardBody, { color: theme.colors.textSecondary }]}
      >
        {t('settings.diagnostics.description')}
      </Text>
      <View style={styles.switchRow}>
        <Text
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[
            theme.typography.alertTitle,
            styles.switchLabel,
            { color: theme.colors.textPrimary },
          ]}
        >
          {t('settings.diagnostics.record')}
        </Text>
        <Switch
          value={enabled}
          onValueChange={toggle}
          accessibilityLabel={t('settings.diagnostics.record')}
          testID="diagnostics-switch"
        />
      </View>
      <Button
        title={t('settings.diagnostics.export')}
        onPress={exportLogs}
        loading={busy}
        disabled={busy}
        variant="tonal"
        size="md"
        fullWidth
        style={styles.action}
        testID="diagnostics-export-btn"
      />
      <Button
        title={t('settings.diagnostics.delete')}
        onPress={deleteLogs}
        variant="text"
        size="md"
        fullWidth
        style={styles.action}
        testID="diagnostics-delete-btn"
      />
      {message ? (
        <Text
          accessibilityLiveRegion="polite"
          maxFontSizeMultiplier={fontScaleLimits.body}
          style={[theme.typography.caption, styles.action, { color: theme.colors.textSecondary }]}
          testID="diagnostics-message"
        >
          {message}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 16 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 12,
  },
  switchLabel: { flex: 1 },
  action: { marginTop: 8 },
});

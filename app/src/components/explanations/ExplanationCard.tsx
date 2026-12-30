import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Card, Skeleton } from '@/components/ui';
import { FEATURES } from '@/constants/features';
import { type ExplanationKey } from '@/db';
import { useExplanation, type UseExplanationOptions } from '@/services/explanations';
import { useTheme } from '@/theme';

import { CitationBadge } from './CitationBadge';

export interface ExplanationCardProps extends UseExplanationOptions {
  /** Diagnosis to explain; nothing is rendered when null (healthy or low confidence). */
  explanationKey: ExplanationKey | null;
  testID?: string;
}

/** Grounded AI explanation with next steps and cited sources, loaded online or from SQLite. */
export function ExplanationCard({
  explanationKey,
  testID = 'explanation-card',
  ...options
}: ExplanationCardProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const theme = useTheme();
  const explanationsEnabled = FEATURES.explanations;
  const query = useExplanation(explanationsEnabled ? explanationKey : null, options);

  if (!explanationsEnabled || !explanationKey) {
    return null;
  }

  const muted = [theme.typography.cardBody, { color: theme.colors.textSecondary }];

  let body: React.ReactNode;
  if (query.isPending) {
    body = (
      <View testID={`${testID}-loading`} accessibilityLabel={t('explanation.loading')}>
        <Skeleton height={14} style={styles.skeletonLine} />
        <Skeleton height={14} width="92%" style={styles.skeletonLine} />
        <Skeleton height={14} width="70%" style={styles.skeletonLine} />
      </View>
    );
  } else if (query.isError) {
    const reason = query.error.reason;
    const canRetry = reason === 'offline' || reason === 'unavailable' || reason === 'rateLimited';
    body = (
      <View testID={`${testID}-error-${reason}`}>
        <Text style={muted}>{t(`explanation.errors.${reason}`)}</Text>
        {canRetry && (
          <View style={styles.retry}>
            <Button
              title={t('common.retry')}
              onPress={() => void query.refetch()}
              variant="tonal"
              size="sm"
              style={{ backgroundColor: theme.colors.surface }}
              testID={`${testID}-retry-btn`}
            />
          </View>
        )}
      </View>
    );
  } else {
    const { explanation, source } = query.data;
    if (!explanation.covered) {
      body = (
        <Text style={muted} testID={`${testID}-declined`}>
          {t(`explanation.declined.${explanation.declined_reason ?? 'not_covered'}`)}
        </Text>
      );
    } else {
      body = (
        <View testID={`${testID}-content`}>
          <Text
            style={[theme.typography.cardBody, { color: theme.colors.textPrimary }]}
            testID={`${testID}-summary`}
          >
            {explanation.summary}
          </Text>

          {explanation.next_steps.length > 0 && (
            <View style={styles.section}>
              <Text
                style={[
                  theme.typography.alertTitle,
                  { color: theme.colors.textPrimary, marginBottom: 6 },
                ]}
              >
                {t('explanation.nextSteps')}
              </Text>
              {explanation.next_steps.map((step, index) => (
                <Text
                  key={`${index}-${step}`}
                  style={[muted, styles.step]}
                  testID={`${testID}-step-${index}`}
                >
                  {`${index + 1}. ${step}`}
                </Text>
              ))}
            </View>
          )}

          <View style={styles.section}>
            <Text
              style={[
                theme.typography.alertTitle,
                { color: theme.colors.textPrimary, marginBottom: 6 },
              ]}
            >
              {t('explanation.sources')}
            </Text>
            <View style={styles.badges}>
              {explanation.citations.map((citation, index) => (
                <CitationBadge
                  key={`${citation.url}-${citation.section}`}
                  citation={citation}
                  testID={`${testID}-citation-${index}`}
                />
              ))}
            </View>
          </View>

          <Text
            style={[theme.typography.caption, styles.note, { color: theme.colors.textTertiary }]}
            testID={`${testID}-disclaimer`}
          >
            {t('explanation.disclaimer')}
          </Text>
          {source === 'cache' && (
            <Text
              style={[theme.typography.caption, { color: theme.colors.textTertiary }]}
              testID={`${testID}-offline-copy`}
            >
              {t('explanation.savedOffline')}
            </Text>
          )}
          {source === 'scan' && (
            <Text
              style={[theme.typography.caption, { color: theme.colors.textTertiary }]}
              testID={`${testID}-scan-copy`}
            >
              {explanation.language === explanationKey.language
                ? t('explanation.savedWithScan')
                : t('explanation.savedWithScanOtherLanguage', {
                    language: t(`explanation.languages.${explanation.language}`),
                  })}
            </Text>
          )}
        </View>
      );
    }
  }

  return (
    <Card variant="tonal" testID={testID}>
      <Text
        style={[theme.typography.alertTitle, { color: theme.colors.textPrimary, marginBottom: 8 }]}
      >
        {t('explanation.title')}
      </Text>
      {body}
    </Card>
  );
}

const styles = StyleSheet.create({
  skeletonLine: {
    marginBottom: 8,
  },
  retry: {
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  section: {
    marginTop: 14,
  },
  step: {
    marginBottom: 4,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  note: {
    marginTop: 14,
    marginBottom: 4,
    lineHeight: 16,
  },
});

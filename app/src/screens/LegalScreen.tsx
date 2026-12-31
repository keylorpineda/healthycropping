import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppBar } from '@/components/ui';
import { getLegalDocument, type LegalDocumentKey } from '@/constants/legal';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';

export interface LegalScreenProps {
  document: LegalDocumentKey;
  onBack?: () => void;
  testID?: string;
}

/**
 * Offline screen for bundled legal documents (`/privacy` and `/terms`, #236).
 * Renders structured headings, paragraphs, and bullets generated from `docs/legal/*.md`
 * in the active app language without network access.
 */
export function LegalScreen({ document, onBack, testID }: LegalScreenProps): React.JSX.Element {
  const { i18n } = useTranslation();
  const theme = useTheme();
  const content = getLegalDocument(document, i18n.language);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right', 'bottom']}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID ?? `legal-screen-${document}`}
    >
      <AppBar
        title={content.title}
        titleTestID="legal-title"
        onBack={onBack}
        backTestID="legal-back-btn"
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingTop: layoutSpacing.scrollTop,
            paddingBottom: layoutSpacing.scrollBottom,
          },
        ]}
        showsVerticalScrollIndicator
        testID="legal-scroll"
      >
        {content.blocks.map((block, index) => {
          if (block.type === 'heading') {
            return (
              <Text
                key={`heading-${index}`}
                accessibilityRole="header"
                selectable
                maxFontSizeMultiplier={fontScaleLimits.heading}
                style={[
                  theme.typography.sectionTitle,
                  styles.heading,
                  index === 0 ? styles.firstHeading : undefined,
                  { color: theme.colors.textPrimary },
                ]}
                testID={`legal-heading-${index}`}
              >
                {block.text}
              </Text>
            );
          }

          if (block.type === 'bullet') {
            return (
              <View key={`bullet-${index}`} style={styles.bulletRow}>
                <Text
                  importantForAccessibility="no"
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[
                    theme.typography.body,
                    styles.bulletGlyph,
                    { color: theme.colors.textSecondary },
                  ]}
                >
                  -
                </Text>
                <Text
                  selectable
                  maxFontSizeMultiplier={fontScaleLimits.body}
                  style={[
                    theme.typography.body,
                    styles.bulletText,
                    { color: theme.colors.textPrimary },
                  ]}
                  testID={`legal-block-${index}`}
                >
                  {block.text}
                </Text>
              </View>
            );
          }

          return (
            <Text
              key={`paragraph-${index}`}
              selectable
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[theme.typography.body, styles.paragraph, { color: theme.colors.textPrimary }]}
              testID={`legal-block-${index}`}
            >
              {block.text}
            </Text>
          );
        })}
      </ScrollView>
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
  heading: {
    marginTop: 20,
    marginBottom: 8,
  },
  firstHeading: {
    marginTop: 4,
  },
  paragraph: {
    marginBottom: 10,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
    paddingLeft: 4,
  },
  bulletGlyph: {
    marginRight: 8,
  },
  bulletText: {
    flex: 1,
    minWidth: 0,
  },
});

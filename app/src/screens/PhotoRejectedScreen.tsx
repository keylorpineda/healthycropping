import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Image as ExpoImage } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PhotoTipsSheet } from '@/components/camera';
import { AppBar, Button, Card, Icon } from '@/components/ui';
import { fontScaleLimits, layoutSpacing, useTheme } from '@/theme';
import { type SupportedCrop } from '@/version';

import bananaExamplePhoto from '../../assets/images/crops/banana.jpg';
import cacaoExamplePhoto from '../../assets/images/crops/cacao.jpg';
import coffeeExamplePhoto from '../../assets/images/crops/coffee.jpg';

export const CROP_EXAMPLE_PHOTOS: Record<SupportedCrop, number> = {
  coffee: coffeeExamplePhoto,
  cacao: cacaoExamplePhoto,
  banana: bananaExamplePhoto,
};

export interface PhotoRejectedScreenProps {
  crop: SupportedCrop;
  imageUri: string;
  onRetake: () => void;
  onBack: () => void;
  testID?: string;
}

const COMPARISON_HEIGHT = 126;
const COMPARISON_BADGE_SIZE = 24;

export function PhotoRejectedScreen({
  crop,
  imageUri,
  onRetake,
  onBack,
  testID = 'photo-rejected-screen',
}: PhotoRejectedScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const [showTips, setShowTips] = useState<boolean>(false);

  useEffect(() => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  }, []);

  const cropLabel = t(`crops.${crop}`);

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: theme.colors.background }]}
      testID={testID}
    >
      <AppBar
        title={t('photoRejected.header')}
        subtitle={cropLabel}
        onBack={onBack}
        backTestID="photo-rejected-back-btn"
        titleTestID="photo-rejected-header"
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
        <View style={styles.headingBlock}>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.heading}
            accessibilityRole="header"
            style={[theme.typography.screenTitle, { color: theme.colors.textPrimary }]}
            testID="photo-rejected-title"
          >
            {t(`photoRejected.titles.${crop}`)}
          </Text>
          <Text
            maxFontSizeMultiplier={fontScaleLimits.body}
            style={[theme.typography.callout, { color: theme.colors.textSecondary }]}
            testID="photo-rejected-subtitle"
          >
            {t(`photoRejected.guidance.${crop}`)}
          </Text>
        </View>

        <View style={styles.comparisonRow} testID="photo-rejected-comparison">
          <View style={styles.comparisonCol}>
            <View
              style={[
                styles.comparisonFrame,
                {
                  borderRadius: theme.radii.tonalBox,
                  backgroundColor: theme.colors.tonal,
                },
              ]}
            >
              <ExpoImage
                source={{ uri: imageUri }}
                style={styles.comparisonImage}
                contentFit="cover"
                cachePolicy="none"
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('photoRejected.yourPhotoLabel')}
                testID="photo-rejected-user-image"
              />
            </View>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.eyebrow, { color: theme.colors.textSecondary }]}
              testID="photo-rejected-user-caption"
            >
              {t('photoRejected.yourPhoto')}
            </Text>
          </View>

          <View style={styles.comparisonCol}>
            <View
              style={[
                styles.comparisonFrame,
                {
                  borderRadius: theme.radii.tonalBox,
                  backgroundColor: theme.colors.tonal,
                },
              ]}
            >
              <ExpoImage
                source={CROP_EXAMPLE_PHOTOS[crop]}
                style={styles.comparisonImage}
                contentFit="cover"
                accessible
                accessibilityRole="image"
                accessibilityLabel={t('photoRejected.examplePhotoLabel', { crop: cropLabel })}
                testID="photo-rejected-example-image"
              />
              <View
                style={[
                  styles.comparisonBadge,
                  {
                    backgroundColor: theme.colors.status.healthy.main,
                    borderRadius: theme.radii.pill,
                  },
                ]}
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                testID="photo-rejected-example-badge"
              >
                <Icon name="check" size={14} color={theme.colors.overlay.badgeIcon} />
              </View>
            </View>
            <Text
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[theme.typography.eyebrow, { color: theme.colors.status.healthy.main }]}
              testID="photo-rejected-example-caption"
            >
              {t('photoRejected.examplePhoto', { crop: cropLabel })}
            </Text>
          </View>
        </View>

        <Card variant="tonal" testID="photo-rejected-crop-hint">
          <View style={styles.hintRow}>
            <Icon name="information-outline" size={18} color={theme.colors.textTertiary} />
            <Text
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                theme.typography.cardBody,
                styles.hintText,
                { color: theme.colors.textSecondary },
              ]}
            >
              {t('photoRejected.checkCrop', { crop: cropLabel })}
            </Text>
          </View>
        </Card>
      </ScrollView>

      <View
        style={[
          styles.footer,
          {
            borderTopWidth: layoutSpacing.hairlineWidth,
            borderTopColor: theme.colors.hairline,
            backgroundColor: theme.colors.background,
            paddingTop: layoutSpacing.lowconfFooterTop,
            paddingHorizontal: layoutSpacing.screenHorizontal,
            paddingBottom: layoutSpacing.lowconfFooterBottom,
            gap: layoutSpacing.lowconfFooterGap,
          },
        ]}
        testID="photo-rejected-footer"
      >
        <Button
          title={t('photoRejected.retake')}
          onPress={onRetake}
          variant="primary"
          size="footer"
          fullWidth
          testID="photo-rejected-retake-btn"
        />
        <Button
          title={t('photoRejected.tips')}
          onPress={() => setShowTips(true)}
          variant="tonal"
          size="footer"
          fullWidth
          testID="photo-rejected-tips-btn"
        />
      </View>

      <PhotoTipsSheet
        visible={showTips}
        crop={crop}
        onClose={() => setShowTips(false)}
        testID="photo-rejected-tips-sheet"
      />
    </SafeAreaView>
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
  headingBlock: {
    gap: 6,
  },
  comparisonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  comparisonCol: {
    flex: 1,
    gap: 6,
  },
  comparisonFrame: {
    width: '100%',
    height: COMPARISON_HEIGHT,
    overflow: 'hidden',
    position: 'relative',
  },
  comparisonImage: {
    width: '100%',
    height: '100%',
  },
  comparisonBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: COMPARISON_BADGE_SIZE,
    height: COMPARISON_BADGE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  hintText: {
    flex: 1,
  },
  footer: {
    width: '100%',
  },
});

import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button, Sheet } from '@/components/ui';
import {
  fontScaleLimits,
  fontSizes,
  fontWeights,
  layoutSpacing,
  useTheme,
  withFontFamily,
} from '@/theme';
import { type SupportedCrop } from '@/version';

export interface PhotoTipsSheetProps {
  visible: boolean;
  crop: SupportedCrop;
  onClose: () => void;
  testID?: string;
}

/**
 * Crop-specific capture tips bottom sheet (v7 Spec 2.3):
 * Uses the Sheet primitive (surface, radius 24 top, 20/20/28 padding, 14 gap),
 * 18 bold header + "Cerrar" text button, numbered tip lines, and primary "Entendido" CTA.
 */
export function PhotoTipsSheet({
  visible,
  crop,
  onClose,
  testID = 'photo-tips-sheet',
}: PhotoTipsSheetProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  const title = t(`photoTips.${crop}.title`);
  const tips = [
    { num: '1', text: t(`photoTips.${crop}.tip1`) },
    { num: '2', text: t(`photoTips.${crop}.tip2`) },
    { num: '3', text: t(`photoTips.${crop}.tip3`) },
  ];

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title}
      closeLabel={t('common.close')}
      testID={testID}
    >
      <View style={[styles.container, { gap: layoutSpacing.sheetGap }]}>
        <View style={styles.tipsList}>
          {tips.map((item) => (
            <Text
              key={item.num}
              maxFontSizeMultiplier={fontScaleLimits.body}
              style={[
                withFontFamily('body', fontWeights.regular),
                styles.tipText,
                { color: theme.colors.textSecondary },
              ]}
              testID={`${testID}-tip-${item.num}`}
            >
              {`${item.num}. ${item.text}`}
            </Text>
          ))}
        </View>

        <Button
          title={t('camera.tipsUnderstood')}
          onPress={onClose}
          variant="primary"
          size="md"
          fullWidth
          testID={`${testID}-confirm-btn`}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: 4,
  },
  tipsList: {
    gap: 10,
  },
  tipText: {
    fontSize: fontSizes.alertTitle,
    lineHeight: 20,
  },
});

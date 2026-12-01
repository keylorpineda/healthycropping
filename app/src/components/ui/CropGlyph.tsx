import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { useTheme } from '@/theme';
import type { SupportedCrop } from '@/version';

/* eslint-disable @typescript-eslint/no-require-imports -- static assets for Metro */
export const CROP_IMAGE_SOURCES: Record<SupportedCrop, number> = {
  coffee: require('../../../assets/crops/coffee.png') as number,
  cacao: require('../../../assets/crops/cacao.png') as number,
  banana: require('../../../assets/crops/banana.png') as number,
};
/* eslint-enable @typescript-eslint/no-require-imports */

export interface CropGlyphProps {
  crop: SupportedCrop;
  /** Glyph size in dp. */
  size?: number | undefined;
  /** Glyph tint; defaults to the crop accent. */
  color?: string | undefined;
  /** Draws the glyph on a soft round badge of the crop's subtle color. */
  badge?: boolean | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

/** Monochrome crop symbol (coffee bean, cacao pod, banana) tinted with crop colors. */
export function CropGlyph({
  crop,
  size = 24,
  color,
  badge = false,
  testID,
  style,
}: CropGlyphProps): React.JSX.Element {
  const theme = useTheme();
  const tint = color ?? theme.colors.crops[crop].accent;
  const image = (
    <Image
      source={CROP_IMAGE_SOURCES[crop]}
      style={{ width: size, height: size }}
      tintColor={tint}
      contentFit="contain"
      accessible={false}
    />
  );
  if (!badge) {
    return (
      <View style={style} testID={testID} importantForAccessibility="no-hide-descendants">
        {image}
      </View>
    );
  }
  const box = Math.round(size * 1.75);
  return (
    <View
      style={[
        styles.badge,
        {
          width: box,
          height: box,
          borderRadius: box / 2,
          backgroundColor: theme.colors.crops[crop].accentSubtle,
        },
        style,
      ]}
      testID={testID}
      importantForAccessibility="no-hide-descendants"
    >
      {image}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

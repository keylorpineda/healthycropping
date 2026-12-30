import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';

import { CROP_IMAGE_SOURCES, Icon } from '@/components/ui';
import { isCropAvailable } from '@/ml/registry';
import { fontScaleLimits, fontWeights, useReducedMotion, useTheme, withFontFamily } from '@/theme';
import { SUPPORTED_CROPS, type SupportedCrop } from '@/version';

export interface CropPickerProps {
  value: SupportedCrop;
  onChange: (crop: SupportedCrop) => void;
  testID?: string | undefined;
}

const TILE_HEIGHT = 140;
const TILE_GAP = 10;
const CHECK_RING_SIZE = 22;
const CHECK_ICON_SIZE = 12;

/**
 * 3-column photographic crop selector (v7 Spec 2.2 & Section 3):
 * 140 dp radius-18 tiles with bundled crop images, stacked bottom dark scrim,
 * selected elevation/lift + 22 dp top-right check ring, and dimmed unselected state.
 */
export function CropPicker({
  value,
  onChange,
  testID = 'crop-chips-row',
}: CropPickerProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" testID={testID}>
      {SUPPORTED_CROPS.map((crop) => {
        const available = isCropAvailable(crop);
        const selected = value === crop;
        const label = t(`crops.${crop}`);
        const subLabel = available ? t(`cropParts.${crop}`) : t('home.cropComingSoon');

        return (
          <Pressable
            key={crop}
            onPress={() => {
              if (!available) return;
              void Haptics.selectionAsync();
              onChange(crop);
            }}
            disabled={!available}
            accessibilityRole="radio"
            accessibilityLabel={`${label}, ${subLabel}`}
            accessibilityState={{ selected, checked: selected, disabled: !available }}
            style={({ pressed }) => [
              styles.tileOuter,
              {
                borderRadius: theme.radii.cropTile,
                backgroundColor: theme.colors.overlay.cropTileFallback,
                opacity: !available ? 0.6 : pressed ? 0.92 : 1,
                transform: selected && !reduceMotion ? [{ translateY: -2 }] : [],
              },
              selected ? theme.elevation.brandAction : theme.elevation.none,
            ]}
            testID={`crop-chip-${crop}`}
          >
            <View
              style={[
                styles.tileClip,
                {
                  borderRadius: theme.radii.cropTile,
                  backgroundColor: theme.colors.overlay.cropTileFallback,
                },
              ]}
            >
              <Image
                source={CROP_IMAGE_SOURCES[crop]}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                accessible={false}
                testID={`crop-chip-${crop}-image`}
              />

              {!selected ? (
                <View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    { backgroundColor: theme.colors.overlay.cropUnselectedDim },
                  ]}
                  testID={`crop-chip-${crop}-dim`}
                />
              ) : null}

              {/* Stacked translucent overlays approximating the Spec 1.2 bottom gradient scrim */}
              <View
                pointerEvents="none"
                style={[styles.scrimTop, { backgroundColor: theme.colors.overlay.cropScrimTop }]}
              />
              <View
                pointerEvents="none"
                style={[styles.scrimMid, { backgroundColor: theme.colors.overlay.cropScrimMid }]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.scrimBottom,
                  { backgroundColor: theme.colors.overlay.cropScrimBottom },
                ]}
              />

              {selected ? (
                <View
                  pointerEvents="none"
                  style={[
                    styles.checkRing,
                    {
                      backgroundColor: theme.colors.primary,
                      borderColor: theme.colors.background,
                      borderRadius: theme.radii.pill,
                    },
                  ]}
                  testID={`crop-chip-${crop}-check`}
                >
                  <Icon
                    name="check"
                    size={CHECK_ICON_SIZE}
                    color={theme.colors.overlay.badgeIcon}
                  />
                </View>
              ) : null}

              <View style={styles.captionBox}>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[theme.typography.tileTitle, { color: theme.colors.overlay.cropTileText }]}
                >
                  {label}
                </Text>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={fontScaleLimits.control}
                  style={[
                    theme.typography.tabLabel,
                    withFontFamily('body', fontWeights.regular),
                    styles.subLabel,
                    { color: theme.colors.overlay.cropTileSubtitle },
                  ]}
                >
                  {subLabel}
                </Text>
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: TILE_GAP,
  },
  tileOuter: {
    flex: 1,
    height: TILE_HEIGHT,
  },
  tileClip: {
    flex: 1,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  scrimTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '62%',
  },
  scrimMid: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '44%',
  },
  scrimBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '28%',
  },
  checkRing: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: CHECK_RING_SIZE,
    height: CHECK_RING_SIZE,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionBox: {
    paddingVertical: 10,
    paddingHorizontal: 11,
  },
  subLabel: {
    marginTop: 2,
  },
});

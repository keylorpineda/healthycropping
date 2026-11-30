import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Haptics from 'expo-haptics';

import { CropGlyph, Icon } from '@/components/ui';
import { isCropAvailable } from '@/ml/registry';
import { fontScaleLimits, useTheme } from '@/theme';
import { SUPPORTED_CROPS, type SupportedCrop } from '@/version';

export interface CropPickerProps {
  value: SupportedCrop;
  onChange: (crop: SupportedCrop) => void;
  testID?: string | undefined;
}

/**
 * Three equal tiles (one per crop) that always fit one row: the label truncates and
 * "coming soon" moves to its own line instead of widening the tile.
 */
export function CropPicker({
  value,
  onChange,
  testID = 'crop-chips-row',
}: CropPickerProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View style={styles.row} accessibilityRole="radiogroup" testID={testID}>
      {SUPPORTED_CROPS.map((crop, index) => {
        const available = isCropAvailable(crop);
        const selected = value === crop;
        const accent = theme.colors.crops[crop];
        const label = t(`crops.${crop}`);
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
            accessibilityLabel={available ? label : `${label}, ${t('home.cropComingSoon')}`}
            accessibilityState={{ selected, checked: selected, disabled: !available }}
            android_ripple={{ color: theme.colors.border }}
            style={({ pressed }) => [
              styles.tile,
              {
                marginLeft: index === 0 ? 0 : theme.spacing.sm,
                borderRadius: theme.radii.lg,
                backgroundColor: selected ? accent.accentSubtle : theme.colors.surface,
                borderColor: selected ? accent.accent : theme.colors.border,
                borderWidth: selected ? 2 : 1,
                opacity: !available ? 0.55 : pressed ? 0.85 : 1,
              },
              selected ? theme.elevation.sm : null,
            ]}
            testID={`crop-chip-${crop}`}
          >
            {selected ? (
              <View style={[styles.check, { backgroundColor: accent.accent }]}>
                <Icon name="check" size={12} color={theme.colors.textInverse} />
              </View>
            ) : null}
            <CropGlyph
              crop={crop}
              size={26}
              badge
              style={selected ? { backgroundColor: theme.colors.surface } : undefined}
            />
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={fontScaleLimits.control}
              style={[
                theme.typography.subheadMedium,
                styles.label,
                {
                  color: selected ? accent.badgeText : theme.colors.textPrimary,
                  fontWeight: selected ? '700' : '600',
                },
              ]}
            >
              {label}
            </Text>
            {!available ? (
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={fontScaleLimits.control}
                style={[theme.typography.caption, { color: theme.colors.textTertiary }]}
              >
                {t('home.cropComingSoon')}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
  },
  tile: {
    flex: 1,
    minHeight: 96,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  check: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    marginTop: 8,
    textAlign: 'center',
  },
});

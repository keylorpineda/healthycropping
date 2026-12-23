import React, { useEffect } from 'react';
import {
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  StyleSheet,
  Text,
  type TextStyle,
  View,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { layoutSpacing, useReducedMotion, useTheme } from '@/theme';

export type CropType = 'coffee' | 'cacao' | 'banana';
export type ChipTone = 'primary' | 'inverse';

export interface ChipProps {
  label: string;
  selected?: boolean;
  tone?: ChipTone;
  onPress?: (event: GestureResponderEvent) => void;
  crop?: CropType;
  icon?: React.ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Chip({
  label,
  selected = false,
  tone = 'primary',
  onPress,
  crop,
  icon,
  disabled = false,
  accessibilityLabel,
  testID,
  style,
  textStyle,
}: ChipProps): React.JSX.Element {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressedOpacity = useSharedValue(1);
  const disabledOpacity = useSharedValue(disabled ? 0.5 : 1);

  useEffect(() => {
    disabledOpacity.value = disabled ? 0.5 : 1;
  }, [disabled, disabledOpacity]);

  const handlePressIn = () => {
    if (disabled) return;
    if (reduceMotion) {
      pressedOpacity.value = 0.72;
    } else {
      scale.value = withTiming(0.97, { duration: theme.motion.duration.press });
    }
  };

  const handlePressOut = () => {
    if (disabled) return;
    if (reduceMotion) {
      pressedOpacity.value = 1;
    } else {
      scale.value = withTiming(1, { duration: theme.motion.duration.press });
    }
  };

  const handlePress = (e: GestureResponderEvent) => {
    if (disabled) return;
    void Haptics.selectionAsync();
    onPress?.(e);
  };

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: disabledOpacity.value * pressedOpacity.value,
    transform: [{ scale: scale.value }],
  }));

  // Resolve borderless v7 ctrl-btn colors
  let backgroundColor: string = theme.colors.tonal;
  let textColor: string = theme.colors.textPrimary;

  if (selected) {
    if (tone === 'inverse') {
      backgroundColor = theme.colors.textPrimary;
      textColor = theme.colors.background;
    } else if (crop === 'coffee') {
      backgroundColor = theme.colors.crops.coffee.accent;
      textColor = theme.colors.textInverse;
    } else if (crop === 'cacao') {
      backgroundColor = theme.colors.crops.cacao.accent;
      textColor = theme.colors.textInverse;
    } else if (crop === 'banana') {
      backgroundColor = theme.colors.crops.banana.accent;
      textColor = theme.colors.textInverse;
    } else {
      backgroundColor = theme.colors.primary;
      textColor = theme.colors.onPrimary;
    }
  }

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{
        selected,
        checked: selected,
        disabled,
      }}
      disabled={disabled}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.touchTarget,
        { minHeight: layoutSpacing.chipTouchHeight },
        animatedStyle,
        ...(style ? [style] : []),
      ]}
    >
      <View
        testID={testID ? `${testID}-pill` : undefined}
        style={[
          styles.pill,
          {
            minHeight: layoutSpacing.chipMinHeight,
            paddingVertical: theme.spacing.sm,
            paddingHorizontal: layoutSpacing.chipPaddingHorizontal,
            borderRadius: theme.radii.pill,
            backgroundColor,
          },
        ]}
      >
        <View style={[styles.contentRow, { gap: theme.spacing.xs }]}>
          {icon ?? null}
          <Text style={[theme.typography.chipLabel, { color: textColor }, textStyle]}>{label}</Text>
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  // The pressable fills the 48 dp touch target; the pill inside keeps the compact look.
  touchTarget: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    alignSelf: 'flex-start',
  },
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

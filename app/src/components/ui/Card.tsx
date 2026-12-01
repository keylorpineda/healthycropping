import React from 'react';
import {
  type AccessibilityRole,
  type GestureResponderEvent,
  Pressable,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { layoutSpacing, useReducedMotion, useTheme } from '@/theme';

export type CardVariant = 'tonal' | 'elevated' | 'surface' | 'outlined' | 'flat';
export type CardPadding = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface CardProps {
  variant?: CardVariant;
  padding?: CardPadding;
  onPress?: (event: GestureResponderEvent) => void;
  children?: React.ReactNode;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Card({
  variant = 'tonal',
  padding,
  onPress,
  children,
  accessibilityLabel,
  accessibilityRole,
  accessibilityHint,
  testID,
  style,
}: CardProps): React.JSX.Element {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressedOpacity = useSharedValue(1);

  const handlePressIn = () => {
    if (!onPress) return;
    if (reduceMotion) {
      pressedOpacity.value = 0.8;
    } else {
      scale.value = withTiming(0.98, { duration: theme.motion.duration.press });
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePressOut = () => {
    if (!onPress) return;
    if (reduceMotion) {
      pressedOpacity.value = 1;
    } else {
      scale.value = withTiming(1, { duration: theme.motion.duration.press });
    }
  };

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: pressedOpacity.value,
    transform: [{ scale: scale.value }],
  }));

  // Resolve borderless v7 surface styles (legacy 'outlined'/'flat' map to 'tonal')
  let variantStyle: ViewStyle;
  switch (variant) {
    case 'elevated':
      variantStyle = {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.card,
        padding: theme.spacing.lg,
        ...theme.elevation.card,
      };
      break;
    case 'surface':
      variantStyle = {
        backgroundColor: theme.colors.surface,
        borderRadius: theme.radii.button,
        padding: theme.spacing.md,
      };
      break;
    case 'tonal':
    case 'outlined':
    case 'flat':
    default:
      variantStyle = {
        backgroundColor: theme.colors.tonal,
        borderRadius: theme.radii.tonalBox,
        paddingVertical: layoutSpacing.tonalBoxVertical,
        paddingHorizontal: layoutSpacing.tonalBoxHorizontal,
      };
      break;
  }

  const paddingOverride: ViewStyle =
    padding === undefined
      ? {}
      : {
          padding: padding === 'none' ? theme.spacing.none : theme.spacing[padding],
          paddingVertical: undefined,
          paddingHorizontal: undefined,
        };

  const baseStyle: ViewStyle = {
    ...variantStyle,
    ...paddingOverride,
  };

  if (onPress) {
    return (
      <AnimatedPressable
        testID={testID}
        accessibilityRole={accessibilityRole ?? 'button'}
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={[
          styles.pressableBase,
          { minHeight: theme.spacing.massive },
          baseStyle,
          animatedStyle,
          ...(style ? [style] : []),
        ]}
      >
        {children}
      </AnimatedPressable>
    );
  }

  return (
    <View
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      style={[baseStyle, style]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pressableBase: {
    justifyContent: 'center',
  },
});

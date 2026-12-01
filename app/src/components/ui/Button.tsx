import React, { useEffect } from 'react';
import {
  ActivityIndicator,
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

import { layoutSpacing, palette, useReducedMotion, useTheme } from '@/theme';

export type ButtonVariant =
  'primary' | 'tonal' | 'text' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'large' | 'footer';
export type ButtonShape = 'rounded' | 'pill';

export interface ButtonProps {
  title?: string;
  children?: React.ReactNode;
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: ButtonShape;
  onPress?: (event: GestureResponderEvent) => void;
  disabled?: boolean;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function Button({
  title,
  children,
  variant = 'primary',
  size = 'md',
  shape = 'rounded',
  onPress,
  disabled = false,
  loading = false,
  icon,
  iconPosition = 'left',
  fullWidth = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
  style,
  textStyle,
}: ButtonProps): React.JSX.Element {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pressedOpacity = useSharedValue(1);
  const disabledOpacity = useSharedValue(disabled ? 0.5 : 1);

  useEffect(() => {
    disabledOpacity.value = disabled ? 0.5 : 1;
  }, [disabled, disabledOpacity]);

  const isInteractive = !disabled && !loading;

  const handlePressIn = () => {
    if (!isInteractive) return;
    if (reduceMotion) {
      pressedOpacity.value = 0.72;
    } else {
      scale.value = withTiming(0.97, { duration: theme.motion.duration.press });
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handlePressOut = () => {
    if (reduceMotion) {
      pressedOpacity.value = 1;
    } else {
      scale.value = withTiming(1, { duration: theme.motion.duration.press });
    }
  };

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: disabledOpacity.value * pressedOpacity.value,
    transform: [{ scale: scale.value }],
  }));

  // Resolve borderless v7 variant colors (legacy names mapped cleanly)
  let backgroundColor: string = theme.colors.primary;
  let textColor: string = theme.colors.onPrimary;

  switch (variant) {
    case 'primary':
      backgroundColor = theme.colors.primary;
      textColor = theme.colors.onPrimary;
      break;
    case 'tonal':
    case 'secondary':
    case 'outline':
      backgroundColor = theme.colors.tonal;
      textColor = theme.colors.textPrimary;
      break;
    case 'text':
    case 'ghost':
      backgroundColor = palette.transparent;
      textColor = theme.colors.textSecondary;
      break;
    case 'danger':
      backgroundColor = theme.colors.status.act.main;
      textColor = theme.colors.textInverse;
      break;
  }

  // Resolve size tokens (all enforce >= 48 dp touch target)
  let minHeight: number = layoutSpacing.buttonMinHeight;
  let paddingHorizontal: number = theme.spacing.lg;
  let paddingVertical: number = theme.spacing.sm;
  let typographyStyle: TextStyle = theme.typography.buttonLabel;

  switch (size) {
    case 'sm':
      minHeight = theme.spacing.massive;
      paddingHorizontal = theme.spacing.md;
      paddingVertical = theme.spacing.xs;
      typographyStyle = theme.typography.compactAction;
      break;
    case 'md':
      minHeight = layoutSpacing.buttonMinHeight;
      paddingHorizontal = theme.spacing.lg;
      paddingVertical = theme.spacing.sm;
      typographyStyle = theme.typography.buttonLabel;
      break;
    case 'footer':
      minHeight = layoutSpacing.buttonFooterMinHeight;
      paddingHorizontal = theme.spacing.lg;
      paddingVertical = theme.spacing.sm;
      typographyStyle = theme.typography.buttonLabel;
      break;
    case 'lg':
    case 'large':
      minHeight = layoutSpacing.buttonLargeMinHeight;
      paddingHorizontal = theme.spacing.xl;
      paddingVertical = theme.spacing.md;
      typographyStyle = theme.typography.buttonLabel;
      break;
  }

  const borderRadius = shape === 'pill' ? theme.radii.pill : theme.radii.button;

  const computedAccessibilityLabel =
    accessibilityLabel ||
    (typeof title === 'string' ? title : typeof children === 'string' ? children : undefined);

  return (
    <AnimatedPressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={computedAccessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        disabled: !isInteractive,
        busy: loading,
      }}
      disabled={!isInteractive}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.base,
        {
          minHeight,
          paddingHorizontal,
          paddingVertical,
          backgroundColor,
          borderRadius,
          alignSelf: fullWidth ? 'stretch' : 'auto',
        },
        animatedStyle,
        ...(style ? [style] : []),
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={textColor}
          testID={testID ? `${testID}-loading` : 'button-loading'}
        />
      ) : (
        <View style={[styles.contentRow, { gap: layoutSpacing.buttonGap }]}>
          {icon && iconPosition === 'left' ? icon : null}
          {title ? (
            <Text style={[typographyStyle, { color: textColor, textAlign: 'center' }, textStyle]}>
              {title}
            </Text>
          ) : (
            children
          )}
          {icon && iconPosition === 'right' ? icon : null}
        </View>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  base: {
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

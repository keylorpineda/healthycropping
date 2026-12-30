import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { fontWeights, useReducedMotion, useTheme, withFontFamily } from '@/theme';

import { Icon } from './Icon';
import { StatusDot, type StatusDotTone } from './StatusDot';

export type ToastVariant = 'success' | 'warning' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastProps {
  visible: boolean;
  message: string;
  title?: string;
  variant?: ToastVariant;
  durationMs?: number;
  onDismiss?: () => void;
  action?: ToastAction;
  testID?: string;
}

export function Toast({
  visible,
  message,
  title,
  variant = 'info',
  durationMs = 4000,
  onDismiss,
  action,
  testID,
}: ToastProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const opacity = useSharedValue(0);
  const translateY = useSharedValue(-20);

  // Trigger haptics and animations on visibility change
  useEffect(() => {
    if (visible) {
      if (variant === 'error') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      } else if (variant === 'warning') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } else if (variant === 'success') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }

      if (reduceMotion) {
        opacity.value = 1;
        translateY.value = 0;
      } else {
        opacity.value = withTiming(1, { duration: theme.motion.duration.fast });
        translateY.value = withSpring(0, theme.motion.spring.snappy);
      }

      // Auto-dismiss timer
      if (durationMs > 0 && onDismiss) {
        const timer = setTimeout(() => {
          onDismiss();
        }, durationMs);
        return () => clearTimeout(timer);
      }
    } else {
      if (reduceMotion) {
        opacity.value = 0;
        translateY.value = -20;
      } else {
        opacity.value = withTiming(0, { duration: theme.motion.duration.fast });
        translateY.value = withTiming(-20, { duration: theme.motion.duration.fast });
      }
    }
  }, [visible, variant, durationMs, onDismiss, reduceMotion, theme]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  if (!visible) return null;

  // Resolve variant accent color & status dot tone
  let accentColor: string = theme.colors.primary;
  let dotTone: StatusDotTone = 'healthy';
  switch (variant) {
    case 'success':
      accentColor = theme.colors.status.healthy.main;
      dotTone = 'healthy';
      break;
    case 'warning':
      accentColor = theme.colors.status.watch.main;
      dotTone = 'watch';
      break;
    case 'error':
      accentColor = theme.colors.status.act.main;
      dotTone = 'act';
      break;
    case 'info':
      accentColor = theme.colors.primary;
      dotTone = 'healthy';
      break;
  }

  return (
    <Animated.View
      testID={testID}
      accessibilityRole="alert"
      accessibilityLiveRegion={variant === 'error' ? 'assertive' : 'polite'}
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.surface,
          borderRadius: theme.radii.tonalBox,
          paddingLeft: theme.spacing.lg,
          paddingRight: theme.spacing.xs,
          paddingVertical: theme.spacing.sm,
          gap: theme.spacing.md,
        },
        theme.elevation.card,
        animatedStyle,
      ]}
    >
      <StatusDot tone={dotTone} size="md" />
      <View style={styles.textContainer}>
        {title ? (
          <Text
            style={[
              theme.typography.headline,
              { color: theme.colors.textPrimary, marginBottom: 2 },
            ]}
          >
            {title}
          </Text>
        ) : null}
        <Text style={[theme.typography.subhead, { color: theme.colors.textSecondary }]}>
          {message}
        </Text>
      </View>

      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={styles.actionButton}
        >
          <Text
            style={[
              theme.typography.callout,
              withFontFamily('body', fontWeights.bold),
              { color: accentColor },
            ]}
          >
            {action.label}
          </Text>
        </Pressable>
      ) : null}

      {onDismiss ? (
        <Pressable
          onPress={onDismiss}
          testID={testID ? `${testID}-dismiss` : 'toast-dismiss'}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.dismissButton}
        >
          <Icon name="close" size={18} color={theme.colors.textTertiary} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  textContainer: {
    flex: 1,
    paddingVertical: 4,
    justifyContent: 'center',
  },
  actionButton: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  dismissButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

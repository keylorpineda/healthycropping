import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { layoutSpacing, useReducedMotion, useTheme } from '@/theme';

import { Icon } from './Icon';

export interface SheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  /** Optional text label rendered instead of the close icon in the sheet header. */
  closeLabel?: string;
  children: React.ReactNode;
  testID?: string;
  accessibilityLabel?: string;
}

export function Sheet({
  visible,
  onClose,
  title,
  closeLabel,
  children,
  testID,
  accessibilityLabel,
}: SheetProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const backdropOpacity = useSharedValue(0);
  const translateY = useSharedValue(400);

  useEffect(() => {
    if (visible) {
      if (reduceMotion) {
        backdropOpacity.value = 1;
        translateY.value = 0;
      } else {
        backdropOpacity.value = withTiming(1, {
          duration: theme.motion.duration.fast,
        });
        translateY.value = withSpring(0, theme.motion.spring.gentle);
      }
    } else {
      if (reduceMotion) {
        backdropOpacity.value = 0;
        translateY.value = 400;
      } else {
        backdropOpacity.value = withTiming(0, {
          duration: theme.motion.duration.fast,
        });
        translateY.value = withTiming(400, {
          duration: theme.motion.duration.fast,
        });
      }
    }
  }, [visible, reduceMotion, theme]);

  const animatedBackdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const animatedContentStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Modal
      transparent
      visible={visible}
      onRequestClose={onClose}
      animationType="none"
      testID={testID}
      accessibilityViewIsModal
    >
      {/* Edge-to-edge Android windows no longer resize for the keyboard (#246). */}
      <KeyboardAvoidingView
        behavior="padding"
        style={styles.modalRoot}
        accessibilityRole="none"
        accessibilityLabel={accessibilityLabel || title || 'Modal sheet'}
      >
        <Animated.View
          style={[
            styles.backdrop,
            { backgroundColor: theme.colors.overlay.sheetBackdrop },
            animatedBackdropStyle,
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={onClose}
            testID={testID ? `${testID}-backdrop` : 'sheet-backdrop'}
            accessibilityRole="button"
            accessibilityLabel={t('common.dismiss')}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: theme.colors.surface,
              borderTopLeftRadius: theme.radii.sheetTop,
              borderTopRightRadius: theme.radii.sheetTop,
            },
            theme.elevation.lg,
            animatedContentStyle,
          ]}
        >
          {/* Grab handle */}
          <View style={[styles.handle, { backgroundColor: theme.colors.hairline }]} />

          {/* Header */}
          <View style={[styles.header, { paddingHorizontal: layoutSpacing.sheetHorizontal }]}>
            {title ? (
              <Text
                style={[theme.typography.sheetTitle, { color: theme.colors.textPrimary, flex: 1 }]}
                testID={testID ? `${testID}-title` : 'sheet-title'}
              >
                {title}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <Pressable
              onPress={onClose}
              testID={testID ? `${testID}-close` : 'sheet-close-button'}
              accessibilityRole="button"
              accessibilityLabel={closeLabel ?? t('common.close')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              style={[styles.closeButton, closeLabel ? styles.closeTextButton : null]}
            >
              {closeLabel ? (
                <Text
                  style={[theme.typography.compactAction, { color: theme.colors.textSecondary }]}
                >
                  {closeLabel}
                </Text>
              ) : (
                <Icon name="close" size={22} color={theme.colors.textSecondary} />
              )}
            </Pressable>
          </View>

          {/* Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={[
              styles.body,
              {
                paddingHorizontal: layoutSpacing.sheetHorizontal,
                paddingBottom: layoutSpacing.sheetBottom,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            testID={testID ? `${testID}-body` : 'sheet-body'}
          >
            {children}
          </ScrollView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheetContainer: {
    width: '100%',
    maxHeight: '90%',
    flexShrink: 1,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: 4,
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeTextButton: {
    paddingHorizontal: 6,
  },
  bodyScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  body: {
    paddingTop: 8,
  },
});

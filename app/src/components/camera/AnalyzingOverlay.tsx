import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { useTranslation } from 'react-i18next';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BrandMarkLeaf,
  BrandMarkPillar,
  BrandMarkSeed,
  CROP_IMAGE_SOURCES,
  getBrandMarkPieceStyles,
  resolveBrandMarkColors,
} from '@/components/ui';
import { fontScaleLimits, layoutSpacing, useReducedMotion, useTheme } from '@/theme';
import { type SupportedCrop } from '@/version';

export interface AnalyzingOverlayProps {
  imageUri?: string | undefined;
  crop?: SupportedCrop | undefined;
  onCancel?: (() => void) | undefined;
  testID?: string | undefined;
}

const MARK_SIZE = 20;
const PILL_HEIGHT = 52;
const PILL_PADDING_H = 22;
const PILL_GAP = 11;
const CANCEL_HEIGHT = 44;
const BREATHE_PEAK_SCALE = 1.035;
const PULSE_MIN_OPACITY = 0.42;
const PULSE_MIN_SCALE = 0.92;
const PULSE_PEAK_SCALE = 1.04;
const WASH_START_X = -140;
const WASH_END_X = 140;
const WASH_START_Y = -36;
const WASH_END_Y = 36;

/**
 * Full-screen Canopy Light-Wash analyzing overlay (v7 Spec 2.4):
 * Full-bleed breathing captured photo, diagonal light-wash sweep, bottom scrim,
 * frosted pill with living 3-piece "La Parcela h" mark + crop-aware label, and Cancel action.
 * Honors useReducedMotion by disabling all loops and rendering every piece static and visible.
 */
export function AnalyzingOverlay({
  imageUri,
  crop = 'coffee',
  onCancel,
  testID = 'analyzing-overlay',
}: AnalyzingOverlayProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const { overlay } = theme.colors;
  const markColors = resolveBrandMarkColors(undefined, theme);
  const pieceBoxes = getBrandMarkPieceStyles(MARK_SIZE);

  // Photo slow breathe (1 -> 1.035 -> 1, 4 s loop)
  const breatheScale = useSharedValue(1);

  // Diagonal light wash sweep (3.2 s loop)
  const washTranslateX = useSharedValue(reduceMotion ? 0 : WASH_START_X);
  const washTranslateY = useSharedValue(reduceMotion ? 0 : WASH_START_Y);
  const washOpacity = useSharedValue(reduceMotion ? 0.55 : 0.45);

  // Living 3-piece BrandMark staggered pulse (1.5 s loop, 0 / 220 / 440 ms)
  const pillarOpacity = useSharedValue(reduceMotion ? 1 : PULSE_MIN_OPACITY);
  const pillarScale = useSharedValue(reduceMotion ? 1 : PULSE_MIN_SCALE);
  const seedOpacity = useSharedValue(reduceMotion ? 1 : PULSE_MIN_OPACITY);
  const seedScale = useSharedValue(reduceMotion ? 1 : PULSE_MIN_SCALE);
  const leafOpacity = useSharedValue(reduceMotion ? 1 : PULSE_MIN_OPACITY);
  const leafScale = useSharedValue(reduceMotion ? 1 : PULSE_MIN_SCALE);

  useEffect(() => {
    const allValues = [
      breatheScale,
      washTranslateX,
      washTranslateY,
      washOpacity,
      pillarOpacity,
      pillarScale,
      seedOpacity,
      seedScale,
      leafOpacity,
      leafScale,
    ];
    allValues.forEach((sv) => cancelAnimation(sv));

    if (reduceMotion) {
      breatheScale.value = 1;
      washTranslateX.value = 0;
      washTranslateY.value = 0;
      washOpacity.value = 0.55;
      pillarOpacity.value = 1;
      pillarScale.value = 1;
      seedOpacity.value = 1;
      seedScale.value = 1;
      leafOpacity.value = 1;
      leafScale.value = 1;
      return;
    }

    const easeInOut = Easing.inOut(Easing.ease);
    const halfBreathe = theme.motion.duration.analyzingBreathe / 2;
    breatheScale.value = withRepeat(
      withSequence(
        withTiming(BREATHE_PEAK_SCALE, { duration: halfBreathe, easing: easeInOut }),
        withTiming(1, { duration: halfBreathe, easing: easeInOut }),
      ),
      -1,
      false,
    );

    const halfWash = theme.motion.duration.dewSweep / 2;
    washTranslateX.value = withRepeat(
      withSequence(
        withTiming(WASH_END_X, { duration: halfWash, easing: easeInOut }),
        withTiming(WASH_START_X, { duration: halfWash, easing: easeInOut }),
      ),
      -1,
      false,
    );
    washTranslateY.value = withRepeat(
      withSequence(
        withTiming(WASH_END_Y, { duration: halfWash, easing: easeInOut }),
        withTiming(WASH_START_Y, { duration: halfWash, easing: easeInOut }),
      ),
      -1,
      false,
    );
    washOpacity.value = withRepeat(
      withSequence(
        withTiming(0.95, { duration: halfWash, easing: easeInOut }),
        withTiming(0.45, { duration: halfWash, easing: easeInOut }),
      ),
      -1,
      false,
    );

    const pulseTotal = theme.motion.duration.miniPulse;
    const pulseRise = Math.round(pulseTotal * 0.45);
    const pulseFall = pulseTotal - pulseRise;
    const stepDelay = theme.motion.duration.miniPulseStepDelay;

    const startPiecePulse = (
      opacitySv: typeof pillarOpacity,
      scaleSv: typeof pillarScale,
      delayMs: number,
    ) => {
      opacitySv.value = withDelay(
        delayMs,
        withRepeat(
          withSequence(
            withTiming(1, { duration: pulseRise, easing: easeInOut }),
            withTiming(PULSE_MIN_OPACITY, { duration: pulseFall, easing: easeInOut }),
          ),
          -1,
          false,
        ),
      );
      scaleSv.value = withDelay(
        delayMs,
        withRepeat(
          withSequence(
            withTiming(PULSE_PEAK_SCALE, { duration: pulseRise, easing: easeInOut }),
            withTiming(PULSE_MIN_SCALE, { duration: pulseFall, easing: easeInOut }),
          ),
          -1,
          false,
        ),
      );
    };

    startPiecePulse(pillarOpacity, pillarScale, 0);
    startPiecePulse(seedOpacity, seedScale, stepDelay);
    startPiecePulse(leafOpacity, leafScale, stepDelay * 2);

    return () => {
      allValues.forEach((sv) => cancelAnimation(sv));
    };
  }, [
    reduceMotion,
    theme.motion.duration.analyzingBreathe,
    theme.motion.duration.dewSweep,
    theme.motion.duration.miniPulse,
    theme.motion.duration.miniPulseStepDelay,
    breatheScale,
    washTranslateX,
    washTranslateY,
    washOpacity,
    pillarOpacity,
    pillarScale,
    seedOpacity,
    seedScale,
    leafOpacity,
    leafScale,
  ]);

  const photoAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: breatheScale.value }],
  }));

  const washAnimStyle = useAnimatedStyle(() => ({
    opacity: washOpacity.value,
    transform: [
      { translateX: washTranslateX.value },
      { translateY: washTranslateY.value },
      { rotate: '-35deg' },
    ],
  }));

  const pillarAnimStyle = useAnimatedStyle(() => ({
    opacity: pillarOpacity.value,
    transform: [{ scale: pillarScale.value }],
  }));

  const seedAnimStyle = useAnimatedStyle(() => ({
    opacity: seedOpacity.value,
    transform: [{ scale: seedScale.value }],
  }));

  const leafAnimStyle = useAnimatedStyle(() => ({
    opacity: leafOpacity.value,
    transform: [{ scale: leafScale.value }],
  }));

  const statusText = crop === 'cacao' ? t('analyzing.checkingPod') : t('analyzing.checkingLeaf');

  return (
    <View
      style={[styles.overlay, { backgroundColor: overlay.analyzingBackground }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      {/* Full-bleed captured photo with slow breathe scale */}
      <Animated.View
        style={[StyleSheet.absoluteFill, reduceMotion ? styles.reducedPhoto : photoAnimStyle]}
        testID={`${testID}-photo-wrap`}
      >
        <ExpoImage
          source={imageUri ? { uri: imageUri } : CROP_IMAGE_SOURCES[crop]}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          cachePolicy="none"
          accessible={false}
          importantForAccessibility="no"
          testID={`${testID}-image`}
        />
      </Animated.View>

      {/* Diagonal light-wash band (Spec 1.2 & 2.4) */}
      <Animated.View
        pointerEvents="none"
        style={[styles.washContainer, reduceMotion ? styles.reducedWash : washAnimStyle]}
        testID={`${testID}-light-wash`}
      >
        <View style={[styles.washBandPrimary, { backgroundColor: overlay.analyzingDewMid }]} />
        <View style={[styles.washBandMint, { backgroundColor: overlay.analyzingDewMint }]} />
      </Animated.View>

      {/* Vertical top & bottom scrim */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.scrimTop, { backgroundColor: overlay.analyzingScrimTop }]} />
        <View
          style={[
            styles.scrimBottomOuter,
            { backgroundColor: overlay.analyzingScrimBottom, opacity: 0.45 },
          ]}
        />
        <View
          style={[styles.scrimBottomInner, { backgroundColor: overlay.analyzingScrimBottom }]}
        />
      </View>

      {/* Bottom docked frosted pill + Cancel action */}
      <SafeAreaView
        edges={['bottom', 'left', 'right']}
        style={[
          styles.bottomDock,
          {
            paddingHorizontal: layoutSpacing.analyzingOverlayHorizontal,
            paddingBottom: layoutSpacing.analyzingOverlayBottom,
            gap: layoutSpacing.analyzingOverlayGap,
          },
        ]}
      >
        <View
          style={[
            styles.pill,
            {
              backgroundColor: overlay.analyzingPillBackground,
              borderRadius: theme.radii.pill,
              borderWidth: theme.isDark ? layoutSpacing.hairlineWidth : 0,
              borderColor: overlay.analyzingPillBorder,
            },
            theme.elevation.analyzingPill,
          ]}
          testID={`${testID}-pill`}
        >
          <View
            style={styles.markCanvas}
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            testID={`${testID}-mark`}
          >
            <Animated.View
              testID={`${testID}-mark-pillar`}
              style={[
                styles.pieceWrap,
                {
                  left: pieceBoxes.pillar.left,
                  top: pieceBoxes.pillar.top,
                  width: pieceBoxes.pillar.width,
                  height: pieceBoxes.pillar.height,
                },
                reduceMotion ? styles.reducedPiece : pillarAnimStyle,
              ]}
            >
              <BrandMarkPillar size={MARK_SIZE} color={markColors.body} style={styles.pieceReset} />
            </Animated.View>

            <Animated.View
              testID={`${testID}-mark-seed`}
              style={[
                styles.pieceWrap,
                {
                  left: pieceBoxes.seed.left,
                  top: pieceBoxes.seed.top,
                  width: pieceBoxes.seed.width,
                  height: pieceBoxes.seed.height,
                },
                reduceMotion ? styles.reducedPiece : seedAnimStyle,
              ]}
            >
              <BrandMarkSeed size={MARK_SIZE} color={markColors.seed} style={styles.pieceReset} />
            </Animated.View>

            <Animated.View
              testID={`${testID}-mark-leaf`}
              style={[
                styles.pieceWrap,
                {
                  left: pieceBoxes.leaf.left,
                  top: pieceBoxes.leaf.top,
                  width: pieceBoxes.leaf.width,
                  height: pieceBoxes.leaf.height,
                },
                reduceMotion ? styles.reducedPiece : leafAnimStyle,
              ]}
            >
              <BrandMarkLeaf size={MARK_SIZE} color={markColors.body} style={styles.pieceReset} />
            </Animated.View>
          </View>

          <Text
            numberOfLines={1}
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[theme.typography.analyzingLabel, { color: overlay.analyzingPillText }]}
            testID={`${testID}-title`}
          >
            {statusText}
          </Text>
        </View>

        <Pressable
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
          hitSlop={4}
          style={styles.cancelButton}
          testID={`${testID}-cancel-btn`}
        >
          <Text
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[theme.typography.bodyMedium, { color: overlay.analyzingCancelText }]}
          >
            {t('common.cancel')}
          </Text>
        </Pressable>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
    zIndex: 100,
    justifyContent: 'flex-end',
  },
  washContainer: {
    position: 'absolute',
    top: '-25%',
    bottom: '-25%',
    left: '-25%',
    right: '-25%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  washBandPrimary: {
    width: 110,
    height: '140%',
  },
  washBandMint: {
    width: 72,
    height: '140%',
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: '22%',
  },
  scrimBottomOuter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '44%',
  },
  scrimBottomInner: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: '26%',
  },
  bottomDock: {
    width: '100%',
    alignItems: 'center',
    zIndex: 10,
  },
  pill: {
    height: PILL_HEIGHT,
    paddingHorizontal: PILL_PADDING_H,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: PILL_GAP,
  },
  markCanvas: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    position: 'relative',
  },
  pieceWrap: {
    position: 'absolute',
  },
  pieceReset: {
    left: 0,
    top: 0,
  },
  cancelButton: {
    height: CANCEL_HEIGHT,
    minWidth: 48,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reducedPhoto: {
    transform: [{ scale: 1 }],
  },
  reducedWash: {
    opacity: 0.55,
    transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: '-35deg' }],
  },
  reducedPiece: {
    opacity: 1,
    transform: [{ scale: 1 }],
  },
});

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import {
  BrandMarkLeaf,
  BrandMarkPillar,
  BrandMarkSeed,
  getBrandMarkPieceStyles,
  resolveBrandMarkColors,
} from '@/components/ui';
import {
  fontScaleLimits,
  fontWeights,
  layoutSpacing,
  splashMotion,
  useReducedMotion,
  useTheme,
  withFontFamily,
} from '@/theme';

export interface KineticSplashProps {
  /** True once bundled fonts and startup state hydration have completed. */
  ready: boolean;
  /** Called once both the choreography (or reduced-motion hold) and `ready` have completed. */
  onFinish: () => void;
  testID?: string | undefined;
}

const MARK_SIZE = 104;
const MARK_BOX_SIZE = 148;
const RIPPLE_SIZE = 52;
const RULE_WIDTH = 34;
const RULE_HEIGHT = 1.5;
const RULE_FINAL_OPACITY = 0.45;
const STAGE_INITIAL_OFFSET = 26;
const WORDMARK_MASK_OFFSET = 46;
const SUBTITLE_INITIAL_OFFSET = 8;
const UNIT = MARK_SIZE / 24;

/**
 * Full-screen kinetic launch overlay assembling the 3-piece "La Parcela h" monogram,
 * Fraunces wordmark reveal, hairline rule, and localized subtitle (v7 Spec 1.5 & 2.1).
 * SVG stroke-trace and gleam passes are omitted to keep zero SVG runtime dependency.
 */
export function KineticSplash({
  ready,
  onFinish,
  testID = 'kinetic-splash',
}: KineticSplashProps): React.JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();

  const [animationDone, setAnimationDone] = useState(false);
  const finishedRef = useRef(false);

  const colors = resolveBrandMarkColors(undefined, theme);
  const pieceBoxes = getBrandMarkPieceStyles(MARK_SIZE);

  // Piece 1: Seed
  const seedOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const seedTranslateX = useSharedValue(reduceMotion ? 0 : -5.25 * UNIT);
  const seedTranslateY = useSharedValue(reduceMotion ? 0 : 3 * UNIT);
  const seedScale = useSharedValue(reduceMotion ? 1 : 0);

  // Ripple ring (skipped under reduced motion)
  const rippleOpacity = useSharedValue(0);
  const rippleScale = useSharedValue(0.35);

  // Piece 2: Pillar fill
  const pillarOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const pillarTranslateY = useSharedValue(reduceMotion ? 0 : 4 * UNIT);
  const pillarScaleY = useSharedValue(reduceMotion ? 1 : 0.55);

  // Piece 3: Leaf fill
  const leafOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const leafTranslateX = useSharedValue(reduceMotion ? 0 : -4 * UNIT);
  const leafTranslateY = useSharedValue(reduceMotion ? 0 : 2 * UNIT);
  const leafRotateDeg = useSharedValue(reduceMotion ? 0 : -26);
  const leafScale = useSharedValue(reduceMotion ? 1 : 0.42);

  // Ambient aura
  const auraOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const auraScale = useSharedValue(reduceMotion ? 1 : 0.76);

  // Stage lift & editorial lockup
  const stageTranslateY = useSharedValue(reduceMotion ? 0 : STAGE_INITIAL_OFFSET);
  const wordmarkOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const wordmarkTranslateY = useSharedValue(reduceMotion ? 0 : WORDMARK_MASK_OFFSET);
  const ruleOpacity = useSharedValue(reduceMotion ? RULE_FINAL_OPACITY : 0);
  const ruleScaleX = useSharedValue(reduceMotion ? 1 : 0);
  const subtitleOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const subtitleTranslateY = useSharedValue(reduceMotion ? 0 : SUBTITLE_INITIAL_OFFSET);

  useEffect(() => {
    const allValues = [
      seedOpacity,
      seedTranslateX,
      seedTranslateY,
      seedScale,
      rippleOpacity,
      rippleScale,
      pillarOpacity,
      pillarTranslateY,
      pillarScaleY,
      leafOpacity,
      leafTranslateX,
      leafTranslateY,
      leafRotateDeg,
      leafScale,
      auraOpacity,
      auraScale,
      stageTranslateY,
      wordmarkOpacity,
      wordmarkTranslateY,
      ruleOpacity,
      ruleScaleX,
      subtitleOpacity,
      subtitleTranslateY,
    ];

    allValues.forEach((sv) => cancelAnimation(sv));

    if (reduceMotion) {
      seedOpacity.value = 1;
      seedTranslateX.value = 0;
      seedTranslateY.value = 0;
      seedScale.value = 1;
      rippleOpacity.value = 0;
      rippleScale.value = 1;
      pillarOpacity.value = 1;
      pillarTranslateY.value = 0;
      pillarScaleY.value = 1;
      leafOpacity.value = 1;
      leafTranslateX.value = 0;
      leafTranslateY.value = 0;
      leafRotateDeg.value = 0;
      leafScale.value = 1;
      auraOpacity.value = 1;
      auraScale.value = 1;
      stageTranslateY.value = 0;
      wordmarkOpacity.value = 1;
      wordmarkTranslateY.value = 0;
      ruleOpacity.value = RULE_FINAL_OPACITY;
      ruleScaleX.value = 1;
      subtitleOpacity.value = 1;
      subtitleTranslateY.value = 0;

      const timer = setTimeout(() => {
        setAnimationDone(true);
      }, theme.motion.duration.splashReducedHold);

      return () => clearTimeout(timer);
    }

    // Seed choreography: 0% -> 38% (312 ms) -> 62% (+196 ms) -> 100% (+312 ms)
    const seedEase = Easing.bezier(...splashMotion.seed.bezier);
    const seedStep1 = Math.round(splashMotion.seed.duration * 0.38);
    const seedStep2 = Math.round(splashMotion.seed.duration * 0.24);
    const seedStep3 = splashMotion.seed.duration - seedStep1 - seedStep2;

    seedOpacity.value = withDelay(
      splashMotion.seed.delay,
      withTiming(1, { duration: seedStep1, easing: seedEase }),
    );
    seedTranslateX.value = withDelay(
      splashMotion.seed.delay,
      withSequence(
        withTiming(-5.25 * UNIT, { duration: seedStep1, easing: seedEase }),
        withTiming(-4 * UNIT, { duration: seedStep2, easing: seedEase }),
        withTiming(0, { duration: seedStep3, easing: seedEase }),
      ),
    );
    seedTranslateY.value = withDelay(
      splashMotion.seed.delay,
      withSequence(
        withTiming(5.25 * UNIT, { duration: seedStep1, easing: seedEase }),
        withTiming(4 * UNIT, { duration: seedStep2, easing: seedEase }),
        withTiming(0, { duration: seedStep3, easing: seedEase }),
      ),
    );
    seedScale.value = withDelay(
      splashMotion.seed.delay,
      withSequence(
        withTiming(1.18, { duration: seedStep1, easing: seedEase }),
        withTiming(0.96, { duration: seedStep2, easing: seedEase }),
        withTiming(1, { duration: seedStep3, easing: seedEase }),
      ),
    );

    // Hairline ripple ring
    const rippleEase = Easing.bezier(...splashMotion.ripple.bezier);
    const ripplePeak = Math.round(splashMotion.ripple.duration * 0.25);
    const rippleFade = splashMotion.ripple.duration - ripplePeak;
    rippleScale.value = withDelay(
      splashMotion.ripple.delay,
      withTiming(2.4, { duration: splashMotion.ripple.duration, easing: rippleEase }),
    );
    rippleOpacity.value = withDelay(
      splashMotion.ripple.delay,
      withSequence(
        withTiming(0.45, { duration: ripplePeak, easing: rippleEase }),
        withTiming(0, { duration: rippleFade, easing: rippleEase }),
      ),
    );

    // Pillar fill rise
    const pillarEase = Easing.bezier(...splashMotion.pillar.bezier);
    pillarOpacity.value = withDelay(
      splashMotion.pillar.delay,
      withTiming(1, { duration: splashMotion.pillar.duration, easing: pillarEase }),
    );
    pillarTranslateY.value = withDelay(
      splashMotion.pillar.delay,
      withTiming(0, { duration: splashMotion.pillar.duration, easing: pillarEase }),
    );
    pillarScaleY.value = withDelay(
      splashMotion.pillar.delay,
      withTiming(1, { duration: splashMotion.pillar.duration, easing: pillarEase }),
    );

    // Leaf arch unfurl
    const leafEase = Easing.bezier(...splashMotion.leaf.bezier);
    leafOpacity.value = withDelay(
      splashMotion.leaf.delay,
      withTiming(1, { duration: splashMotion.leaf.duration, easing: leafEase }),
    );
    leafTranslateX.value = withDelay(
      splashMotion.leaf.delay,
      withTiming(0, { duration: splashMotion.leaf.duration, easing: leafEase }),
    );
    leafTranslateY.value = withDelay(
      splashMotion.leaf.delay,
      withTiming(0, { duration: splashMotion.leaf.duration, easing: leafEase }),
    );
    leafRotateDeg.value = withDelay(
      splashMotion.leaf.delay,
      withTiming(0, { duration: splashMotion.leaf.duration, easing: leafEase }),
    );
    leafScale.value = withDelay(
      splashMotion.leaf.delay,
      withTiming(1, { duration: splashMotion.leaf.duration, easing: leafEase }),
    );

    // Ambient aura bloom
    const auraEase = Easing.out(Easing.ease);
    auraOpacity.value = withDelay(
      splashMotion.aura.delay,
      withTiming(1, { duration: splashMotion.aura.duration, easing: auraEase }),
    );
    auraScale.value = withDelay(
      splashMotion.aura.delay,
      withTiming(1, { duration: splashMotion.aura.duration, easing: auraEase }),
    );

    // Stage lift
    const stageEase = Easing.bezier(...splashMotion.stageLift.bezier);
    stageTranslateY.value = withDelay(
      splashMotion.stageLift.delay,
      withTiming(0, { duration: splashMotion.stageLift.duration, easing: stageEase }),
    );

    // Wordmark reveal inside clipping mask
    const wordmarkEase = Easing.bezier(...splashMotion.wordmark.bezier);
    wordmarkOpacity.value = withDelay(
      splashMotion.wordmark.delay,
      withTiming(1, { duration: splashMotion.wordmark.duration, easing: wordmarkEase }),
    );
    wordmarkTranslateY.value = withDelay(
      splashMotion.wordmark.delay,
      withTiming(0, { duration: splashMotion.wordmark.duration, easing: wordmarkEase }),
    );

    // Hairline rule expansion
    const ruleEase = Easing.bezier(...splashMotion.rule.bezier);
    ruleOpacity.value = withDelay(
      splashMotion.rule.delay,
      withTiming(RULE_FINAL_OPACITY, { duration: splashMotion.rule.duration, easing: ruleEase }),
    );
    ruleScaleX.value = withDelay(
      splashMotion.rule.delay,
      withTiming(1, { duration: splashMotion.rule.duration, easing: ruleEase }),
    );

    // Subtitle rise
    const subtitleEase = Easing.out(Easing.ease);
    subtitleOpacity.value = withDelay(
      splashMotion.subtitle.delay,
      withTiming(1, { duration: splashMotion.subtitle.duration, easing: subtitleEase }),
    );
    subtitleTranslateY.value = withDelay(
      splashMotion.subtitle.delay,
      withTiming(0, { duration: splashMotion.subtitle.duration, easing: subtitleEase }),
    );

    const timer = setTimeout(() => {
      setAnimationDone(true);
    }, theme.motion.duration.splashTotal);

    return () => {
      clearTimeout(timer);
      allValues.forEach((sv) => cancelAnimation(sv));
    };
  }, [
    reduceMotion,
    theme.motion.duration.splashReducedHold,
    theme.motion.duration.splashTotal,
    seedOpacity,
    seedTranslateX,
    seedTranslateY,
    seedScale,
    rippleOpacity,
    rippleScale,
    pillarOpacity,
    pillarTranslateY,
    pillarScaleY,
    leafOpacity,
    leafTranslateX,
    leafTranslateY,
    leafRotateDeg,
    leafScale,
    auraOpacity,
    auraScale,
    stageTranslateY,
    wordmarkOpacity,
    wordmarkTranslateY,
    ruleOpacity,
    ruleScaleX,
    subtitleOpacity,
    subtitleTranslateY,
  ]);

  useEffect(() => {
    if (animationDone && ready && !finishedRef.current) {
      finishedRef.current = true;
      onFinish();
    }
  }, [animationDone, ready, onFinish]);

  const stageStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: stageTranslateY.value }],
  }));

  const auraStyle = useAnimatedStyle(() => ({
    opacity: auraOpacity.value,
    transform: [{ scale: auraScale.value }],
  }));

  const rippleStyle = useAnimatedStyle(() => ({
    opacity: rippleOpacity.value,
    transform: [{ scale: rippleScale.value }],
  }));

  const seedStyle = useAnimatedStyle(() => ({
    opacity: seedOpacity.value,
    transform: [
      { translateX: seedTranslateX.value },
      { translateY: seedTranslateY.value },
      { scale: seedScale.value },
    ],
  }));

  const pillarStyle = useAnimatedStyle(() => ({
    opacity: pillarOpacity.value,
    transform: [{ translateY: pillarTranslateY.value }, { scaleY: pillarScaleY.value }],
  }));

  const leafStyle = useAnimatedStyle(() => ({
    opacity: leafOpacity.value,
    transform: [
      { translateX: leafTranslateX.value },
      { translateY: leafTranslateY.value },
      { rotate: `${leafRotateDeg.value}deg` },
      { scale: leafScale.value },
    ],
  }));

  const wordmarkStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
    transform: [{ translateY: wordmarkTranslateY.value }],
  }));

  const ruleStyle = useAnimatedStyle(() => ({
    opacity: ruleOpacity.value,
    transform: [{ scaleX: ruleScaleX.value }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleTranslateY.value }],
  }));

  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="none"
      accessibilityLabel={t('splash.accessibilityLabel')}
      style={[styles.root, { backgroundColor: theme.colors.background }]}
    >
      <Animated.View
        testID={`${testID}-stage`}
        style={[
          styles.stage,
          { paddingHorizontal: layoutSpacing.splashHorizontal },
          reduceMotion ? styles.reducedStage : stageStyle,
        ]}
      >
        <View style={styles.markBox}>
          <Animated.View
            testID={`${testID}-aura`}
            style={[
              styles.aura,
              {
                backgroundColor: theme.colors.brandMark.aura,
                borderRadius: theme.radii.pill,
              },
              reduceMotion ? styles.reducedFinal : auraStyle,
            ]}
          />

          {!reduceMotion ? (
            <Animated.View
              testID={`${testID}-ripple`}
              style={[
                styles.ripple,
                {
                  borderColor: theme.colors.primary,
                  borderRadius: theme.radii.pill,
                },
                rippleStyle,
              ]}
            />
          ) : null}

          <View style={styles.markCanvas} testID={`${testID}-mark`}>
            <Animated.View
              testID={`${testID}-pillar-wrap`}
              style={[
                styles.pieceBox,
                {
                  left: pieceBoxes.pillar.left,
                  top: pieceBoxes.pillar.top,
                  width: pieceBoxes.pillar.width,
                  height: pieceBoxes.pillar.height,
                },
                reduceMotion ? styles.reducedFinal : pillarStyle,
              ]}
            >
              <BrandMarkPillar
                size={MARK_SIZE}
                color={colors.body}
                style={styles.pieceReset}
                testID={`${testID}-pillar`}
              />
            </Animated.View>

            <Animated.View
              testID={`${testID}-seed-wrap`}
              style={[
                styles.pieceBox,
                {
                  left: pieceBoxes.seed.left,
                  top: pieceBoxes.seed.top,
                  width: pieceBoxes.seed.width,
                  height: pieceBoxes.seed.height,
                },
                reduceMotion ? styles.reducedFinal : seedStyle,
              ]}
            >
              <BrandMarkSeed
                size={MARK_SIZE}
                color={colors.seed}
                style={styles.pieceReset}
                testID={`${testID}-seed`}
              />
            </Animated.View>

            <Animated.View
              testID={`${testID}-leaf-wrap`}
              style={[
                styles.pieceBox,
                {
                  left: pieceBoxes.leaf.left,
                  top: pieceBoxes.leaf.top,
                  width: pieceBoxes.leaf.width,
                  height: pieceBoxes.leaf.height,
                },
                reduceMotion ? styles.reducedFinal : leafStyle,
              ]}
            >
              <BrandMarkLeaf
                size={MARK_SIZE}
                color={colors.body}
                style={styles.pieceReset}
                testID={`${testID}-leaf`}
              />
            </Animated.View>
          </View>
        </View>

        <View style={styles.wordmarkMask}>
          <Animated.View
            testID={`${testID}-wordmark-wrap`}
            style={reduceMotion ? styles.reducedFinal : wordmarkStyle}
          >
            <Text
              testID={`${testID}-wordmark`}
              maxFontSizeMultiplier={fontScaleLimits.heading}
              style={[theme.typography.wordmark, { color: theme.colors.textPrimary }]}
            >
              Healthy
              <Text
                style={[
                  theme.typography.wordmark,
                  withFontFamily('wordmark', fontWeights.medium, true),
                  { color: theme.colors.primary },
                ]}
              >
                Cropping
              </Text>
            </Text>
          </Animated.View>
        </View>

        <Animated.View
          testID={`${testID}-rule`}
          style={[
            styles.rule,
            {
              backgroundColor: theme.colors.primary,
              borderRadius: theme.radii.pill,
            },
            reduceMotion ? styles.reducedRuleFinal : ruleStyle,
          ]}
        />

        <Animated.View
          testID={`${testID}-subtitle-wrap`}
          style={[styles.subtitleWrap, reduceMotion ? styles.reducedFinal : subtitleStyle]}
        >
          <Text
            testID={`${testID}-subtitle`}
            maxFontSizeMultiplier={fontScaleLimits.control}
            style={[
              theme.typography.eyebrow,
              styles.subtitle,
              { color: theme.colors.textSecondary },
            ]}
          >
            {t('splash.subtitle')}
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  markBox: {
    width: MARK_BOX_SIZE,
    height: MARK_BOX_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aura: {
    position: 'absolute',
    width: MARK_BOX_SIZE,
    height: MARK_BOX_SIZE,
  },
  ripple: {
    position: 'absolute',
    width: RIPPLE_SIZE,
    height: RIPPLE_SIZE,
    borderWidth: 1.25,
  },
  markCanvas: {
    width: MARK_SIZE,
    height: MARK_SIZE,
    position: 'relative',
  },
  pieceBox: {
    position: 'absolute',
  },
  pieceReset: {
    left: 0,
    top: 0,
  },
  wordmarkMask: {
    overflow: 'hidden',
    marginTop: 14,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  rule: {
    width: RULE_WIDTH,
    height: RULE_HEIGHT,
    marginTop: 12,
  },
  subtitleWrap: {
    marginTop: 10,
  },
  subtitle: {
    textTransform: 'uppercase',
    letterSpacing: 1.68,
  },
  reducedStage: {
    transform: [],
  },
  reducedFinal: {
    opacity: 1,
    transform: [],
  },
  reducedRuleFinal: {
    opacity: RULE_FINAL_OPACITY,
    transform: [{ scaleX: 1 }],
  },
});

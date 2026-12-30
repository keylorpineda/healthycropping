import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { FEATURES } from '@/constants/features';
import { useAuthStore } from '@/stores/auth';
import { type SyncPhase, useSyncStore } from '@/stores/sync';
import { layoutSpacing, useReducedMotion, useTheme } from '@/theme';

export interface SyncStatusPillProps {
  testID?: string;
}

type ActionableTone = 'progress' | 'waiting' | 'problem';

interface ActionableState {
  key: 'sync.syncing' | 'sync.pending' | 'sync.error';
  tone: ActionableTone;
}

function resolveActionableState(
  signedIn: boolean,
  phase: SyncPhase,
  pendingCount: number,
): ActionableState | null {
  if (!signedIn) return null;
  if (phase === 'syncing') return { key: 'sync.syncing', tone: 'progress' };
  if (phase === 'error') return { key: 'sync.error', tone: 'problem' };
  if (pendingCount > 0) return { key: 'sync.pending', tone: 'waiting' };
  return null;
}

/**
 * Actionable account sync indicator for signed-in users.
 * Never renders static offline/local badges; returns null when signed out or idle/synced
 * with nothing pending. Renders only syncing, pending N, or error/retry states.
 */
export function SyncStatusPill({
  testID = 'sync-status-pill',
}: SyncStatusPillProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const signedIn = useAuthStore((state) => state.status === 'signedIn');
  const phase = useSyncStore((state) => state.phase);
  const pendingCount = useSyncStore((state) => state.pendingCount);
  const requestSync = useSyncStore((state) => state.requestSync);

  const actionable = FEATURES.accounts
    ? resolveActionableState(signedIn, phase, pendingCount)
    : null;
  const isSyncing = actionable?.tone === 'progress';

  const pulse = useSharedValue(1);

  useEffect(() => {
    cancelAnimation(pulse);
    if (isSyncing && !reduceMotion) {
      pulse.value = withRepeat(
        withSequence(withTiming(0.35, { duration: 600 }), withTiming(1, { duration: 600 })),
        -1,
      );
    } else {
      pulse.value = 1;
    }
  }, [isSyncing, reduceMotion, pulse]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
  }));

  if (!FEATURES.accounts || !actionable) {
    return null;
  }

  const toneColors: Record<ActionableTone, string> = {
    progress: theme.colors.primary,
    waiting: theme.colors.status.watch.main,
    problem: theme.colors.status.act.main,
  };
  const dotColor = toneColors[actionable.tone];
  const label = t(actionable.key, { count: pendingCount });

  return (
    <Pressable
      onPress={() => void requestSync()}
      disabled={isSyncing}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t('sync.retryHint')}
      accessibilityState={{ busy: isSyncing, disabled: isSyncing }}
      accessibilityLiveRegion="polite"
      style={[
        styles.pill,
        {
          minHeight: theme.spacing.massive,
          minWidth: theme.spacing.massive,
          backgroundColor: theme.colors.tonal,
          borderRadius: theme.radii.pill,
          paddingHorizontal: layoutSpacing.chipPaddingHorizontal,
          gap: theme.spacing.sm,
        },
      ]}
      testID={testID}
    >
      <Animated.View
        style={[
          {
            width: layoutSpacing.statusDotMd,
            height: layoutSpacing.statusDotMd,
            borderRadius: theme.radii.pill,
            backgroundColor: dotColor,
          },
          dotStyle,
        ]}
        testID={`${testID}-dot`}
      />
      <Text
        style={[theme.typography.chipLabel, { color: theme.colors.textPrimary }]}
        testID={`${testID}-label`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
});

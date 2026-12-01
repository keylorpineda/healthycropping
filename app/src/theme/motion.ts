/**
 * Motion Tokens & Reduced-Motion Accessibility Helpers (v7 Spec 1.5)
 */

export const duration = {
  // Base scale (preserved for existing screens/components)
  instant: 0,
  micro: 100,
  fast: 180,
  normal: 280,
  relaxed: 450,

  // v7 interaction & ambient durations (ms, Spec 1.5)
  press: 120,
  tile: 180,
  tileImageFilter: 200,
  theme: 250,
  shutterFlash: 220,
  shutterNavigateDelay: 180,
  shutterCleanup: 240,
  analyzingAutoAdvance: 2200,
  analyzingBreathe: 4000,
  dewSweep: 3200,
  miniPulse: 1500,
  miniPulseStepDelay: 220,
  splashTotal: 2070,
  splashReducedHold: 600,
} as const;

/** Kinetic splash choreography timings & bezier curves (v7 Spec 1.5). */
export const splashMotion = {
  seed: {
    delay: 60,
    duration: 820,
    bezier: [0.25, 1, 0.35, 1] as const,
  },
  ripple: {
    delay: 160,
    duration: 680,
    bezier: [0.16, 1, 0.3, 1] as const,
  },
  pillar: {
    delay: 380,
    duration: 520,
    bezier: [0.22, 1.24, 0.36, 1] as const,
  },
  leaf: {
    delay: 480,
    duration: 540,
    bezier: [0.22, 1.26, 0.36, 1] as const,
  },
  aura: {
    delay: 550,
    duration: 750,
  },
  stageLift: {
    delay: 900,
    duration: 620,
    bezier: [0.22, 1, 0.36, 1] as const,
  },
  wordmark: {
    delay: 1000,
    duration: 620,
    bezier: [0.16, 1, 0.3, 1] as const,
  },
  rule: {
    delay: 1260,
    duration: 420,
    bezier: [0.16, 1, 0.3, 1] as const,
  },
  subtitle: {
    delay: 1380,
    duration: 480,
  },
} as const;

export const spring = {
  snappy: {
    mass: 0.8,
    damping: 15,
    stiffness: 200,
  },
  gentle: {
    mass: 1.0,
    damping: 20,
    stiffness: 120,
  },
  bouncy: {
    mass: 1.0,
    damping: 12,
    stiffness: 160,
  },
} as const;

export interface MotionTokens {
  duration: typeof duration;
  spring: typeof spring;
  getDuration: (key: keyof typeof duration, reduceMotion?: boolean) => number;
}

export const motion: MotionTokens = {
  duration,
  spring,
  getDuration: (key, reduceMotion = false) => {
    if (reduceMotion) {
      return duration.instant;
    }
    return duration[key];
  },
};

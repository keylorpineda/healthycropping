/**
 * HealthyCropping v7 Design Tokens - Colors
 *
 * Dual-theme palette derived from the v7 specification:
 * - Light ("Alabastro Cálido"): warm mineral alabaster neutrals with deep forest green
 * - Dark ("Basalto Volcánico"): volcanic basalt neutrals with vivid emerald green
 * - Semantic status roles (act/actNow, watch, healthy, lowConfidence)
 * - Brand mark and fullscreen camera/analyzing overlay tokens
 */

export const palette = {
  // Light neutrals ("Alabastro Cálido")
  alabastroBg: '#FAF9F6',
  alabastroSurface: '#FFFFFF',
  alabastroTonal: '#F1EFEA',
  alabastroHairline: '#E7E4DC',
  alabastroText1: '#171C19',
  alabastroText2: '#57605A',
  alabastroText3: '#828B85',

  // Dark neutrals ("Basalto Volcánico")
  basaltoBg: '#121513',
  basaltoSurface: '#1B201D',
  basaltoTonal: '#1B201D',
  basaltoHairline: '#2A322D',
  basaltoText1: '#F3F4F2',
  basaltoText2: '#A8B2AC',
  basaltoText3: '#7C8781',

  // Brand greens & mark
  primaryLight: '#125B41',
  primaryMidLight: '#34A87B',
  onPrimaryLight: '#FFFFFF',
  brandSeedLight: '#1D8A5E',

  primaryDark: '#34A87B',
  primaryMidDark: '#52C997',
  onPrimaryDark: '#071B12',
  brandBodyDark: '#FAF9F6',
  brandSeedDark: '#34A87B',
  brandGleamMid: '#F6E3B4',

  // Semantic status core colors
  statusActLight: '#B83B2A',
  statusActDark: '#E56E5E',
  statusWatchLight: '#B86B14',
  statusWatchDark: '#E59F3E',
  statusHealthyLight: '#125B41',
  statusHealthyDark: '#34A87B',
  statusLowConfLight: '#57605A',
  statusLowConfDark: '#A8B2AC',

  // Status badge surfaces, borders, and WCAG AA text tints
  healthyTintLight: '#E7F3EE',
  healthyBorderLight: '#9ACBB8',
  healthyTextLight: '#125B41',
  watchTintLight: '#FBF1E1',
  watchBorderLight: '#E8C58E',
  watchTextLight: '#7A4409',
  actTintLight: '#FBEAE7',
  actBorderLight: '#E6A89E',
  actTextLight: '#8F2B1D',

  healthyTintDark: '#102A20',
  healthyBorderDark: '#1F6349',
  healthyTextDark: '#52C997',
  watchTintDark: '#2E2110',
  watchBorderDark: '#8C591A',
  watchTextDark: '#F3BE6F',
  actTintDark: '#301815',
  actBorderDark: '#8F3629',
  actTextDark: '#F29B8E',

  // Derived crop accent for light cacao chip contrast (WCAG AA >= 4.5:1 with white)
  cacaoAccentLight: '#9A550B',

  // Solid overlay hexes (Spec 1.2)
  cameraBg: '#0B120E',
  cropTileFallback: '#1D2B22',
  analyzingBg: '#121513',

  // Absolute basics
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export interface StatusColorSet {
  main: string;
  background: string;
  border: string;
  text: string;
}

export interface BrandMarkColors {
  body: string;
  seed: string;
  gleamMid: string;
  aura: string;
}

export interface OverlayColors {
  cameraBackground: string;
  cameraForeground: string;
  cameraFlash: string;
  cameraScrimTop: string;
  cameraScrimBottom: string;
  cameraPill: string;
  cameraPillHint: string;
  cameraPillControl: string;
  analyzingBackground: string;
  analyzingForeground: string;
  analyzingScrimTop: string;
  analyzingScrimBottom: string;
  analyzingDewMid: string;
  analyzingDewMint: string;
  analyzingPillBackground: string;
  analyzingPillBorder: string;
  analyzingPillText: string;
  analyzingCancelText: string;
  cropTileFallback: string;
  cropScrimTop: string;
  cropScrimMid: string;
  cropScrimBottom: string;
  cropUnselectedDim: string;
  cropTileText: string;
  cropTileSubtitle: string;
  sheetBackdrop: string;
  badgeIcon: string;
  onPrimarySurface: string;
  onPrimaryRipple: string;
}

const sharedOverlay = {
  cameraBackground: palette.cameraBg,
  cameraForeground: palette.white,
  cameraFlash: palette.white,
  cameraScrimTop: 'rgba(0, 0, 0, 0.44)',
  cameraScrimBottom: 'rgba(0, 0, 0, 0.64)',
  cameraPill: 'rgba(14, 20, 17, 0.6)',
  cameraPillHint: 'rgba(14, 20, 17, 0.68)',
  cameraPillControl: 'rgba(14, 20, 17, 0.64)',
  analyzingBackground: palette.analyzingBg,
  analyzingForeground: palette.white,
  analyzingScrimTop: 'rgba(18, 21, 19, 0.22)',
  analyzingScrimBottom: 'rgba(18, 21, 19, 0.74)',
  analyzingDewMid: 'rgba(250, 249, 246, 0.24)',
  analyzingDewMint: 'rgba(194, 243, 214, 0.16)',
  analyzingCancelText: 'rgba(250, 249, 246, 0.92)',
  cropTileFallback: palette.cropTileFallback,
  cropScrimTop: 'rgba(14, 24, 18, 0.16)',
  cropScrimMid: 'rgba(14, 24, 18, 0.52)',
  cropScrimBottom: 'rgba(14, 24, 18, 0.9)',
  cropUnselectedDim: 'rgba(14, 24, 18, 0.18)',
  cropTileText: palette.white,
  cropTileSubtitle: 'rgba(255, 255, 255, 0.8)',
  sheetBackdrop: 'rgba(0, 0, 0, 0.62)',
  badgeIcon: palette.white,
  onPrimarySurface: 'rgba(255, 255, 255, 0.14)',
  onPrimaryRipple: 'rgba(255, 255, 255, 0.24)',
} as const;

export const lightOverlay: OverlayColors = {
  ...sharedOverlay,
  analyzingPillBackground: 'rgba(250, 249, 246, 0.93)',
  analyzingPillBorder: palette.transparent,
  analyzingPillText: palette.alabastroText1,
};

export const darkOverlay: OverlayColors = {
  ...sharedOverlay,
  analyzingPillBackground: 'rgba(18, 21, 19, 0.84)',
  analyzingPillBorder: 'rgba(255, 255, 255, 0.13)',
  analyzingPillText: palette.brandBodyDark,
};

/**
 * Shared overlay token group (Spec 1.2) for direct imports outside a theme hook.
 */
export const overlay = {
  ...sharedOverlay,
  light: lightOverlay,
  dark: darkOverlay,
} as const;

export interface ThemeColors {
  // Brand
  primary: string;
  primaryMid: string;
  primaryLight: string;
  primaryDark: string;
  onPrimary: string;
  brandMark: BrandMarkColors;

  // Surfaces & Backgrounds
  background: string;
  surface: string;
  surfaceRaised: string;
  surfaceSubtle: string;
  tonal: string;

  // Content / Typography
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  textInverse: string;

  // Borders & Dividers
  border: string;
  hairline: string;
  borderSubtle: string;
  borderStrong: string;
  /** Outline of form controls (inputs, checkboxes): >= 3:1 against surfaces (WCAG 1.4.11). */
  controlBorder: string;

  // Semantic Status
  status: {
    healthy: StatusColorSet;
    watch: StatusColorSet;
    act: StatusColorSet;
    actNow: StatusColorSet;
    lowConfidence: StatusColorSet;
  };

  // Crop Accents
  crops: {
    coffee: {
      accent: string;
      accentSubtle: string;
      badgeText: string;
    };
    cacao: {
      accent: string;
      accentSubtle: string;
      badgeText: string;
    };
    banana: {
      accent: string;
      accentSubtle: string;
      badgeText: string;
    };
  };

  // Fullscreen Camera, Analyzing & Sheet Overlays (Spec 1.2)
  overlay: OverlayColors;
}

const lightActStatus: StatusColorSet = {
  main: palette.statusActLight,
  background: palette.actTintLight,
  border: palette.actBorderLight,
  text: palette.actTextLight,
};

const darkActStatus: StatusColorSet = {
  main: palette.statusActDark,
  background: palette.actTintDark,
  border: palette.actBorderDark,
  text: palette.actTextDark,
};

export const lightColors: ThemeColors = {
  primary: palette.primaryLight,
  primaryMid: palette.primaryMidLight,
  primaryLight: palette.primaryMidLight,
  primaryDark: palette.onPrimaryDark,
  onPrimary: palette.onPrimaryLight,
  brandMark: {
    body: palette.primaryLight,
    seed: palette.brandSeedLight,
    gleamMid: palette.brandGleamMid,
    aura: 'rgba(18, 91, 65, 0.09)',
  },

  background: palette.alabastroBg,
  surface: palette.alabastroSurface,
  surfaceRaised: palette.alabastroSurface,
  surfaceSubtle: palette.alabastroTonal,
  tonal: palette.alabastroTonal,

  textPrimary: palette.alabastroText1,
  textSecondary: palette.alabastroText2,
  textTertiary: palette.alabastroText3,
  textInverse: palette.white,

  border: palette.alabastroHairline,
  hairline: palette.alabastroHairline,
  borderSubtle: palette.alabastroHairline,
  borderStrong: palette.alabastroText3,
  controlBorder: palette.alabastroText3,

  status: {
    healthy: {
      main: palette.statusHealthyLight,
      background: palette.healthyTintLight,
      border: palette.healthyBorderLight,
      text: palette.healthyTextLight,
    },
    watch: {
      main: palette.statusWatchLight,
      background: palette.watchTintLight,
      border: palette.watchBorderLight,
      text: palette.watchTextLight,
    },
    act: lightActStatus,
    actNow: lightActStatus,
    lowConfidence: {
      main: palette.statusLowConfLight,
      background: palette.alabastroTonal,
      border: palette.alabastroHairline,
      text: palette.statusLowConfLight,
    },
  },

  crops: {
    coffee: {
      accent: palette.statusActLight,
      accentSubtle: palette.actTintLight,
      badgeText: palette.actTextLight,
    },
    cacao: {
      accent: palette.cacaoAccentLight,
      accentSubtle: palette.watchTintLight,
      badgeText: palette.watchTextLight,
    },
    banana: {
      accent: palette.statusHealthyLight,
      accentSubtle: palette.healthyTintLight,
      badgeText: palette.healthyTextLight,
    },
  },

  overlay: lightOverlay,
};

export const darkColors: ThemeColors = {
  primary: palette.primaryDark,
  primaryMid: palette.primaryMidDark,
  primaryLight: palette.primaryMidDark,
  primaryDark: palette.primaryLight,
  onPrimary: palette.onPrimaryDark,
  brandMark: {
    body: palette.brandBodyDark,
    seed: palette.brandSeedDark,
    gleamMid: palette.brandGleamMid,
    aura: 'rgba(52, 168, 123, 0.16)',
  },

  background: palette.basaltoBg,
  surface: palette.basaltoSurface,
  surfaceRaised: palette.basaltoSurface,
  surfaceSubtle: palette.basaltoTonal,
  tonal: palette.basaltoTonal,

  textPrimary: palette.basaltoText1,
  textSecondary: palette.basaltoText2,
  textTertiary: palette.basaltoText3,
  textInverse: palette.basaltoBg,

  border: palette.basaltoHairline,
  hairline: palette.basaltoHairline,
  borderSubtle: palette.basaltoHairline,
  borderStrong: palette.basaltoText3,
  controlBorder: palette.basaltoText3,

  status: {
    healthy: {
      main: palette.statusHealthyDark,
      background: palette.healthyTintDark,
      border: palette.healthyBorderDark,
      text: palette.healthyTextDark,
    },
    watch: {
      main: palette.statusWatchDark,
      background: palette.watchTintDark,
      border: palette.watchBorderDark,
      text: palette.watchTextDark,
    },
    act: darkActStatus,
    actNow: darkActStatus,
    lowConfidence: {
      main: palette.statusLowConfDark,
      background: palette.basaltoTonal,
      border: palette.basaltoHairline,
      text: palette.statusLowConfDark,
    },
  },

  crops: {
    coffee: {
      accent: palette.statusActDark,
      accentSubtle: palette.actTintDark,
      badgeText: palette.actTextDark,
    },
    cacao: {
      accent: palette.statusWatchDark,
      accentSubtle: palette.watchTintDark,
      badgeText: palette.watchTextDark,
    },
    banana: {
      accent: palette.statusHealthyDark,
      accentSubtle: palette.healthyTintDark,
      badgeText: palette.healthyTextDark,
    },
  },

  overlay: darkOverlay,
};

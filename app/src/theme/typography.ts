import type { TextStyle } from 'react-native';

import { BUNDLED_FONT_NAMES, type BundledFontName } from './fonts';

/**
 * Logical v7 font family roles (Spec 1.3).
 * Android resolves static weights from distinct registered font family names, so
 * fontFamily(role, weight?) returns the exact bundled TTF name when FONTS_BUNDLED is true.
 */
export const fontFamilies = {
  display: 'BricolageGrotesque',
  body: 'Figtree',
  wordmark: 'Fraunces',
} as const;

export type FontFamilyRole = keyof typeof fontFamilies;

export const fontWeights = {
  regular: '400' as const,
  medium: '500' as const,
  semiBold: '600' as const,
  bold: '700' as const,
};

export type FontWeightValue = (typeof fontWeights)[keyof typeof fontWeights];
export type FontWeightOrStyle = FontWeightValue | 'italic';

export const FONTS_BUNDLED = true;

export function fontFamily(
  role: FontFamilyRole,
  weight?: FontWeightOrStyle,
  italic = false,
): BundledFontName | undefined {
  if (!FONTS_BUNDLED) {
    return undefined;
  }

  const isItalic = italic || weight === 'italic';

  switch (role) {
    case 'wordmark':
      if (isItalic || weight === fontWeights.medium) {
        return BUNDLED_FONT_NAMES.frauncesMediumItalic;
      }
      return BUNDLED_FONT_NAMES.frauncesSemiBold;

    case 'display':
      if (
        weight === fontWeights.semiBold ||
        weight === fontWeights.medium ||
        weight === fontWeights.regular
      ) {
        return BUNDLED_FONT_NAMES.bricolageSemiBold;
      }
      return BUNDLED_FONT_NAMES.bricolageBold;

    case 'body':
      if (isItalic) {
        return BUNDLED_FONT_NAMES.figtreeRegularItalic;
      }
      switch (weight) {
        case fontWeights.medium:
          return BUNDLED_FONT_NAMES.figtreeMedium;
        case fontWeights.semiBold:
          return BUNDLED_FONT_NAMES.figtreeSemiBold;
        case fontWeights.bold:
          return BUNDLED_FONT_NAMES.figtreeBold;
        case fontWeights.regular:
        default:
          return BUNDLED_FONT_NAMES.figtreeRegular;
      }
  }
}

/**
 * Returns the TextStyle font properties for a role + weight/italic pair.
 * When a bundled family is resolved, fontWeight/fontStyle are omitted because the
 * static TTF encodes the weight and slant (setting fontWeight on Android breaks custom fonts).
 */
export function withFontFamily(
  role: FontFamilyRole,
  weight?: FontWeightOrStyle,
  italic = false,
): Pick<TextStyle, 'fontFamily' | 'fontWeight' | 'fontStyle'> {
  const resolved = fontFamily(role, weight, italic);
  if (resolved !== undefined) {
    return { fontFamily: resolved };
  }

  const fallback: Pick<TextStyle, 'fontWeight' | 'fontStyle'> = {};
  if (italic || weight === 'italic') {
    fallback.fontStyle = 'italic';
  }
  if (weight !== undefined && weight !== 'italic') {
    fallback.fontWeight = weight;
  }
  return fallback;
}

export const fontSizes = {
  // Base scale (preserved for existing screens/components)
  display: 32,
  title1: 28,
  title2: 22,
  title3: 18,
  headline: 16,
  body: 15,
  callout: 14,
  subhead: 13,
  caption: 11,

  // v7 spec size scale (Spec 1.3: 36 -> 11)
  wordmark: 36,
  ndviValue: 28,
  diseaseTitle: 27,
  screenTitle: 26,
  appBarTitle: 20,
  sectionPrompt: 19,
  sheetTitle: 18,
  farmTitle: 17,
  sectionTitle: 16.5,
  analyzingLabel: 16,
  tileTitle: 15.5,
  buttonLabel: 15,
  itemTitle: 14.5,
  compactAction: 14,
  alertTitle: 13.5,
  cardBody: 13,
  chipLabel: 12.5,
  eyebrow: 12,
  statusEyebrow: 11.5,
  tabLabel: 11,
} as const;

export const lineHeights = {
  // Base scale
  display: 38,
  title1: 34,
  title2: 28,
  title3: 24,
  headline: 22,
  body: 22,
  callout: 20,
  subhead: 18,
  caption: 14,

  // v7 spec line heights (Spec 1.3)
  wordmark: 39,
  ndviValue: 32,
  diseaseTitle: 30,
  screenTitle: 29,
  appBarTitle: 24,
  sectionPrompt: 24,
  sheetTitle: 23,
  farmTitle: 22,
  sectionTitle: 21,
  analyzingLabel: 22,
  tileTitle: 17,
  buttonLabel: 20,
  itemTitle: 19,
  compactAction: 20,
  alertTitle: 20,
  cardBody: 19,
  chipLabel: 18,
  eyebrow: 16,
  statusEyebrow: 15,
  tabLabel: 14,
} as const;

/**
 * Upper bounds for the system font scale (`maxFontSizeMultiplier`).
 *
 * They sit above Android's largest font scale (2.0) on purpose: with React Native 0.76 and the
 * new architecture, a cap that is *below* the system scale makes Android measure the text
 * smaller than it draws it, so labels were cut ("Escanear hoja de", "Ini...") at 130 % (#212).
 * The roles stay so a real cap can come back once the renderer is fixed.
 */
export const fontScaleLimits = {
  heading: 2.5,
  control: 2.5,
  body: 2.5,
} as const;

export interface TypographyTokens {
  // Base presets
  display: TextStyle;
  title1: TextStyle;
  title2: TextStyle;
  title3: TextStyle;
  headline: TextStyle;
  body: TextStyle;
  bodyMedium: TextStyle;
  bodyBold: TextStyle;
  callout: TextStyle;
  subhead: TextStyle;
  subheadMedium: TextStyle;
  caption: TextStyle;

  // v7 spec role presets (Spec 1.3)
  wordmark: TextStyle;
  ndviValue: TextStyle;
  diseaseTitle: TextStyle;
  screenTitle: TextStyle;
  appBarTitle: TextStyle;
  sectionPrompt: TextStyle;
  sheetTitle: TextStyle;
  farmTitle: TextStyle;
  sectionTitle: TextStyle;
  analyzingLabel: TextStyle;
  tileTitle: TextStyle;
  buttonLabel: TextStyle;
  itemTitle: TextStyle;
  compactAction: TextStyle;
  alertTitle: TextStyle;
  cardBody: TextStyle;
  chipLabel: TextStyle;
  eyebrow: TextStyle;
  statusEyebrow: TextStyle;
  tabLabel: TextStyle;
}

export const typography: TypographyTokens = {
  display: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.display,
    lineHeight: lineHeights.display,
    letterSpacing: -0.5,
  },
  title1: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.title1,
    lineHeight: lineHeights.title1,
    letterSpacing: -0.4,
  },
  title2: {
    ...withFontFamily('display', fontWeights.semiBold),
    fontSize: fontSizes.title2,
    lineHeight: lineHeights.title2,
    letterSpacing: -0.3,
  },
  title3: {
    ...withFontFamily('display', fontWeights.semiBold),
    fontSize: fontSizes.title3,
    lineHeight: lineHeights.title3,
    letterSpacing: -0.2,
  },
  headline: {
    ...withFontFamily('body', fontWeights.semiBold),
    fontSize: fontSizes.headline,
    lineHeight: lineHeights.headline,
  },
  body: {
    ...withFontFamily('body', fontWeights.regular),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
  },
  bodyMedium: {
    ...withFontFamily('body', fontWeights.medium),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
  },
  bodyBold: {
    ...withFontFamily('body', fontWeights.bold),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
  },
  callout: {
    ...withFontFamily('body', fontWeights.regular),
    fontSize: fontSizes.callout,
    lineHeight: lineHeights.callout,
  },
  subhead: {
    ...withFontFamily('body', fontWeights.regular),
    fontSize: fontSizes.subhead,
    lineHeight: lineHeights.subhead,
  },
  subheadMedium: {
    ...withFontFamily('body', fontWeights.medium),
    fontSize: fontSizes.subhead,
    lineHeight: lineHeights.subhead,
  },
  caption: {
    ...withFontFamily('body', fontWeights.medium),
    fontSize: fontSizes.caption,
    lineHeight: lineHeights.caption,
    letterSpacing: 0.2,
  },

  // v7 spec role presets
  wordmark: {
    ...withFontFamily('wordmark', fontWeights.semiBold),
    fontSize: fontSizes.wordmark,
    lineHeight: lineHeights.wordmark,
    letterSpacing: -0.9,
  },
  ndviValue: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.ndviValue,
    lineHeight: lineHeights.ndviValue,
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
  },
  diseaseTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.diseaseTitle,
    lineHeight: lineHeights.diseaseTitle,
    letterSpacing: -0.675,
  },
  screenTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.screenTitle,
    lineHeight: lineHeights.screenTitle,
    letterSpacing: -0.65,
  },
  appBarTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.appBarTitle,
    lineHeight: lineHeights.appBarTitle,
    letterSpacing: -0.5,
  },
  sectionPrompt: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.sectionPrompt,
    lineHeight: lineHeights.sectionPrompt,
    letterSpacing: -0.475,
  },
  sheetTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.sheetTitle,
    lineHeight: lineHeights.sheetTitle,
    letterSpacing: -0.45,
  },
  farmTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.farmTitle,
    lineHeight: lineHeights.farmTitle,
    letterSpacing: -0.425,
  },
  sectionTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.sectionTitle,
    lineHeight: lineHeights.sectionTitle,
    letterSpacing: -0.4125,
  },
  analyzingLabel: {
    ...withFontFamily('body', fontWeights.medium),
    fontSize: fontSizes.analyzingLabel,
    lineHeight: lineHeights.analyzingLabel,
  },
  tileTitle: {
    ...withFontFamily('display', fontWeights.bold),
    fontSize: fontSizes.tileTitle,
    lineHeight: lineHeights.tileTitle,
    letterSpacing: -0.3875,
  },
  buttonLabel: {
    ...withFontFamily('body', fontWeights.semiBold),
    fontSize: fontSizes.buttonLabel,
    lineHeight: lineHeights.buttonLabel,
  },
  itemTitle: {
    ...withFontFamily('body', fontWeights.bold),
    fontSize: fontSizes.itemTitle,
    lineHeight: lineHeights.itemTitle,
  },
  compactAction: {
    ...withFontFamily('body', fontWeights.semiBold),
    fontSize: fontSizes.compactAction,
    lineHeight: lineHeights.compactAction,
  },
  alertTitle: {
    ...withFontFamily('body', fontWeights.bold),
    fontSize: fontSizes.alertTitle,
    lineHeight: lineHeights.alertTitle,
  },
  cardBody: {
    ...withFontFamily('body', fontWeights.regular),
    fontSize: fontSizes.cardBody,
    lineHeight: lineHeights.cardBody,
  },
  chipLabel: {
    ...withFontFamily('body', fontWeights.semiBold),
    fontSize: fontSizes.chipLabel,
    lineHeight: lineHeights.chipLabel,
  },
  eyebrow: {
    ...withFontFamily('body', fontWeights.semiBold),
    fontSize: fontSizes.eyebrow,
    lineHeight: lineHeights.eyebrow,
  },
  statusEyebrow: {
    ...withFontFamily('body', fontWeights.bold),
    fontSize: fontSizes.statusEyebrow,
    lineHeight: lineHeights.statusEyebrow,
    letterSpacing: 0.69,
    textTransform: 'uppercase',
  },
  tabLabel: {
    ...withFontFamily('body', fontWeights.medium),
    fontSize: fontSizes.tabLabel,
    lineHeight: lineHeights.tabLabel,
  },
};

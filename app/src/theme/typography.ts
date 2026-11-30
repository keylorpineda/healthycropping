import type { TextStyle } from 'react-native';

/**
 * Planned v7 font families (Spec 1.3).
 * While FONTS_BUNDLED is false, fontFamily() returns undefined so React Native uses system fonts.
 */
export const fontFamilies = {
  display: 'BricolageGrotesque',
  body: 'Figtree',
  wordmark: 'Fraunces',
} as const;

export type FontFamilyRole = keyof typeof fontFamilies;

export const FONTS_BUNDLED = false;

export function fontFamily(role: FontFamilyRole): string | undefined {
  return FONTS_BUNDLED ? fontFamilies[role] : undefined;
}

function withFontFamily(role: FontFamilyRole): Pick<TextStyle, 'fontFamily'> {
  const resolved = fontFamily(role);
  return resolved !== undefined ? { fontFamily: resolved } : {};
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
 * Upper bounds for the system font scale (`maxFontSizeMultiplier`). Large Android font
 * settings stay readable without breaking rows: headings grow less than body text.
 */
export const fontScaleLimits = {
  heading: 1.2,
  control: 1.3,
  body: 1.45,
} as const;

export const fontWeights = {
  regular: '400' as const,
  medium: '500' as const,
  semiBold: '600' as const,
  bold: '700' as const,
};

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
    ...withFontFamily('display'),
    fontSize: fontSizes.display,
    lineHeight: lineHeights.display,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.5,
  },
  title1: {
    ...withFontFamily('display'),
    fontSize: fontSizes.title1,
    lineHeight: lineHeights.title1,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.4,
  },
  title2: {
    ...withFontFamily('display'),
    fontSize: fontSizes.title2,
    lineHeight: lineHeights.title2,
    fontWeight: fontWeights.semiBold,
    letterSpacing: -0.3,
  },
  title3: {
    ...withFontFamily('display'),
    fontSize: fontSizes.title3,
    lineHeight: lineHeights.title3,
    fontWeight: fontWeights.semiBold,
    letterSpacing: -0.2,
  },
  headline: {
    ...withFontFamily('body'),
    fontSize: fontSizes.headline,
    lineHeight: lineHeights.headline,
    fontWeight: fontWeights.semiBold,
  },
  body: {
    ...withFontFamily('body'),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
    fontWeight: fontWeights.regular,
  },
  bodyMedium: {
    ...withFontFamily('body'),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
    fontWeight: fontWeights.medium,
  },
  bodyBold: {
    ...withFontFamily('body'),
    fontSize: fontSizes.body,
    lineHeight: lineHeights.body,
    fontWeight: fontWeights.bold,
  },
  callout: {
    ...withFontFamily('body'),
    fontSize: fontSizes.callout,
    lineHeight: lineHeights.callout,
    fontWeight: fontWeights.regular,
  },
  subhead: {
    ...withFontFamily('body'),
    fontSize: fontSizes.subhead,
    lineHeight: lineHeights.subhead,
    fontWeight: fontWeights.regular,
  },
  subheadMedium: {
    ...withFontFamily('body'),
    fontSize: fontSizes.subhead,
    lineHeight: lineHeights.subhead,
    fontWeight: fontWeights.medium,
  },
  caption: {
    ...withFontFamily('body'),
    fontSize: fontSizes.caption,
    lineHeight: lineHeights.caption,
    fontWeight: fontWeights.medium,
    letterSpacing: 0.2,
  },

  // v7 spec role presets
  wordmark: {
    ...withFontFamily('wordmark'),
    fontSize: fontSizes.wordmark,
    lineHeight: lineHeights.wordmark,
    fontWeight: fontWeights.semiBold,
    letterSpacing: -0.9,
  },
  ndviValue: {
    ...withFontFamily('display'),
    fontSize: fontSizes.ndviValue,
    lineHeight: lineHeights.ndviValue,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
  },
  diseaseTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.diseaseTitle,
    lineHeight: lineHeights.diseaseTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.675,
  },
  screenTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.screenTitle,
    lineHeight: lineHeights.screenTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.65,
  },
  appBarTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.appBarTitle,
    lineHeight: lineHeights.appBarTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.5,
  },
  sectionPrompt: {
    ...withFontFamily('display'),
    fontSize: fontSizes.sectionPrompt,
    lineHeight: lineHeights.sectionPrompt,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.475,
  },
  sheetTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.sheetTitle,
    lineHeight: lineHeights.sheetTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.45,
  },
  farmTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.farmTitle,
    lineHeight: lineHeights.farmTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.425,
  },
  sectionTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.sectionTitle,
    lineHeight: lineHeights.sectionTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.4125,
  },
  analyzingLabel: {
    ...withFontFamily('body'),
    fontSize: fontSizes.analyzingLabel,
    lineHeight: lineHeights.analyzingLabel,
    fontWeight: fontWeights.medium,
  },
  tileTitle: {
    ...withFontFamily('display'),
    fontSize: fontSizes.tileTitle,
    lineHeight: lineHeights.tileTitle,
    fontWeight: fontWeights.bold,
    letterSpacing: -0.3875,
  },
  buttonLabel: {
    ...withFontFamily('body'),
    fontSize: fontSizes.buttonLabel,
    lineHeight: lineHeights.buttonLabel,
    fontWeight: fontWeights.semiBold,
  },
  itemTitle: {
    ...withFontFamily('body'),
    fontSize: fontSizes.itemTitle,
    lineHeight: lineHeights.itemTitle,
    fontWeight: fontWeights.bold,
  },
  compactAction: {
    ...withFontFamily('body'),
    fontSize: fontSizes.compactAction,
    lineHeight: lineHeights.compactAction,
    fontWeight: fontWeights.semiBold,
  },
  alertTitle: {
    ...withFontFamily('body'),
    fontSize: fontSizes.alertTitle,
    lineHeight: lineHeights.alertTitle,
    fontWeight: fontWeights.bold,
  },
  cardBody: {
    ...withFontFamily('body'),
    fontSize: fontSizes.cardBody,
    lineHeight: lineHeights.cardBody,
    fontWeight: fontWeights.regular,
  },
  chipLabel: {
    ...withFontFamily('body'),
    fontSize: fontSizes.chipLabel,
    lineHeight: lineHeights.chipLabel,
    fontWeight: fontWeights.semiBold,
  },
  eyebrow: {
    ...withFontFamily('body'),
    fontSize: fontSizes.eyebrow,
    lineHeight: lineHeights.eyebrow,
    fontWeight: fontWeights.semiBold,
  },
  statusEyebrow: {
    ...withFontFamily('body'),
    fontSize: fontSizes.statusEyebrow,
    lineHeight: lineHeights.statusEyebrow,
    fontWeight: fontWeights.bold,
    letterSpacing: 0.69,
    textTransform: 'uppercase',
  },
  tabLabel: {
    ...withFontFamily('body'),
    fontSize: fontSizes.tabLabel,
    lineHeight: lineHeights.tabLabel,
    fontWeight: fontWeights.medium,
  },
};

import type { FontSource } from 'expo-font';

/**
 * Bundled static font family names registered with expo-font on startup (Spec 1.3).
 * Android does not map fontWeight onto separate static TTF files under a shared family
 * name, so each weight/style file is registered under its exact file stem.
 */
export const BUNDLED_FONT_NAMES = {
  frauncesSemiBold: 'Fraunces_600SemiBold',
  frauncesMediumItalic: 'Fraunces_500Medium_Italic',
  bricolageSemiBold: 'BricolageGrotesque_600SemiBold',
  bricolageBold: 'BricolageGrotesque_700Bold',
  figtreeRegular: 'Figtree_400Regular',
  figtreeRegularItalic: 'Figtree_400Regular_Italic',
  figtreeMedium: 'Figtree_500Medium',
  figtreeSemiBold: 'Figtree_600SemiBold',
  figtreeBold: 'Figtree_700Bold',
} as const;

export type BundledFontName = (typeof BUNDLED_FONT_NAMES)[keyof typeof BUNDLED_FONT_NAMES];

/* eslint-disable @typescript-eslint/no-require-imports -- static font assets for Metro */
export const fontAssets: Record<BundledFontName, FontSource> = {
  [BUNDLED_FONT_NAMES.frauncesSemiBold]:
    require('../../assets/fonts/Fraunces_600SemiBold.ttf') as number,
  [BUNDLED_FONT_NAMES.frauncesMediumItalic]:
    require('../../assets/fonts/Fraunces_500Medium_Italic.ttf') as number,
  [BUNDLED_FONT_NAMES.bricolageSemiBold]:
    require('../../assets/fonts/BricolageGrotesque_600SemiBold.ttf') as number,
  [BUNDLED_FONT_NAMES.bricolageBold]:
    require('../../assets/fonts/BricolageGrotesque_700Bold.ttf') as number,
  [BUNDLED_FONT_NAMES.figtreeRegular]:
    require('../../assets/fonts/Figtree_400Regular.ttf') as number,
  [BUNDLED_FONT_NAMES.figtreeRegularItalic]:
    require('../../assets/fonts/Figtree_400Regular_Italic.ttf') as number,
  [BUNDLED_FONT_NAMES.figtreeMedium]: require('../../assets/fonts/Figtree_500Medium.ttf') as number,
  [BUNDLED_FONT_NAMES.figtreeSemiBold]:
    require('../../assets/fonts/Figtree_600SemiBold.ttf') as number,
  [BUNDLED_FONT_NAMES.figtreeBold]: require('../../assets/fonts/Figtree_700Bold.ttf') as number,
};
/* eslint-enable @typescript-eslint/no-require-imports */

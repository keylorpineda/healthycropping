/**
 * HealthyCropping v7 Design Tokens - Spacing (Spec 1.4)
 */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
  massive: 48,
  colossal: 64,
} as const;

/**
 * Screen and component layout dimensions from v7 Spec 1.4.
 */
export const layoutSpacing = {
  screenHorizontal: 18,
  scrollTop: 12,
  scrollBottom: 20,
  scrollGap: 15,
  tonalBoxVertical: 13,
  tonalBoxHorizontal: 15,
  bottomBarHeight: 64,
  bottomBarTop: 4,
  bottomBarHorizontal: 10,
  bottomBarBottom: 8,
  sheetTop: 20,
  sheetHorizontal: 20,
  sheetBottom: 28,
  sheetGap: 14,
  homeFooterTop: 8,
  homeFooterBottom: 10,
  resultFooterGap: 10,
  lowconfFooterTop: 10,
  lowconfFooterBottom: 24,
  lowconfFooterGap: 8,
  cameraOverlayTop: 12,
  cameraOverlayHorizontal: 16,
  cameraOverlayBottom: 26,
  analyzingOverlayHorizontal: 24,
  analyzingOverlayBottom: 28,
  analyzingOverlayGap: 12,
  splashHorizontal: 24,
  splashActionsBottom: 34,
  splashActionsGap: 10,
  buttonMinHeight: 50,
  buttonFooterMinHeight: 52,
  buttonLargeMinHeight: 54,
  buttonGap: 9,
  chipPaddingHorizontal: 14,
  chipMinHeight: 34,
  chipVerticalHitSlop: 7,
  statusDotSm: 6,
  statusDotMd: 8,
  tabItemGap: 3,
  tabIconSize: 20,
  bannerGap: 11,
  hairlineWidth: 1,
} as const;

export type SpacingToken = keyof typeof spacing;
export type LayoutSpacingToken = keyof typeof layoutSpacing;

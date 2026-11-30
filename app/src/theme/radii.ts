/**
 * HealthyCropping v7 Design Tokens - Radii (Spec 1.4)
 */
export const radii = {
  // Base scale (preserved for existing screens/components)
  none: 0,
  xs: 4,
  sm: 6,
  md: 10,
  lg: 16,
  xl: 24,
  full: 9999,

  // v7 semantic roles (Spec 1.4)
  ndviBar: 4,
  logo: 10,
  thumbSm: 11,
  thumbMd: 13,
  button: 14,
  tonalBox: 16,
  card: 18,
  cropTile: 18,
  hero: 20,
  sheetTop: 24,
  pill: 999,
} as const;

export type RadiusToken = keyof typeof radii;

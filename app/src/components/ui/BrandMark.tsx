import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { darkColors, lightColors, type Theme, useTheme } from '@/theme';

export type BrandMarkVariant = 'light' | 'dark' | 'mono';

export interface BrandMarkPieceProps {
  /** Overall mark edge length in dp (scaled from the 24-unit grid). */
  size: number;
  color: string;
  style?: StyleProp<ViewStyle> | undefined;
  testID?: string | undefined;
}

export interface BrandMarkPiecesRenderArg {
  pillar: React.ReactElement;
  seed: React.ReactElement;
  leaf: React.ReactElement;
  colors: { body: string; seed: string };
}

export interface BrandMarkProps {
  /** Edge length in dp (the mark is square on a 24x24 grid). */
  size?: number | undefined;
  /** Color mode: 'light' | 'dark' | 'mono'. Defaults to matching the active theme. */
  variant?: BrandMarkVariant | undefined;
  /** Fill color used when variant is 'mono' (defaults to theme.colors.textPrimary). */
  color?: string | undefined;
  accessibilityLabel?: string | undefined;
  /** Optional render hook so animated containers (splash, analyzing pill) can wrap each piece. */
  renderPieces?: ((pieces: BrandMarkPiecesRenderArg) => React.ReactNode) | undefined;
  testID?: string | undefined;
  style?: StyleProp<ViewStyle> | undefined;
}

const GRID_SIZE = 24;

export interface BrandMarkPieceStyles {
  pillar: ViewStyle;
  seed: ViewStyle;
  leaf: ViewStyle;
}

/** Computes exact 24-unit grid coordinates and corner radii for the 3 "La Parcela h" pieces. */
export function getBrandMarkPieceStyles(size: number): BrandMarkPieceStyles {
  const u = size / GRID_SIZE;
  return {
    pillar: {
      position: 'absolute',
      left: 3 * u,
      top: 3 * u,
      width: 7.5 * u,
      height: 18 * u,
      borderTopLeftRadius: 6 * u,
      borderTopRightRadius: 1.5 * u,
      borderBottomLeftRadius: 1.5 * u,
      borderBottomRightRadius: 1.5 * u,
    },
    seed: {
      position: 'absolute',
      left: 13.5 * u,
      top: 3 * u,
      width: 7.5 * u,
      height: 7.5 * u,
      borderRadius: 3.75 * u,
    },
    leaf: {
      position: 'absolute',
      left: 13.5 * u,
      top: 13.5 * u,
      width: 7.5 * u,
      height: 7.5 * u,
      borderTopLeftRadius: 1.5 * u,
      borderTopRightRadius: 1.5 * u,
      borderBottomLeftRadius: 1.5 * u,
      borderBottomRightRadius: 6 * u,
    },
  };
}

/** Resolves body and seed fill colors from theme brandMark tokens. */
export function resolveBrandMarkColors(
  variant: BrandMarkVariant | undefined,
  theme: Theme,
  monoColor?: string,
): { body: string; seed: string } {
  const resolvedVariant: BrandMarkVariant = variant ?? (theme.isDark ? 'dark' : 'light');
  switch (resolvedVariant) {
    case 'light':
      return {
        body: lightColors.brandMark.body,
        seed: lightColors.brandMark.seed,
      };
    case 'dark':
      return {
        body: darkColors.brandMark.body,
        seed: darkColors.brandMark.seed,
      };
    case 'mono': {
      const fill = monoColor ?? theme.colors.textPrimary;
      return { body: fill, seed: fill };
    }
  }
}

/** Piece 1 of "La Parcela h": left vertical stem pillar (x 3..10.5, y 3..21). */
export function BrandMarkPillar({
  size,
  color,
  style,
  testID,
}: BrandMarkPieceProps): React.JSX.Element {
  const { pillar } = getBrandMarkPieceStyles(size);
  return <View testID={testID} style={[pillar, { backgroundColor: color }, style]} />;
}

/** Piece 2 of "La Parcela h": top-right seed disc (centre 17.25, 6.75, r 3.75). */
export function BrandMarkSeed({
  size,
  color,
  style,
  testID,
}: BrandMarkPieceProps): React.JSX.Element {
  const { seed } = getBrandMarkPieceStyles(size);
  return <View testID={testID} style={[seed, { backgroundColor: color }, style]} />;
}

/** Piece 3 of "La Parcela h": bottom-right leaf arch (x 13.5..21, y 13.5..21). */
export function BrandMarkLeaf({
  size,
  color,
  style,
  testID,
}: BrandMarkPieceProps): React.JSX.Element {
  const { leaf } = getBrandMarkPieceStyles(size);
  return <View testID={testID} style={[leaf, { backgroundColor: color }, style]} />;
}

/**
 * The HealthyCropping v7 "La Parcela h" monogram rendered from 3 plain Views on a
 * scaled 24-unit grid (zero SVG runtime dependency).
 */
export function BrandMark({
  size = 40,
  variant,
  color,
  accessibilityLabel,
  renderPieces,
  testID,
  style,
}: BrandMarkProps): React.JSX.Element {
  const theme = useTheme();
  const colors = resolveBrandMarkColors(variant, theme, color);
  const baseId = testID ?? 'brand-mark';

  const pillar = <BrandMarkPillar size={size} color={colors.body} testID={`${baseId}-pillar`} />;
  const seed = <BrandMarkSeed size={size} color={colors.seed} testID={`${baseId}-seed`} />;
  const leaf = <BrandMarkLeaf size={size} color={colors.body} testID={`${baseId}-leaf`} />;

  const isAccessible = typeof accessibilityLabel === 'string' && accessibilityLabel.length > 0;

  return (
    <View
      testID={testID}
      accessible={isAccessible}
      accessibilityRole={isAccessible ? 'image' : undefined}
      accessibilityLabel={isAccessible ? accessibilityLabel : undefined}
      importantForAccessibility={isAccessible ? 'yes' : 'no-hide-descendants'}
      style={[{ width: size, height: size, position: 'relative' }, style]}
    >
      {renderPieces ? (
        renderPieces({ pillar, seed, leaf, colors })
      ) : (
        <>
          {pillar}
          {seed}
          {leaf}
        </>
      )}
    </View>
  );
}

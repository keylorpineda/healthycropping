import {
  BUNDLED_FONT_NAMES,
  FONTS_BUNDLED,
  darkColors,
  darkElevation,
  darkTheme,
  duration,
  fontAssets,
  fontFamilies,
  fontFamily,
  fontSizes,
  fontWeights,
  layoutSpacing,
  lightColors,
  lightElevation,
  lightTheme,
  lineHeights,
  motion,
  overlay,
  palette,
  radii,
  spacing,
  spring,
  typography,
  withFontFamily,
} from '../index';

describe('Design tokens integrity', () => {
  describe('Color palettes', () => {
    it('defines non-empty hex values in base palette', () => {
      Object.entries(palette).forEach(([key, color]) => {
        expect(typeof color).toBe('string');
        if (key !== 'transparent') {
          expect(color).toMatch(/^#[0-9A-Fa-f]{6}$/);
        }
      });
    });

    it('defines complete light and dark theme color sets with matching structure', () => {
      const lightKeys = Object.keys(lightColors).sort();
      const darkKeys = Object.keys(darkColors).sort();
      expect(lightKeys).toEqual(darkKeys);

      expect(lightColors.primary).toBeDefined();
      expect(darkColors.primary).toBeDefined();
      expect(lightColors.status.healthy.main).toBeDefined();
      expect(darkColors.status.healthy.main).toBeDefined();
      expect(lightColors.crops.coffee.accent).toBeDefined();
      expect(darkColors.crops.coffee.accent).toBeDefined();
    });

    it('matches v7 Alabastro (light) semantic hex values from Spec 1.1', () => {
      expect(lightColors.background).toBe('#FAF9F6');
      expect(lightColors.surface).toBe('#FFFFFF');
      expect(lightColors.tonal).toBe('#F1EFEA');
      expect(lightColors.surfaceSubtle).toBe('#F1EFEA');
      expect(lightColors.border).toBe('#E7E4DC');
      expect(lightColors.hairline).toBe('#E7E4DC');
      expect(lightColors.primary).toBe('#125B41');
      expect(lightColors.primaryMid).toBe('#34A87B');
      expect(lightColors.onPrimary).toBe('#FFFFFF');
      expect(lightColors.textPrimary).toBe('#171C19');
      expect(lightColors.textSecondary).toBe('#57605A');
      expect(lightColors.textTertiary).toBe('#828B85');
      expect(lightColors.status.act.main).toBe('#B83B2A');
      expect(lightColors.status.actNow.main).toBe('#B83B2A');
      expect(lightColors.status.watch.main).toBe('#B86B14');
      expect(lightColors.status.healthy.main).toBe('#125B41');
      expect(lightColors.status.lowConfidence.main).toBe('#57605A');
      expect(lightColors.brandMark.body).toBe('#125B41');
      expect(lightColors.brandMark.seed).toBe('#1D8A5E');
    });

    it('matches v7 Basalto (dark) semantic hex values from Spec 1.1', () => {
      expect(darkColors.background).toBe('#121513');
      expect(darkColors.surface).toBe('#1B201D');
      expect(darkColors.tonal).toBe('#1B201D');
      expect(darkColors.surfaceSubtle).toBe('#1B201D');
      expect(darkColors.border).toBe('#2A322D');
      expect(darkColors.hairline).toBe('#2A322D');
      expect(darkColors.primary).toBe('#34A87B');
      expect(darkColors.primaryMid).toBe('#52C997');
      expect(darkColors.onPrimary).toBe('#071B12');
      expect(darkColors.textPrimary).toBe('#F3F4F2');
      expect(darkColors.textSecondary).toBe('#A8B2AC');
      expect(darkColors.textTertiary).toBe('#7C8781');
      expect(darkColors.status.act.main).toBe('#E56E5E');
      expect(darkColors.status.actNow.main).toBe('#E56E5E');
      expect(darkColors.status.watch.main).toBe('#E59F3E');
      expect(darkColors.status.healthy.main).toBe('#34A87B');
      expect(darkColors.status.lowConfidence.main).toBe('#A8B2AC');
      expect(darkColors.brandMark.body).toBe('#FAF9F6');
      expect(darkColors.brandMark.seed).toBe('#34A87B');
    });

    it('defines camera, analyzing, crop tile, and bottom sheet overlay tokens from Spec 1.2', () => {
      expect(overlay.cameraBackground).toBe('#0B120E');
      expect(overlay.cropTileFallback).toBe('#1D2B22');
      expect(overlay.cropScrimTop).toBe('rgba(14, 24, 18, 0.16)');
      expect(overlay.cropUnselectedDim).toBe('rgba(14, 24, 18, 0.18)');
      expect(overlay.onPrimarySurface).toBe('rgba(255, 255, 255, 0.14)');
      expect(overlay.onPrimaryRipple).toBe('rgba(255, 255, 255, 0.24)');
      expect(overlay.sheetBackdrop).toBe('rgba(0, 0, 0, 0.62)');
      expect(overlay.cameraScrimTop).toBe('rgba(0, 0, 0, 0.44)');
      expect(overlay.cameraScrimBottom).toBe('rgba(0, 0, 0, 0.64)');
      expect(lightColors.overlay.analyzingPillBackground).toBe('rgba(250, 249, 246, 0.93)');
      expect(lightColors.overlay.analyzingPillText).toBe('#171C19');
      expect(darkColors.overlay.analyzingPillBackground).toBe('rgba(18, 21, 19, 0.84)');
      expect(darkColors.overlay.analyzingPillBorder).toBe('rgba(255, 255, 255, 0.13)');
      expect(darkColors.overlay.analyzingPillText).toBe('#FAF9F6');
    });
  });

  describe('Typography scale', () => {
    it('defines positive line heights larger than font sizes', () => {
      (Object.keys(fontSizes) as (keyof typeof fontSizes)[]).forEach((key) => {
        expect(fontSizes[key]).toBeGreaterThan(0);
        expect(lineHeights[key]).toBeGreaterThanOrEqual(fontSizes[key]);
      });
    });

    it('provides standardized font weights', () => {
      expect(fontWeights.regular).toBe('400');
      expect(fontWeights.medium).toBe('500');
      expect(fontWeights.semiBold).toBe('600');
      expect(fontWeights.bold).toBe('700');
    });

    it('resolves bundled font family names per role, weight, and italic style', () => {
      expect(fontFamilies).toEqual({
        display: 'BricolageGrotesque',
        body: 'Figtree',
        wordmark: 'Fraunces',
      });
      expect(FONTS_BUNDLED).toBe(true);

      expect(fontFamily('body')).toBe('Figtree_400Regular');
      expect(fontFamily('body', '400')).toBe('Figtree_400Regular');
      expect(fontFamily('body', '500')).toBe('Figtree_500Medium');
      expect(fontFamily('body', '600')).toBe('Figtree_600SemiBold');
      expect(fontFamily('body', '700')).toBe('Figtree_700Bold');
      expect(fontFamily('body', 'italic')).toBe('Figtree_400Regular_Italic');
      expect(fontFamily('body', '400', true)).toBe('Figtree_400Regular_Italic');

      expect(fontFamily('display')).toBe('BricolageGrotesque_700Bold');
      expect(fontFamily('display', '600')).toBe('BricolageGrotesque_600SemiBold');
      expect(fontFamily('display', '700')).toBe('BricolageGrotesque_700Bold');

      expect(fontFamily('wordmark')).toBe('Fraunces_600SemiBold');
      expect(fontFamily('wordmark', '600')).toBe('Fraunces_600SemiBold');
      expect(fontFamily('wordmark', 'italic')).toBe('Fraunces_500Medium_Italic');
      expect(fontFamily('wordmark', '500', true)).toBe('Fraunces_500Medium_Italic');

      expect(withFontFamily('display', fontWeights.bold)).toEqual({
        fontFamily: 'BricolageGrotesque_700Bold',
      });
      expect(withFontFamily('body', 'italic')).toEqual({
        fontFamily: 'Figtree_400Regular_Italic',
      });
    });

    it('matches fontAssets keys 1-to-1 with the fontFamily resolver output set', () => {
      const roles = ['body', 'display', 'wordmark'] as const;
      const weights = [undefined, '400', '500', '600', '700', 'italic'] as const;
      const italics = [false, true] as const;

      const resolvedSet = new Set<string>();
      for (const role of roles) {
        for (const weight of weights) {
          for (const italic of italics) {
            const name = fontFamily(role, weight, italic);
            if (name !== undefined) {
              resolvedSet.add(name);
            }
          }
        }
      }

      const assetKeys = Object.keys(fontAssets);
      expect(assetKeys).toHaveLength(9);
      expect(Object.values(BUNDLED_FONT_NAMES).sort()).toEqual([...assetKeys].sort());
      expect([...resolvedSet].sort()).toEqual([...assetKeys].sort());
      assetKeys.forEach((key) => {
        expect(fontAssets[key as keyof typeof fontAssets]).toBeDefined();
      });
    });

    it('applies bundled fontFamily to every typography preset and omits fontWeight', () => {
      const displayPresets = new Set([
        'display',
        'title1',
        'title2',
        'title3',
        'ndviValue',
        'diseaseTitle',
        'screenTitle',
        'appBarTitle',
        'sectionPrompt',
        'sheetTitle',
        'farmTitle',
        'sectionTitle',
        'tileTitle',
      ]);

      Object.entries(typography).forEach(([key, style]) => {
        expect(style.fontFamily).toBeDefined();
        expect(style.fontWeight).toBeUndefined();
        expect(Object.keys(fontAssets)).toContain(style.fontFamily);

        if (key === 'wordmark') {
          expect(style.fontFamily).toBe('Fraunces_600SemiBold');
        } else if (displayPresets.has(key)) {
          expect(style.fontFamily).toMatch(/^BricolageGrotesque_/);
        } else {
          expect(style.fontFamily).toMatch(/^Figtree_/);
        }
      });
    });

    it('exports all base and v7 spec typography presets', () => {
      expect(typography.display.fontSize).toBe(32);
      expect(typography.title1.fontSize).toBe(28);
      expect(typography.title2.fontSize).toBe(22);
      expect(typography.title3.fontSize).toBe(18);
      expect(typography.headline.fontSize).toBe(16);
      expect(typography.body.fontSize).toBe(15);
      expect(typography.caption.fontSize).toBe(11);

      expect(typography.wordmark.fontSize).toBe(36);
      expect(typography.ndviValue.fontSize).toBe(28);
      expect(typography.diseaseTitle.fontSize).toBe(27);
      expect(typography.screenTitle.fontSize).toBe(26);
      expect(typography.appBarTitle.fontSize).toBe(20);
      expect(typography.sectionPrompt.fontSize).toBe(19);
      expect(typography.sheetTitle.fontSize).toBe(18);
      expect(typography.farmTitle.fontSize).toBe(17);
      expect(typography.sectionTitle.fontSize).toBe(16.5);
      expect(typography.analyzingLabel.fontSize).toBe(16);
      expect(typography.tileTitle.fontSize).toBe(15.5);
      expect(typography.buttonLabel.fontSize).toBe(15);
      expect(typography.itemTitle.fontSize).toBe(14.5);
      expect(typography.compactAction.fontSize).toBe(14);
      expect(typography.alertTitle.fontSize).toBe(13.5);
      expect(typography.cardBody.fontSize).toBe(13);
      expect(typography.chipLabel.fontSize).toBe(12.5);
      expect(typography.eyebrow.fontSize).toBe(12);
      expect(typography.statusEyebrow.fontSize).toBe(11.5);
      expect(typography.tabLabel.fontSize).toBe(11);
    });
  });

  describe('Spacing and Radii scales', () => {
    it('defines non-negative spacing tokens in increasing order', () => {
      const values = Object.values(spacing);
      values.forEach((val) => expect(val).toBeGreaterThanOrEqual(0));
      expect(spacing.none).toBe(0);
      expect(spacing.xs).toBe(4);
      expect(spacing.sm).toBe(8);
      expect(spacing.md).toBe(12);
      expect(spacing.lg).toBe(16);
      expect(spacing.xxl).toBe(24);
      expect(spacing.colossal).toBe(64);

      expect(layoutSpacing.screenHorizontal).toBe(18);
      expect(layoutSpacing.scrollGap).toBe(15);
      expect(layoutSpacing.tonalBoxVertical).toBe(13);
      expect(layoutSpacing.tonalBoxHorizontal).toBe(15);
      expect(layoutSpacing.bottomBarHeight).toBe(64);
      expect(layoutSpacing.sheetBottom).toBe(28);
      expect(layoutSpacing.splashActionsBottom).toBe(34);
    });

    it('defines base and v7 radii tokens from Spec 1.4', () => {
      expect(radii.none).toBe(0);
      expect(radii.sm).toBe(6);
      expect(radii.md).toBe(10);
      expect(radii.lg).toBe(16);
      expect(radii.xl).toBe(24);
      expect(radii.full).toBe(9999);

      expect(radii.ndviBar).toBe(4);
      expect(radii.logo).toBe(10);
      expect(radii.thumbSm).toBe(11);
      expect(radii.thumbMd).toBe(13);
      expect(radii.button).toBe(14);
      expect(radii.tonalBox).toBe(16);
      expect(radii.card).toBe(18);
      expect(radii.cropTile).toBe(18);
      expect(radii.hero).toBe(20);
      expect(radii.sheetTop).toBe(24);
      expect(radii.pill).toBe(999);
    });
  });

  describe('Elevation and Shadow tokens', () => {
    it('provides distinct elevation levels and v7 Spec 1.4 shadows for light and dark modes', () => {
      expect(lightElevation.none.elevation).toBe(0);
      expect(lightElevation.sm.elevation).toBe(1);
      expect(lightElevation.md.elevation).toBe(3);
      expect(lightElevation.lg.elevation).toBe(6);
      expect(lightElevation.xl.elevation).toBe(12);

      expect(darkElevation.sm.elevation).toBe(1);
      expect(darkElevation.lg.elevation).toBe(6);

      expect(lightElevation.brandAction).toMatchObject({
        shadowColor: '#125B41',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.24,
        shadowRadius: 22,
      });
      expect(lightElevation.card).toMatchObject({
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
      });
      expect(lightElevation.analyzingPill).toMatchObject({
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.24,
        shadowRadius: 30,
      });
      expect(darkElevation.analyzingPill).toMatchObject({
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.35,
        shadowRadius: 30,
      });
    });
  });

  describe('Motion tokens', () => {
    it('defines base and v7 Spec 1.5 durations', () => {
      expect(duration.instant).toBe(0);
      expect(duration.micro).toBe(100);
      expect(duration.fast).toBe(180);
      expect(duration.normal).toBe(280);
      expect(duration.relaxed).toBe(450);

      expect(duration.press).toBe(120);
      expect(duration.tile).toBe(180);
      expect(duration.theme).toBe(250);
      expect(duration.shutterFlash).toBe(220);
      expect(duration.analyzingBreathe).toBe(4000);
      expect(duration.dewSweep).toBe(3200);
      expect(duration.miniPulse).toBe(1500);
      expect(duration.splashTotal).toBe(2070);
    });

    it('returns duration.instant when reduceMotion is requested', () => {
      expect(motion.getDuration('normal', true)).toBe(0);
      expect(motion.getDuration('normal', false)).toBe(280);
      expect(motion.getDuration('splashTotal', true)).toBe(0);
      expect(motion.getDuration('splashTotal', false)).toBe(2070);
    });

    it('defines valid spring damping and stiffness presets', () => {
      expect(spring.snappy.stiffness).toBe(200);
      expect(spring.gentle.damping).toBe(20);
      expect(spring.bouncy.damping).toBe(12);
    });
  });

  describe('Theme objects', () => {
    it('creates lightTheme and darkTheme with matching structure', () => {
      expect(lightTheme.name).toBe('light');
      expect(lightTheme.isDark).toBe(false);
      expect(darkTheme.name).toBe('dark');
      expect(darkTheme.isDark).toBe(true);

      expect(lightTheme.colors).toEqual(lightColors);
      expect(darkTheme.colors).toEqual(darkColors);
      expect(lightTheme.spacing).toEqual(spacing);
      expect(darkTheme.spacing).toEqual(spacing);
    });
  });
});

import { darkColors, lightColors } from '../colors';

/**
 * Convert a hex color string (#RRGGBB) to linear relative luminance according to WCAG 2.1 specs.
 * Formula: https://www.w3.org/WAI/GL/wiki/Relative_luminance
 */
export function getRelativeLuminance(hex: string): number {
  const cleanHex = hex.replace('#', '');
  const r = parseInt(cleanHex.substring(0, 2), 16) / 255;
  const g = parseInt(cleanHex.substring(2, 4), 16) / 255;
  const b = parseInt(cleanHex.substring(4, 6), 16) / 255;

  const toLinear = (c: number): number => {
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };

  const rLin = toLinear(r);
  const gLin = toLinear(g);
  const bLin = toLinear(b);

  return 0.2126 * rLin + 0.7152 * gLin + 0.0722 * bLin;
}

/**
 * Calculate WCAG contrast ratio between two hex colors.
 * Returns a value in range [1.0, 21.0].
 */
export function getContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = getRelativeLuminance(foregroundHex);
  const l2 = getRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('WCAG AA Contrast Compliance', () => {
  const WCAG_AA_BODY_MIN = 4.5;
  const WCAG_AA_LARGE_TEXT_MIN = 3.0;

  describe('Light Theme Contrast (Alabastro)', () => {
    it('primary brand and UI accents satisfy WCAG graphical component contrast (>= 3.0:1)', () => {
      const primaryRatio = getContrastRatio(lightColors.primary, lightColors.surface);
      const actNowRatio = getContrastRatio(lightColors.status.actNow.main, lightColors.surface);
      expect(primaryRatio).toBeGreaterThanOrEqual(WCAG_AA_LARGE_TEXT_MIN);
      expect(actNowRatio).toBeGreaterThanOrEqual(WCAG_AA_LARGE_TEXT_MIN);
    });

    it('primary text on background, surface, and tonal satisfies WCAG AA (>= 4.5:1)', () => {
      expect(
        getContrastRatio(lightColors.textPrimary, lightColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(lightColors.textPrimary, lightColors.surface)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(lightColors.textPrimary, lightColors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('secondary text on background, surface, and tonal satisfies WCAG AA (>= 4.5:1)', () => {
      expect(
        getContrastRatio(lightColors.textSecondary, lightColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(
        getContrastRatio(lightColors.textSecondary, lightColors.surface),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(lightColors.textSecondary, lightColors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('onPrimary text on primary satisfies WCAG AA (>= 4.5:1)', () => {
      const ratio = getContrastRatio(lightColors.onPrimary, lightColors.primary);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });

    it('act, watch, and healthy status accents meet WCAG AA on background and tonal', () => {
      expect(
        getContrastRatio(lightColors.status.act.main, lightColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(
        getContrastRatio(lightColors.status.act.main, lightColors.tonal),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);

      expect(
        getContrastRatio(lightColors.status.healthy.main, lightColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(
        getContrastRatio(lightColors.status.healthy.main, lightColors.tonal),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);

      // v7 spec --watch (#B86B14) yields 3.87:1 on #FAF9F6 and 3.55:1 on #F1EFEA,
      // below 4.5:1 body text but above 3.0:1 for large text, dots, and UI indicators.
      expect(
        getContrastRatio(lightColors.status.watch.main, lightColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_LARGE_TEXT_MIN);
      expect(
        getContrastRatio(lightColors.status.watch.main, lightColors.tonal),
      ).toBeGreaterThanOrEqual(WCAG_AA_LARGE_TEXT_MIN);
    });

    it('status badge texts satisfy WCAG AA on their status backgrounds', () => {
      const healthyRatio = getContrastRatio(
        lightColors.status.healthy.text,
        lightColors.status.healthy.background,
      );
      const watchRatio = getContrastRatio(
        lightColors.status.watch.text,
        lightColors.status.watch.background,
      );
      const actNowRatio = getContrastRatio(
        lightColors.status.actNow.text,
        lightColors.status.actNow.background,
      );
      const lowConfRatio = getContrastRatio(
        lightColors.status.lowConfidence.text,
        lightColors.status.lowConfidence.background,
      );

      expect(healthyRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(watchRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(actNowRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(lowConfRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });

    it('crop badge texts satisfy WCAG AA on crop subtle backgrounds', () => {
      const coffeeRatio = getContrastRatio(
        lightColors.crops.coffee.badgeText,
        lightColors.crops.coffee.accentSubtle,
      );
      const cacaoRatio = getContrastRatio(
        lightColors.crops.cacao.badgeText,
        lightColors.crops.cacao.accentSubtle,
      );
      const bananaRatio = getContrastRatio(
        lightColors.crops.banana.badgeText,
        lightColors.crops.banana.accentSubtle,
      );

      expect(coffeeRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(cacaoRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(bananaRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });
  });

  describe('Dark Theme Contrast (Basalto)', () => {
    it('primary text on background, surface, and tonal satisfies WCAG AA (>= 4.5:1)', () => {
      expect(
        getContrastRatio(darkColors.textPrimary, darkColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(darkColors.textPrimary, darkColors.surface)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(darkColors.textPrimary, darkColors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('secondary text on background, surface, and tonal satisfies WCAG AA (>= 4.5:1)', () => {
      expect(
        getContrastRatio(darkColors.textSecondary, darkColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(darkColors.textSecondary, darkColors.surface)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(darkColors.textSecondary, darkColors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('onPrimary text on primary satisfies WCAG AA (>= 4.5:1)', () => {
      const ratio = getContrastRatio(darkColors.onPrimary, darkColors.primary);
      expect(ratio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });

    it('act, watch, and healthy status accents satisfy WCAG AA on background and tonal', () => {
      expect(
        getContrastRatio(darkColors.status.act.main, darkColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(darkColors.status.act.main, darkColors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );

      expect(
        getContrastRatio(darkColors.status.watch.main, darkColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(
        getContrastRatio(darkColors.status.watch.main, darkColors.tonal),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);

      expect(
        getContrastRatio(darkColors.status.healthy.main, darkColors.background),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(
        getContrastRatio(darkColors.status.healthy.main, darkColors.tonal),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });

    it('status badge texts satisfy WCAG AA on their dark status backgrounds', () => {
      const healthyRatio = getContrastRatio(
        darkColors.status.healthy.text,
        darkColors.status.healthy.background,
      );
      const watchRatio = getContrastRatio(
        darkColors.status.watch.text,
        darkColors.status.watch.background,
      );
      const actNowRatio = getContrastRatio(
        darkColors.status.actNow.text,
        darkColors.status.actNow.background,
      );
      const lowConfRatio = getContrastRatio(
        darkColors.status.lowConfidence.text,
        darkColors.status.lowConfidence.background,
      );

      expect(healthyRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(watchRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(actNowRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(lowConfRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });

    it('crop badge texts satisfy WCAG AA on dark crop subtle backgrounds', () => {
      const coffeeRatio = getContrastRatio(
        darkColors.crops.coffee.badgeText,
        darkColors.crops.coffee.accentSubtle,
      );
      const cacaoRatio = getContrastRatio(
        darkColors.crops.cacao.badgeText,
        darkColors.crops.cacao.accentSubtle,
      );
      const bananaRatio = getContrastRatio(
        darkColors.crops.banana.badgeText,
        darkColors.crops.banana.accentSubtle,
      );

      expect(coffeeRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(cacaoRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(bananaRatio).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
    });
  });

  describe.each([
    ['light', lightColors],
    ['dark', darkColors],
  ] as const)('Pairs used by components (%s theme)', (_name, colors) => {
    const surfaces = [colors.background, colors.surface, colors.surfaceSubtle];

    it('tertiary text (inactive tabs, chevrons, section eyebrows) satisfies WCAG large-text/UI contrast (>= 3.0:1) on every surface', () => {
      // v7 spec --text-3 (#828B85 light: 3.06-3.51:1; #7C8781 dark: 4.44-4.94:1)
      // is kept exact per spec and verified against the 3.0:1 large-text/UI threshold.
      for (const surface of surfaces) {
        expect(getContrastRatio(colors.textTertiary, surface)).toBeGreaterThanOrEqual(
          WCAG_AA_LARGE_TEXT_MIN,
        );
      }
    });

    it('form control outlines satisfy WCAG 1.4.11 (>= 3.0:1) on every surface', () => {
      for (const surface of surfaces) {
        expect(getContrastRatio(colors.controlBorder, surface)).toBeGreaterThanOrEqual(
          WCAG_AA_LARGE_TEXT_MIN,
        );
      }
    });

    it('selected crop chip text satisfies WCAG AA on the crop accent', () => {
      for (const crop of [colors.crops.coffee, colors.crops.cacao, colors.crops.banana]) {
        expect(getContrastRatio(colors.textInverse, crop.accent)).toBeGreaterThanOrEqual(
          WCAG_AA_BODY_MIN,
        );
      }
    });

    it('danger and secondary button texts satisfy WCAG AA', () => {
      expect(
        getContrastRatio(colors.textInverse, colors.status.actNow.main),
      ).toBeGreaterThanOrEqual(WCAG_AA_BODY_MIN);
      expect(getContrastRatio(colors.primary, colors.surfaceSubtle)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('primary and secondary text satisfy WCAG AA on the analyzing card surface', () => {
      expect(getContrastRatio(colors.textPrimary, colors.surface)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(colors.textSecondary, colors.surface)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });

    it('inverse active chips and NDVI/FAB accents satisfy WCAG AA contrast', () => {
      expect(getContrastRatio(colors.background, colors.textPrimary)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(colors.primary, colors.tonal)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
      expect(getContrastRatio(colors.onPrimary, colors.primary)).toBeGreaterThanOrEqual(
        WCAG_AA_BODY_MIN,
      );
    });
  });
});

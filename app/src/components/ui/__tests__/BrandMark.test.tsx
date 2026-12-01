import React from 'react';
import { StyleSheet, View } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { usePreferencesStore } from '@/stores/preferences';
import { darkColors, lightColors, ThemeProvider } from '@/theme';
import { BrandMark, BrandMarkLeaf, BrandMarkPillar, BrandMarkSeed } from '../BrandMark';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

function getHiddenStyle(testID: string) {
  return StyleSheet.flatten(
    screen.getByTestId(testID, { includeHiddenElements: true }).props.style,
  );
}

describe('BrandMark ("La Parcela h")', () => {
  beforeEach(() => {
    usePreferencesStore.getState().resetPreferences();
  });

  it('renders 3 geometric pieces scaled from the 24-unit grid', () => {
    renderWithTheme(<BrandMark size={48} variant="light" testID="mark" />);

    const root = getHiddenStyle('mark');
    expect(root.width).toBe(48);
    expect(root.height).toBe(48);

    expect(getHiddenStyle('mark-pillar')).toMatchObject({
      left: 6,
      top: 6,
      width: 15,
      height: 36,
      borderTopLeftRadius: 12,
      borderTopRightRadius: 3,
      borderBottomLeftRadius: 3,
      borderBottomRightRadius: 3,
      backgroundColor: lightColors.brandMark.body,
    });

    expect(getHiddenStyle('mark-seed')).toMatchObject({
      left: 27,
      top: 6,
      width: 15,
      height: 15,
      borderRadius: 7.5,
      backgroundColor: lightColors.brandMark.seed,
    });

    expect(getHiddenStyle('mark-leaf')).toMatchObject({
      left: 27,
      top: 27,
      width: 15,
      height: 15,
      borderTopLeftRadius: 3,
      borderTopRightRadius: 3,
      borderBottomLeftRadius: 3,
      borderBottomRightRadius: 12,
      backgroundColor: lightColors.brandMark.body,
    });
  });

  it('uses light brandMark tokens (#125B41 / #1D8A5E) for light variant', () => {
    renderWithTheme(<BrandMark size={24} variant="light" testID="light-mark" />);

    expect(getHiddenStyle('light-mark-pillar').backgroundColor).toBe('#125B41');
    expect(getHiddenStyle('light-mark-seed').backgroundColor).toBe('#1D8A5E');
    expect(getHiddenStyle('light-mark-leaf').backgroundColor).toBe('#125B41');
  });

  it('uses dark brandMark tokens (#FAF9F6 / #34A87B) for dark variant', () => {
    renderWithTheme(<BrandMark size={24} variant="dark" testID="dark-mark" />);

    expect(getHiddenStyle('dark-mark-pillar').backgroundColor).toBe('#FAF9F6');
    expect(getHiddenStyle('dark-mark-seed').backgroundColor).toBe('#34A87B');
    expect(getHiddenStyle('dark-mark-leaf').backgroundColor).toBe('#FAF9F6');
  });

  it('renders mono variant in theme textPrimary by default and honors custom color prop', () => {
    const { rerender } = renderWithTheme(<BrandMark size={24} variant="mono" testID="mono-mark" />);

    for (const part of ['pillar', 'seed', 'leaf'] as const) {
      expect(getHiddenStyle(`mono-mark-${part}`).backgroundColor).toBe(lightColors.textPrimary);
    }

    rerender(
      <ThemeProvider>
        <BrandMark size={24} variant="mono" color={lightColors.onPrimary} testID="mono-mark" />
      </ThemeProvider>,
    );

    for (const part of ['pillar', 'seed', 'leaf'] as const) {
      expect(getHiddenStyle(`mono-mark-${part}`).backgroundColor).toBe(lightColors.onPrimary);
    }
  });

  it('follows the active theme when variant is omitted', () => {
    usePreferencesStore.getState().setTheme('light');
    const { unmount } = renderWithTheme(<BrandMark size={24} testID="auto-mark" />);
    expect(getHiddenStyle('auto-mark-pillar').backgroundColor).toBe(lightColors.brandMark.body);
    expect(getHiddenStyle('auto-mark-seed').backgroundColor).toBe(lightColors.brandMark.seed);
    unmount();

    usePreferencesStore.getState().setTheme('dark');
    renderWithTheme(<BrandMark size={24} testID="auto-mark" />);
    expect(getHiddenStyle('auto-mark-pillar').backgroundColor).toBe(darkColors.brandMark.body);
    expect(getHiddenStyle('auto-mark-seed').backgroundColor).toBe(darkColors.brandMark.seed);
  });

  it('exposes named piece sub-components and renderPieces hook for animated wrappers', () => {
    const { unmount } = renderWithTheme(
      <BrandMark
        size={24}
        variant="light"
        testID="custom-mark"
        renderPieces={({ pillar, seed, leaf }) => (
          <View testID="animated-wrapper">
            {pillar}
            {seed}
            {leaf}
          </View>
        )}
      />,
    );

    expect(screen.getByTestId('animated-wrapper', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('custom-mark-pillar', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('custom-mark-seed', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByTestId('custom-mark-leaf', { includeHiddenElements: true })).toBeTruthy();
    unmount();

    renderWithTheme(
      <View>
        <BrandMarkPillar size={24} color={lightColors.brandMark.body} testID="piece-pillar" />
        <BrandMarkSeed size={24} color={lightColors.brandMark.seed} testID="piece-seed" />
        <BrandMarkLeaf size={24} color={lightColors.brandMark.body} testID="piece-leaf" />
      </View>,
    );
    expect(screen.getByTestId('piece-pillar')).toBeTruthy();
    expect(screen.getByTestId('piece-seed')).toBeTruthy();
    expect(screen.getByTestId('piece-leaf')).toBeTruthy();
  });

  it('supports optional accessibilityLabel while staying decorative by default', () => {
    const { rerender } = renderWithTheme(<BrandMark size={32} testID="a11y-mark" />);
    expect(screen.getByTestId('a11y-mark', { includeHiddenElements: true }).props.accessible).toBe(
      false,
    );

    rerender(
      <ThemeProvider>
        <BrandMark size={32} accessibilityLabel="HealthyCropping" testID="a11y-mark" />
      </ThemeProvider>,
    );
    const mark = screen.getByTestId('a11y-mark');
    expect(mark.props.accessible).toBe(true);
    expect(mark.props.accessibilityRole).toBe('image');
    expect(mark.props.accessibilityLabel).toBe('HealthyCropping');
  });
});

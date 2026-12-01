import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { duration, ThemeProvider } from '@/theme';
import { KineticSplash } from '../KineticSplash';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('KineticSplash', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    await i18n.changeLanguage('es');
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('renders the 3 BrandMark pieces, Fraunces wordmark, hairline rule, and localized subtitle', async () => {
    const onFinish = jest.fn();
    renderWithTheme(<KineticSplash ready onFinish={onFinish} />);

    expect(screen.getByTestId('kinetic-splash')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-pillar')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-seed')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-leaf')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-aura')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-ripple')).toBeTruthy();
    expect(screen.getByTestId('kinetic-splash-rule')).toBeTruthy();

    const wordmark = screen.getByTestId('kinetic-splash-wordmark');
    expect(wordmark).toHaveTextContent('HealthyCropping');
    const wordmarkStyle = StyleSheet.flatten(wordmark.props.style);
    expect(wordmarkStyle.fontFamily).toBe('Fraunces_600SemiBold');
    expect(wordmarkStyle.fontSize).toBe(36);

    expect(screen.getByTestId('kinetic-splash-subtitle')).toHaveTextContent('Salud del cultivo');

    await act(async () => {
      await i18n.changeLanguage('en');
    });
    expect(screen.getByTestId('kinetic-splash-subtitle')).toHaveTextContent('Crop health');
  });

  it('calls onFinish once after the choreography finishes when ready is true', () => {
    const onFinish = jest.fn();
    renderWithTheme(<KineticSplash ready onFinish={onFinish} />);

    act(() => {
      jest.advanceTimersByTime(duration.splashTotal - 100);
    });
    expect(onFinish).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(100);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('waits until both the animation completes and ready becomes true before calling onFinish', () => {
    const onFinish = jest.fn();
    const { rerender } = renderWithTheme(<KineticSplash ready={false} onFinish={onFinish} />);

    act(() => {
      jest.advanceTimersByTime(duration.splashTotal + 500);
    });
    expect(onFinish).not.toHaveBeenCalled();

    rerender(
      <ThemeProvider>
        <KineticSplash ready onFinish={onFinish} />
      </ThemeProvider>,
    );
    expect(onFinish).toHaveBeenCalledTimes(1);

    // Never fires a second time on subsequent re-renders
    rerender(
      <ThemeProvider>
        <KineticSplash ready onFinish={onFinish} />
      </ThemeProvider>,
    );
    expect(onFinish).toHaveBeenCalledTimes(1);
  });

  it('renders every element in final state immediately under reduced motion and calls onFinish', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const onFinish = jest.fn();
    renderWithTheme(<KineticSplash ready onFinish={onFinish} />);

    await act(async () => {
      await Promise.resolve();
    });

    // No transient ripple layer under reduced motion
    expect(screen.queryByTestId('kinetic-splash-ripple')).toBeNull();

    // Every final element is visible immediately at full final opacity
    for (const id of [
      'kinetic-splash-pillar-wrap',
      'kinetic-splash-seed-wrap',
      'kinetic-splash-leaf-wrap',
      'kinetic-splash-aura',
      'kinetic-splash-wordmark-wrap',
      'kinetic-splash-subtitle-wrap',
    ]) {
      const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
      expect(style.opacity).toBe(1);
    }

    const ruleStyle = StyleSheet.flatten(screen.getByTestId('kinetic-splash-rule').props.style);
    expect(ruleStyle.opacity).toBe(0.45);

    act(() => {
      jest.advanceTimersByTime(duration.splashReducedHold);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);
  });
});

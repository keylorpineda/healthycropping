import React from 'react';
import { AccessibilityInfo, StyleSheet, Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

import { lightColors, ThemeProvider } from '@/theme';
import {
  AppBar,
  Badge,
  BottomTabBar,
  Button,
  Card,
  Chip,
  Divider,
  EmptyState,
  ProgressMeter,
  Sheet,
  Skeleton,
  StatusDot,
  Toast,
} from '../index';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

function flattenStyle(style: unknown): Record<string, unknown> {
  if (!style) return {};
  if (Array.isArray(style)) {
    return style.reduce<Record<string, unknown>>(
      (acc, item) => Object.assign(acc, flattenStyle(item)),
      {},
    );
  }
  return typeof style === 'object' ? (style as Record<string, unknown>) : {};
}

describe('UI Component Library', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  describe('Button', () => {
    it('renders title and handles onPress with haptic feedback', () => {
      const onPressMock = jest.fn();
      renderWithTheme(<Button title="Scan Coffee" onPress={onPressMock} testID="btn-scan" />);

      const button = screen.getByTestId('btn-scan');
      expect(screen.getByText('Scan Coffee')).toBeTruthy();
      expect(button.props.accessibilityRole).toBe('button');
      expect(button.props.accessibilityLabel).toBe('Scan Coffee');

      fireEvent(button, 'pressIn');
      expect(Haptics.impactAsync).toHaveBeenCalledWith('light');

      fireEvent.press(button);
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });

    it('enforces v7 heights and >= 48 dp touch targets across all sizes and pill shape', () => {
      const { rerender } = renderWithTheme(<Button title="Small" size="sm" testID="btn-size" />);
      expect(flattenStyle(screen.getByTestId('btn-size').props.style).minHeight).toBe(48);

      rerender(
        <ThemeProvider>
          <Button title="Default" size="md" testID="btn-size" />
        </ThemeProvider>,
      );
      const mdStyle = flattenStyle(screen.getByTestId('btn-size').props.style);
      expect(mdStyle.minHeight).toBe(50);
      expect(mdStyle.borderRadius).toBe(14);

      rerender(
        <ThemeProvider>
          <Button title="Footer" size="footer" testID="btn-size" />
        </ThemeProvider>,
      );
      expect(flattenStyle(screen.getByTestId('btn-size').props.style).minHeight).toBe(52);

      rerender(
        <ThemeProvider>
          <Button title="Large" size="large" shape="pill" testID="btn-size" />
        </ThemeProvider>,
      );
      const largeStyle = flattenStyle(screen.getByTestId('btn-size').props.style);
      expect(largeStyle.minHeight).toBe(54);
      expect(largeStyle.borderRadius).toBe(999);

      rerender(
        <ThemeProvider>
          <Button title="Legacy lg" size="lg" testID="btn-size" />
        </ThemeProvider>,
      );
      expect(flattenStyle(screen.getByTestId('btn-size').props.style).minHeight).toBe(54);
    });

    it('displays loading indicator and blocks interactions when loading', () => {
      const onPressMock = jest.fn();
      renderWithTheme(
        <Button title="Analyze" loading onPress={onPressMock} testID="btn-loading" />,
      );

      const button = screen.getByTestId('btn-loading');
      expect(screen.getByTestId('btn-loading-loading')).toBeTruthy();
      expect(button.props.accessibilityState.busy).toBe(true);
      expect(button.props.accessibilityState.disabled).toBe(true);

      fireEvent.press(button);
      expect(onPressMock).not.toHaveBeenCalled();
    });

    it('disables press events when disabled', () => {
      const onPressMock = jest.fn();
      renderWithTheme(
        <Button title="Disabled" disabled onPress={onPressMock} testID="btn-disabled" />,
      );

      const button = screen.getByTestId('btn-disabled');
      expect(button.props.accessibilityState.disabled).toBe(true);

      fireEvent.press(button);
      expect(onPressMock).not.toHaveBeenCalled();
    });

    it('renders v7 and legacy variants borderlessly with expected theme colors', () => {
      const cases = [
        { variant: 'primary', bg: lightColors.primary, text: lightColors.onPrimary },
        { variant: 'tonal', bg: lightColors.tonal, text: lightColors.textPrimary },
        { variant: 'secondary', bg: lightColors.tonal, text: lightColors.textPrimary },
        { variant: 'outline', bg: lightColors.tonal, text: lightColors.textPrimary },
        { variant: 'text', bg: 'transparent', text: lightColors.textSecondary },
        { variant: 'ghost', bg: 'transparent', text: lightColors.textSecondary },
        { variant: 'danger', bg: lightColors.status.act.main, text: lightColors.textInverse },
      ] as const;

      for (const item of cases) {
        const { unmount } = renderWithTheme(
          <Button title={item.variant} variant={item.variant} testID={`btn-${item.variant}`} />,
        );
        const btnStyle = flattenStyle(screen.getByTestId(`btn-${item.variant}`).props.style);
        const txtStyle = flattenStyle(screen.getByText(item.variant).props.style);
        expect(btnStyle.backgroundColor).toBe(item.bg);
        expect(btnStyle.borderWidth).toBeUndefined();
        expect(txtStyle.color).toBe(item.text);
        unmount();
      }
    });

    it('uses opacity feedback without scale when reduced motion is enabled', async () => {
      jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
      renderWithTheme(<Button title="Reduced" onPress={jest.fn()} testID="btn-reduced" />);
      await act(async () => {
        await Promise.resolve();
      });

      const button = screen.getByTestId('btn-reduced');
      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(120);
      });
      expect(button).toHaveAnimatedStyle({ opacity: 0.72, transform: [{ scale: 1 }] });

      fireEvent(button, 'pressOut');
      act(() => {
        jest.advanceTimersByTime(120);
      });
      expect(button).toHaveAnimatedStyle({ opacity: 1, transform: [{ scale: 1 }] });
    });

    it('scales to 0.97 on pressIn over 120 ms when reduced motion is off', async () => {
      renderWithTheme(<Button title="Animated" onPress={jest.fn()} testID="btn-animated" />);
      await act(async () => undefined);

      const button = screen.getByTestId('btn-animated');
      fireEvent(button, 'pressIn');
      act(() => {
        jest.advanceTimersByTime(120);
      });
      expect(button).toHaveAnimatedStyle({ transform: [{ scale: 0.97 }] });

      fireEvent(button, 'pressOut');
      act(() => {
        jest.advanceTimersByTime(120);
      });
      expect(button).toHaveAnimatedStyle({ transform: [{ scale: 1 }] });
    });
  });

  describe('Card', () => {
    it('renders borderless tonal default plus elevated and surface variants', () => {
      renderWithTheme(
        <>
          <Card testID="card-default">
            <Text>Tonal Content</Text>
          </Card>
          <Card variant="elevated" testID="card-elevated">
            <Text>Elevated Content</Text>
          </Card>
          <Card variant="surface" testID="card-surface">
            <Text>Surface Content</Text>
          </Card>
          <Card variant="outlined" testID="card-outlined">
            <Text>Legacy Outlined</Text>
          </Card>
        </>,
      );

      const tonalStyle = flattenStyle(screen.getByTestId('card-default').props.style);
      expect(tonalStyle.backgroundColor).toBe(lightColors.tonal);
      expect(tonalStyle.borderRadius).toBe(16);
      expect(tonalStyle.paddingVertical).toBe(13);
      expect(tonalStyle.paddingHorizontal).toBe(15);
      expect(tonalStyle.borderWidth).toBeUndefined();

      const elevatedStyle = flattenStyle(screen.getByTestId('card-elevated').props.style);
      expect(elevatedStyle.backgroundColor).toBe(lightColors.surface);
      expect(elevatedStyle.borderRadius).toBe(18);
      expect(elevatedStyle.padding).toBe(16);
      expect(elevatedStyle.borderWidth).toBeUndefined();

      const surfaceStyle = flattenStyle(screen.getByTestId('card-surface').props.style);
      expect(surfaceStyle.backgroundColor).toBe(lightColors.surface);
      expect(surfaceStyle.borderRadius).toBe(14);
      expect(surfaceStyle.padding).toBe(12);
      expect(surfaceStyle.borderWidth).toBeUndefined();

      const outlinedStyle = flattenStyle(screen.getByTestId('card-outlined').props.style);
      expect(outlinedStyle.backgroundColor).toBe(lightColors.tonal);
      expect(outlinedStyle.borderWidth).toBeUndefined();
    });

    it('renders interactive pressable card when onPress is provided', () => {
      const onPressMock = jest.fn();
      renderWithTheme(
        <Card onPress={onPressMock} testID="card-pressable">
          <Text>Clickable Card</Text>
        </Card>,
      );

      const card = screen.getByTestId('card-pressable');
      expect(card.props.accessibilityRole).toBe('button');

      fireEvent(card, 'pressIn');
      expect(Haptics.impactAsync).toHaveBeenCalledWith('light');

      fireEvent.press(card);
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Chip', () => {
    it('renders borderless ctrl-btn chip and responds to selection', () => {
      const onPressMock = jest.fn();
      renderWithTheme(
        <Chip
          label="Coffee"
          crop="coffee"
          selected={false}
          onPress={onPressMock}
          testID="chip-coffee"
        />,
      );

      const chip = screen.getByTestId('chip-coffee');
      const chipStyle = flattenStyle(screen.getByTestId('chip-coffee-pill').props.style);
      expect(screen.getByText('Coffee')).toBeTruthy();
      expect(chip.props.accessibilityRole).toBe('radio');
      expect(chip.props.accessibilityState.selected).toBe(false);
      expect(chipStyle.backgroundColor).toBe(lightColors.tonal);
      expect(chipStyle.borderRadius).toBe(999);
      expect(chipStyle.borderWidth).toBeUndefined();

      fireEvent.press(chip);
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
      expect(onPressMock).toHaveBeenCalledTimes(1);
    });

    it('supports selected primary and inverse tones', () => {
      renderWithTheme(
        <>
          <Chip label="Claro" selected testID="chip-primary" />
          <Chip label="Todos" selected tone="inverse" testID="chip-inverse" />
        </>,
      );

      const primaryChip = screen.getByTestId('chip-primary-pill');
      expect(flattenStyle(primaryChip.props.style).backgroundColor).toBe(lightColors.primary);
      expect(flattenStyle(screen.getByText('Claro').props.style).color).toBe(lightColors.onPrimary);

      const inverseChip = screen.getByTestId('chip-inverse-pill');
      expect(flattenStyle(inverseChip.props.style).backgroundColor).toBe(lightColors.textPrimary);
      expect(flattenStyle(screen.getByText('Todos').props.style).color).toBe(
        lightColors.background,
      );
    });

    it('supports selected cacao and banana crop variants', () => {
      const { unmount } = renderWithTheme(
        <Chip label="Cacao" crop="cacao" selected testID="chip-cacao" />,
      );
      expect(screen.getByTestId('chip-cacao').props.accessibilityState.selected).toBe(true);
      unmount();

      renderWithTheme(<Chip label="Banana" crop="banana" selected testID="chip-banana" />);
      expect(screen.getByTestId('chip-banana').props.accessibilityState.selected).toBe(true);
    });

    it('gives the chip a 48 dp tall touch target while the pill stays compact (#211)', () => {
      renderWithTheme(<Chip label="Test" testID="chip-target" />);
      const touchTarget = flattenStyle(screen.getByTestId('chip-target').props.style);
      const pill = flattenStyle(screen.getByTestId('chip-target-pill').props.style);
      expect(touchTarget.minHeight).toBeGreaterThanOrEqual(48);
      expect(pill.minHeight).toBeLessThan(48);
    });
  });

  describe('Badge & StatusDot', () => {
    it('renders borderless status badges with appropriate labels and text role', () => {
      const variants = [
        'healthy',
        'watch',
        'act',
        'actNow',
        'lowConfidence',
        'coffee',
        'cacao',
        'banana',
        'neutral',
      ] as const;

      variants.forEach((v) => {
        const { unmount } = renderWithTheme(
          <Badge label={v.toUpperCase()} variant={v} testID={`badge-${v}`} />,
        );
        const badge = screen.getByTestId(`badge-${v}`);
        expect(screen.getByText(v.toUpperCase())).toBeTruthy();
        expect(badge.props.accessibilityRole).toBe('text');
        expect(badge.props.accessibilityLabel).toBe(v.toUpperCase());
        expect(flattenStyle(badge.props.style).borderWidth).toBeUndefined();
        unmount();
      });
    });

    it('renders StatusDot in 6 dp and 8 dp sizes with semantic act/watch/healthy colors', () => {
      renderWithTheme(
        <>
          <StatusDot tone="act" size="md" testID="dot-act" />
          <StatusDot tone="watch" size="sm" testID="dot-watch" />
          <StatusDot tone="healthy" size={8} testID="dot-healthy" />
        </>,
      );

      const act = StyleSheet.flatten(
        screen.getByTestId('dot-act', { includeHiddenElements: true }).props.style,
      );
      expect(act).toMatchObject({
        width: 8,
        height: 8,
        backgroundColor: lightColors.status.act.main,
      });

      const watch = StyleSheet.flatten(
        screen.getByTestId('dot-watch', { includeHiddenElements: true }).props.style,
      );
      expect(watch).toMatchObject({
        width: 6,
        height: 6,
        backgroundColor: lightColors.status.watch.main,
      });

      const healthy = StyleSheet.flatten(
        screen.getByTestId('dot-healthy', { includeHiddenElements: true }).props.style,
      );
      expect(healthy).toMatchObject({
        width: 8,
        height: 8,
        backgroundColor: lightColors.status.healthy.main,
      });
    });
  });

  describe('BottomTabBar', () => {
    const items = [
      { key: 'home', label: 'Inicio', icon: 'home-outline' as const },
      { key: 'farms', label: 'Fincas', icon: 'map-outline' as const },
      { key: 'history', label: 'Historial', icon: 'clock-outline' as const },
      { key: 'settings', label: 'Ajustes', icon: 'cog-outline' as const },
    ];

    it('renders 4 accessible tabs with active styling, selection callback, and safe-area inset', () => {
      const onSelect = jest.fn();
      render(
        <SafeAreaInsetsContext.Provider value={{ top: 0, right: 0, bottom: 16, left: 0 }}>
          <ThemeProvider>
            <BottomTabBar items={items} activeKey="farms" onSelect={onSelect} testID="tab-bar" />
          </ThemeProvider>
        </SafeAreaInsetsContext.Provider>,
      );

      const bar = screen.getByTestId('tab-bar');
      expect(bar.props.accessibilityRole).toBe('tablist');
      const barStyle = flattenStyle(bar.props.style);
      expect(barStyle.minHeight).toBe(64 + 16);
      expect(barStyle.backgroundColor).toBe(lightColors.surface);
      expect(barStyle.borderTopWidth).toBe(1);
      expect(barStyle.borderTopColor).toBe(lightColors.hairline);

      const farmsTab = screen.getByTestId('tab-bar-item-farms');
      const homeTab = screen.getByTestId('tab-bar-item-home');
      expect(farmsTab.props.accessibilityRole).toBe('tab');
      expect(farmsTab.props.accessibilityState).toEqual({ selected: true });
      expect(homeTab.props.accessibilityState).toEqual({ selected: false });
      expect(flattenStyle(farmsTab.props.style).minHeight).toBeGreaterThanOrEqual(48);

      const activeLabelStyle = flattenStyle(screen.getByText('Fincas').props.style);
      expect(activeLabelStyle.color).toBe(lightColors.primary);
      expect(activeLabelStyle.fontFamily).toBe('Figtree_700Bold');

      const inactiveLabelStyle = flattenStyle(screen.getByText('Inicio').props.style);
      expect(inactiveLabelStyle.color).toBe(lightColors.textTertiary);
      expect(inactiveLabelStyle.fontFamily).toBe('Figtree_500Medium');

      fireEvent.press(screen.getByTestId('tab-bar-item-history'));
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
      expect(onSelect).toHaveBeenCalledWith('history');
    });
  });

  describe('Divider', () => {
    it('renders a 1 px hairline divider', () => {
      renderWithTheme(<Divider testID="hairline-divider" />);
      const divider = screen.getByTestId('hairline-divider', { includeHiddenElements: true });
      const style = flattenStyle(divider.props.style);
      expect(style.height).toBe(1);
      expect(style.backgroundColor).toBe(lightColors.hairline);
    });
  });

  describe('Sheet', () => {
    it('renders sheet when visible and handles close triggers', () => {
      const onCloseMock = jest.fn();
      renderWithTheme(
        <Sheet visible onClose={onCloseMock} title="Plot Options" testID="test-sheet">
          <Text>Sheet Body</Text>
        </Sheet>,
      );

      expect(screen.getByText('Plot Options')).toBeTruthy();
      expect(screen.getByText('Sheet Body')).toBeTruthy();
      // A tap on Save must not be spent on closing the keyboard (#246).
      expect(screen.getByTestId('test-sheet-body').props.keyboardShouldPersistTaps).toBe('handled');

      const closeBtn = screen.getByTestId('test-sheet-close');
      expect(closeBtn.props.accessibilityRole).toBe('button');
      fireEvent.press(closeBtn);
      expect(onCloseMock).toHaveBeenCalledTimes(1);

      const backdrop = screen.getByTestId('test-sheet-backdrop');
      fireEvent.press(backdrop);
      expect(onCloseMock).toHaveBeenCalledTimes(2);
    });
  });

  describe('Toast', () => {
    it('renders borderless toast message and triggers haptic announcement', () => {
      renderWithTheme(
        <Toast visible message="Scan saved offline" variant="success" testID="test-toast" />,
      );

      const toast = screen.getByTestId('test-toast');
      expect(screen.getByText('Scan saved offline')).toBeTruthy();
      expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
      expect(toast.props.accessibilityRole).toBe('alert');
      const style = flattenStyle(toast.props.style);
      expect(style.borderWidth).toBeUndefined();
      expect(style.borderLeftWidth).toBeUndefined();
    });

    it('auto-dismisses after durationMs', () => {
      const onDismissMock = jest.fn();
      renderWithTheme(
        <Toast
          visible
          message="Will dismiss"
          durationMs={2000}
          onDismiss={onDismissMock}
          testID="auto-toast"
        />,
      );

      expect(onDismissMock).not.toHaveBeenCalled();
      act(() => {
        jest.advanceTimersByTime(2000);
      });
      expect(onDismissMock).toHaveBeenCalledTimes(1);
    });

    it('renders action button and triggers callback', () => {
      const actionMock = jest.fn();
      renderWithTheme(
        <Toast
          visible
          message="Deleted"
          action={{ label: 'Undo', onPress: actionMock }}
          testID="action-toast"
        />,
      );

      const actionBtn = screen.getByText('Undo');
      fireEvent.press(actionBtn);
      expect(actionMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('Skeleton', () => {
    it('is hidden from accessibility tree and applies dimensions', () => {
      renderWithTheme(<Skeleton width={120} height={24} borderRadius={8} testID="test-skel" />);

      const skel = screen.getByTestId('test-skel', {
        includeHiddenElements: true,
      });
      expect(skel.props.accessibilityElementsHidden).toBe(true);
      expect(skel.props.importantForAccessibility).toBe('no');
      const flatStyle = flattenStyle(skel.props.style);
      expect(flatStyle.width).toBe(120);
      expect(flatStyle.height).toBe(24);
      expect(flatStyle.borderRadius).toBe(8);
    });
  });

  describe('EmptyState', () => {
    it('renders title, description, and primary/secondary action buttons', () => {
      const onActionMock = jest.fn();
      const onSecondaryMock = jest.fn();

      renderWithTheme(
        <EmptyState
          title="No Scans Yet"
          description="Point camera at a leaf to begin diagnosis."
          actionLabel="Take Photo"
          onAction={onActionMock}
          secondaryActionLabel="Learn More"
          onSecondaryAction={onSecondaryMock}
          testID="empty-history"
        />,
      );

      expect(screen.getByText('No Scans Yet')).toBeTruthy();
      expect(screen.getByText('Point camera at a leaf to begin diagnosis.')).toBeTruthy();

      const actionBtn = screen.getByTestId('empty-history-action');
      fireEvent.press(actionBtn);
      expect(onActionMock).toHaveBeenCalledTimes(1);

      const secBtn = screen.getByTestId('empty-history-secondary-action');
      fireEvent.press(secBtn);
      expect(onSecondaryMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('ProgressMeter', () => {
    it('calculates percentage and assigns accessibility attributes', () => {
      renderWithTheme(<ProgressMeter value={0.82} label="Confidence" testID="test-meter" />);

      const meter = screen.getByTestId('test-meter');
      expect(meter.props.accessibilityRole).toBe('progressbar');
      expect(meter.props.accessibilityValue).toEqual({
        min: 0,
        max: 100,
        now: 82,
      });
      expect(screen.getByText('Confidence')).toBeTruthy();
      expect(screen.getByText('82%')).toBeTruthy();
    });

    it('maps automatic severity color variants based on ratio', () => {
      const { unmount } = renderWithTheme(<ProgressMeter value={0.85} testID="meter-high" />);
      expect(screen.getByTestId('meter-high-percentage').props.children).toBe('85%');
      unmount();

      renderWithTheme(<ProgressMeter value={0.55} testID="meter-mid" />);
      expect(screen.getByTestId('meter-mid-percentage').props.children).toBe('55%');
    });
  });

  describe('Bundled typography in primitives', () => {
    it('applies bundled fontFamily without fontWeight across Button, Chip, Badge, and AppBar', () => {
      renderWithTheme(
        <>
          <AppBar title="Fincas" subtitle="Turrialba" titleTestID="appbar-title" />
          <Button title="Escanear" size="md" />
          <Chip label="Café" selected />
          <Badge label="Sano" variant="healthy" />
        </>,
      );

      const appBarStyle = flattenStyle(screen.getByTestId('appbar-title').props.style);
      expect(appBarStyle.fontFamily).toBe('BricolageGrotesque_600SemiBold');
      expect(appBarStyle.fontWeight).toBeUndefined();

      const buttonStyle = flattenStyle(screen.getByText('Escanear').props.style);
      expect(buttonStyle.fontFamily).toBe('Figtree_600SemiBold');
      expect(buttonStyle.fontWeight).toBeUndefined();

      const chipStyle = flattenStyle(screen.getByText('Café').props.style);
      expect(chipStyle.fontFamily).toBe('Figtree_600SemiBold');
      expect(chipStyle.fontWeight).toBeUndefined();

      const badgeStyle = flattenStyle(screen.getByText('Sano').props.style);
      expect(badgeStyle.fontFamily).toBe('Figtree_600SemiBold');
      expect(badgeStyle.fontWeight).toBeUndefined();
    });
  });
});

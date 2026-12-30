import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import i18n from '@/i18n';
import { useAuthStore } from '@/stores/auth';
import { useSyncStore } from '@/stores/sync';
import { lightColors, ThemeProvider } from '@/theme';
import { SyncStatusPill } from '../SyncStatusPill';

jest.mock('@/services/sync', () => ({
  ...jest.requireActual('@/services/sync'),
  syncAll: jest.fn(() => Promise.resolve({ synced: 0, failed: 0, photosUploaded: 0 })),
}));

function renderPill() {
  return render(
    <ThemeProvider>
      <SyncStatusPill />
    </ThemeProvider>,
  );
}

describe('SyncStatusPill', () => {
  beforeEach(async () => {
    setFeatureOverridesForTests({ accounts: true });
    await i18n.changeLanguage('es');
    useSyncStore.getState().reset();
    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u1', email: 'a@b.cr', providers: ['password'] },
    });
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
    jest.restoreAllMocks();
  });

  it('renders nothing while signed out (no static offline badge)', () => {
    useAuthStore.setState({ status: 'signedOut', user: null });
    renderPill();
    expect(screen.queryByTestId('home-offline-badge')).toBeNull();
    expect(screen.queryByTestId('sync-status-pill')).toBeNull();
    expect(screen.queryByText(/Fuera de línea/i)).toBeNull();
    expect(screen.queryByText(/En el teléfono/i)).toBeNull();
  });

  it.each([
    [{ phase: 'idle', pendingCount: 0 }],
    [{ phase: 'synced', pendingCount: 0 }],
    [{ phase: 'offline', pendingCount: 0 }],
  ] as const)('renders nothing for non-actionable signed-in state %j', (state) => {
    useSyncStore.setState(state);
    renderPill();
    expect(screen.queryByTestId('sync-status-pill')).toBeNull();
    expect(screen.queryByText(/Sin conexión/i)).toBeNull();
  });

  it.each([
    [{ phase: 'syncing', pendingCount: 0 }, 'Sincronizando…'],
    [{ phase: 'synced', pendingCount: 3 }, '3 cambios pendientes'],
    [{ phase: 'idle', pendingCount: 1 }, '1 cambio pendiente'],
    [{ phase: 'offline', pendingCount: 2 }, '2 cambios pendientes'],
    [{ phase: 'error', pendingCount: 0 }, 'Error al sincronizar'],
  ] as const)('shows actionable signed-in state %j as "%s"', (state, label) => {
    useSyncStore.setState(state);
    renderPill();
    const pill = screen.getByTestId('sync-status-pill');
    const style = StyleSheet.flatten(pill.props.style);
    expect(style.backgroundColor).toBe(lightColors.tonal);
    expect(style.borderWidth).toBeUndefined();
    expect(screen.getByTestId('sync-status-pill-label')).toHaveTextContent(label);
  });

  it('marks the pill busy while syncing and disappears once synced with nothing pending', () => {
    useSyncStore.setState({ phase: 'syncing', pendingCount: 1 });
    renderPill();
    expect(screen.getByTestId('sync-status-pill')).toBeBusy();

    act(() => useSyncStore.setState({ phase: 'synced', pendingCount: 0 }));
    expect(screen.queryByTestId('sync-status-pill')).toBeNull();
  });

  it('retries a sync on tap', () => {
    const requestSync = jest.fn(() => Promise.resolve());
    useSyncStore.setState({ phase: 'error', requestSync });
    renderPill();

    fireEvent.press(screen.getByTestId('sync-status-pill'));
    expect(requestSync).toHaveBeenCalled();
  });

  it('keeps static dot opacity without pulsing when reduce motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    useSyncStore.setState({ phase: 'syncing', pendingCount: 1 });
    renderPill();
    await act(async () => undefined);

    expect(screen.getByTestId('sync-status-pill-dot')).toHaveAnimatedStyle({ opacity: 1 });
  });

  it('renders actionable labels in English and emits nothing while signed out in English', async () => {
    await i18n.changeLanguage('en');
    useAuthStore.setState({ status: 'signedOut', user: null });
    const { unmount } = renderPill();
    expect(screen.queryByTestId('sync-status-pill')).toBeNull();
    expect(screen.queryByText(/Offline/i)).toBeNull();
    unmount();

    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u1', email: 'a@b.cr', providers: ['password'] },
    });
    useSyncStore.setState({ phase: 'synced', pendingCount: 2 });
    renderPill();
    expect(screen.getByTestId('sync-status-pill-label')).toHaveTextContent('2 pending changes');
  });
});

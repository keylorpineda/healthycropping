import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import { SplashScreen } from 'expo-router';

import { retryPendingPhotoCleanup } from '@/services/accountDeletion';
import { clearTemporaryPhotos, purgeDeletedRecords } from '@/services/localCleanup';
import { usePreferencesStore } from '@/stores/preferences';
import { duration, fontAssets } from '@/theme';
import RootLayout from '../_layout';

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const StackScreen = () => null;
  const StackProtected = ({ guard, children }: { guard: boolean; children?: React.ReactNode }) =>
    guard ? ReactActual.createElement(ReactActual.Fragment, null, children) : null;
  const Stack = ({ children }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, { testID: 'root-stack' }, children);
  Stack.Screen = StackScreen;
  Stack.Protected = StackProtected;
  return {
    Stack,
    usePathname: jest.fn(() => '/'),
    SplashScreen: {
      preventAutoHideAsync: jest.fn(() => Promise.resolve()),
      hideAsync: jest.fn(() => Promise.resolve()),
    },
  };
});

jest.mock('expo-status-bar', () => ({
  StatusBar: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    SafeAreaProvider: ({ children }: { children?: React.ReactNode }) =>
      ReactActual.createElement(View, { testID: 'safe-area-provider' }, children),
  };
});

jest.mock('@/services/syncTriggers', () => ({
  startSyncTriggers: jest.fn(() => jest.fn()),
}));

jest.mock('@/services/accountDeletion', () => ({
  retryPendingPhotoCleanup: jest.fn(() => Promise.resolve()),
}));

jest.mock('@/services/localCleanup', () => ({
  clearTemporaryPhotos: jest.fn(() => Promise.resolve()),
  purgeDeletedRecords: jest.fn(() => Promise.resolve()),
}));

describe('RootLayout font loading', () => {
  const mockedUseFonts = jest.mocked(useFonts);

  beforeEach(() => {
    jest.clearAllMocks();
    mockedUseFonts.mockReturnValue([true, null]);
  });

  it('registers all 9 local fontAssets and hides the splash screen once loaded', async () => {
    const { getByTestId } = render(<RootLayout />);

    expect(mockedUseFonts).toHaveBeenCalledWith(fontAssets);
    expect(getByTestId('root-stack')).toBeTruthy();
    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps splash visible and renders nothing while fonts are still loading', () => {
    mockedUseFonts.mockReturnValue([false, null]);

    const { queryByTestId } = render(<RootLayout />);

    expect(queryByTestId('root-stack')).toBeNull();
    expect(SplashScreen.hideAsync).not.toHaveBeenCalled();
  });

  it('hides splash and renders with system fonts if font loading fails', async () => {
    mockedUseFonts.mockReturnValue([false, new Error('font load failed')]);

    const { getByTestId } = render(<RootLayout />);

    expect(getByTestId('root-stack')).toBeTruthy();
    await waitFor(() => {
      expect(SplashScreen.hideAsync).toHaveBeenCalledTimes(1);
    });
  });

  it('mounts KineticSplash overlay on cold start and removes it once finished', async () => {
    jest.useFakeTimers();
    usePreferencesStore.setState({ hydrated: true });
    try {
      const { getByTestId, queryByTestId } = render(<RootLayout />);

      expect(getByTestId('root-stack')).toBeTruthy();
      expect(getByTestId('kinetic-splash')).toBeTruthy();

      await act(async () => {
        await jest.advanceTimersByTimeAsync(duration.splashTotal);
      });

      expect(queryByTestId('kinetic-splash')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the splash up until the temporary photo cleanup ends (#241)', async () => {
    jest.useFakeTimers();
    usePreferencesStore.setState({ hydrated: true });
    let finishCleanup!: () => void;
    jest.mocked(clearTemporaryPhotos).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishCleanup = resolve;
        }),
    );
    try {
      const { getByTestId, queryByTestId } = render(<RootLayout />);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(duration.splashTotal * 2);
      });
      expect(getByTestId('kinetic-splash')).toBeTruthy();

      await act(async () => {
        finishCleanup();
        await jest.advanceTimersByTimeAsync(duration.splashTotal);
      });
      expect(queryByTestId('kinetic-splash')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('clears temporary photo copies once at launch, never again on re-render (#235)', () => {
    jest.mocked(clearTemporaryPhotos).mockClear();
    const { rerender } = render(<RootLayout />);
    rerender(<RootLayout />);

    expect(clearTemporaryPhotos).toHaveBeenCalledTimes(1);
  });

  it('runs purgeDeletedRecords sequentially after retryPendingPhotoCleanup on startup', async () => {
    const order: string[] = [];
    let finishRetry!: () => void;
    jest.mocked(retryPendingPhotoCleanup).mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          order.push('retry:start');
          finishRetry = () => {
            order.push('retry:end');
            resolve();
          };
        }),
    );
    jest.mocked(purgeDeletedRecords).mockImplementationOnce(async () => {
      order.push('purge:start');
    });

    render(<RootLayout />);

    expect(retryPendingPhotoCleanup).toHaveBeenCalledTimes(1);
    expect(purgeDeletedRecords).not.toHaveBeenCalled();

    finishRetry();

    await waitFor(() => {
      expect(purgeDeletedRecords).toHaveBeenCalledTimes(1);
    });
    expect(order).toEqual(['retry:start', 'retry:end', 'purge:start']);
  });
});

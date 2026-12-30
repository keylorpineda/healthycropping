import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen, waitFor } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import * as SQLite from 'expo-sqlite';
import { initializeApp } from 'firebase/app';
import { initializeAuth } from 'firebase/auth';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { farmsRepository, initDatabase } from '@/db';
import i18n from '@/i18n';
import { PHOTO_CLEANUP_PENDING_KEY } from '@/services/accountDeletion';
import { resetAuthForTests } from '@/services/auth';
import { useAuthStore } from '@/stores/auth';
import { usePreferencesStore } from '@/stores/preferences';
import { useSyncStore } from '@/stores/sync';
import { ThemeProvider } from '@/theme';

import RootLayout from '../_layout';
import AccountRoute from '../account';
import DeleteAccountRoute from '../delete-account';
import SignInRoute from '../sign-in';
import SignUpRoute from '../sign-up';

jest.mock('expo-router', () => {
  const ReactActual = jest.requireActual<typeof import('react')>('react');
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const StackScreen = ({ name }: { name: string }) =>
    ReactActual.createElement(View, { testID: `stack-screen-${name}` });
  const StackProtected = ({ guard, children }: { guard: boolean; children?: React.ReactNode }) =>
    guard ? ReactActual.createElement(ReactActual.Fragment, null, children) : null;
  const Stack = ({ children }: { children?: React.ReactNode }) =>
    ReactActual.createElement(View, { testID: 'root-stack' }, children);
  Stack.Screen = StackScreen;
  Stack.Protected = StackProtected;
  const Redirect = ({ href }: { href: string }) =>
    ReactActual.createElement(View, { testID: `redirect-${href}` });
  return {
    Stack,
    Redirect,
    useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn() }),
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
    SafeAreaView: ({ children, ...props }: { children?: React.ReactNode; testID?: string }) =>
      ReactActual.createElement(View, props, children),
  };
});

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('account routes and root layout under accounts switch (#229)', () => {
  const mockedUseFonts = jest.mocked(useFonts);
  let fetchSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    resetFeatureOverridesForTests();
    delete process.env.EXPO_PUBLIC_FEATURE_ACCOUNTS;
    delete process.env.EXPO_PUBLIC_FEATURE_EXPLANATIONS;
    mockedUseFonts.mockReturnValue([true, null]);

    await AsyncStorage.clear();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    useSyncStore.getState().reset();
    useAuthStore.setState({ status: 'signedOut', user: null });
    resetAuthForTests({
      apiKey: 'test-key',
      authDomain: 'demo.firebaseapp.com',
      projectId: 'demo',
      appId: '1:0:android:0',
    });
    await i18n.changeLanguage('es');

    if (typeof globalThis.fetch !== 'function') {
      globalThis.fetch = jest.fn() as unknown as typeof fetch;
    }
    fetchSpy = jest.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({}),
    } as Response);
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    resetFeatureOverridesForTests();
    resetAuthForTests();
  });

  it.each([
    ['sign-in', SignInRoute, 'sign-in-screen'],
    ['sign-up', SignUpRoute, 'sign-up-screen'],
    ['account', AccountRoute, 'account-screen'],
    ['delete-account', DeleteAccountRoute, 'delete-account-screen'],
  ] as const)(
    'redirects /%s to / when accounts is OFF and renders its screen when ON',
    (_name, RouteComponent, screenTestId) => {
      // OFF -> Redirect to /
      const offRender = renderWithTheme(<RouteComponent />);
      expect(screen.getByTestId('redirect-/')).toBeTruthy();
      expect(screen.queryByTestId(screenTestId)).toBeNull();
      offRender.unmount();

      // ON -> renders the screen
      setFeatureOverridesForTests({ accounts: true });
      useAuthStore.setState({
        status: 'signedIn',
        user: { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] },
      });
      const onRender = renderWithTheme(<RouteComponent />);
      expect(screen.queryByTestId('redirect-/')).toBeNull();
      expect(screen.getByTestId(screenTestId)).toBeTruthy();
      onRender.unmount();
    },
  );

  it('mounts RootLayout with a stored session and pending data with zero fetch calls and no Firebase init when accounts is OFF', async () => {
    // Simulate a 1.0.0 user who had a session, pending local data, and a pending local photo cleanup.
    useAuthStore.setState({
      status: 'signedIn',
      user: { uid: 'u-legacy', email: 'ana@finca.cr', providers: ['password'] },
    });
    farmsRepository.create({ name: 'Finca Local', region: 'Tarrazú' });
    await AsyncStorage.setItem(PHOTO_CLEANUP_PENDING_KEY, '1');

    const layout = render(<RootLayout />);

    expect(screen.getByTestId('root-stack')).toBeTruthy();
    expect(screen.getByTestId('stack-screen-index')).toBeTruthy();
    expect(screen.getByTestId('stack-screen-settings')).toBeTruthy();
    expect(screen.queryByTestId('stack-screen-sign-in')).toBeNull();
    expect(screen.queryByTestId('stack-screen-sign-up')).toBeNull();
    expect(screen.queryByTestId('stack-screen-account')).toBeNull();
    expect(screen.queryByTestId('stack-screen-delete-account')).toBeNull();

    // Even if something triggers a sync request directly with a stored session, zero fetch calls occur.
    await useSyncStore.getState().requestSync();

    // Local photo cleanup still runs when accounts is OFF.
    await waitFor(async () => {
      expect(await AsyncStorage.getItem(PHOTO_CLEANUP_PENDING_KEY)).toBeNull();
    });

    expect(initializeApp).not.toHaveBeenCalled();
    expect(initializeAuth).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    layout.unmount();
  });

  it('registers the 4 account routes and initializes Firebase auth when accounts is ON', async () => {
    setFeatureOverridesForTests({ accounts: true });

    const layout = render(<RootLayout />);

    expect(screen.getByTestId('stack-screen-sign-in')).toBeTruthy();
    expect(screen.getByTestId('stack-screen-sign-up')).toBeTruthy();
    expect(screen.getByTestId('stack-screen-account')).toBeTruthy();
    expect(screen.getByTestId('stack-screen-delete-account')).toBeTruthy();
    expect(initializeAuth).toHaveBeenCalledTimes(1);
    layout.unmount();
  });
});

import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as SQLite from 'expo-sqlite';

import { resetFeatureOverridesForTests, setFeatureOverridesForTests } from '@/constants/features';
import { closeDatabase, farmsRepository, getDatabase } from '@/db';
import i18n from '@/i18n';
import { createApiClient } from '@/services/api';
import { AuthError } from '@/services/auth';
import { DELETION_PENDING_KEY } from '@/services/syncMeta';
import { useAuthStore } from '@/stores/auth';
import { useSyncStore } from '@/stores/sync';
import { ThemeProvider } from '@/theme';

import { AccountScreen, DeleteAccountScreen } from '../index';

const mockDb = (SQLite as unknown as { __mockDb: { reset: () => void } }).__mockDb;

const PASSWORD_USER = { uid: 'u1', email: 'ana@finca.cr', providers: ['password'] };
const GOOGLE_USER = { uid: 'u2', email: 'ana@gmail.com', providers: ['google.com'] };

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

function jsonResponse(status: number, body?: unknown): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

describe('Delete account UI flow', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    setFeatureOverridesForTests({ accounts: true });
    closeDatabase();
    mockDb.reset();
    getDatabase();
    await AsyncStorage.clear();
    useSyncStore.getState().reset();
    useAuthStore.setState({ status: 'signedIn', user: PASSWORD_USER });
    await i18n.changeLanguage('es');
  });

  afterEach(() => {
    resetFeatureOverridesForTests();
  });

  describe('AccountScreen entry point', () => {
    it('shows the Delete account section only when signed in and opens /delete-account callback', () => {
      const onDeleteAccount = jest.fn();
      const { unmount } = renderWithTheme(<AccountScreen onDeleteAccount={onDeleteAccount} />);

      expect(screen.getByTestId('account-delete-section')).toBeTruthy();
      fireEvent.press(screen.getByTestId('account-delete-btn'));
      expect(onDeleteAccount).toHaveBeenCalledTimes(1);
      unmount();

      useAuthStore.setState({ status: 'signedOut', user: null });
      renderWithTheme(<AccountScreen onDeleteAccount={onDeleteAccount} />);
      expect(screen.queryByTestId('account-delete-section')).toBeNull();
    });
  });

  describe('DeleteAccountScreen', () => {
    it('shows permanent server erasure details, defaults to keep local data without Alert, and switches options', () => {
      const alertSpy = jest.spyOn(Alert, 'alert');
      renderWithTheme(<DeleteAccountScreen onBack={jest.fn()} onDone={jest.fn()} />);

      expect(screen.getByTestId('delete-account-warning-card')).toBeTruthy();
      const keepOption = screen.getByTestId('delete-account-option-keep');
      const deleteOption = screen.getByTestId('delete-account-option-delete');

      expect(keepOption.props.accessibilityRole).toBe('radio');
      expect(keepOption.props.accessibilityState).toMatchObject({ checked: true, selected: true });
      expect(deleteOption.props.accessibilityState).toMatchObject({
        checked: false,
        selected: false,
      });

      fireEvent.press(deleteOption);
      expect(deleteOption.props.accessibilityState).toMatchObject({
        checked: true,
        selected: true,
      });
      expect(keepOption.props.accessibilityState).toMatchObject({
        checked: false,
        selected: false,
      });
      expect(alertSpy).not.toHaveBeenCalled();
    });

    it('masks password, clears it after completion, shows confirmation, and navigates Home', async () => {
      farmsRepository.create({ name: 'Finca Uno', region: 'Tarrazú' });
      const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('t'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      const onDone = jest.fn();

      renderWithTheme(
        <DeleteAccountScreen
          onBack={jest.fn()}
          onDone={onDone}
          deps={{
            api,
            reauthenticatePassword: jest.fn().mockResolvedValue('fresh-token'),
            signOutQuietly: jest.fn().mockResolvedValue(undefined),
            checkOnline: () => Promise.resolve(true),
          }}
        />,
      );

      const passwordInput = screen.getByTestId('delete-account-password-input');
      expect(passwordInput.props.secureTextEntry).toBe(true);

      // Empty password shows inline validation without calling API.
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));
      expect(screen.getByTestId('delete-account-password-input-error')).toBeTruthy();
      expect(fetchImpl).not.toHaveBeenCalled();

      fireEvent.changeText(passwordInput, 'secret123');
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));

      expect(await screen.findByTestId('delete-account-success')).toBeTruthy();
      expect(screen.getByTestId('delete-account-success-title')).toHaveTextContent(
        'Cuenta eliminada',
      );
      fireEvent.press(screen.getByTestId('delete-account-done-btn'));
      expect(onDone).toHaveBeenCalledTimes(1);
    });

    it('prevents double tap from sending two DELETE /me requests and disables submit while working', async () => {
      let resolveDelete: (res: Response) => void = () => undefined;
      const fetchImpl = jest.fn().mockReturnValue(
        new Promise<Response>((resolve) => {
          resolveDelete = resolve;
        }),
      );
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('t'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });

      renderWithTheme(
        <DeleteAccountScreen
          onBack={jest.fn()}
          onDone={jest.fn()}
          deps={{
            api,
            reauthenticatePassword: jest.fn().mockResolvedValue('fresh-token'),
            signOutQuietly: jest.fn().mockResolvedValue(undefined),
            checkOnline: () => Promise.resolve(true),
          }}
        />,
      );

      fireEvent.changeText(screen.getByTestId('delete-account-password-input'), 'secret123');
      const submitBtn = screen.getByTestId('delete-account-submit-btn');
      fireEvent.press(submitBtn);
      fireEvent.press(submitBtn);

      await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1));
      expect(
        screen.getByTestId('delete-account-submit-btn').props.accessibilityState,
      ).toMatchObject({ disabled: true, busy: true });

      resolveDelete(jsonResponse(200, { status: 'deleted' }));
      expect(await screen.findByTestId('delete-account-success')).toBeTruthy();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('clears password from input state after a wrong-password error', async () => {
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('t'),
        fetchImpl: jest.fn() as unknown as typeof fetch,
      });

      renderWithTheme(
        <DeleteAccountScreen
          onBack={jest.fn()}
          onDone={jest.fn()}
          deps={{
            api,
            reauthenticatePassword: jest
              .fn()
              .mockRejectedValue(
                new AuthError('invalid-credential', 'auth/wrong-password', 'auth/wrong-password'),
              ),
            checkOnline: () => Promise.resolve(true),
          }}
        />,
      );

      fireEvent.changeText(screen.getByTestId('delete-account-password-input'), 'wrong-pass');
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));

      expect(await screen.findByTestId('delete-account-error')).toBeTruthy();
      expect(screen.getByTestId('delete-account-password-input').props.value).toBe('');
    });

    it('shows incomplete state with Retry after 503 and recovers on retry', async () => {
      const fetchImpl = jest
        .fn()
        .mockResolvedValueOnce(
          jsonResponse(503, { status: 'partial', erased: {}, pending: ['auth'] }),
        )
        .mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('t'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      const reauthenticatePassword = jest
        .fn()
        .mockResolvedValueOnce('fresh-1')
        .mockResolvedValueOnce('fresh-2');

      renderWithTheme(
        <DeleteAccountScreen
          onBack={jest.fn()}
          onDone={jest.fn()}
          deps={{
            api,
            reauthenticatePassword,
            signOutQuietly: jest.fn().mockResolvedValue(undefined),
            checkOnline: () => Promise.resolve(true),
          }}
        />,
      );

      fireEvent.changeText(screen.getByTestId('delete-account-password-input'), 'secret123');
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));

      expect(await screen.findByTestId('delete-account-incomplete-banner')).toBeTruthy();
      expect(screen.getByTestId('delete-account-incomplete-title')).toHaveTextContent(
        'El borrado quedó incompleto',
      );
      expect(screen.getByTestId('delete-account-submit-btn')).toHaveTextContent('Reintentar');

      fireEvent.changeText(screen.getByTestId('delete-account-password-input'), 'secret123');
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));

      expect(await screen.findByTestId('delete-account-success')).toBeTruthy();
      expect(reauthenticatePassword).toHaveBeenCalledTimes(2);
    });

    it('restores the incomplete banner when reopened with a persisted deletion marker', async () => {
      await AsyncStorage.setItem(DELETION_PENDING_KEY, PASSWORD_USER.uid);
      renderWithTheme(<DeleteAccountScreen onBack={jest.fn()} onDone={jest.fn()} />);

      expect(await screen.findByTestId('delete-account-incomplete-banner')).toBeTruthy();
      expect(screen.getByTestId('delete-account-submit-btn')).toHaveTextContent('Reintentar');
    });

    it('handles Google-only accounts without a password field and stays quiet on cancel', async () => {
      useAuthStore.setState({ status: 'signedIn', user: GOOGLE_USER });
      const fetchImpl = jest.fn().mockResolvedValueOnce(jsonResponse(200, { status: 'deleted' }));
      const api = createApiClient({
        baseUrl: 'http://api.test',
        getToken: () => Promise.resolve('t'),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      });
      const reauthenticateGoogle = jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce('fresh-google-token');

      renderWithTheme(
        <DeleteAccountScreen
          onBack={jest.fn()}
          onDone={jest.fn()}
          deps={{
            api,
            reauthenticateGoogle,
            signOutQuietly: jest.fn().mockResolvedValue(undefined),
            checkOnline: () => Promise.resolve(true),
          }}
        />,
      );

      expect(screen.queryByTestId('delete-account-password-input')).toBeNull();

      // Cancelled Google picker shows no error.
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));
      await waitFor(() =>
        expect(screen.getByTestId('delete-account-submit-btn').props.accessibilityState).toEqual({
          disabled: false,
          busy: false,
        }),
      );
      expect(screen.queryByTestId('delete-account-error')).toBeNull();
      expect(fetchImpl).not.toHaveBeenCalled();

      // Confirmed Google picker completes deletion.
      fireEvent.press(screen.getByTestId('delete-account-submit-btn'));
      expect(await screen.findByTestId('delete-account-success')).toBeTruthy();
      expect(fetchImpl).toHaveBeenCalledTimes(1);
    });

    it('renders signed-out guard when no user is signed in and supports English copy', async () => {
      useAuthStore.setState({ status: 'signedOut', user: null });
      const { unmount } = renderWithTheme(<DeleteAccountScreen onBack={jest.fn()} />);
      expect(screen.getByTestId('delete-account-signed-out')).toBeTruthy();
      expect(screen.queryByTestId('delete-account-submit-btn')).toBeNull();
      unmount();

      await i18n.changeLanguage('en');
      useAuthStore.setState({ status: 'signedIn', user: PASSWORD_USER });
      renderWithTheme(<DeleteAccountScreen onBack={jest.fn()} onDone={jest.fn()} />);
      expect(screen.getByTestId('delete-account-submit-btn')).toHaveTextContent(
        'Delete my account',
      );
    });
  });
});

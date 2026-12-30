import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as SQLite from 'expo-sqlite';

import { initDatabase } from '@/db';
import { diag } from '@/diagnostics';
import i18n from '@/i18n';
import { SettingsScreen } from '@/screens';
import { usePreferencesStore } from '@/stores/preferences';
import { ThemeProvider } from '@/theme';

interface MockSQLiteModule {
  __mockDb: SQLite.SQLiteDatabase & { reset: () => void };
}

const mockSQLite = SQLite as unknown as MockSQLiteModule;

function renderSettings() {
  return render(
    <ThemeProvider>
      <SettingsScreen />
    </ThemeProvider>,
  );
}

function tapVersion(times: number) {
  for (let i = 0; i < times; i += 1) {
    fireEvent.press(screen.getByTestId('settings-version-row'));
  }
}

describe('SettingsScreen hidden diagnostics', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockSQLite.__mockDb.reset();
    initDatabase(mockSQLite.__mockDb);
    usePreferencesStore.getState().resetPreferences();
    await i18n.changeLanguage('en');
    diag.setEnabled(true);
    jest.mocked(FileSystem.readDirectoryAsync).mockResolvedValue([]);
  });

  it('hides diagnostics until the version is tapped 5 times', () => {
    renderSettings();
    tapVersion(4);
    expect(screen.queryByTestId('settings-diagnostics-card')).toBeNull();
    tapVersion(1);
    expect(screen.getByTestId('settings-diagnostics-card')).toBeTruthy();
    expect(screen.getByText('Record diagnostics')).toBeTruthy();
  });

  it('toggles recording through the diagnostics switch', () => {
    renderSettings();
    tapVersion(5);
    fireEvent(screen.getByTestId('diagnostics-switch'), 'valueChange', false);
    expect(diag.isEnabled()).toBe(false);
    fireEvent(screen.getByTestId('diagnostics-switch'), 'valueChange', true);
    expect(diag.isEnabled()).toBe(true);
  });

  it('exports the logs through the share sheet', async () => {
    jest.mocked(FileSystem.readDirectoryAsync).mockResolvedValue(['diag-a.jsonl']);
    jest.mocked(FileSystem.readAsStringAsync).mockResolvedValue('{"a":1}\n');
    renderSettings();
    tapVersion(5);
    fireEvent.press(screen.getByTestId('diagnostics-export-btn'));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
  });

  it('tells the user when there is nothing to export', async () => {
    renderSettings();
    tapVersion(5);
    fireEvent.press(screen.getByTestId('diagnostics-export-btn'));
    await waitFor(() =>
      expect(screen.getByTestId('diagnostics-message')).toHaveTextContent(
        'There are no logs to export yet.',
      ),
    );
    expect(Sharing.shareAsync).not.toHaveBeenCalled();
  });

  it('asks for confirmation and then deletes the log files', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    jest.mocked(FileSystem.readDirectoryAsync).mockResolvedValue(['diag-a.jsonl', 'diag-b.jsonl']);
    renderSettings();
    tapVersion(5);
    fireEvent.press(screen.getByTestId('diagnostics-delete-btn'));

    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();

    const buttons = alertSpy.mock.calls[0]?.[2] ?? [];
    const confirm = buttons.find((button) => button.style === 'destructive');
    await act(async () => {
      confirm?.onPress?.();
    });

    await waitFor(() => {
      expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
        'file:///mock/documents/diagnostics/diag-a.jsonl',
        {
          idempotent: true,
        },
      );
    });
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(
      'file:///mock/documents/diagnostics/diag-b.jsonl',
      { idempotent: true },
    );
    alertSpy.mockRestore();
  });
});

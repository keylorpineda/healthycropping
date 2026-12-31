import React from 'react';
import { Appearance, Text } from 'react-native';
import { act, render } from '@testing-library/react-native';

import { usePreferencesStore } from '@/stores/preferences';
import { ThemeProvider } from '../ThemeProvider';

describe('ThemeProvider native color scheme (#250)', () => {
  let setColorScheme: jest.SpyInstance;

  beforeEach(() => {
    setColorScheme = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
    usePreferencesStore.setState({ theme: 'system' });
  });

  afterEach(() => {
    setColorScheme.mockRestore();
    usePreferencesStore.setState({ theme: 'system' });
  });

  it('passes the in-app theme to Android and returns to the phone setting', () => {
    render(
      <ThemeProvider>
        <Text>content</Text>
      </ThemeProvider>,
    );
    expect(setColorScheme).toHaveBeenLastCalledWith(null);

    act(() => usePreferencesStore.setState({ theme: 'light' }));
    expect(setColorScheme).toHaveBeenLastCalledWith('light');

    act(() => usePreferencesStore.setState({ theme: 'dark' }));
    expect(setColorScheme).toHaveBeenLastCalledWith('dark');

    act(() => usePreferencesStore.setState({ theme: 'system' }));
    expect(setColorScheme).toHaveBeenLastCalledWith(null);
  });

  it('does not touch the native scheme when a theme is forced', () => {
    render(
      <ThemeProvider forcedTheme="dark">
        <Text>content</Text>
      </ThemeProvider>,
    );
    expect(setColorScheme).not.toHaveBeenCalled();
  });
});

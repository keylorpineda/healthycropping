import React from 'react';
import { Text } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';

import { createDiagnosticsLogger } from '@/diagnostics';
import i18n from '@/i18n';
import { ThemeProvider } from '@/theme';

import { ErrorBoundary } from '../ErrorBoundary';

function ThrowingChild({ shouldThrow }: { shouldThrow: boolean }): React.JSX.Element {
  if (shouldThrow) {
    throw new Error('Synthetic render crash');
  }
  return <Text testID="healthy-child">All good</Text>;
}

describe('ErrorBoundary', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(async () => {
    await i18n.changeLanguage('es');
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders children when no error occurs', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const { getByTestId } = render(
      <ThemeProvider>
        <ErrorBoundary logger={logger}>
          <ThrowingChild shouldThrow={false} />
        </ErrorBoundary>
      </ThemeProvider>,
    );

    expect(getByTestId('healthy-child')).toBeTruthy();
  });

  it('logs the error stack and renders localized fallback with a working reset button', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const errorSpy = jest.spyOn(logger, 'error');
    const eventSpy = jest.spyOn(logger, 'event');
    const flushSpy = jest.spyOn(logger, 'flush').mockResolvedValue(undefined);

    let shouldThrow = true;
    function DynamicChild(): React.JSX.Element {
      return <ThrowingChild shouldThrow={shouldThrow} />;
    }

    const { getByTestId, getByText } = render(
      <ThemeProvider>
        <ErrorBoundary logger={logger}>
          <DynamicChild />
        </ErrorBoundary>
      </ThemeProvider>,
    );

    expect(getByTestId('error-boundary-fallback')).toBeTruthy();
    expect(getByText('Algo salió mal')).toBeTruthy();
    expect(getByText('Intentar de nuevo')).toBeTruthy();

    expect(errorSpy).toHaveBeenCalledWith(
      'react_error_boundary',
      expect.any(Error),
      expect.objectContaining({
        component_stack: expect.any(String),
      }),
    );
    expect(flushSpy).toHaveBeenCalledTimes(1);

    // Fix the throwing condition and press Try again to verify recovery without closing the app.
    shouldThrow = false;
    fireEvent.press(getByTestId('error-boundary-retry-btn'));

    expect(eventSpy).toHaveBeenCalledWith('error_boundary_reset');
    expect(getByTestId('healthy-child')).toBeTruthy();
  });
});

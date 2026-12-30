import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState, type AppStateStatus } from 'react-native';

import {
  createDiagnosticsLogger,
  installGlobalErrorHandlers,
  normalizeScreenPath,
  startAppStateMonitor,
  startConnectivityMonitor,
  startPerformanceMonitor,
} from '../index';

interface TestGlobalHooks {
  ErrorUtils?:
    | {
        getGlobalHandler?: () => ((error: unknown, isFatal?: boolean) => void) | undefined;
        setGlobalHandler?: (handler: (error: unknown, isFatal?: boolean) => void) => void;
      }
    | undefined;
  HermesInternal?:
    | {
        hasPromise?: () => boolean;
        enablePromiseRejectionTracker?: (options: {
          allRejections?: boolean;
          onUnhandled?: (id: number, rejection: unknown) => void;
          onHandled?: (id: number) => void;
        }) => void;
        disablePromiseRejectionTracker?: () => void;
      }
    | undefined;
}

describe('global error handlers', () => {
  const g = globalThis as unknown as TestGlobalHooks;
  let originalErrorUtils: TestGlobalHooks['ErrorUtils'];
  let originalHermesInternal: TestGlobalHooks['HermesInternal'];

  beforeEach(() => {
    originalErrorUtils = g.ErrorUtils;
    originalHermesInternal = g.HermesInternal;
  });

  afterEach(() => {
    g.ErrorUtils = originalErrorUtils;
    g.HermesInternal = originalHermesInternal;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('wraps ErrorUtils global handler, logs js_global_error, and invokes the previous handler', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const errorSpy = jest.spyOn(logger, 'error');
    const flushSpy = jest.spyOn(logger, 'flush').mockResolvedValue(undefined);

    const prevHandler = jest.fn();
    let installedHandler: ((err: unknown, isFatal?: boolean) => void) | undefined = prevHandler;
    g.ErrorUtils = {
      getGlobalHandler: () => installedHandler,
      setGlobalHandler: (h) => {
        installedHandler = h;
      },
    };

    const uninstall = installGlobalErrorHandlers(logger);
    const boom = new Error('uncaught fatal');
    installedHandler?.(boom, true);

    expect(errorSpy).toHaveBeenCalledWith('js_global_error', boom, { is_fatal: true });
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(prevHandler).toHaveBeenCalledWith(boom, true);

    uninstall();
    expect(installedHandler).toBe(prevHandler);
  });

  it('tracks unhandled promise rejections via HermesInternal.enablePromiseRejectionTracker', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const errorSpy = jest.spyOn(logger, 'error');
    const eventSpy = jest.spyOn(logger, 'event');

    const capturedRef: {
      options: {
        allRejections?: boolean;
        onUnhandled?: (id: number, rejection: unknown) => void;
        onHandled?: (id: number) => void;
      } | null;
    } = { options: null };
    const disableMock = jest.fn();

    g.HermesInternal = {
      hasPromise: () => true,
      enablePromiseRejectionTracker: jest.fn((opts) => {
        capturedRef.options = opts;
      }),
      disablePromiseRejectionTracker: disableMock,
    };

    const uninstall = installGlobalErrorHandlers(logger);
    expect(capturedRef.options).not.toBeNull();

    const rejection = new Error('async boom');
    capturedRef.options?.onUnhandled?.(7, rejection);
    capturedRef.options?.onHandled?.(7);

    expect(errorSpy).toHaveBeenCalledWith('unhandled_promise_rejection', rejection, {
      rejection_id: 7,
    });
    expect(eventSpy).toHaveBeenCalledWith('promise_rejection_handled', { rejection_id: 7 });

    uninstall();
    expect(disableMock).toHaveBeenCalledTimes(1);
  });

  it('wraps console.error to log console_error and still delegates to the original console.error', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const errorSpy = jest.spyOn(logger, 'error');
    const originalSpy = jest.fn();
    const savedConsoleError = console.error;
    console.error = originalSpy;

    try {
      const uninstall = installGlobalErrorHandlers(logger);
      const err = new Error('render failure for user@example.com');
      console.error('Something failed:', err);

      expect(errorSpy).toHaveBeenCalledWith(
        'console_error',
        err,
        expect.objectContaining({
          console_message: expect.stringContaining('[REDACTED_EMAIL]'),
        }),
      );
      expect(originalSpy).toHaveBeenCalledWith('Something failed:', err);

      uninstall();
      expect(console.error).toBe(originalSpy);
    } finally {
      console.error = savedConsoleError;
    }
  });
});

describe('app monitors & navigation path sanitization', () => {
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('logs app_background and app_foreground transitions', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const eventSpy = jest.spyOn(logger, 'event');
    const flushSpy = jest.spyOn(logger, 'flush').mockResolvedValue(undefined);

    const handlerRef: { cb: ((state: AppStateStatus) => void) | null } = { cb: null };
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, cb) => {
      handlerRef.cb = cb;
      return { remove: jest.fn() };
    });

    const stop = startAppStateMonitor(logger);
    handlerRef.cb?.('background');
    handlerRef.cb?.('active');

    expect(eventSpy).toHaveBeenCalledWith('app_background', { state: 'background' });
    expect(flushSpy).toHaveBeenCalledTimes(1);
    expect(eventSpy).toHaveBeenCalledWith(
      'app_foreground',
      expect.objectContaining({ from_state: 'background' }),
    );
    stop();
  });

  it('logs net_change on connectivity transitions and deduplicates identical states', () => {
    const logger = createDiagnosticsLogger({ consoleEcho: false, flushIntervalMs: 0 });
    const eventSpy = jest.spyOn(logger, 'event');

    const listenerRef: { cb: ((state: NetInfoState) => void) | null } = { cb: null };
    jest.spyOn(NetInfo, 'addEventListener').mockImplementation((cb) => {
      listenerRef.cb = cb;
      return jest.fn();
    });

    const stop = startConnectivityMonitor(logger);
    const wifi = {
      type: 'wifi',
      isConnected: true,
      isInternetReachable: true,
    } as unknown as NetInfoState;
    const offline = {
      type: 'none',
      isConnected: false,
      isInternetReachable: false,
    } as unknown as NetInfoState;

    listenerRef.cb?.(wifi);
    listenerRef.cb?.(wifi);
    listenerRef.cb?.(offline);

    expect(eventSpy).toHaveBeenCalledTimes(2);
    expect(eventSpy).toHaveBeenNthCalledWith(1, 'net_change', {
      type: 'wifi',
      is_connected: true,
      is_internet_reachable: true,
    });
    expect(eventSpy).toHaveBeenNthCalledWith(2, 'net_change', {
      type: 'none',
      is_connected: false,
      is_internet_reachable: false,
    });
    stop();
  });

  it('emits throttled js_stall warnings when foreground timer drift exceeds 100 ms', () => {
    jest.useFakeTimers();
    let clock = 1000;
    const logger = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      now: () => clock,
    });
    const warnSpy = jest.spyOn(logger, 'warn');

    const stop = startPerformanceMonitor(logger, {
      intervalMs: 50,
      stallThresholdMs: 100,
      throttleMs: 5000,
      now: () => clock,
    });

    // Normal tick (50 ms elapsed -> 0 drift)
    clock += 50;
    jest.advanceTimersByTime(50);
    expect(warnSpy).not.toHaveBeenCalled();

    // Simulated 260 ms JS freeze (drift = 210 ms > 100 ms)
    clock += 260;
    jest.advanceTimersByTime(50);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledWith(
      'js_stall',
      expect.objectContaining({ stall_ms: 210, interval_ms: 50 }),
    );

    // Another stall within throttle window should be suppressed
    clock += 250;
    jest.advanceTimersByTime(50);
    expect(warnSpy).toHaveBeenCalledTimes(1);

    stop();
  });

  it('strips query parameters from route paths before logging', () => {
    expect(normalizeScreenPath('/plot-detail?plotName=Finca+Norte&id=123')).toBe('/plot-detail');
    expect(normalizeScreenPath('/scan?crop=coffee')).toBe('/scan');
    expect(normalizeScreenPath('')).toBe('/');
    expect(normalizeScreenPath(null)).toBe('/');
  });
});

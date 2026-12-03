import { diag, type DiagnosticsLogger } from './logger';
import { sanitizeString } from './sanitizer';

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;

interface ErrorUtilsLike {
  getGlobalHandler?: () => GlobalErrorHandler | undefined;
  setGlobalHandler?: (handler: GlobalErrorHandler) => void;
}

interface PromiseRejectionTrackingOptions {
  allRejections?: boolean;
  onUnhandled?: (id: number, rejection: unknown) => void;
  onHandled?: (id: number) => void;
}

interface HermesInternalLike {
  hasPromise?: () => boolean;
  enablePromiseRejectionTracker?: (options: PromiseRejectionTrackingOptions) => void;
  disablePromiseRejectionTracker?: () => void;
}

interface GlobalWithDiagnosticsHooks {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesInternalLike;
  addEventListener?: (type: string, listener: (event: { reason?: unknown }) => void) => void;
  removeEventListener?: (type: string, listener: (event: { reason?: unknown }) => void) => void;
}

function formatConsoleArg(arg: unknown): string {
  if (typeof arg === 'string') {
    return arg;
  }
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

function summarizeConsoleErrorArgs(args: unknown[]): {
  firstError: Error | null;
  message: string;
} {
  let firstError: Error | null = null;
  const parts: string[] = [];
  for (const arg of args) {
    if (!firstError && arg instanceof Error) {
      firstError = arg;
    }
    parts.push(formatConsoleArg(arg));
  }
  return {
    firstError,
    message: sanitizeString(parts.join(' ')),
  };
}

/**
 * Installs global JS diagnostics handlers:
 * 1. `ErrorUtils.setGlobalHandler` (chains to the previous handler after logging)
 * 2. Unhandled promise rejections via Hermes `enablePromiseRejectionTracker` (RN 0.76.7)
 *    with a fallback to `globalThis.addEventListener('unhandledrejection', ...)`
 * 3. `console.error` wrapper (logs `console_error` then delegates to original)
 *
 * Returns an idempotent teardown function that restores all previous handlers.
 */
export function installGlobalErrorHandlers(logger: DiagnosticsLogger = diag): () => void {
  const g = globalThis as unknown as GlobalWithDiagnosticsHooks;
  let active = true;

  // 1. Global JS error handler
  let previousGlobalHandler: GlobalErrorHandler | undefined;
  let installedGlobalHandler = false;
  try {
    const errorUtils = g.ErrorUtils;
    if (errorUtils && typeof errorUtils.setGlobalHandler === 'function') {
      previousGlobalHandler =
        typeof errorUtils.getGlobalHandler === 'function'
          ? errorUtils.getGlobalHandler()
          : undefined;

      errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
        if (active) {
          try {
            logger.error('js_global_error', error, { is_fatal: Boolean(isFatal) });
            void logger.flush();
          } catch {
            // Diagnostics must never throw inside the global error handler.
          }
        }
        if (typeof previousGlobalHandler === 'function') {
          previousGlobalHandler(error, isFatal);
        }
      });
      installedGlobalHandler = true;
    }
  } catch {
    // Ignore if ErrorUtils is unavailable.
  }

  // 2. Unhandled promise rejection tracking (Hermes in RN 0.76.7, or standard DOM event fallback)
  let usedHermesTracker = false;
  let domRejectionListener: ((event: { reason?: unknown }) => void) | null = null;
  try {
    const hermes = g.HermesInternal;
    if (hermes && typeof hermes.enablePromiseRejectionTracker === 'function') {
      hermes.enablePromiseRejectionTracker({
        allRejections: true,
        onUnhandled: (id: number, rejection: unknown) => {
          if (!active) return;
          try {
            logger.error('unhandled_promise_rejection', rejection, { rejection_id: id });
          } catch {
            // Never throw.
          }
        },
        onHandled: (id: number) => {
          if (!active) return;
          try {
            logger.event('promise_rejection_handled', { rejection_id: id });
          } catch {
            // Never throw.
          }
        },
      });
      usedHermesTracker = true;
    } else if (typeof g.addEventListener === 'function') {
      domRejectionListener = (event: { reason?: unknown }) => {
        if (!active) return;
        try {
          logger.error('unhandled_promise_rejection', event?.reason);
        } catch {
          // Never throw.
        }
      };
      g.addEventListener('unhandledrejection', domRejectionListener);
    }
  } catch {
    // Ignore if rejection tracking cannot be attached.
  }

  // 3. console.error wrapper
  const originalConsoleError = console.error;
  let inConsoleError = false;
  console.error = (...args: unknown[]): void => {
    if (active && !inConsoleError) {
      inConsoleError = true;
      try {
        const { firstError, message } = summarizeConsoleErrorArgs(args);
        if (firstError) {
          logger.error('console_error', firstError, { console_message: message });
        } else {
          logger.error('console_error', { error_message: message });
        }
      } catch {
        // Never throw from diagnostics.
      } finally {
        inConsoleError = false;
      }
    }
    originalConsoleError.apply(console, args);
  };

  return () => {
    if (!active) {
      return;
    }
    active = false;

    console.error = originalConsoleError;

    if (installedGlobalHandler && g.ErrorUtils?.setGlobalHandler && previousGlobalHandler) {
      try {
        g.ErrorUtils.setGlobalHandler(previousGlobalHandler);
      } catch {
        // Ignore restore errors.
      }
    }

    if (usedHermesTracker && g.HermesInternal?.disablePromiseRejectionTracker) {
      try {
        g.HermesInternal.disablePromiseRejectionTracker();
      } catch {
        // Ignore disable errors.
      }
    }

    if (domRejectionListener && typeof g.removeEventListener === 'function') {
      try {
        g.removeEventListener('unhandledrejection', domRejectionListener);
      } catch {
        // Ignore removal errors.
      }
    }
  };
}

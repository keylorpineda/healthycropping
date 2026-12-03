import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { AppState, type AppStateStatus } from 'react-native';

import { diag, type DiagnosticsLogger } from './logger';
import { type DiagData } from './types';

export interface PerformanceMonitorOptions {
  /** Sampling interval in milliseconds. Default: 50 ms. */
  intervalMs?: number;
  /** Drift threshold above which a `js_stall` warning is emitted. Default: 100 ms. */
  stallThresholdMs?: number;
  /** Minimum delay between `js_stall` events to avoid log floods. Default: 5000 ms. */
  throttleMs?: number;
  /** Clock function in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
}

interface PerformanceWithMemory {
  memory?: {
    usedJSHeapSize?: number;
    totalJSHeapSize?: number;
    jsHeapSizeLimit?: number;
  };
}

function unrefInterval(handle: ReturnType<typeof setInterval>): void {
  const candidate = handle as unknown as { unref?: () => void };
  if (typeof candidate.unref === 'function') {
    candidate.unref();
  }
}

/** Reads `performance.memory` metrics when exposed by the JS runtime; returns empty object otherwise. */
export function readJsMemory(): DiagData {
  try {
    const perf = globalThis.performance as unknown as PerformanceWithMemory | undefined;
    const mem = perf?.memory;
    if (!mem || typeof mem !== 'object') {
      return {};
    }
    const result: DiagData = {};
    if (typeof mem.usedJSHeapSize === 'number' && Number.isFinite(mem.usedJSHeapSize)) {
      result.js_heap_used_bytes = mem.usedJSHeapSize;
    }
    if (typeof mem.totalJSHeapSize === 'number' && Number.isFinite(mem.totalJSHeapSize)) {
      result.js_heap_total_bytes = mem.totalJSHeapSize;
    }
    if (typeof mem.jsHeapSizeLimit === 'number' && Number.isFinite(mem.jsHeapSizeLimit)) {
      result.js_heap_limit_bytes = mem.jsHeapSizeLimit;
    }
    return result;
  } catch {
    return {};
  }
}

function isForegroundState(state: AppStateStatus | null | undefined): boolean {
  return state !== 'background' && state !== 'inactive';
}

/** Logs `app_background` and `app_foreground` transitions. */
export function startAppStateMonitor(logger: DiagnosticsLogger = diag): () => void {
  let current: AppStateStatus = AppState.currentState ?? 'active';
  try {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      try {
        if (next === current) {
          return;
        }
        const prev = current;
        current = next;
        if (next === 'background' || next === 'inactive') {
          if (isForegroundState(prev)) {
            logger.event('app_background', { state: next });
            void logger.flush();
          }
        } else if (next === 'active') {
          logger.event('app_foreground', { from_state: prev, ...readJsMemory() });
        }
      } catch {
        // Never throw from monitors.
      }
    });
    return () => {
      try {
        sub.remove();
      } catch {
        // Ignore cleanup errors.
      }
    };
  } catch {
    return () => undefined;
  }
}

/** Logs `net_change` whenever connectivity type or reachability changes. */
export function startConnectivityMonitor(logger: DiagnosticsLogger = diag): () => void {
  let lastKey: string | null = null;
  try {
    return NetInfo.addEventListener((state: NetInfoState) => {
      try {
        const type = state.type ?? 'unknown';
        const isConnected = state.isConnected ?? null;
        const isReachable = state.isInternetReachable ?? null;
        const key = `${type}|${String(isConnected)}|${String(isReachable)}`;
        if (key === lastKey) {
          return;
        }
        lastKey = key;
        logger.event('net_change', {
          type,
          is_connected: isConnected,
          is_internet_reachable: isReachable,
        });
      } catch {
        // Never throw from monitors.
      }
    });
  } catch {
    return () => undefined;
  }
}

/**
 * Monitors JS thread responsiveness using timer drift while the app is in the foreground.
 * Emits a throttled `js_stall` warning when drift exceeds `stallThresholdMs` (default 100 ms),
 * attaching `performance.memory` metrics when available.
 */
export function startPerformanceMonitor(
  logger: DiagnosticsLogger = diag,
  options: PerformanceMonitorOptions = {},
): () => void {
  const intervalMs = options.intervalMs ?? 50;
  const stallThresholdMs = options.stallThresholdMs ?? 100;
  const throttleMs = options.throttleMs ?? 5000;
  const now = options.now ?? (() => Date.now());

  let inForeground = isForegroundState(AppState.currentState);
  let expectedMs = now() + intervalMs;
  let lastReportMs = -Infinity;

  let appStateSub: { remove: () => void } | null = null;
  try {
    appStateSub = AppState.addEventListener('change', (next: AppStateStatus) => {
      const wasForeground = inForeground;
      inForeground = next === 'active';
      if (inForeground && !wasForeground) {
        // Reset baseline after background sleep so resume is not misreported as a JS stall.
        expectedMs = now() + intervalMs;
      }
    });
  } catch {
    // Continue without AppState updates.
  }

  const timer = setInterval(() => {
    try {
      const currentMs = now();
      const driftMs = currentMs - expectedMs;
      expectedMs = currentMs + intervalMs;

      if (inForeground && driftMs > stallThresholdMs && currentMs - lastReportMs >= throttleMs) {
        lastReportMs = currentMs;
        logger.warn('js_stall', {
          stall_ms: Math.round(driftMs),
          interval_ms: intervalMs,
          ...readJsMemory(),
        });
      }
    } catch {
      // Never throw from monitors.
    }
  }, intervalMs);

  unrefInterval(timer);

  return () => {
    clearInterval(timer);
    try {
      appStateSub?.remove();
    } catch {
      // Ignore cleanup errors.
    }
  };
}

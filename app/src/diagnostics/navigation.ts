import { useEffect, useRef } from 'react';
import { usePathname } from 'expo-router';

import { diag, type DiagnosticsLogger } from './logger';

/**
 * Strips any query string or fragment so route parameters that could carry user-entered names
 * are never logged.
 */
export function normalizeScreenPath(pathname: string | null | undefined): string {
  if (!pathname || typeof pathname !== 'string') {
    return '/';
  }
  const withoutQuery = pathname.split(/[?#]/)[0] ?? '/';
  const trimmed = withoutQuery.trim();
  return trimmed.length > 0 ? trimmed : '/';
}

/**
 * Tracks expo-router screen transitions from the root layout, logging `screen_open`
 * (with `screen` and `mount_ms`) and `screen_leave` (with `screen` and `dwell_ms`).
 */
export function useNavigationDiagnostics(logger: DiagnosticsLogger = diag): void {
  const rawPathname = typeof usePathname === 'function' ? usePathname() : '/';
  const screen = normalizeScreenPath(rawPathname);

  const pendingTransitionStartRef = useRef<number>(Date.now());
  const lastRenderedScreenRef = useRef<string | null>(null);
  const activeScreenRef = useRef<{ screen: string; openedAt: number } | null>(null);

  if (lastRenderedScreenRef.current !== screen) {
    lastRenderedScreenRef.current = screen;
    pendingTransitionStartRef.current = Date.now();
  }

  useEffect(() => {
    const now = Date.now();
    const prev = activeScreenRef.current;

    if (prev && prev.screen !== screen) {
      logger.event('screen_leave', {
        screen: prev.screen,
        dwell_ms: Math.max(0, Math.round(now - prev.openedAt)),
      });
    }

    if (!prev || prev.screen !== screen) {
      const mountMs = Math.max(0, Math.round(now - pendingTransitionStartRef.current));
      logger.event('screen_open', {
        screen,
        mount_ms: mountMs,
      });
      activeScreenRef.current = { screen, openedAt: now };
    }
  }, [logger, screen]);

  useEffect(() => {
    return () => {
      const active = activeScreenRef.current;
      if (active) {
        logger.event('screen_leave', {
          screen: active.screen,
          dwell_ms: Math.max(0, Math.round(Date.now() - active.openedAt)),
        });
        activeScreenRef.current = null;
      }
    };
  }, [logger]);
}

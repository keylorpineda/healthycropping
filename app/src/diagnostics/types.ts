export type DiagLevel = 'info' | 'warn' | 'error';

export type DiagData = Record<string, unknown>;

export interface DiagRecord {
  ts: string;
  t_ms: number;
  session_id: string;
  seq: number;
  level: DiagLevel;
  event: string;
  data: DiagData;
}

export interface DiagTimingHandle {
  /** Logs the timing event with `duration_ms` and returns the elapsed milliseconds. Idempotent. */
  end: (extra?: DiagData) => number;
}

export type SessionAppState = 'foreground' | 'background' | 'clean_end';

export interface SessionMarker {
  session_id: string;
  last_event: string | null;
  last_state: SessionAppState;
  updated_at: string;
}

export interface DiagInitOptions {
  /** Optional override for session metadata collection (used in tests). */
  collectSessionInfo?: () => Promise<DiagData>;
}

export interface DiagLoggerOptions {
  /** Maximum size in bytes per rotated JSONL file. Default: 2 MiB. */
  maxFileBytes?: number;
  /** Maximum number of rotated `diag-*.jsonl` files kept on disk. Default: 5. */
  maxFiles?: number;
  /** Maximum lines buffered in memory before dropping the oldest line. Default: 500. */
  maxBufferLines?: number;
  /** Periodic flush interval in milliseconds. Default: 3000. */
  flushIntervalMs?: number;
  /** Whether to echo `[HCDIAG] <jsonl>` to console.log for adb logcat. Default: true. */
  consoleEcho?: boolean;
  /** Clock function in milliseconds. Defaults to `Date.now`. */
  now?: () => number;
  /** Session ID factory. Defaults to `expo-crypto` randomUUID with a safe fallback. */
  generateSessionId?: () => string;
}

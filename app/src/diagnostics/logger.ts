import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { AppState, type AppStateStatus } from 'react-native';

import { sanitizeData, serializeError } from './sanitizer';
import { collectSessionInfo } from './sessionInfo';
import {
  appendLinesWithRotation,
  clearDiagnosticLogs,
  DEFAULT_MAX_FILE_BYTES,
  DEFAULT_MAX_FILES,
  ensureDiagnosticsDirectory,
  getDiagnosticsDirectory,
  listDiagnosticLogFiles,
  LOG_FILE_PREFIX,
  LOG_FILE_SUFFIX,
  readSessionMarker,
  writeSessionMarker,
} from './storage';
import {
  type DiagData,
  type DiagInitOptions,
  type DiagLevel,
  type DiagLoggerOptions,
  type DiagRecord,
  type DiagTimingHandle,
  type SessionAppState,
} from './types';

export const DIAGNOSTICS_ENABLED_KEY = 'healthycropping.diagnosticsEnabled';
export const DEFAULT_MAX_BUFFER_LINES = 500;
export const DEFAULT_FLUSH_INTERVAL_MS = 3000;
export const LOGCAT_PREFIX = '[HCDIAG] ';

function defaultGenerateSessionId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return `sess-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`;
  }
}

function unrefTimer(handle: ReturnType<typeof setInterval>): void {
  const candidate = handle as unknown as { unref?: () => void };
  if (typeof candidate.unref === 'function') {
    candidate.unref();
  }
}

export class DiagnosticsLogger {
  private readonly maxFileBytes: number;
  private readonly maxFiles: number;
  private readonly maxBufferLines: number;
  private readonly flushIntervalMs: number;
  private readonly consoleEcho: boolean;
  private readonly now: () => number;
  private readonly generateSessionId: () => string;

  private enabled = true;
  private appStartMs: number;
  private sessionId: string;
  private sessionCount = 0;
  private seq = 0;
  private buffer: string[] = [];
  private dropped = 0;
  private lastEventName: string | null = null;
  private appState: SessionAppState = 'foreground';
  private activeFileUri: string | null = null;
  private fileCounter = 0;
  private flushTimer: ReturnType<typeof setInterval> | null = null;
  private appStateSubscription: { remove: () => void } | null = null;
  private flushChain: Promise<void> = Promise.resolve();

  constructor(options: DiagLoggerOptions = {}) {
    this.maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
    this.maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
    this.maxBufferLines = options.maxBufferLines ?? DEFAULT_MAX_BUFFER_LINES;
    this.flushIntervalMs = options.flushIntervalMs ?? DEFAULT_FLUSH_INTERVAL_MS;
    this.consoleEcho = options.consoleEcho ?? true;
    this.now = options.now ?? (() => Date.now());
    this.generateSessionId = options.generateSessionId ?? defaultGenerateSessionId;
    this.appStartMs = this.now();
    this.sessionId = this.generateSessionId();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(next: boolean): void {
    try {
      this.enabled = Boolean(next);
      AsyncStorage.setItem(DIAGNOSTICS_ENABLED_KEY, this.enabled ? 'true' : 'false').catch(
        () => undefined,
      );
      if (!this.enabled) {
        this.buffer = [];
        this.stopFlushTimer();
      } else if (this.sessionCount > 0 && !this.flushTimer) {
        this.startFlushTimer();
      }
    } catch {
      // Never throw from diagnostics.
    }
  }

  async hydrateEnabled(): Promise<boolean> {
    try {
      const stored = await AsyncStorage.getItem(DIAGNOSTICS_ENABLED_KEY);
      this.enabled = stored !== 'false';
      if (!this.enabled) {
        this.buffer = [];
      }
    } catch {
      this.enabled = true;
    }
    return this.enabled;
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getAppStartMs(): number {
    return this.appStartMs;
  }

  getDroppedCount(): number {
    return this.dropped;
  }

  getBufferLength(): number {
    return this.buffer.length;
  }

  getActiveFileUri(): string | null {
    return this.activeFileUri;
  }

  getDiagnosticsDirectory(): string | null {
    return getDiagnosticsDirectory();
  }

  listLogFiles(): Promise<string[]> {
    return listDiagnosticLogFiles();
  }

  async clearLogs(): Promise<void> {
    try {
      this.buffer = [];
      this.activeFileUri = null;
      await clearDiagnosticLogs();
    } catch {
      // Never throw.
    }
  }

  setAppState(state: SessionAppState): void {
    this.appState = state;
  }

  event(name: string, data?: DiagData): void {
    this.emit('info', name, sanitizeData(data));
  }

  warn(name: string, data?: DiagData): void {
    this.emit('warn', name, sanitizeData(data));
  }

  error(name: string, errOrData?: unknown, extra?: DiagData): void {
    this.emit('error', name, serializeError(errOrData, extra));
  }

  timing(name: string, data?: DiagData): DiagTimingHandle {
    const startMs = this.safeNow();
    const baseData = data ? { ...data } : undefined;
    let ended = false;

    return {
      end: (extra?: DiagData): number => {
        const durationMs = Math.max(0, Math.round(this.safeNow() - startMs));
        if (ended) {
          return durationMs;
        }
        ended = true;
        this.event(name, {
          ...(baseData ?? {}),
          ...(extra ?? {}),
          duration_ms: durationMs,
        });
        return durationMs;
      },
    };
  }

  /**
   * Starts a diagnostic session: hydrates the persisted enabled toggle, checks the previous
   * `.session` marker for suspected crashes, logs `session_start`, starts the periodic flush
   * timer, and listens to AppState transitions.
   */
  async init(options: DiagInitOptions = {}): Promise<void> {
    try {
      const enabled = await this.hydrateEnabled();
      if (!enabled) {
        this.stop();
        return;
      }

      this.sessionCount += 1;
      const startType = this.sessionCount === 1 ? 'cold' : 'warm';
      if (this.sessionCount > 1) {
        this.sessionId = this.generateSessionId();
        this.seq = 0;
        this.activeFileUri = null;
      }
      this.appState = 'foreground';

      const prevMarker = await readSessionMarker();
      if (prevMarker && prevMarker.session_id !== this.sessionId) {
        if (prevMarker.last_state === 'foreground') {
          this.warn('previous_session_crash_suspected', {
            prev_session_id: prevMarker.session_id,
            prev_last_event: prevMarker.last_event,
            prev_updated_at: prevMarker.updated_at,
          });
        } else if (prevMarker.last_state === 'background') {
          this.event('previous_session_ended_in_background', {
            prev_session_id: prevMarker.session_id,
            prev_last_event: prevMarker.last_event,
            prev_updated_at: prevMarker.updated_at,
          });
        }
      }

      const infoCollector = options.collectSessionInfo ?? collectSessionInfo;
      let sessionInfo: DiagData = {};
      try {
        sessionInfo = await infoCollector();
      } catch {
        sessionInfo = {};
      }

      this.event('session_start', {
        ...sessionInfo,
        start_type: startType,
      });

      this.startFlushTimer();
      this.attachAppStateListener();
      await this.flush();
    } catch {
      // Diagnostics must never throw during startup.
    }
  }

  /** Cleanly closes the current session, persists `session_end` and marks `.session` clean. */
  async endSession(): Promise<void> {
    try {
      this.stop();
      if (!this.enabled) {
        return;
      }
      this.event('session_end', { dropped: this.dropped });
      this.appState = 'clean_end';
      await this.flush();
    } catch {
      // Never throw.
    }
  }

  /** Stops the flush timer and removes the AppState listener without writing to disk. */
  stop(): void {
    this.stopFlushTimer();
    try {
      this.appStateSubscription?.remove();
    } catch {
      // Ignore removal errors.
    }
    this.appStateSubscription = null;
  }

  /** Flushes buffered JSONL lines to disk and updates the `.session` crash marker. */
  flush(): Promise<void> {
    this.flushChain = this.flushChain.then(() => this.performFlush()).catch(() => undefined);
    return this.flushChain;
  }

  private async performFlush(): Promise<void> {
    if (!this.enabled) {
      this.buffer = [];
      return;
    }

    const batch = this.buffer;
    this.buffer = [];

    try {
      const dir = await ensureDiagnosticsDirectory();
      if (!dir) {
        this.dropped += batch.length;
        return;
      }

      if (batch.length > 0) {
        const result = await appendLinesWithRotation({
          dir,
          activeFileUri: this.activeFileUri,
          lines: batch,
          maxFileBytes: this.maxFileBytes,
          maxFiles: this.maxFiles,
          nextFileName: () => this.nextLogFileName(),
        });
        this.activeFileUri = result.activeFileUri;
      }

      await writeSessionMarker(dir, {
        session_id: this.sessionId,
        last_event: this.lastEventName,
        last_state: this.appState,
        updated_at: new Date(this.safeNow()).toISOString(),
      });
    } catch {
      this.dropped += batch.length;
    }
  }

  private emit(level: DiagLevel, eventName: string, data: DiagData): void {
    try {
      if (!this.enabled) {
        return;
      }
      const nowMs = this.safeNow();
      this.seq += 1;
      this.lastEventName = eventName;

      const record: DiagRecord = {
        ts: new Date(nowMs).toISOString(),
        t_ms: Math.max(0, Math.round(nowMs - this.appStartMs)),
        session_id: this.sessionId,
        seq: this.seq,
        level,
        event: eventName,
        data,
      };

      const line = JSON.stringify(record);

      if (this.buffer.length >= this.maxBufferLines) {
        this.buffer.shift();
        this.dropped += 1;
      }
      this.buffer.push(line);

      if (this.consoleEcho) {
        try {
          console.log(`${LOGCAT_PREFIX}${line}`);
        } catch {
          // Never throw if console.log fails.
        }
      }
    } catch {
      this.dropped += 1;
    }
  }

  private nextLogFileName(): string {
    this.fileCounter += 1;
    const stamp = String(Math.max(0, Math.floor(this.safeNow()))).padStart(13, '0');
    const counter = String(this.fileCounter).padStart(4, '0');
    return `${LOG_FILE_PREFIX}${stamp}-${counter}${LOG_FILE_SUFFIX}`;
  }

  private startFlushTimer(): void {
    this.stopFlushTimer();
    if (this.flushIntervalMs <= 0) {
      return;
    }
    const timer = setInterval(() => {
      if (this.buffer.length > 0) {
        void this.flush();
      }
    }, this.flushIntervalMs);
    unrefTimer(timer);
    this.flushTimer = timer;
  }

  private stopFlushTimer(): void {
    if (this.flushTimer !== null) {
      clearInterval(this.flushTimer);
      this.flushTimer = null;
    }
  }

  private attachAppStateListener(): void {
    if (this.appStateSubscription) {
      return;
    }
    try {
      this.appStateSubscription = AppState.addEventListener(
        'change',
        (nextState: AppStateStatus) => {
          if (nextState === 'background' || nextState === 'inactive') {
            this.appState = 'background';
            void this.flush();
          } else if (nextState === 'active') {
            this.appState = 'foreground';
          }
        },
      );
    } catch {
      // Ignore if AppState listener is unavailable in this environment.
    }
  }

  private safeNow(): number {
    try {
      return this.now();
    } catch {
      return Date.now();
    }
  }
}

export function createDiagnosticsLogger(options?: DiagLoggerOptions): DiagnosticsLogger {
  return new DiagnosticsLogger(options);
}

export const diag = createDiagnosticsLogger();

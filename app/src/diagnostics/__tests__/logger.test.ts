import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { AppState, type AppStateStatus } from 'react-native';

import {
  createDiagnosticsLogger,
  DIAGNOSTICS_ENABLED_KEY,
  LOGCAT_PREFIX,
  SESSION_MARKER_FILENAME,
} from '../index';
import { collectSessionInfo } from '../sessionInfo';
import { type DiagRecord } from '../types';

const DOC_DIR = 'file:///mock/documents/';
const DIAG_DIR = `${DOC_DIR}diagnostics/`;

interface VirtualFs {
  files: Map<string, string>;
  reset: () => void;
}

function installVirtualFs(): VirtualFs {
  const files = new Map<string, string>();

  (FileSystem.makeDirectoryAsync as jest.Mock).mockImplementation(async () => undefined);
  (FileSystem.getInfoAsync as jest.Mock).mockImplementation(async (uri: string) => {
    const content = files.get(uri);
    if (content === undefined) {
      return { exists: false, isDirectory: false, uri };
    }
    return { exists: true, isDirectory: false, uri, size: content.length, modificationTime: 1 };
  });
  (FileSystem.readAsStringAsync as jest.Mock).mockImplementation(async (uri: string) => {
    const content = files.get(uri);
    if (content === undefined) {
      throw new Error(`ENOENT: ${uri}`);
    }
    return content;
  });
  (FileSystem.writeAsStringAsync as jest.Mock).mockImplementation(
    async (uri: string, contents: string) => {
      files.set(uri, contents);
    },
  );
  (FileSystem.readDirectoryAsync as jest.Mock).mockImplementation(async (dir: string) => {
    const names: string[] = [];
    for (const key of files.keys()) {
      if (key.startsWith(dir)) {
        names.push(key.slice(dir.length));
      }
    }
    return names;
  });
  (FileSystem.deleteAsync as jest.Mock).mockImplementation(async (uri: string) => {
    files.delete(uri);
  });

  return {
    files,
    reset: () => files.clear(),
  };
}

function parseJsonl(content: string): DiagRecord[] {
  return content
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as DiagRecord);
}

describe('DiagnosticsLogger', () => {
  let vfs: VirtualFs;
  let logSpy: jest.SpyInstance;

  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    vfs = installVirtualFs();
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    logSpy.mockRestore();
    jest.useRealTimers();
  });

  it('writes monotonically ordered JSONL lines, echoes [HCDIAG], and records timing duration_ms', async () => {
    let clock = 1_700_000_000_000;
    const logger = createDiagnosticsLogger({
      now: () => clock,
      generateSessionId: () => 'sess-1',
      flushIntervalMs: 0,
    });

    logger.event('first_event', { crop: 'coffee' });
    clock += 25;
    logger.warn('warn_event', { retries: 2 });
    clock += 10;
    const timer = logger.timing('timed_op', { stage: 'preprocess' });
    clock += 140;
    const elapsed = timer.end({ ok: true });
    // Second end() call must be idempotent and not emit another line.
    timer.end({ duplicate: true });
    clock += 5;
    logger.error('boom', new Error('failed'), { crop: 'cacao' });

    expect(elapsed).toBe(140);

    await logger.flush();

    const logFiles = await logger.listLogFiles();
    expect(logFiles).toHaveLength(1);
    const firstLogFile = logFiles[0] ?? '';
    const records = parseJsonl(vfs.files.get(firstLogFile) ?? '');
    expect(records).toHaveLength(4);
    expect(records.map((r) => r.seq)).toEqual([1, 2, 3, 4]);
    expect(records.map((r) => r.level)).toEqual(['info', 'warn', 'info', 'error']);
    expect(records.map((r) => r.event)).toEqual(['first_event', 'warn_event', 'timed_op', 'boom']);
    expect(records[0]?.session_id).toBe('sess-1');
    expect(records[0]?.t_ms).toBe(0);
    expect(records[2]?.data).toEqual({ stage: 'preprocess', ok: true, duration_ms: 140 });
    expect(records[3]?.data.error_type).toBe('Error');
    expect(records[3]?.data.crop).toBe('cacao');

    expect(logSpy).toHaveBeenCalledTimes(4);
    expect(logSpy.mock.calls[0]?.[0]).toMatch(
      new RegExp(`^${LOGCAT_PREFIX.replace(/[[\]]/g, '\\$&')}`),
    );
  });

  it('rotates files when maxFileBytes is exceeded and keeps only the newest 5 files', async () => {
    let clock = 1_700_000_000_000;
    const logger = createDiagnosticsLogger({
      maxFileBytes: 220,
      maxFiles: 5,
      consoleEcho: false,
      flushIntervalMs: 0,
      now: () => {
        clock += 1000;
        return clock;
      },
      generateSessionId: () => 'sess-rot',
    });

    for (let i = 1; i <= 16; i += 1) {
      logger.event('payload', { index: i, detail: 'a'.repeat(40) });
      await logger.flush();
    }

    const logFiles = await logger.listLogFiles();
    expect(logFiles.length).toBeLessThanOrEqual(5);
    expect(logFiles.length).toBe(5);

    const allEvents = logFiles.flatMap((uri) => parseJsonl(vfs.files.get(uri) ?? ''));
    const indices = allEvents.map((r) => r.data.index as number);
    expect(indices[indices.length - 1]).toBe(16);
    expect(indices[0]).toBeGreaterThan(1);
  });

  it('bounds the in-memory buffer and drops oldest entries when full', async () => {
    const logger = createDiagnosticsLogger({
      maxBufferLines: 3,
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'sess-buf',
    });

    for (let i = 1; i <= 5; i += 1) {
      logger.event('item', { idx: i });
    }

    expect(logger.getDroppedCount()).toBe(2);
    await logger.flush();

    const logFiles = await logger.listLogFiles();
    const firstLogFile = logFiles[0] ?? '';
    const records = parseJsonl(vfs.files.get(firstLogFile) ?? '');
    expect(records.map((r) => r.data.idx)).toEqual([3, 4, 5]);
  });

  it('flushes on periodic timer and when AppState moves to background', async () => {
    jest.useFakeTimers();
    let appStateHandler: ((state: AppStateStatus) => void) | null = null;
    const removeMock = jest.fn();
    const addListenerSpy = jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation((_type, handler) => {
        appStateHandler = handler;
        return { remove: removeMock };
      });

    const logger = createDiagnosticsLogger({
      flushIntervalMs: 3000,
      consoleEcho: false,
      generateSessionId: () => 'sess-flush',
    });

    await logger.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });

    // Timer flush
    logger.event('after_start', { step: 1 });
    expect(logger.getBufferLength()).toBe(1);
    jest.advanceTimersByTime(3000);
    await logger.flush();
    expect(logger.getBufferLength()).toBe(0);

    // Background flush
    logger.event('before_bg', { step: 2 });
    expect(appStateHandler).not.toBeNull();
    if (appStateHandler) {
      (appStateHandler as (state: AppStateStatus) => void)('background');
    }
    await logger.flush();

    const markerRaw = vfs.files.get(`${DIAG_DIR}${SESSION_MARKER_FILENAME}`) ?? '';
    expect(markerRaw.length).toBeGreaterThan(0);
    const marker = JSON.parse(markerRaw) as { last_state: string; last_event: string };
    expect(marker.last_state).toBe('background');
    expect(marker.last_event).toBe('before_bg');

    logger.stop();
    expect(removeMock).toHaveBeenCalled();
    addListenerSpy.mockRestore();
  });

  it('never throws when disk writes fail and increments dropped counter', async () => {
    (FileSystem.writeAsStringAsync as jest.Mock).mockRejectedValue(new Error('ENOSPC'));

    const logger = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'sess-err',
    });

    expect(() => logger.event('disk_fail_1')).not.toThrow();
    expect(() => logger.event('disk_fail_2')).not.toThrow();
    await expect(logger.flush()).resolves.toBeUndefined();
    expect(logger.getDroppedCount()).toBe(2);
  });

  it('writes nothing to disk or console when disabled', async () => {
    const logger = createDiagnosticsLogger({
      consoleEcho: true,
      flushIntervalMs: 0,
      generateSessionId: () => 'sess-off',
    });

    logger.setEnabled(false);
    expect(logger.isEnabled()).toBe(false);

    logger.event('should_not_log', { foo: 'bar' });
    logger.warn('should_not_warn');
    logger.error('should_not_error', new Error('ignored'));
    logger.timing('should_not_time').end();
    await logger.flush();

    expect(logSpy).not.toHaveBeenCalled();
    expect(vfs.files.size).toBe(0);

    // Persisted disabled state also prevents init() from writing anything.
    const stored = await AsyncStorage.getItem(DIAGNOSTICS_ENABLED_KEY);
    expect(stored).toBe('false');

    const secondLogger = createDiagnosticsLogger({
      consoleEcho: true,
      flushIntervalMs: 0,
      generateSessionId: () => 'sess-off-2',
    });
    await secondLogger.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });
    expect(secondLogger.isEnabled()).toBe(false);
    expect(vfs.files.size).toBe(0);
    secondLogger.stop();
  });

  it('detects suspected crash when previous session marker remained in foreground', async () => {
    vfs.files.set(
      `${DIAG_DIR}${SESSION_MARKER_FILENAME}`,
      JSON.stringify({
        session_id: 'prev-sess-crash',
        last_event: 'scan_inference_start',
        last_state: 'foreground',
        updated_at: '2026-12-01T10:00:00.000Z',
      }),
    );

    const logger = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'new-sess-1',
    });

    await logger.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });
    logger.stop();

    const logFiles = await logger.listLogFiles();
    const firstLogFile = logFiles[0] ?? '';
    const records = parseJsonl(vfs.files.get(firstLogFile) ?? '');
    const crashEvent = records.find((r) => r.event === 'previous_session_crash_suspected');
    expect(crashEvent).toBeDefined();
    expect(crashEvent?.level).toBe('warn');
    expect(crashEvent?.data).toMatchObject({
      prev_session_id: 'prev-sess-crash',
      prev_last_event: 'scan_inference_start',
    });

    const startEvent = records.find((r) => r.event === 'session_start');
    expect(startEvent?.data.start_type).toBe('cold');
  });

  it('logs previous_session_ended_in_background (not a crash) when marker was background', async () => {
    vfs.files.set(
      `${DIAG_DIR}${SESSION_MARKER_FILENAME}`,
      JSON.stringify({
        session_id: 'prev-sess-bg',
        last_event: 'app_background',
        last_state: 'background',
        updated_at: '2026-12-01T10:00:00.000Z',
      }),
    );

    const logger = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'new-sess-2',
    });

    await logger.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });
    logger.stop();

    const logFiles = await logger.listLogFiles();
    const firstLogFile = logFiles[0] ?? '';
    const records = parseJsonl(vfs.files.get(firstLogFile) ?? '');
    expect(records.find((r) => r.event === 'previous_session_crash_suspected')).toBeUndefined();
    const bgEvent = records.find((r) => r.event === 'previous_session_ended_in_background');
    expect(bgEvent).toBeDefined();
    expect(bgEvent?.level).toBe('info');
    expect(bgEvent?.data.prev_session_id).toBe('prev-sess-bg');
  });

  it('writes clean_end marker on endSession so next startup logs no crash', async () => {
    const first = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'clean-sess-1',
    });
    await first.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });
    await first.endSession();

    const marker = JSON.parse(vfs.files.get(`${DIAG_DIR}${SESSION_MARKER_FILENAME}`) ?? '{}');
    expect(marker.last_state).toBe('clean_end');

    const second = createDiagnosticsLogger({
      consoleEcho: false,
      flushIntervalMs: 0,
      generateSessionId: () => 'clean-sess-2',
    });
    await second.init({ collectSessionInfo: async () => ({ app_version: '0.5.0' }) });
    second.stop();

    const logFiles = await second.listLogFiles();
    const allRecords = logFiles.flatMap((uri) => parseJsonl(vfs.files.get(uri) ?? ''));
    expect(allRecords.find((r) => r.event === 'previous_session_crash_suspected')).toBeUndefined();
    expect(
      allRecords.find((r) => r.event === 'previous_session_ended_in_background'),
    ).toBeUndefined();
    expect(allRecords.find((r) => r.event === 'session_end')).toBeDefined();
  });

  it('collectSessionInfo reports app version, free disk, network and bundled model SHA-256s', async () => {
    const info = await collectSessionInfo();
    expect(info.app_version).toBe('1.0.0');
    expect(typeof info.free_disk_bytes).toBe('number');
    const models = info.models as Record<string, { version: string; sha256: string | null }>;
    expect(models.coffee?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(models.cacao?.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(models.banana?.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

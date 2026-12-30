import * as FileSystem from 'expo-file-system/legacy';

import { type SessionAppState, type SessionMarker } from './types';

export const DIAGNOSTICS_SUBDIR = 'diagnostics/';
export const SESSION_MARKER_FILENAME = '.session';
export const LOG_FILE_PREFIX = 'diag-';
export const LOG_FILE_SUFFIX = '.jsonl';
export const DEFAULT_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const DEFAULT_MAX_FILES = 5;

const VALID_STATES: readonly SessionAppState[] = ['foreground', 'background', 'clean_end'];

/** Computes UTF-8 byte length without relying on Buffer/TextEncoder globals. */
export function utf8ByteLength(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes += 1;
    } else if (code < 0x800) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}

export function getDiagnosticsDirectory(): string | null {
  const { documentDirectory } = FileSystem;
  if (!documentDirectory) {
    return null;
  }
  return `${documentDirectory}${DIAGNOSTICS_SUBDIR}`;
}

export async function ensureDiagnosticsDirectory(): Promise<string | null> {
  const dir = getDiagnosticsDirectory();
  if (!dir) {
    return null;
  }
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  return dir;
}

export function isDiagnosticLogFile(name: string): boolean {
  return name.startsWith(LOG_FILE_PREFIX) && name.endsWith(LOG_FILE_SUFFIX);
}

/** Lists existing rotated JSONL log file URIs sorted oldest-first by filename. */
export async function listDiagnosticLogFiles(): Promise<string[]> {
  const dir = getDiagnosticsDirectory();
  if (!dir) {
    return [];
  }
  try {
    const entries = await FileSystem.readDirectoryAsync(dir);
    return entries
      .filter(isDiagnosticLogFile)
      .sort()
      .map((name) => `${dir}${name}`);
  } catch {
    return [];
  }
}

export async function pruneDiagnosticLogFiles(dir: string, maxFiles: number): Promise<void> {
  if (maxFiles <= 0) {
    return;
  }
  const entries = await FileSystem.readDirectoryAsync(dir);
  const logFiles = entries.filter(isDiagnosticLogFile).sort();
  const excess = logFiles.length - maxFiles;
  if (excess <= 0) {
    return;
  }
  for (let i = 0; i < excess; i += 1) {
    const name = logFiles[i];
    if (name) {
      await FileSystem.deleteAsync(`${dir}${name}`, { idempotent: true });
    }
  }
}

export interface AppendResult {
  activeFileUri: string;
}

/**
 * Appends JSONL lines to the active log file, rotating to a new file whenever adding a line
 * would exceed `maxFileBytes`, and keeping at most `maxFiles` newest `diag-*.jsonl` files.
 */
export async function appendLinesWithRotation(params: {
  dir: string;
  activeFileUri: string | null;
  lines: readonly string[];
  maxFileBytes: number;
  maxFiles: number;
  nextFileName: () => string;
}): Promise<AppendResult> {
  const { dir, lines, maxFileBytes, maxFiles, nextFileName } = params;
  let activeUri = params.activeFileUri ?? `${dir}${nextFileName()}`;
  let existing = '';

  const info = await FileSystem.getInfoAsync(activeUri);
  if (info.exists && !info.isDirectory) {
    existing = await FileSystem.readAsStringAsync(activeUri);
  }

  let currentContent = existing;
  let currentBytes = utf8ByteLength(currentContent);
  let dirty = false;
  let rotated = false;

  for (const line of lines) {
    const entry = `${line}\n`;
    const entryBytes = utf8ByteLength(entry);

    if (currentBytes > 0 && currentBytes + entryBytes > maxFileBytes) {
      if (dirty) {
        await FileSystem.writeAsStringAsync(activeUri, currentContent);
      }
      activeUri = `${dir}${nextFileName()}`;
      currentContent = entry;
      currentBytes = entryBytes;
      dirty = true;
      rotated = true;
    } else {
      currentContent += entry;
      currentBytes += entryBytes;
      dirty = true;
    }
  }

  if (dirty) {
    await FileSystem.writeAsStringAsync(activeUri, currentContent);
  }

  if (rotated || !info.exists) {
    await pruneDiagnosticLogFiles(dir, maxFiles);
  }

  return { activeFileUri: activeUri };
}

export async function readSessionMarker(): Promise<SessionMarker | null> {
  const dir = getDiagnosticsDirectory();
  if (!dir) {
    return null;
  }
  const markerUri = `${dir}${SESSION_MARKER_FILENAME}`;
  try {
    const info = await FileSystem.getInfoAsync(markerUri);
    if (!info.exists || info.isDirectory) {
      return null;
    }
    const raw = await FileSystem.readAsStringAsync(markerUri);
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const rec = parsed as Record<string, unknown>;
    if (
      typeof rec.session_id !== 'string' ||
      !VALID_STATES.includes(rec.last_state as SessionAppState)
    ) {
      return null;
    }
    return {
      session_id: rec.session_id,
      last_event: typeof rec.last_event === 'string' ? rec.last_event : null,
      last_state: rec.last_state as SessionAppState,
      updated_at: typeof rec.updated_at === 'string' ? rec.updated_at : '',
    };
  } catch {
    return null;
  }
}

export async function writeSessionMarker(dir: string, marker: SessionMarker): Promise<void> {
  const markerUri = `${dir}${SESSION_MARKER_FILENAME}`;
  await FileSystem.writeAsStringAsync(markerUri, JSON.stringify(marker));
}

export async function clearDiagnosticLogs(): Promise<void> {
  const dir = getDiagnosticsDirectory();
  if (!dir) {
    return;
  }
  try {
    const files = await listDiagnosticLogFiles();
    for (const uri of files) {
      await FileSystem.deleteAsync(uri, { idempotent: true });
    }
    await FileSystem.deleteAsync(`${dir}${SESSION_MARKER_FILENAME}`, { idempotent: true });
  } catch {
    // Ignore cleanup errors; diagnostics must never throw.
  }
}

export async function getFreeDiskBytesSafe(): Promise<number | null> {
  try {
    const free = await FileSystem.getFreeDiskStorageAsync();
    return typeof free === 'number' && Number.isFinite(free) ? free : null;
  } catch {
    return null;
  }
}

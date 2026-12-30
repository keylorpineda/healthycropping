import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { diag } from './logger';
import { listDiagnosticLogFiles } from './storage';

export const EXPORT_FILE_PREFIX = 'healthycropping-diagnostics-';

export type DiagnosticsExportResult = 'shared' | 'empty' | 'unavailable' | 'error';

/**
 * Concatenates the rotated JSONL files (oldest first) into one file in the cache directory and
 * opens the system share sheet. Nothing is sent anywhere unless the user picks a target.
 * Never throws: the outcome is returned so the caller can show a message.
 */
export async function exportDiagnosticLogs(): Promise<DiagnosticsExportResult> {
  try {
    await diag.flush();
    const files = await listDiagnosticLogFiles();
    if (files.length === 0) {
      return 'empty';
    }
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir || !(await Sharing.isAvailableAsync())) {
      return 'unavailable';
    }
    let combined = '';
    for (const uri of files) {
      const content = await FileSystem.readAsStringAsync(uri);
      combined += content.endsWith('\n') || content === '' ? content : `${content}\n`;
    }
    const exportUri = `${cacheDir}${EXPORT_FILE_PREFIX}${Date.now()}.jsonl`;
    await FileSystem.writeAsStringAsync(exportUri, combined);
    await Sharing.shareAsync(exportUri, {
      mimeType: 'application/x-ndjson',
      dialogTitle: 'HealthyCropping diagnostics',
    });
    return 'shared';
  } catch {
    return 'error';
  }
}

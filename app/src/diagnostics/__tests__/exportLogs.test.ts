import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

import { exportDiagnosticLogs } from '../exportLogs';

const readDir = jest.mocked(FileSystem.readDirectoryAsync);
const readFile = jest.mocked(FileSystem.readAsStringAsync);
const writeFile = jest.mocked(FileSystem.writeAsStringAsync);
const share = jest.mocked(Sharing.shareAsync);
const available = jest.mocked(Sharing.isAvailableAsync);

describe('exportDiagnosticLogs', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    available.mockResolvedValue(true);
    readDir.mockResolvedValue([]);
    readFile.mockResolvedValue('');
    share.mockResolvedValue(undefined);
  });

  it('returns empty and does not share when there are no logs', async () => {
    readDir.mockResolvedValue([]);
    await expect(exportDiagnosticLogs()).resolves.toBe('empty');
    expect(share).not.toHaveBeenCalled();
  });

  it('concatenates files oldest first into the cache dir and shares it', async () => {
    readDir.mockResolvedValue(['diag-b.jsonl', 'diag-a.jsonl', '.session']);
    readFile.mockImplementation(async (uri: string) =>
      uri.endsWith('diag-a.jsonl') ? '{"a":1}\n' : '{"b":2}',
    );

    await expect(exportDiagnosticLogs()).resolves.toBe('shared');

    const exportCalls = writeFile.mock.calls.filter(([target]) =>
      String(target).startsWith('file:///mock/cache/'),
    );
    expect(exportCalls).toHaveLength(1);
    const [uri, content] = exportCalls[0] as [string, string];
    expect(content).toBe('{"a":1}\n{"b":2}\n');
    expect(share).toHaveBeenCalledWith(
      uri,
      expect.objectContaining({ mimeType: expect.any(String) }),
    );
  });

  it('returns unavailable when sharing is not supported', async () => {
    readDir.mockResolvedValue(['diag-a.jsonl']);
    available.mockResolvedValueOnce(false);
    await expect(exportDiagnosticLogs()).resolves.toBe('unavailable');
    expect(share).not.toHaveBeenCalled();
  });

  it('returns error instead of throwing when the share sheet fails', async () => {
    readDir.mockResolvedValue(['diag-a.jsonl']);
    readFile.mockResolvedValueOnce('{"a":1}\n');
    share.mockRejectedValueOnce(new Error('boom'));
    await expect(exportDiagnosticLogs()).resolves.toBe('error');
  });
});

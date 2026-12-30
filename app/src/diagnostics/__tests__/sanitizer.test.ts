import { isDeniedKey, sanitizeData, sanitizeString, serializeError } from '../sanitizer';

describe('diagnostics sanitizer', () => {
  it('strips all forbidden keys recursively and case-insensitively', () => {
    const input = {
      scan_id: 'scan-123',
      latency_ms: 42,
      lat: 9.93,
      LNG: -84.08,
      latitude: 9.93,
      longitude: -84.08,
      coords: { lat: 1, lng: 2 },
      coordinates: [9.93, -84.08],
      token: 'tok',
      idToken: 'id-tok',
      accessToken: 'acc-tok',
      refreshToken: 'ref-tok',
      Authorization: 'Bearer abc',
      email: 'farmer@example.com',
      password: 'secret',
      uid: 'firebase-uid-123',
      owner_uid: 'firebase-uid-123',
      farm_name: 'Finca Santa Elena',
      farmName: 'Finca Santa Elena',
      plot_name: 'Lote Norte',
      name: 'Juan Perez',
      displayName: 'Juan',
      photo_uri: 'file:///docs/scans/1.jpg',
      uri: 'file:///cache/a.jpg',
      path: '/storage/emulated/0/photo.jpg',
      base64: 'iVBORw0KGgo=',
      image: 'binary-bytes',
      nested: {
        ok: true,
        farm_name: 'Hidden',
        deep: [{ keep: 1, Email: 'a@b.co', local_photo_uri: 'file:///x.jpg' }],
      },
    };

    const result = sanitizeData(input);
    expect(result).toEqual({
      scan_id: 'scan-123',
      latency_ms: 42,
      nested: {
        ok: true,
        deep: [{ keep: 1 }],
      },
    });
  });

  it('does not falsely deny safe diagnostic keys like latency_ms', () => {
    expect(isDeniedKey('latency_ms')).toBe(false);
    expect(isDeniedKey('duration_ms')).toBe(false);
    expect(isDeniedKey('screen')).toBe(false);
    expect(isDeniedKey('model_sha256')).toBe(false);
    expect(isDeniedKey('gps_fix')).toBe(false);
  });

  it('redacts emails, Bearer tokens, JWTs and local URIs inside string values', () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF1234567890';
    const raw = `Auth failed for user.test+1@domain.cr with Bearer secret_token_123 and ${jwt} at file:///data/scans/img.jpg`;
    const cleaned = sanitizeString(raw);

    expect(cleaned).not.toContain('user.test+1@domain.cr');
    expect(cleaned).not.toContain('secret_token_123');
    expect(cleaned).not.toContain(jwt);
    expect(cleaned).not.toContain('file:///data/scans/img.jpg');
    expect(cleaned).toContain('[REDACTED_EMAIL]');
    expect(cleaned).toContain('Bearer [REDACTED_TOKEN]');
    expect(cleaned).toContain('[REDACTED_JWT]');
    expect(cleaned).toContain('[REDACTED_URI]');
  });

  it('truncates long strings cleanly', () => {
    const longText = 'x'.repeat(1000);
    const cleaned = sanitizeString(longText);
    expect(cleaned.length).toBeLessThan(600);
    expect(cleaned.endsWith('...[truncated]')).toBe(true);
  });

  it('handles circular references and serializes Error objects safely', () => {
    const cyclic: Record<string, unknown> = { ok: 'yes' };
    cyclic.self = cyclic;
    expect(sanitizeData(cyclic)).toEqual({ ok: 'yes', self: '[Circular]' });

    const err = new TypeError('Failed for farmer@example.com');
    const serialized = serializeError(err, { crop: 'coffee', lat: 9.9 });
    expect(serialized.error_type).toBe('TypeError');
    expect(serialized.error_message).toBe('Failed for [REDACTED_EMAIL]');
    expect(serialized.crop).toBe('coffee');
    expect(serialized.lat).toBeUndefined();
  });
});

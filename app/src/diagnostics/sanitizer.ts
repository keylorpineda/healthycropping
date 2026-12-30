import { type DiagData } from './types';

const MAX_STRING_LENGTH = 512;
const MAX_STACK_LENGTH = 2000;
const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 50;

/**
 * Compact (lowercased, `_`/`-` removed) key names that must never be written to diagnostic logs.
 * Covers GPS coordinates, auth tokens, credentials, user/farm/plot names, photo URIs/paths,
 * and raw image payloads.
 */
const DENIED_COMPACT_KEYS = new Set<string>([
  'lat',
  'lng',
  'lon',
  'latitude',
  'longitude',
  'coords',
  'coordinates',
  'token',
  'idtoken',
  'accesstoken',
  'refreshtoken',
  'authtoken',
  'bearertoken',
  'authorization',
  'email',
  'useremail',
  'password',
  'passwd',
  'secret',
  'uid',
  'userid',
  'owneruid',
  'firebaseuid',
  'accountuid',
  'farmname',
  'plotname',
  'name',
  'displayname',
  'username',
  'fullname',
  'uri',
  'path',
  'filepath',
  'fileuri',
  'photouri',
  'photopath',
  'localphotouri',
  'remotephotourl',
  'imageuri',
  'imagepath',
  'sourceuri',
  'destinationuri',
  'base64',
  'image',
  'imagedata',
  'imagebase64',
  'photo',
]);

const DENIED_COMPACT_SUFFIXES = [
  'token',
  'password',
  'secret',
  'email',
  'uid',
  'uri',
  'path',
  'base64',
] as const;

const STACK_COMPACT_KEYS = new Set<string>(['stack', 'errorstack', 'componentstack']);

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_PATTERN = /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g;
const LOCAL_URI_PATTERN = /(?:file|content):\/\/[^\s"'<>]+/gi;

export function isDeniedKey(key: string): boolean {
  const compact = key.toLowerCase().replace(/[_-]/g, '');
  if (DENIED_COMPACT_KEYS.has(compact)) {
    return true;
  }
  return DENIED_COMPACT_SUFFIXES.some((suffix) => compact.endsWith(suffix));
}

export function sanitizeString(value: string, maxLength = MAX_STRING_LENGTH): string {
  let cleaned = value
    .replace(BEARER_PATTERN, 'Bearer [REDACTED_TOKEN]')
    .replace(JWT_PATTERN, '[REDACTED_JWT]')
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(LOCAL_URI_PATTERN, '[REDACTED_URI]');

  if (cleaned.length > maxLength) {
    cleaned = `${cleaned.slice(0, maxLength)}...[truncated]`;
  }
  return cleaned;
}

function sanitizeValue(
  value: unknown,
  depth: number,
  seen: WeakSet<object>,
  maxStringLength = MAX_STRING_LENGTH,
): unknown {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (typeof value === 'string') {
    return sanitizeString(value, maxStringLength);
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (value instanceof Error) {
    return serializeErrorInternal(value, depth, seen);
  }

  if (typeof value !== 'object') {
    return sanitizeString(String(value), maxStringLength);
  }

  if (seen.has(value)) {
    return '[Circular]';
  }

  if (depth >= MAX_DEPTH) {
    return '[MaxDepth]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    const out: unknown[] = [];
    const limit = Math.min(value.length, MAX_ARRAY_ITEMS);
    for (let i = 0; i < limit; i += 1) {
      out.push(sanitizeValue(value[i], depth + 1, seen));
    }
    if (value.length > MAX_ARRAY_ITEMS) {
      out.push(`...[${value.length - MAX_ARRAY_ITEMS} more]`);
    }
    seen.delete(value);
    return out;
  }

  const record = value as Record<string, unknown>;
  const sanitized: DiagData = {};
  for (const key of Object.keys(record)) {
    if (isDeniedKey(key)) {
      continue;
    }
    const raw = record[key];
    if (raw === undefined || typeof raw === 'function' || typeof raw === 'symbol') {
      continue;
    }
    const compact = key.toLowerCase().replace(/[_-]/g, '');
    const keyMaxLen = STACK_COMPACT_KEYS.has(compact) ? MAX_STACK_LENGTH : MAX_STRING_LENGTH;
    sanitized[key] = sanitizeValue(raw, depth + 1, seen, keyMaxLen);
  }
  seen.delete(value);
  return sanitized;
}

function serializeErrorInternal(error: Error, depth: number, seen: WeakSet<object>): DiagData {
  const result: DiagData = {
    error_type: sanitizeString(error.name || 'Error'),
    error_message: sanitizeString(error.message || ''),
  };
  if (typeof error.stack === 'string' && error.stack.length > 0) {
    result.error_stack = sanitizeString(error.stack, MAX_STACK_LENGTH);
  }
  const maybeRecord = error as unknown as Record<string, unknown>;
  if (typeof maybeRecord.status === 'number' && Number.isFinite(maybeRecord.status)) {
    result.http_status = maybeRecord.status;
  }
  if (typeof maybeRecord.code === 'string' || typeof maybeRecord.code === 'number') {
    result.error_code = sanitizeString(String(maybeRecord.code));
  }
  if ('cause' in maybeRecord && maybeRecord.cause !== undefined && depth < MAX_DEPTH) {
    result.error_cause = sanitizeValue(maybeRecord.cause, depth + 1, seen);
  }
  return result;
}

export function sanitizeData(data?: DiagData | null): DiagData {
  if (!data || typeof data !== 'object') {
    return {};
  }
  const seen = new WeakSet<object>();
  const sanitized = sanitizeValue(data, 0, seen);
  if (sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized)) {
    return sanitized as DiagData;
  }
  return {};
}

export function serializeError(errOrData: unknown, extra?: DiagData): DiagData {
  const seen = new WeakSet<object>();
  let base: DiagData;

  if (errOrData instanceof Error) {
    base = serializeErrorInternal(errOrData, 0, seen);
  } else if (errOrData !== null && typeof errOrData === 'object' && !Array.isArray(errOrData)) {
    base = sanitizeData(errOrData as DiagData);
  } else if (errOrData !== undefined && errOrData !== null) {
    base = { error_message: sanitizeString(String(errOrData)) };
  } else {
    base = {};
  }

  if (!extra) {
    return base;
  }
  return { ...base, ...sanitizeData(extra) };
}

import { FEATURES } from '@/constants/features';
import { diag } from '@/diagnostics';
import { getIdToken } from './auth';

/**
 * HTTP client for the HealthyCropping FastAPI backend.
 *
 * When a user is signed in, every request carries `Authorization: Bearer <idToken>`.
 * When signed out, requests go out without the header; the app never calls the
 * API on offline-only flows (diagnosis, history, local farms), so those stay
 * unrestricted without an account.
 */

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: HttpMethod;
  body?: unknown;
  signal?: AbortSignal;
  /** Explicit Bearer token to send instead of fetching one via `getToken`. */
  token?: string;
  /** Whether a 401 response triggers one token-refresh retry (default `true`). */
  retryOn401?: boolean;
}

export type TokenProvider = (forceRefresh?: boolean) => Promise<string | null>;

export interface ApiClientOptions {
  baseUrl: string | null | undefined;
  getToken: TokenProvider;
  fetchImpl?: typeof fetch;
}

/** Error raised for non-2xx responses (`status` > 0) or transport failures (`status` 0). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** Parsed JSON response body when available (e.g. partial 503 payloads). */
  readonly body?: unknown;

  constructor(status: number, code: string, message?: string, body?: unknown) {
    super(message ?? code);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (body !== undefined) {
      this.body = body;
    }
  }
}

export interface ApiClient {
  readonly isConfigured: boolean;
  request<T>(path: string, options?: RequestOptions): Promise<T>;
}

interface ErrorEnvelope {
  error?: { code?: unknown; message?: unknown };
}

async function toApiError(response: Response): Promise<ApiError> {
  try {
    const payload: unknown = await response.json();
    const envelope =
      typeof payload === 'object' && payload !== null ? (payload as ErrorEnvelope) : null;
    const code = typeof envelope?.error?.code === 'string' ? envelope.error.code : 'http_error';
    const message =
      typeof envelope?.error?.message === 'string' ? envelope.error.message : undefined;
    return new ApiError(response.status, code, message, payload);
  } catch {
    return new ApiError(response.status, 'http_error');
  }
}

function endpointForDiagnostics(path: string): string {
  const withoutQuery = path.split(/[?#]/)[0] ?? path;
  return withoutQuery.startsWith('/') ? withoutQuery : `/${withoutQuery}`;
}

export function createApiClient({
  baseUrl,
  getToken,
  fetchImpl = fetch,
}: ApiClientOptions): ApiClient {
  const root = baseUrl ? baseUrl.replace(/\/+$/, '') : null;

  async function send(
    path: string,
    options: RequestOptions,
    token: string | null,
  ): Promise<Response> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    const init: RequestInit = { method: options.method ?? 'GET', headers };
    if (options.body !== undefined) {
      init.body = JSON.stringify(options.body);
    }
    if (options.signal) {
      init.signal = options.signal;
    }
    try {
      return await fetchImpl(`${root}${path.startsWith('/') ? path : `/${path}`}`, init);
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw error;
      }
      throw new ApiError(0, 'network');
    }
  }

  return {
    isConfigured: root !== null,

    async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
      const method = options.method ?? 'GET';
      const endpoint = endpointForDiagnostics(path);
      const startMs = Date.now();
      let retries = 0;

      if (!root) {
        diag.warn('http_request', {
          method,
          endpoint,
          http_status: 0,
          retries: 0,
          ok: false,
          error_type: 'not-configured',
          duration_ms: 0,
        });
        throw new ApiError(0, 'not-configured');
      }

      let response: Response;
      try {
        const hasExplicitToken = options.token !== undefined;
        const token = hasExplicitToken ? options.token : await getToken();
        response = await send(path, options, token ?? null);

        // An ID token can expire between the SDK refresh and the request; retry once unless disabled.
        if (response.status === 401 && token && options.retryOn401 !== false && !hasExplicitToken) {
          const refreshed = await getToken(true);
          if (refreshed && refreshed !== token) {
            retries = 1;
            response = await send(path, options, refreshed);
          }
        }
      } catch (error) {
        const errorType =
          error instanceof ApiError
            ? error.code
            : error instanceof Error
              ? error.name
              : 'transport_error';
        diag.warn('http_request', {
          method,
          endpoint,
          http_status: 0,
          retries,
          ok: false,
          error_type: errorType,
          duration_ms: Math.max(0, Date.now() - startMs),
        });
        throw error;
      }

      if (!response.ok) {
        const apiError = await toApiError(response);
        const logFn = response.status >= 500 ? diag.error.bind(diag) : diag.warn.bind(diag);
        logFn('http_request', {
          method,
          endpoint,
          http_status: response.status,
          retries,
          ok: false,
          error_type: apiError.code,
          duration_ms: Math.max(0, Date.now() - startMs),
        });
        throw apiError;
      }

      diag.event('http_request', {
        method,
        endpoint,
        http_status: response.status,
        retries,
        ok: true,
        duration_ms: Math.max(0, Date.now() - startMs),
      });

      if (response.status === 204) {
        return undefined as T;
      }
      return (await response.json()) as T;
    },
  };
}

const defaultApiClient: ApiClient = createApiClient({
  baseUrl: process.env.EXPO_PUBLIC_API_URL,
  getToken: getIdToken,
});

/** Default client; `EXPO_PUBLIC_API_URL` must be read literally so Expo inlines it. */
export const apiClient: ApiClient = {
  get isConfigured(): boolean {
    return FEATURES.accounts && defaultApiClient.isConfigured;
  },
  request<T>(path: string, options?: RequestOptions): Promise<T> {
    if (!FEATURES.accounts) {
      const method = options?.method ?? 'GET';
      const endpoint = endpointForDiagnostics(path);
      diag.warn('http_request', {
        method,
        endpoint,
        http_status: 0,
        retries: 0,
        ok: false,
        error_type: 'not-configured',
        duration_ms: 0,
      });
      return Promise.reject(new ApiError(0, 'not-configured'));
    }
    return defaultApiClient.request<T>(path, options);
  },
};

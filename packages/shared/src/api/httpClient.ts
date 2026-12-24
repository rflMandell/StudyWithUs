import axios, {
  AxiosError,
  AxiosHeaders,
  AxiosInstance,
  InternalAxiosRequestConfig,
} from 'axios';
import type { AuthResponse } from '../types/auth';
import { resolveTraceId } from '../utils/trace';
import { API_ENDPOINTS, API_HEADERS, AUTH_EXCLUDED_REFRESH_PATHS } from './endpoints';

export interface TokenStorage {
  getAccessToken: () => string | null | Promise<string | null>;
  getRefreshToken: () => string | null | Promise<string | null>;
  setTokens: (accessToken: string, refreshToken: string) => void | Promise<void>;
  clearTokens: () => void | Promise<void>;
}

export interface ApiClientConfig {
  baseURL: string;
  tokenStorage: TokenStorage;
  deviceId: string;
  timeoutMs?: number;
  headers?: Record<string, string>;
  onUnauthorized?: () => void;
  onTraceId?: (traceId: string, url?: string) => void;
  traceIdGenerator?: () => string;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

interface QueueEntry {
  resolve: (token: string) => void;
  reject: (error: unknown) => void;
}

type HeadersLike = AxiosHeaders | Record<string, unknown> | undefined;

function isAxiosHeadersInstance(headers: HeadersLike): headers is AxiosHeaders {
  return (
    typeof headers === 'object' &&
    headers !== null &&
    typeof (headers as AxiosHeaders).get === 'function' &&
    typeof (headers as AxiosHeaders).set === 'function'
  );
}

function getHeader(headers: HeadersLike, name: string): unknown {
  if (!headers) {
    return undefined;
  }
  if (isAxiosHeadersInstance(headers)) {
    return headers.get(name);
  }
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      return value;
    }
  }
  return undefined;
}

function setHeader(
  config: InternalAxiosRequestConfig,
  name: string,
  value: string
): void {
  if (!config.headers) {
    config.headers = new AxiosHeaders();
  }
  const headers = config.headers as HeadersLike;
  if (isAxiosHeadersInstance(headers)) {
    headers.set(name, value);
    return;
  }
  if (typeof headers === 'object' && headers !== null) {
    const target = name.toLowerCase();
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === target && key !== name) {
        delete headers[key];
      }
    }
    headers[name] = value;
  }
}

function isAuthExcludedUrl(url?: string): boolean {
  if (!url) {
    return false;
  }
  return AUTH_EXCLUDED_REFRESH_PATHS.some((path) => url.includes(path));
}

export function createMemoryTokenStorage(initial?: {
  accessToken?: string | null;
  refreshToken?: string | null;
}): TokenStorage {
  let accessToken: string | null = initial?.accessToken ?? null;
  let refreshToken: string | null = initial?.refreshToken ?? null;

  return {
    getAccessToken: () => accessToken,
    getRefreshToken: () => refreshToken,
    setTokens: (nextAccessToken: string, nextRefreshToken: string) => {
      accessToken = nextAccessToken;
      refreshToken = nextRefreshToken;
    },
    clearTokens: () => {
      accessToken = null;
      refreshToken = null;
    },
  };
}

export function createApiClient(config: ApiClientConfig): AxiosInstance {
  const {
    baseURL,
    tokenStorage,
    deviceId,
    timeoutMs,
    headers,
    onUnauthorized,
    onTraceId,
    traceIdGenerator,
  } = config;

  const normalizedBaseURL = baseURL.replace(/\/$/, '');

  const client = axios.create({
    baseURL: normalizedBaseURL,
    timeout: timeoutMs,
    headers: {
      [API_HEADERS.CONTENT_TYPE]: 'application/json',
      ...headers,
    },
  });

  // Scoped per client instance so concurrent tests and multiple clients stay isolated.
  let isRefreshing = false;
  let failedQueue: QueueEntry[] = [];

  const processQueue = (error: unknown, token: string | null = null): void => {
    const pending = failedQueue;
    failedQueue = [];
    for (const entry of pending) {
      if (token) {
        entry.resolve(token);
      } else {
        entry.reject(error);
      }
    }
  };

  client.interceptors.request.use(
    async (requestConfig: InternalAxiosRequestConfig) => {
      const existingTraceId = getHeader(requestConfig.headers, API_HEADERS.TRACE_ID);
      const traceId = resolveTraceId(existingTraceId, traceIdGenerator);
      setHeader(requestConfig, API_HEADERS.TRACE_ID, traceId);
      onTraceId?.(traceId, requestConfig.url);

      const accessToken = await tokenStorage.getAccessToken();
      if (accessToken) {
        setHeader(requestConfig, API_HEADERS.AUTHORIZATION, `Bearer ${accessToken}`);
      }

      return requestConfig;
    },
    (error: unknown) => Promise.reject(error)
  );

  client.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const originalRequest = error.config as RetryableRequestConfig | undefined;

      if (
        !originalRequest ||
        error.response?.status !== 401 ||
        originalRequest._retry ||
        isAuthExcludedUrl(originalRequest.url)
      ) {
        return Promise.reject(error);
      }

      const refreshToken = await tokenStorage.getRefreshToken();
      if (!refreshToken) {
        await tokenStorage.clearTokens();
        onUnauthorized?.();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        originalRequest._retry = true;
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          setHeader(originalRequest, API_HEADERS.AUTHORIZATION, `Bearer ${newToken}`);
          return client(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const existingTraceId = getHeader(originalRequest.headers, API_HEADERS.TRACE_ID);
        const traceId = resolveTraceId(existingTraceId, traceIdGenerator);

        const refreshResponse = await axios.post<AuthResponse>(
          `${normalizedBaseURL}${API_ENDPOINTS.AUTH.REFRESH}`,
          {
            refreshToken,
            deviceId,
          },
          {
            headers: {
              [API_HEADERS.CONTENT_TYPE]: 'application/json',
              [API_HEADERS.TRACE_ID]: traceId,
            },
          }
        );

        const { accessToken: newAccessToken, refreshToken: newRefreshToken } =
          refreshResponse.data;
        await tokenStorage.setTokens(newAccessToken, newRefreshToken);

        setHeader(originalRequest, API_HEADERS.AUTHORIZATION, `Bearer ${newAccessToken}`);
        processQueue(null, newAccessToken);
        return client(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        await tokenStorage.clearTokens();
        onUnauthorized?.();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }
  );

  return client;
}

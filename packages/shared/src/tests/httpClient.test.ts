import axios, { AxiosError, AxiosHeaders, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_HEADERS } from '../api/endpoints';
import {
  createApiClient,
  createMemoryTokenStorage,
  TokenStorage,
} from '../api/httpClient';

function readHeader(headers: InternalAxiosRequestConfig['headers'], name: string): string | undefined {
  if (!headers) {
    return undefined;
  }
  if (typeof (headers as AxiosHeaders).get === 'function') {
    const val = (headers as AxiosHeaders).get(name);
    return val == null ? undefined : String(val);
  }
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target && v != null) {
      return String(v);
    }
  }
  return undefined;
}

function makeResponse<T>(config: InternalAxiosRequestConfig, status: number, data: T): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: String(status),
    headers: {},
    config,
  };
}

function makeAxiosError(config: InternalAxiosRequestConfig, status: number, data: unknown = {}): AxiosError {
  const response = makeResponse(config, status, data);
  return new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, response);
}

describe('createApiClient', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates X-Trace-Id and invokes onTraceId when missing', async () => {
    const onTraceId = vi.fn();
    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1/',
      deviceId: 'test-device',
      tokenStorage: createMemoryTokenStorage(),
      traceIdGenerator: () => 'trace-generated-1',
      onTraceId,
    });

    let capturedConfig: InternalAxiosRequestConfig | undefined;
    client.defaults.adapter = async (cfg) => {
      capturedConfig = cfg;
      return makeResponse(cfg, 200, { ok: true });
    };

    await client.get('/feed');

    expect(readHeader(capturedConfig?.headers, API_HEADERS.TRACE_ID)).toBe('trace-generated-1');
    expect(onTraceId).toHaveBeenCalledWith('trace-generated-1', '/feed');
  });

  it('propagates existing X-Trace-Id case-insensitively', async () => {
    const traceIdGenerator = vi.fn(() => 'should-not-be-used');
    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: createMemoryTokenStorage(),
      traceIdGenerator,
    });

    let capturedConfig: InternalAxiosRequestConfig | undefined;
    client.defaults.adapter = async (cfg) => {
      capturedConfig = cfg;
      return makeResponse(cfg, 200, { ok: true });
    };

    await client.get('/feed', {
      headers: { 'x-trace-id': 'incoming-trace-42' },
    });

    expect(readHeader(capturedConfig?.headers, API_HEADERS.TRACE_ID)).toBe('incoming-trace-42');
    expect(traceIdGenerator).not.toHaveBeenCalled();
  });

  it('injects Authorization Bearer token from sync and async TokenStorage', async () => {
    const syncStorage = createMemoryTokenStorage({ accessToken: 'sync-token', refreshToken: 'r1' });
    const syncClient = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'sync-device',
      tokenStorage: syncStorage,
    });

    let syncAuth: string | undefined;
    syncClient.defaults.adapter = async (cfg) => {
      syncAuth = readHeader(cfg.headers, API_HEADERS.AUTHORIZATION);
      return makeResponse(cfg, 200, { ok: true });
    };
    await syncClient.get('/users/me');
    expect(syncAuth).toBe('Bearer sync-token');

    const asyncStorage: TokenStorage = {
      getAccessToken: async () => 'async-token',
      getRefreshToken: async () => 'async-refresh',
      setTokens: async () => {},
      clearTokens: async () => {},
    };
    const asyncClient = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'async-device',
      tokenStorage: asyncStorage,
    });

    let asyncAuth: string | undefined;
    asyncClient.defaults.adapter = async (cfg) => {
      asyncAuth = readHeader(cfg.headers, API_HEADERS.AUTHORIZATION);
      return makeResponse(cfg, 200, { ok: true });
    };
    await asyncClient.get('/users/me');
    expect(asyncAuth).toBe('Bearer async-token');
  });

  it('refreshes tokens on 401, forwards X-Trace-Id to /auth/refresh, and retries original request', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'expired-access',
      refreshToken: 'old-refresh',
    });

    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
        userId: 'u1',
        username: 'student',
        email: 's@example.com',
        name: 'Student',
      },
    });

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1/',
      deviceId: 'mobile-ios-1',
      tokenStorage: storage,
    });

    let attempt = 0;
    const seenAuths: Array<string | undefined> = [];
    client.defaults.adapter = async (cfg) => {
      attempt += 1;
      seenAuths.push(readHeader(cfg.headers, API_HEADERS.AUTHORIZATION));
      if (attempt === 1) {
        throw makeAxiosError(cfg, 401, { message: 'expired' });
      }
      return makeResponse(cfg, 200, { id: 'u1' });
    };

    const res = await client.get('/users/me', {
      headers: { [API_HEADERS.TRACE_ID]: 'trace-refresh-99' },
    });

    expect(res.data).toEqual({ id: 'u1' });
    expect(seenAuths).toEqual(['Bearer expired-access', 'Bearer new-access']);
    expect(await storage.getAccessToken()).toBe('new-access');
    expect(await storage.getRefreshToken()).toBe('new-refresh');

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(postSpy).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/auth/refresh',
      { refreshToken: 'old-refresh', deviceId: 'mobile-ios-1' },
      expect.objectContaining({
        headers: expect.objectContaining({
          [API_HEADERS.TRACE_ID]: 'trace-refresh-99',
        }),
      })
    );
  });

  it('queues concurrent 401 requests so /auth/refresh is called only ONCE', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'expired-access',
      refreshToken: 'valid-refresh',
    });

    let resolveRefresh!: (value: unknown) => void;
    const refreshPromise = new Promise((resolve) => {
      resolveRefresh = resolve;
    });

    const postSpy = vi.spyOn(axios, 'post').mockImplementationOnce(() => refreshPromise as never);

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'mobile-android-1',
      tokenStorage: storage,
    });

    client.defaults.adapter = async (cfg) => {
      const auth = readHeader(cfg.headers, API_HEADERS.AUTHORIZATION);
      if (auth === 'Bearer expired-access') {
        throw makeAxiosError(cfg, 401);
      }
      return makeResponse(cfg, 200, { url: cfg.url, auth });
    };

    const pending = Promise.all([
      client.get('/feed'),
      client.get('/notifications/unread-count'),
      client.get('/users/me'),
    ]);

    // Yield microtasks so all 3 requests enter the 401 interceptor
    await new Promise((resolve) => setTimeout(resolve, 10));

    resolveRefresh({
      data: {
        accessToken: 'fresh-access',
        refreshToken: 'fresh-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
        userId: 'u1',
        username: 'student',
        email: 's@example.com',
        name: 'Student',
      },
    });

    const results = await pending;

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r.data)).toEqual([
      { url: '/feed', auth: 'Bearer fresh-access' },
      { url: '/notifications/unread-count', auth: 'Bearer fresh-access' },
      { url: '/users/me', auth: 'Bearer fresh-access' },
    ]);
  });

  it('bypasses refresh for excluded auth endpoints', async () => {
    const excludedPaths = [
      '/auth/login',
      '/auth/register',
      '/auth/refresh',
      '/auth/logout',
      '/auth/oauth/google',
      '/auth/oauth/apple',
    ];

    const postSpy = vi.spyOn(axios, 'post');
    const onUnauthorized = vi.fn();

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: createMemoryTokenStorage({
        accessToken: 'tok',
        refreshToken: 'ref',
      }),
      onUnauthorized,
    });

    client.defaults.adapter = async (cfg) => {
      throw makeAxiosError(cfg, 401);
    };

    for (const path of excludedPaths) {
      await expect(client.get(path)).rejects.toMatchObject({
        response: { status: 401 },
      });
    }

    expect(postSpy).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('clears tokens and calls onUnauthorized when refresh token is missing', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'stale-access',
      refreshToken: null,
    });
    const onUnauthorized = vi.fn();
    const postSpy = vi.spyOn(axios, 'post');

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: storage,
      onUnauthorized,
    });

    client.defaults.adapter = async (cfg) => {
      throw makeAxiosError(cfg, 401);
    };

    await expect(client.get('/feed')).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(await storage.getAccessToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(postSpy).not.toHaveBeenCalled();
  });

  it('clears tokens, rejects queued requests, and calls onUnauthorized when refresh fails', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'expired-access',
      refreshToken: 'revoked-refresh',
    });
    const onUnauthorized = vi.fn();
    const refreshError = new Error('Refresh revoked');

    let rejectRefresh!: (err: unknown) => void;
    const refreshPromise = new Promise((_, reject) => {
      rejectRefresh = reject;
    });

    const postSpy = vi.spyOn(axios, 'post').mockImplementationOnce(() => refreshPromise as never);

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: storage,
      onUnauthorized,
    });

    client.defaults.adapter = async (cfg) => {
      throw makeAxiosError(cfg, 401);
    };

    const req1 = client.get('/feed');
    const req2 = client.get('/users/me');

    await new Promise((resolve) => setTimeout(resolve, 10));
    rejectRefresh(refreshError);

    await expect(req1).rejects.toBe(refreshError);
    await expect(req2).rejects.toBe(refreshError);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(await storage.getAccessToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('guards against infinite 401 refresh loops when retried request also returns 401', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'expired-access',
      refreshToken: 'valid-refresh',
    });
    const onUnauthorized = vi.fn();

    const postSpy = vi.spyOn(axios, 'post').mockResolvedValueOnce({
      data: {
        accessToken: 'new-access',
        refreshToken: 'new-refresh',
        tokenType: 'Bearer',
        expiresIn: 900,
        userId: 'u1',
        username: 'student',
        email: 's@example.com',
        name: 'Student',
      },
    });

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: storage,
      onUnauthorized,
    });

    let attempts = 0;
    client.defaults.adapter = async (cfg) => {
      attempts += 1;
      throw makeAxiosError(cfg, 401);
    };

    await expect(client.get('/users/me')).rejects.toMatchObject({
      response: { status: 401 },
    });

    expect(attempts).toBe(2);
    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('passes through 403, 500, and network errors without refresh or onUnauthorized', async () => {
    const storage = createMemoryTokenStorage({
      accessToken: 'valid-access',
      refreshToken: 'valid-refresh',
    });
    const onUnauthorized = vi.fn();
    const postSpy = vi.spyOn(axios, 'post');

    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: storage,
      onUnauthorized,
    });

    client.defaults.adapter = async (cfg) => {
      if (cfg.url === '/forbidden') {
        throw makeAxiosError(cfg, 403);
      }
      if (cfg.url === '/server-error') {
        throw makeAxiosError(cfg, 500);
      }
      throw new AxiosError('Network Error', 'ERR_NETWORK', cfg);
    };

    await expect(client.get('/forbidden')).rejects.toMatchObject({ response: { status: 403 } });
    await expect(client.get('/server-error')).rejects.toMatchObject({ response: { status: 500 } });
    const networkErr = await client.get('/offline').catch((err: unknown) => err as AxiosError);
    expect(networkErr).toBeInstanceOf(AxiosError);
    expect((networkErr as AxiosError).code).toBe('ERR_NETWORK');
    expect((networkErr as AxiosError).response).toBeUndefined();

    expect(postSpy).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(await storage.getAccessToken()).toBe('valid-access');
  });

  it('replaces invalid incoming X-Trace-Id with a generated trace id', async () => {
    const traceIdGenerator = vi.fn(() => 'generated-fallback-trace');
    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: createMemoryTokenStorage(),
      traceIdGenerator,
    });

    const seenTraceIds: Array<string | undefined> = [];
    client.defaults.adapter = async (cfg) => {
      seenTraceIds.push(readHeader(cfg.headers, API_HEADERS.TRACE_ID));
      return makeResponse(cfg, 200, { ok: true });
    };

    await client.get('/feed', { headers: { 'X-Trace-Id': 'bad trace with spaces!' } });
    await client.get('/feed', { headers: { 'x-trace-id': 'x'.repeat(129) } });
    await client.get('/feed', { headers: { 'X-Trace-Id': '   ' } });

    expect(seenTraceIds).toEqual([
      'generated-fallback-trace',
      'generated-fallback-trace',
      'generated-fallback-trace',
    ]);
    expect(traceIdGenerator).toHaveBeenCalledTimes(3);
  });

  it('replaces lowercase authorization header case-insensitively without duplicate keys', async () => {
    const client = createApiClient({
      baseURL: 'https://api.example.com/api/v1',
      deviceId: 'test-device',
      tokenStorage: createMemoryTokenStorage({ accessToken: 'new-bearer', refreshToken: 'r1' }),
    });

    let capturedHeaders: InternalAxiosRequestConfig['headers'];
    client.defaults.adapter = async (cfg) => {
      capturedHeaders = cfg.headers;
      return makeResponse(cfg, 200, { ok: true });
    };

    await client.get('/users/me', {
      headers: { authorization: 'Bearer stale-token' },
    });

    expect(readHeader(capturedHeaders, API_HEADERS.AUTHORIZATION)).toBe('Bearer new-bearer');
    if (capturedHeaders && typeof (capturedHeaders as AxiosHeaders).toJSON === 'function') {
      const json = (capturedHeaders as AxiosHeaders).toJSON();
      const authKeys = Object.keys(json).filter((k) => k.toLowerCase() === 'authorization');
      expect(authKeys).toHaveLength(1);
    } else if (capturedHeaders) {
      const authKeys = Object.keys(capturedHeaders).filter(
        (k) => k.toLowerCase() === 'authorization'
      );
      expect(authKeys).toEqual(['Authorization']);
    }
  });
});

describe('createMemoryTokenStorage', () => {
  it('initializes empty by default and supports setTokens and clearTokens', async () => {
    const storage = createMemoryTokenStorage();
    expect(await storage.getAccessToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();

    await storage.setTokens('access-1', 'refresh-1');
    expect(await storage.getAccessToken()).toBe('access-1');
    expect(await storage.getRefreshToken()).toBe('refresh-1');

    await storage.clearTokens();
    expect(await storage.getAccessToken()).toBeNull();
    expect(await storage.getRefreshToken()).toBeNull();
  });
});

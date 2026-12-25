import type { AppStateStatus } from 'react-native';
import type { RealtimeNotification } from '@studywithus/shared/types';

import {
  parseSseChunk,
  RealtimeClient,
  type SseTransport,
  type SseTransportHandlers,
} from '@/services/realtimeService';

interface MockTransportHandle {
  transport: SseTransport;
  open: jest.Mock;
  close: jest.Mock;
  handlers: SseTransportHandlers | null;
  url: string | null;
  headers: Record<string, string> | null;
}

function createMockTransportHandle(): MockTransportHandle {
  const handle: MockTransportHandle = {
    handlers: null,
    url: null,
    headers: null,
    open: jest.fn((url, headers, handlers) => {
      handle.url = url;
      handle.headers = headers;
      handle.handlers = handlers;
    }),
    close: jest.fn(),
    transport: {
      open: (url, headers, handlers) => handle.open(url, headers, handlers),
      close: () => handle.close(),
    },
  };
  return handle;
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe('parseSseChunk', () => {
  it('parses named events (NEW_CHECKIN, POINTS_AWARDED), id, multi-line data, ignores :ping comments, and handles CRLF', () => {
    const chunk = [
      ':ping',
      '',
      'id: evt-1',
      'event: NEW_CHECKIN',
      'data: {"id":"n-1",',
      'data: "type":"NEW_CHECKIN"}',
      '',
      ': keep-alive comment',
      'id: evt-2',
      'event: POINTS_AWARDED',
      'data: {"id":"n-2","title":"+50 pts"}',
      '',
      '',
    ].join('\r\n');

    const { events, rest } = parseSseChunk(chunk);

    expect(rest).toBe('');
    expect(events).toEqual([
      {
        event: 'NEW_CHECKIN',
        id: 'evt-1',
        data: '{"id":"n-1",\n"type":"NEW_CHECKIN"}',
      },
      {
        event: 'POINTS_AWARDED',
        id: 'evt-2',
        data: '{"id":"n-2","title":"+50 pts"}',
      },
    ]);
  });

  it('buffers incomplete trailing frames across chunks', () => {
    const first = parseSseChunk('event: NEW_CHECKIN\ndata: {"id":"n-1"}');
    expect(first.events).toEqual([]);
    expect(first.rest).toBe('event: NEW_CHECKIN\ndata: {"id":"n-1"}');

    const second = parseSseChunk(`${first.rest}\n\nevent: STREAK_UPDATED\ndata: {"id":"`);
    expect(second.events).toEqual([
      { event: 'NEW_CHECKIN', data: '{"id":"n-1"}' },
    ]);
    expect(second.rest).toBe('event: STREAK_UPDATED\ndata: {"id":"');

    const third = parseSseChunk(`${second.rest}n-2"}\n\n`);
    expect(third.events).toEqual([
      { event: 'STREAK_UPDATED', data: '{"id":"n-2"}' },
    ]);
    expect(third.rest).toBe('');
  });
});

describe('RealtimeClient', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  function createClientHarness(options: {
    baseReconnectDelayMs?: number;
    maxReconnectDelayMs?: number;
  } = {}) {
    const transports: MockTransportHandle[] = [];
    let appStateListener: ((state: AppStateStatus) => void) | null = null;
    const unsubscribeAppState = jest.fn(() => {
      appStateListener = null;
    });

    const client = new RealtimeClient({
      apiBaseUrl: 'https://api.studywithus.app/api/v1/',
      getAccessToken: async () => 'jwt-token-123',
      transportFactory: () => {
        const handle = createMockTransportHandle();
        transports.push(handle);
        return handle.transport;
      },
      appStateSubscribe: (listener) => {
        appStateListener = listener;
        return unsubscribeAppState;
      },
      baseReconnectDelayMs: options.baseReconnectDelayMs ?? 1_000,
      maxReconnectDelayMs: options.maxReconnectDelayMs ?? 30_000,
    });

    return {
      client,
      transports,
      emitAppState: (state: AppStateStatus) => appStateListener?.(state),
      unsubscribeAppState,
    };
  }

  it('marks connected on INIT handshake without emitting a notification, then emits parsed notifications', async () => {
    const { client, transports } = createClientHarness();
    const received: RealtimeNotification[] = [];

    const unsub = client.subscribe((n) => received.push(n));
    expect(client.getState()).toBe('connecting');

    await flushMicrotasks();
    expect(transports).toHaveLength(1);
    expect(transports[0].url).toBe(
      'https://api.studywithus.app/api/v1/realtime/stream?token=jwt-token-123',
    );
    expect(transports[0].headers?.Authorization).toBe('Bearer jwt-token-123');

    // INIT handshake marks connected without notifying listeners.
    transports[0].handlers?.onEvent({ event: 'INIT', data: '{"ok":true}' });
    expect(client.getState()).toBe('connected');
    expect(received).toHaveLength(0);

    // Real notification payload is parsed and emitted.
    transports[0].handlers?.onEvent({
      event: 'NEW_CHECKIN',
      id: 'sse-42',
      data: JSON.stringify({
        id: 'notif-42',
        type: 'NEW_CHECKIN',
        communityId: 'comm-1',
        title: 'Novo check-in',
        message: 'Ana acabou de estudar!',
        data: { checkinId: 'c-42' },
        timestamp: '2026-12-25T20:00:00.000Z',
      }),
    });

    expect(received).toEqual([
      {
        id: 'notif-42',
        type: 'NEW_CHECKIN',
        recipientUserId: undefined,
        communityId: 'comm-1',
        title: 'Novo check-in',
        message: 'Ana acabou de estudar!',
        data: { checkinId: 'c-42' },
        timestamp: '2026-12-25T20:00:00.000Z',
      },
    ]);

    unsub();
    client.dispose();
  });

  it('disconnects on background/inactive AppState and reconnects when returning to active', async () => {
    const { client, transports, emitAppState } = createClientHarness();

    client.subscribe(jest.fn());
    await flushMicrotasks();
    transports[0].handlers?.onOpen();
    expect(client.getState()).toBe('connected');

    emitAppState('background');
    expect(transports[0].close).toHaveBeenCalledTimes(1);
    expect(client.getState()).toBe('disconnected');

    emitAppState('active');
    await flushMicrotasks();
    expect(transports).toHaveLength(2);
    expect(client.getState()).toBe('connecting');

    transports[1].handlers?.onOpen();
    expect(client.getState()).toBe('connected');

    emitAppState('inactive');
    expect(transports[1].close).toHaveBeenCalledTimes(1);
    expect(client.getState()).toBe('disconnected');

    emitAppState('active');
    await flushMicrotasks();
    expect(transports).toHaveLength(3);

    client.dispose();
  });

  it('reconnects with exponential backoff on unexpected transport errors', async () => {
    const { client, transports } = createClientHarness({
      baseReconnectDelayMs: 1_000,
      maxReconnectDelayMs: 30_000,
    });

    client.subscribe(jest.fn());
    await flushMicrotasks();
    expect(transports).toHaveLength(1);

    // Error #1 -> waits 1s
    transports[0].handlers?.onError(new Error('network drop'));
    expect(client.getState()).toBe('disconnected');

    jest.advanceTimersByTime(999);
    await flushMicrotasks();
    expect(transports).toHaveLength(1);

    jest.advanceTimersByTime(1);
    await flushMicrotasks();
    expect(transports).toHaveLength(2);

    // Error #2 -> waits 2s
    transports[1].handlers?.onError(new Error('network drop'));
    jest.advanceTimersByTime(1_999);
    await flushMicrotasks();
    expect(transports).toHaveLength(2);

    jest.advanceTimersByTime(1);
    await flushMicrotasks();
    expect(transports).toHaveLength(3);

    // Error #3 -> waits 4s
    transports[2].handlers?.onError(new Error('network drop'));
    jest.advanceTimersByTime(3_999);
    await flushMicrotasks();
    expect(transports).toHaveLength(3);

    jest.advanceTimersByTime(1);
    await flushMicrotasks();
    expect(transports).toHaveLength(4);

    client.dispose();
  });

  it('cleans up pending reconnect timers and AppState listeners on disconnect() and dispose()', async () => {
    const { client, transports, unsubscribeAppState } = createClientHarness({
      baseReconnectDelayMs: 1_000,
    });

    client.subscribe(jest.fn());
    await flushMicrotasks();
    transports[0].handlers?.onError(new Error('dropped'));
    expect(jest.getTimerCount()).toBe(1);

    client.disconnect();
    expect(jest.getTimerCount()).toBe(0);

    // Advancing timers must not spawn any new connection after disconnect().
    jest.advanceTimersByTime(60_000);
    await flushMicrotasks();
    expect(transports).toHaveLength(1);

    client.dispose();
    expect(unsubscribeAppState).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);
  });
});

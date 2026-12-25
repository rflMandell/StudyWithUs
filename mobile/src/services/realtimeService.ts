import { AppState, type AppStateStatus } from 'react-native';
import { API_ENDPOINTS, API_HEADERS } from '@studywithus/shared/api';
import type { RealtimeNotification } from '@studywithus/shared/types';

import { API_BASE_URL, getActiveTokenStorage } from './api';

export type RealtimeConnectionState = 'disconnected' | 'connecting' | 'connected';

export interface ParsedSseEvent {
  event: string;
  id?: string;
  data: string;
}

export interface ParseSseChunkResult {
  events: ParsedSseEvent[];
  rest: string;
}

export interface SseTransportHandlers {
  onOpen: () => void;
  onEvent: (event: ParsedSseEvent) => void;
  onError: (error?: unknown) => void;
  onClose: () => void;
}

export interface SseTransport {
  open: (
    url: string,
    headers: Record<string, string>,
    handlers: SseTransportHandlers
  ) => void;
  close: () => void;
}

export type AppStateSubscriber = (listener: (state: AppStateStatus) => void) => () => void;

export interface RealtimeClientOptions {
  apiBaseUrl?: string;
  getAccessToken?: () => Promise<string | null>;
  transportFactory?: () => SseTransport;
  baseReconnectDelayMs?: number;
  maxReconnectDelayMs?: number;
  appStateSubscribe?: AppStateSubscriber;
}

type NotificationListener = (notification: RealtimeNotification) => void;

/**
 * Parses an incremental SSE text buffer into complete events plus the remaining incomplete tail.
 */
export function parseSseChunk(rawBuffer: string): ParseSseChunkResult {
  const normalized = rawBuffer.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const frames = normalized.split('\n\n');
  const rest = frames.pop() ?? '';
  const events: ParsedSseEvent[] = [];

  for (const frame of frames) {
    if (!frame.trim()) {
      continue;
    }

    const lines = frame.split('\n');
    let eventName = 'message';
    let hasExplicitEvent = false;
    let id: string | undefined;
    const dataLines: string[] = [];

    for (const line of lines) {
      if (!line || line.startsWith(':')) {
        continue;
      }

      const separatorIndex = line.indexOf(':');
      const field = separatorIndex === -1 ? line : line.slice(0, separatorIndex);
      let value = separatorIndex === -1 ? '' : line.slice(separatorIndex + 1);
      if (value.startsWith(' ')) {
        value = value.slice(1);
      }

      if (field === 'event') {
        eventName = value;
        hasExplicitEvent = true;
      } else if (field === 'id') {
        id = value;
      } else if (field === 'data') {
        dataLines.push(value);
      }
    }

    if (!hasExplicitEvent && dataLines.length === 0) {
      continue;
    }

    const parsed: ParsedSseEvent = {
      event: eventName,
      data: dataLines.join('\n'),
    };
    if (id !== undefined) {
      parsed.id = id;
    }
    events.push(parsed);
  }

  return { events, rest };
}

export function createXhrSseTransport(): SseTransport {
  let xhr: XMLHttpRequest | null = null;
  let closed = false;
  let opened = false;
  let lastIndex = 0;
  let buffer = '';

  const processResponseText = (responseText: string, handlers: SseTransportHandlers) => {
    if (closed || responseText.length <= lastIndex) {
      return;
    }
    const delta = responseText.slice(lastIndex);
    lastIndex = responseText.length;
    buffer += delta;

    const { events, rest } = parseSseChunk(buffer);
    buffer = rest;
    for (const event of events) {
      handlers.onEvent(event);
      if (closed) {
        break;
      }
    }
  };

  return {
    open(url, headers, handlers) {
      closed = false;
      opened = false;
      lastIndex = 0;
      buffer = '';

      const request = new XMLHttpRequest();
      xhr = request;
      request.open('GET', url, true);
      request.setRequestHeader('Accept', 'text/event-stream');
      request.setRequestHeader('Cache-Control', 'no-cache');

      for (const [key, value] of Object.entries(headers)) {
        request.setRequestHeader(key, value);
      }

      request.onreadystatechange = () => {
        if (closed) {
          return;
        }
        if (request.readyState === XMLHttpRequest.HEADERS_RECEIVED) {
          if (request.status >= 200 && request.status < 300) {
            if (!opened) {
              opened = true;
              handlers.onOpen();
            }
          } else {
            closed = true;
            handlers.onError(new Error(`SSE HTTP ${request.status}`));
          }
        }
      };

      request.onprogress = () => {
        if (closed) {
          return;
        }
        if (!opened && request.status >= 200 && request.status < 300) {
          opened = true;
          handlers.onOpen();
        }
        if (typeof request.responseText === 'string') {
          processResponseText(request.responseText, handlers);
        }
      };

      request.onerror = () => {
        if (closed) {
          return;
        }
        closed = true;
        handlers.onError(new Error('SSE connection error'));
      };

      request.onload = () => {
        if (closed) {
          return;
        }
        if (typeof request.responseText === 'string') {
          processResponseText(request.responseText, handlers);
        }
        closed = true;
        if (request.status >= 200 && request.status < 300) {
          handlers.onClose();
        } else {
          handlers.onError(new Error(`SSE HTTP ${request.status}`));
        }
      };

      request.onabort = () => {
        closed = true;
      };

      request.send();
    },

    close() {
      closed = true;
      if (xhr) {
        const active = xhr;
        xhr = null;
        try {
          active.abort();
        } catch {
          // Ignore abort errors on already-closed requests.
        }
      }
      buffer = '';
      lastIndex = 0;
    },
  };
}

function defaultAppStateSubscribe(listener: (state: AppStateStatus) => void): () => void {
  const subscription = AppState.addEventListener('change', listener);
  return () => {
    subscription.remove();
  };
}

export class RealtimeClient {
  private readonly apiBaseUrl: string;
  private readonly getAccessToken: () => Promise<string | null>;
  private readonly transportFactory: () => SseTransport;
  private readonly baseReconnectDelayMs: number;
  private readonly maxReconnectDelayMs: number;
  private readonly appStateSubscribe: AppStateSubscriber;

  private readonly listeners = new Set<NotificationListener>();
  private transport: SseTransport | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubscribeAppState: (() => void) | null = null;
  private state: RealtimeConnectionState = 'disconnected';
  private reconnectAttempt = 0;
  private isAppActive = true;
  private manualDisconnect = false;
  private connectSeq = 0;

  constructor(options: RealtimeClientOptions = {}) {
    this.apiBaseUrl = (options.apiBaseUrl ?? API_BASE_URL).replace(/\/$/, '');
    this.getAccessToken =
      options.getAccessToken ??
      (async () => (await getActiveTokenStorage().getAccessToken()) ?? null);
    this.transportFactory = options.transportFactory ?? createXhrSseTransport;
    this.baseReconnectDelayMs = options.baseReconnectDelayMs ?? 1_000;
    this.maxReconnectDelayMs = options.maxReconnectDelayMs ?? 30_000;
    this.appStateSubscribe = options.appStateSubscribe ?? defaultAppStateSubscribe;
  }

  public getState(): RealtimeConnectionState {
    return this.state;
  }

  public subscribe(listener: NotificationListener): () => void {
    this.listeners.add(listener);
    this.ensureAppStateListener();
    this.manualDisconnect = false;

    if (this.isAppActive && this.state === 'disconnected') {
      this.connect();
    }

    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) {
        this.disconnect();
        this.teardownAppStateListener();
      }
    };
  }

  public connect(): void {
    if (!this.isAppActive) {
      return;
    }
    if (this.state === 'connecting' || this.state === 'connected') {
      return;
    }

    this.ensureAppStateListener();
    this.clearReconnectTimer();
    this.manualDisconnect = false;
    this.state = 'connecting';
    const currentSeq = ++this.connectSeq;

    void this.openTransport(currentSeq);
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.connectSeq += 1;
    this.clearReconnectTimer();
    this.closeTransport();
    this.state = 'disconnected';
    this.reconnectAttempt = 0;
  }

  public dispose(): void {
    this.disconnect();
    this.teardownAppStateListener();
    this.listeners.clear();
  }

  private async openTransport(seq: number): Promise<void> {
    let token: string | null = null;
    try {
      token = await this.getAccessToken();
    } catch {
      token = null;
    }

    if (seq !== this.connectSeq || this.manualDisconnect || !this.isAppActive) {
      if (seq === this.connectSeq) {
        this.state = 'disconnected';
      }
      return;
    }

    if (!token) {
      this.state = 'disconnected';
      return;
    }

    const url = `${this.apiBaseUrl}${API_ENDPOINTS.REALTIME.STREAM}?token=${encodeURIComponent(token)}`;
    const headers: Record<string, string> = {
      [API_HEADERS.AUTHORIZATION]: `Bearer ${token}`,
      Accept: 'text/event-stream',
    };

    const transport = this.transportFactory();
    this.transport = transport;

    transport.open(url, headers, {
      onOpen: () => {
        if (seq !== this.connectSeq) {
          return;
        }
        this.state = 'connected';
        this.reconnectAttempt = 0;
        this.clearReconnectTimer();
      },
      onEvent: (sseEvent) => {
        if (seq !== this.connectSeq) {
          return;
        }
        this.handleSseEvent(sseEvent);
      },
      onError: () => {
        if (seq !== this.connectSeq) {
          return;
        }
        this.handleUnexpectedDisconnect();
      },
      onClose: () => {
        if (seq !== this.connectSeq) {
          return;
        }
        this.handleUnexpectedDisconnect();
      },
    });
  }

  private handleSseEvent(sseEvent: ParsedSseEvent): void {
    if (sseEvent.event === 'INIT') {
      this.state = 'connected';
      this.reconnectAttempt = 0;
      this.clearReconnectTimer();
      return;
    }

    if (!sseEvent.data.trim()) {
      return;
    }

    try {
      const parsed = JSON.parse(sseEvent.data) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        return;
      }

      const notification: RealtimeNotification = {
        id:
          typeof parsed.id === 'string'
            ? parsed.id
            : (sseEvent.id ?? `${Date.now()}-${Math.random()}`),
        type: (typeof parsed.type === 'string'
          ? parsed.type
          : sseEvent.event) as RealtimeNotification['type'],
        recipientUserId:
          typeof parsed.recipientUserId === 'string' || parsed.recipientUserId === null
            ? parsed.recipientUserId
            : undefined,
        communityId:
          typeof parsed.communityId === 'string' || parsed.communityId === null
            ? parsed.communityId
            : undefined,
        title: typeof parsed.title === 'string' ? parsed.title : '',
        message: typeof parsed.message === 'string' ? parsed.message : '',
        data:
          parsed.data && typeof parsed.data === 'object'
            ? (parsed.data as Record<string, unknown>)
            : {},
        timestamp:
          typeof parsed.timestamp === 'string'
            ? parsed.timestamp
            : new Date().toISOString(),
      };

      this.notifyListeners(notification);
    } catch {
      // Ignore malformed SSE JSON payloads.
    }
  }

  private handleUnexpectedDisconnect(): void {
    this.connectSeq += 1;
    this.closeTransport();
    this.state = 'disconnected';

    if (this.manualDisconnect || !this.isAppActive || this.listeners.size === 0) {
      return;
    }

    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) {
      return;
    }

    const delay = Math.min(
      this.baseReconnectDelayMs * 2 ** this.reconnectAttempt,
      this.maxReconnectDelayMs
    );
    this.reconnectAttempt += 1;

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect && this.isAppActive && this.listeners.size > 0) {
        this.connect();
      }
    }, delay);
  }

  private notifyListeners(notification: RealtimeNotification): void {
    this.listeners.forEach((listener) => {
      try {
        listener(notification);
      } catch {
        // Isolate subscriber errors so remaining listeners still receive events.
      }
    });
  }

  private closeTransport(): void {
    if (this.transport) {
      const active = this.transport;
      this.transport = null;
      active.close();
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private ensureAppStateListener(): void {
    if (this.unsubscribeAppState) {
      return;
    }
    this.unsubscribeAppState = this.appStateSubscribe((nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        this.isAppActive = false;
        this.connectSeq += 1;
        this.clearReconnectTimer();
        this.closeTransport();
        this.state = 'disconnected';
        return;
      }

      if (nextState === 'active') {
        const wasInactive = !this.isAppActive;
        this.isAppActive = true;
        if (wasInactive && !this.manualDisconnect && this.listeners.size > 0) {
          this.reconnectAttempt = 0;
          this.connect();
        }
      }
    });
  }

  private teardownAppStateListener(): void {
    if (this.unsubscribeAppState) {
      this.unsubscribeAppState();
      this.unsubscribeAppState = null;
    }
  }
}

export const realtimeService = new RealtimeClient();

import { Capacitor } from '@capacitor/core';
import { systemLog } from '../utils/systemLog';
import { LanServer } from './lanServerPlugin';
import type {
  ClientMessage,
  HostMessage,
  RelayFromServer,
  ServerInfo,
} from '../types/protocol';

export interface TransportCallbacks {
  onOpen?: (role: 'host' | 'guest', connectionId: string) => void;
  onClose?: () => void;
  onError?: (message: string) => void;
  onClientConnected?: (connectionId: string) => void;
  onClientDisconnected?: (connectionId: string) => void;
  onMessageFromGuest?: (connectionId: string, payload: ClientMessage) => void;
  onMessageFromHost?: (payload: HostMessage) => void;
  onHostDisconnected?: () => void;
  onHostReady?: () => void;
  onServerInfo?: (info: ServerInfo) => void;
}

export function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function getOnlineRelayUrl(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ONLINE_RELAY_URL;
  return (envUrl || '').trim().replace(/\/+$/, '');
}

export function generateOnlineRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function fetchRelayMeta(host: string, httpPort: number): Promise<{
  wsPort: number;
  httpPort: number;
  ips?: string[];
  primaryIp?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`http://${host}:${httpPort}/api/meta`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    return {
      wsPort: Number(data.wsPort) || 8081,
      httpPort: Number(data.httpPort) || httpPort,
      ips: Array.isArray(data.ips) ? data.ips : undefined,
      primaryIp: typeof data.primaryIp === 'string' ? data.primaryIp : undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

export class DeskArcadeTransport {
  private ws: WebSocket | null = null;
  private role: 'host' | 'guest' = 'guest';
  private callbacks: TransportCallbacks;
  private closedManually = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private targetWsUrl: string | null = null;
  private nativeServerActive = false;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  public updateCallbacks(callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
  }

  public async startHost(): Promise<ServerInfo> {
    this.closedManually = false;
    this.role = 'host';

    if (isAndroidNative()) {
      const status = await LanServer.startServer({ httpPort: 8080, wsPort: 8081 });
      this.nativeServerActive = true;
      const info: ServerInfo = {
        ips: status.ips.length ? status.ips : [status.primaryIp],
        primaryIp: status.primaryIp,
        httpPort: status.httpPort,
        wsPort: status.wsPort,
        mode: 'android-native',
      };
      this.callbacks.onServerInfo?.(info);
      await this.connectWebSocket(`ws://127.0.0.1:${status.wsPort}/?role=host`);
      return info;
    }

    // Desktop / Browser Dev-Relay mode
    const currentHost = window.location.hostname || 'localhost';
    const currentPort = Number(window.location.port) || 8080;

    let meta: { wsPort: number; httpPort: number; ips?: string[]; primaryIp?: string };
    let usedLoopbackFallback = false;
    try {
      // First try same origin (when loaded directly from dev-relay at :8080)
      meta = await fetchRelayMeta(currentHost, currentPort);
    } catch {
      // Fallback: when using Vite dev server on :5173, probe dev-relay on :8080
      try {
        meta = await fetchRelayMeta('127.0.0.1', 8080);
        usedLoopbackFallback = true;
      } catch {
        throw new Error(
          'Local relay not found. Start "npm run dev:lan" (after "npm run build") or host from the Android APK.'
        );
      }
    }

    const ips = meta.ips && meta.ips.length > 0 ? meta.ips : [meta.primaryIp || currentHost];
    const info: ServerInfo = {
      ips,
      primaryIp: meta.primaryIp || ips[0],
      httpPort: meta.httpPort,
      wsPort: meta.wsPort,
      mode: 'dev-relay',
    };
    this.callbacks.onServerInfo?.(info);

    const wsHost =
      usedLoopbackFallback || currentHost === 'localhost' || currentHost === '127.0.0.1'
        ? '127.0.0.1'
        : currentHost;
    await this.connectWebSocket(`ws://${wsHost}:${meta.wsPort}/?role=host`);
    return info;
  }

  public async connectGuest(host: string, httpPort: number, knownWsPort?: number): Promise<{
    host: string;
    httpPort: number;
    wsPort: number;
  }> {
    this.closedManually = false;
    this.role = 'guest';

    let wsPort = knownWsPort || 8081;
    try {
      const meta = await fetchRelayMeta(host, httpPort);
      wsPort = meta.wsPort;
    } catch {
      // If /api/meta fails (e.g., CORS or brief hiccup), fall back to known or default WS port
      wsPort = knownWsPort || 8081;
    }

    this.callbacks.onServerInfo?.({
      ips: [host],
      primaryIp: host,
      httpPort,
      wsPort,
      mode: 'guest',
    });

    await this.connectWebSocket(`ws://${host}:${wsPort}/?role=guest`);
    return { host, httpPort, wsPort };
  }

  public async startOnlineHost(roomCode: string, relayUrl?: string): Promise<ServerInfo> {
    const base = (relayUrl || getOnlineRelayUrl()).replace(/\/+$/, '');
    if (!base) {
      throw new Error('Online relay not configured (set VITE_ONLINE_RELAY_URL).');
    }
    const code = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    const shareUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}${window.location.pathname}?room=${code}`
        : `?room=${code}`;
    this.closedManually = false;
    this.role = 'host';
    this.activeOnlineMeta = { mode: 'online', roomCode: code, shareUrl };

    const info: ServerInfo = {
      ips: [code],
      primaryIp: code,
      httpPort: 443,
      wsPort: 443,
      mode: 'online',
      roomCode: code,
      shareUrl,
    };
    this.callbacks.onServerInfo?.(info);
    await this.connectWebSocket(`${base}/ws?room=${code}&role=host`);
    return info;
  }

  public async connectOnlineGuest(roomCode: string, relayUrl?: string): Promise<{ roomCode: string }> {
    const base = (relayUrl || getOnlineRelayUrl()).replace(/\/+$/, '');
    if (!base) {
      throw new Error('Online relay not configured (set VITE_ONLINE_RELAY_URL).');
    }
    const code = roomCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (code.length < 3) {
      throw new Error('Enter a valid 4-letter room code.');
    }
    this.closedManually = false;
    this.role = 'guest';
    this.activeOnlineMeta = { mode: 'online', roomCode: code };
    this.callbacks.onServerInfo?.({
      ips: [code],
      primaryIp: code,
      httpPort: 443,
      wsPort: 443,
      mode: 'online',
      roomCode: code,
    });
    await this.connectWebSocket(`${base}/ws?room=${code}&role=guest`);
    return { roomCode: code };
  }

  private activeOnlineMeta: { mode: 'online'; roomCode: string; shareUrl?: string } | null = null;

  private connectWebSocket(url: string): Promise<void> {
    this.clearReconnectTimer();
    this.targetWsUrl = url;

    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      this.ws = ws;
      const expectingHostAck = this.role === 'host';

      const finishResolve = () => {
        if (!settled) {
          settled = true;
          clearTimeout(connectTimeout);
          resolve();
        }
      };

      const finishReject = (message: string) => {
        if (!settled) {
          settled = true;
          clearTimeout(connectTimeout);
          this.closedManually = true;
          this.targetWsUrl = null;
          try {
            ws.onclose = null;
            ws.close();
          } catch {
            // ignore
          }
          reject(new Error(message));
        }
      };

      const connectTimeout = setTimeout(() => {
        finishReject(`Timed out connecting to ${url}`);
      }, 6000);

      ws.onopen = () => {
        systemLog.net('ws', `Connected (${this.role}) to ${url}`);
        if (expectingHostAck) {
          this.rawSend({ type: 'REGISTER_HOST' });
        } else {
          finishResolve();
        }
      };

      ws.onmessage = (event) => {
        let msg: RelayFromServer;
        try {
          msg = JSON.parse(String(event.data)) as RelayFromServer;
        } catch {
          return;
        }
        if (expectingHostAck && !settled) {
          if (msg.type === 'HOST_REGISTERED') {
            this.handleRelayMessage(msg);
            finishResolve();
            return;
          }
          if (msg.type === 'ERROR') {
            finishReject(msg.message);
            return;
          }
        }
        this.handleRelayMessage(msg);
      };

      ws.onerror = () => {
        systemLog.error('ws', `Socket error at ${url}`);
        if (!settled) {
          finishReject(`Could not connect to server at ${url}`);
        } else {
          this.callbacks.onError?.('Connection interrupted. Reconnecting...');
        }
      };

      ws.onclose = () => {
        clearTimeout(connectTimeout);
        systemLog.warn('ws', `Socket closed (${url})`);
        if (!settled) {
          finishReject(`Connection closed by server at ${url}`);
          return;
        }
        this.callbacks.onClose?.();
        if (!this.closedManually && this.targetWsUrl) {
          this.scheduleReconnect();
        }
      };
    });
  }

  private handleRelayMessage(msg: RelayFromServer): void {
    switch (msg.type) {
      case 'WELCOME':
        this.callbacks.onOpen?.(this.role, msg.connectionId);
        break;
      case 'HOST_REGISTERED':
        if (this.activeOnlineMeta) {
          this.callbacks.onServerInfo?.({
            ips: [this.activeOnlineMeta.roomCode],
            primaryIp: this.activeOnlineMeta.roomCode,
            httpPort: 443,
            wsPort: 443,
            mode: 'online',
            roomCode: this.activeOnlineMeta.roomCode,
            shareUrl: this.activeOnlineMeta.shareUrl,
          });
        } else {
          this.callbacks.onServerInfo?.({
            ips: msg.ips,
            primaryIp: msg.primaryIp,
            httpPort: msg.httpPort,
            wsPort: msg.wsPort,
            mode: isAndroidNative() ? 'android-native' : 'dev-relay',
          });
        }
        break;
      case 'CLIENT_CONNECTED':
        this.callbacks.onClientConnected?.(msg.connectionId);
        break;
      case 'CLIENT_DISCONNECTED':
        this.callbacks.onClientDisconnected?.(msg.connectionId);
        break;
      case 'TO_HOST':
        this.callbacks.onMessageFromGuest?.(msg.from, msg.payload);
        break;
      case 'FROM_HOST':
        this.callbacks.onMessageFromHost?.(msg.payload);
        break;
      case 'HOST_DISCONNECTED':
        this.callbacks.onHostDisconnected?.();
        break;
      case 'HOST_READY':
        this.callbacks.onHostReady?.();
        break;
      case 'ERROR':
        this.callbacks.onError?.(msg.message);
        break;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || this.closedManually || !this.targetWsUrl) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closedManually && this.targetWsUrl) {
        this.connectWebSocket(this.targetWsUrl).catch(() => {
          this.scheduleReconnect();
        });
      }
    }, 1800);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private rawSend(obj: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(obj));
    }
  }

  public sendToHost(payload: ClientMessage): void {
    this.rawSend({ type: 'TO_HOST', payload });
  }

  public sendFromHost(to: string | 'ALL', payload: HostMessage): void {
    this.rawSend({ type: 'FROM_HOST', to, payload });
  }

  public async disconnect(stopNativeServer = false): Promise<void> {
    this.closedManually = true;
    this.targetWsUrl = null;
    this.activeOnlineMeta = null;
    this.clearReconnectTimer();
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    if (stopNativeServer && this.nativeServerActive && isAndroidNative()) {
      this.nativeServerActive = false;
      try {
        await LanServer.stopServer();
      } catch {
        // ignore
      }
    }
  }
}


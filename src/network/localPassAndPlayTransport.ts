import type { ClientMessage, HostMessage, ServerInfo } from '../types/protocol';
import { systemLog } from '../utils/systemLog';
import type { TransportCallbacks } from './transport';

export interface LocalPassAndPlaySeat {
  playerId: string;
  connectionId: string;
  nickname: string;
  color: string;
  emoji: string;
  isBot: boolean;
}

/**
 * Pure in-memory host/client transport for single-device Pass & Play.
 * Zero WebSockets, zero LAN server, implements the exact same envelope
 * callbacks as DeskArcadeTransport so every game runs identically offline.
 */
export class LocalPassAndPlayTransport {
  private callbacks: TransportCallbacks;
  private active = false;
  private seats = new Map<string, LocalPassAndPlaySeat>();
  private lastMessagesByConnection = new Map<string, HostMessage>();
  private activePlayerId: string | null = null;

  constructor(callbacks: TransportCallbacks) {
    this.callbacks = callbacks;
  }

  public updateCallbacks(callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
  }

  public start(hostPlayerId: string): ServerInfo {
    this.active = true;
    this.activePlayerId = hostPlayerId;
    const info: ServerInfo = {
      ips: ['local-device'],
      primaryIp: 'local-device',
      httpPort: 0,
      wsPort: 0,
      mode: 'dev-relay',
    };
    systemLog.info('pass-and-play', `Started local in-memory transport (host=${hostPlayerId})`);
    this.callbacks.onServerInfo?.(info);
    this.callbacks.onOpen?.('host', 'local_host');
    return info;
  }

  public registerSeat(seat: Omit<LocalPassAndPlaySeat, 'connectionId'>): string {
    const existing = Array.from(this.seats.values()).find((s) => s.playerId === seat.playerId);
    if (existing) return existing.connectionId;
    const connectionId = `local_conn_${seat.playerId}`;
    this.seats.set(connectionId, { ...seat, connectionId });
    this.callbacks.onClientConnected?.(connectionId);
    return connectionId;
  }

  public unregisterSeat(playerId: string): void {
    for (const [cid, seat] of this.seats.entries()) {
      if (seat.playerId === playerId) {
        this.seats.delete(cid);
        this.lastMessagesByConnection.delete(cid);
        this.callbacks.onClientDisconnected?.(cid);
      }
    }
  }

  public setActivePlayerId(playerId: string): void {
    this.activePlayerId = playerId;
  }

  public getActivePlayerId(): string | null {
    return this.activePlayerId;
  }

  public getLastHostMessageForPlayer(playerId: string): HostMessage | undefined {
    for (const [cid, seat] of this.seats.entries()) {
      if (seat.playerId === playerId) {
        return this.lastMessagesByConnection.get(cid);
      }
    }
    return undefined;
  }

  public dispatchFromPlayer(playerId: string, payload: ClientMessage): void {
    if (!this.active) return;
    let connId = `local_conn_${playerId}`;
    if (!this.seats.has(connId)) {
      connId = this.registerSeat({
        playerId,
        nickname: playerId,
        color: '#22D3EE',
        emoji: '🎮',
        isBot: false,
      });
    }
    this.callbacks.onMessageFromGuest?.(connId, payload);
  }

  public sendFromHost(to: string | 'ALL', payload: HostMessage): void {
    if (!this.active) return;
    if (to === 'ALL') {
      for (const cid of this.seats.keys()) {
        this.lastMessagesByConnection.set(cid, payload);
      }
      this.callbacks.onMessageFromHost?.(payload);
      return;
    }
    this.lastMessagesByConnection.set(to, payload);
    const seat = this.seats.get(to);
    if (seat && seat.playerId === this.activePlayerId) {
      this.callbacks.onMessageFromHost?.(payload);
    }
  }

  public disconnect(): void {
    if (!this.active) return;
    this.active = false;
    this.seats.clear();
    this.lastMessagesByConnection.clear();
    this.activePlayerId = null;
    systemLog.info('pass-and-play', 'Stopped local in-memory transport');
    this.callbacks.onClose?.();
  }
}


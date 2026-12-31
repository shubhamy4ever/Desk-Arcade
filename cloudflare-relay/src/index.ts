/**
 * Desk Arcade — Dumb WebSocket Relay on Cloudflare Workers + Durable Objects (Free Tier!)
 *
 * Strictly zero game logic here. Each 4-letter room code maps to one hibernatable
 * GameRoom Durable Object that routes:
 *   Guest -> Host: { type: "TO_HOST", from: connectionId, payload }
 *   Host -> Guest(s): { type: "FROM_HOST", to: connectionId | "ALL", payload }
 *
 * Works identically for iPhone Safari, Android Chrome, Android APK, and desktop browsers.
 */

export interface Env {
  GAME_ROOM: DurableObjectNamespace<GameRoom>;
}

interface SocketMeta {
  connectionId: string;
  role: 'host' | 'guest';
  roomCode: string;
}

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function sanitizeRoomCode(raw: string | null): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function makeConnectionId(role: 'host' | 'guest'): string {
  const rand = crypto.randomUUID().replace(/-/g, '').slice(0, 10);
  return `${role === 'host' ? 'h' : 'c'}_${rand}`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: CORS_HEADERS });
    }

    if (url.pathname === '/' || url.pathname === '/health') {
      return new Response(
        JSON.stringify({ ok: true, service: 'desk-arcade-relay', mode: 'cloudflare-do' }),
        { headers: { 'Content-Type': 'application/json', ...CORS_HEADERS } }
      );
    }

    if (url.pathname === '/ws') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected WebSocket Upgrade', { status: 426, headers: CORS_HEADERS });
      }
      const roomCode = sanitizeRoomCode(url.searchParams.get('room'));
      if (roomCode.length < 3) {
        return new Response('Missing or invalid ?room= code', { status: 400, headers: CORS_HEADERS });
      }
      const id = env.GAME_ROOM.idFromName(roomCode);
      const stub = env.GAME_ROOM.get(id);
      return stub.fetch(request);
    }

    return new Response('Not found', { status: 404, headers: CORS_HEADERS });
  },
};

export class GameRoom {
  private ctx: DurableObjectState;

  constructor(ctx: DurableObjectState) {
    this.ctx = ctx;
  }

  private getMeta(ws: WebSocket): SocketMeta | null {
    try {
      const m = ws.deserializeAttachment() as SocketMeta | null;
      return m && m.connectionId ? m : null;
    } catch {
      return null;
    }
  }

  private getHostSocket(): WebSocket | null {
    for (const ws of this.ctx.getWebSockets()) {
      const m = this.getMeta(ws);
      if (m?.role === 'host') return ws;
    }
    return null;
  }

  private sendJson(ws: WebSocket | null, obj: unknown): void {
    if (!ws) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch {
      // socket may already be closing
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const roomCode = sanitizeRoomCode(url.searchParams.get('room')) || 'ROOM';
    const role: 'host' | 'guest' = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
    const connectionId = makeConnectionId(role);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // If a new host joins this room code, replace the old host socket cleanly
    if (role === 'host') {
      const prevHost = this.getHostSocket();
      if (prevHost) {
        try {
          prevHost.close(1000, 'Host replaced');
        } catch {
          // ignore
        }
      }
    }

    this.ctx.acceptWebSocket(server);
    const meta: SocketMeta = { connectionId, role, roomCode };
    server.serializeAttachment(meta);

    // Send initial WELCOME matching Desk Arcade wire protocol
    this.sendJson(server, { type: 'WELCOME', connectionId, role });

    if (role === 'guest') {
      const hostWs = this.getHostSocket();
      if (hostWs) {
        this.sendJson(hostWs, { type: 'CLIENT_CONNECTED', connectionId });
      } else {
        this.sendJson(server, { type: 'HOST_DISCONNECTED' });
      }
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const meta = this.getMeta(ws);
    if (!meta || typeof message !== 'string') return;

    let msg: { type?: string; payload?: unknown; to?: string };
    try {
      msg = JSON.parse(message);
    } catch {
      return;
    }

    if (msg.type === 'REGISTER_HOST') {
      if (meta.role !== 'host') {
        this.sendJson(ws, { type: 'ERROR', message: 'Not connected with role=host' });
        return;
      }
      this.sendJson(ws, {
        type: 'HOST_REGISTERED',
        connectionId: meta.connectionId,
        ips: [meta.roomCode],
        primaryIp: meta.roomCode,
        httpPort: 443,
        wsPort: 443,
      });
      // Notify any guests already waiting in the room that Host is ready
      for (const other of this.ctx.getWebSockets()) {
        const om = this.getMeta(other);
        if (om?.role === 'guest') {
          this.sendJson(other, { type: 'HOST_READY' });
          this.sendJson(ws, { type: 'CLIENT_CONNECTED', connectionId: om.connectionId });
        }
      }
      return;
    }

    if (msg.type === 'TO_HOST') {
      if (meta.role !== 'guest') return;
      const hostWs = this.getHostSocket();
      if (!hostWs) {
        this.sendJson(ws, { type: 'HOST_DISCONNECTED' });
        return;
      }
      this.sendJson(hostWs, { type: 'TO_HOST', from: meta.connectionId, payload: msg.payload });
      return;
    }

    if (msg.type === 'FROM_HOST') {
      if (meta.role !== 'host') return;
      const to = msg.to || 'ALL';
      const envelope = { type: 'FROM_HOST', to, payload: msg.payload };
      if (to === 'ALL') {
        for (const other of this.ctx.getWebSockets()) {
          const om = this.getMeta(other);
          if (om?.role === 'guest') this.sendJson(other, envelope);
        }
      } else {
        for (const other of this.ctx.getWebSockets()) {
          const om = this.getMeta(other);
          if (om?.connectionId === to) {
            this.sendJson(other, envelope);
            break;
          }
        }
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const meta = this.getMeta(ws);
    if (!meta) return;

    if (meta.role === 'host') {
      for (const other of this.ctx.getWebSockets()) {
        const om = this.getMeta(other);
        if (om?.role === 'guest') {
          this.sendJson(other, { type: 'HOST_DISCONNECTED' });
        }
      }
    } else {
      const hostWs = this.getHostSocket();
      if (hostWs) {
        this.sendJson(hostWs, { type: 'CLIENT_DISCONNECTED', connectionId: meta.connectionId });
      }
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.webSocketClose(ws);
  }
}


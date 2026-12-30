import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { WebSocketServer, WebSocket } from 'ws';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');
const DEFAULT_HTTP_PORT = Number(process.env.HTTP_PORT || 8080);
const DEFAULT_WS_PORT = Number(process.env.WS_PORT || 8081);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

function isLoopback(remoteAddress) {
  if (!remoteAddress) return false;
  const normalized = remoteAddress.replace(/^::ffff:/, '');
  return (
    remoteAddress === '127.0.0.1' ||
    remoteAddress === '::1' ||
    remoteAddress === '::ffff:127.0.0.1' ||
    normalized === '127.0.0.1'
  );
}

function isLocalMachineAddress(remoteAddress) {
  if (isLoopback(remoteAddress)) return true;
  if (!remoteAddress) return false;
  const normalized = remoteAddress.replace(/^::ffff:/, '');
  const localIps = getLocalLanIps();
  return localIps.includes(normalized);
}

function getLocalLanIps() {
  const interfaces = os.networkInterfaces();
  const candidates = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    const lower = name.toLowerCase();
    // Skip obvious cellular / VPN / virtual loopback interfaces
    if (
      lower.startsWith('lo') ||
      lower.startsWith('rmnet') ||
      lower.startsWith('ccmni') ||
      lower.startsWith('tun') ||
      lower.startsWith('ppp') ||
      lower.startsWith('docker') ||
      lower.startsWith('br-') ||
      lower.startsWith('veth')
    ) {
      continue;
    }
    let priority = 10;
    if (
      lower.startsWith('wlan') ||
      lower.startsWith('wifi') ||
      lower.startsWith('wlp') ||
      lower.startsWith('ap') ||
      lower.startsWith('swlan')
    ) {
      priority = 0;
    } else if (lower.startsWith('eth') || lower.startsWith('en')) {
      priority = 1;
    }

    for (const addr of addrs) {
      if (addr.family === 'IPv4' && !addr.internal) {
        candidates.push({ ip: addr.address, name, priority });
      }
    }
  }

  candidates.sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  const unique = [];
  for (const c of candidates) {
    if (!unique.includes(c.ip)) unique.push(c.ip);
  }
  return unique.length > 0 ? unique : ['127.0.0.1'];
}

function tryListenHttp(server, startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    const attempt = () => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && port < startPort + maxTries) {
          port += 1;
          attempt();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve(port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '0.0.0.0');
    };
    attempt();
  });
}

function tryListenWs(startPort, maxTries = 20) {
  return new Promise((resolve, reject) => {
    let port = startPort;
    const attempt = () => {
      const wss = new WebSocketServer({ host: '0.0.0.0', port });
      const onError = (err) => {
        wss.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && port < startPort + maxTries) {
          try {
            wss.close();
          } catch {
            // ignore
          }
          port += 1;
          attempt();
        } else {
          reject(err);
        }
      };
      const onListening = () => {
        wss.removeListener('error', onError);
        resolve({ wss, port });
      };
      wss.once('error', onError);
      wss.once('listening', onListening);
    };
    attempt();
  });
}

function safeSend(ws, data) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(data));
  }
}

async function main() {
  const ips = getLocalLanIps();
  const primaryIp = ips[0] || '127.0.0.1';
  let actualHttpPort = DEFAULT_HTTP_PORT;
  let actualWsPort = DEFAULT_WS_PORT;

  const { wss, port: wsPort } = await tryListenWs(DEFAULT_WS_PORT);
  actualWsPort = wsPort;

  const httpServer = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(reqUrl.pathname);

    // CORS headers for local dev cross-port testing
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (pathname === '/api/meta') {
      const freshIps = getLocalLanIps();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(
        JSON.stringify({
          wsPort: actualWsPort,
          httpPort: actualHttpPort,
          ips: freshIps,
          primaryIp: freshIps[0] || '127.0.0.1',
          mode: 'dev-relay',
        })
      );
      return;
    }

    if (!fs.existsSync(DIST_DIR)) {
      res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Desk Arcade dist/ not found. Run "npm run build" first.');
      return;
    }

    const safeRelPath = path.normalize(pathname).replace(/^(\.\.(\/|\\|$))+/, '');
    let filePath = path.join(DIST_DIR, safeRelPath === '/' ? 'index.html' : safeRelPath);

    if (!filePath.startsWith(DIST_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      // SPA fallback
      filePath = path.join(DIST_DIR, 'index.html');
    }

    try {
      const content = fs.readFileSync(filePath);
      const ext = path.extname(filePath).toLowerCase();
      const isHashedAsset = safeRelPath.startsWith('assets/') || safeRelPath.startsWith('/assets/');
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control':
          ext === '.html'
            ? 'no-store, no-cache, must-revalidate'
            : isHashedAsset
              ? 'public, max-age=31536000, immutable'
              : 'public, max-age=3600',
      });
      res.end(content);
    } catch {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
    }
  });

  actualHttpPort = await tryListenHttp(httpServer, DEFAULT_HTTP_PORT);

  /** @type {WebSocket | null} */
  let hostSocket = null;
  /** @type {string | null} */
  let hostConnectionId = null;
  /** @type {Map<string, WebSocket>} */
  const guestSockets = new Map();

  function promoteToHost(ws, connectionId) {
    if (hostSocket && hostSocket !== ws && hostSocket.readyState === WebSocket.OPEN) {
      safeSend(hostSocket, {
        type: 'ERROR',
        message: 'Another host session took over the relay.',
      });
    }
    guestSockets.delete(connectionId);
    hostSocket = ws;
    hostConnectionId = connectionId;
    const freshIps = getLocalLanIps();
    safeSend(ws, {
      type: 'HOST_REGISTERED',
      connectionId,
      ips: freshIps,
      primaryIp: freshIps[0] || '127.0.0.1',
      httpPort: actualHttpPort,
      wsPort: actualWsPort,
    });
    console.log(`  [WS] Host registered (${connectionId}) — ${guestSockets.size} guest(s) waiting`);
    // Inform host of any already-connected guests and tell guests host is ready to accept JOIN
    for (const [guestId, guestWs] of guestSockets.entries()) {
      safeSend(hostSocket, {
        type: 'CLIENT_CONNECTED',
        connectionId: guestId,
      });
      safeSend(guestWs, { type: 'HOST_READY' });
    }
  }

  wss.on('connection', (ws, req) => {
    const connectionId = `c_${randomUUID().slice(0, 8)}`;
    const reqUrl = new URL(req.url || '/', `http://localhost:${actualWsPort}`);
    const role = reqUrl.searchParams.get('role');
    const remoteIp = req.socket.remoteAddress || '';
    const canHost = isLocalMachineAddress(remoteIp);

    ws.isAlive = true;
    ws.on('pong', () => {
      ws.isAlive = true;
    });

    safeSend(ws, {
      type: 'WELCOME',
      connectionId,
      role: role === 'host' && canHost ? 'host' : 'guest',
    });

    if (role === 'host' && canHost) {
      promoteToHost(ws, connectionId);
    } else {
      guestSockets.set(connectionId, ws);
      console.log(`  [WS] Guest connected (${connectionId}) from ${remoteIp}`);
      if (hostSocket && hostSocket.readyState === WebSocket.OPEN) {
        safeSend(hostSocket, {
          type: 'CLIENT_CONNECTED',
          connectionId,
        });
      }
    }

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (!msg || typeof msg !== 'object') return;

      // Explicit host registration (allowed from loopback or this host machine's own LAN IP)
      if (msg.type === 'REGISTER_HOST') {
        if (canHost) {
          promoteToHost(ws, connectionId);
        } else {
          console.log(`  [WS] Rejected REGISTER_HOST from remote IP ${remoteIp}`);
          safeSend(ws, {
            type: 'ERROR',
            message:
              'In dev-relay mode, tap Host Room on the computer running "npm run dev:lan" (or use the Android APK to host from a phone).',
          });
        }
        return;
      }

      // Host sending targeted or broadcast payload to guests
      if (msg.type === 'FROM_HOST' && ws === hostSocket) {
        const envelope = {
          type: 'FROM_HOST',
          to: msg.to,
          payload: msg.payload,
        };
        if (msg.to === 'ALL') {
          for (const guestWs of guestSockets.values()) {
            safeSend(guestWs, envelope);
          }
        } else if (typeof msg.to === 'string') {
          const target = guestSockets.get(msg.to);
          if (target) {
            safeSend(target, envelope);
          }
        }
        return;
      }

      // Guest sending message strictly routed to Host
      if (ws !== hostSocket) {
        const payload = msg.type === 'TO_HOST' ? msg.payload : msg;
        if (hostSocket && hostSocket.readyState === WebSocket.OPEN) {
          safeSend(hostSocket, {
            type: 'TO_HOST',
            from: connectionId,
            payload,
          });
        } else {
          safeSend(ws, {
            type: 'ERROR',
            message: 'Host is not connected yet.',
          });
        }
      }
    });

    ws.on('close', () => {
      if (ws === hostSocket) {
        console.log(`  [WS] Host disconnected (${connectionId})`);
        hostSocket = null;
        hostConnectionId = null;
        // Inform guests host disconnected
        for (const guestWs of guestSockets.values()) {
          safeSend(guestWs, {
            type: 'HOST_DISCONNECTED',
          });
        }
      } else if (guestSockets.has(connectionId)) {
        guestSockets.delete(connectionId);
        console.log(`  [WS] Guest disconnected (${connectionId})`);
        if (hostSocket && hostSocket.readyState === WebSocket.OPEN) {
          safeSend(hostSocket, {
            type: 'CLIENT_DISCONNECTED',
            connectionId,
          });
        }
      }
    });

    ws.on('error', () => {
      // handled in close
    });
  });

  // Periodic keep-alive ping
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (ws.isAlive === false) {
        ws.terminate();
        continue;
      }
      ws.isAlive = false;
      ws.ping();
    }
  }, 15000);

  wss.on('close', () => clearInterval(heartbeat));

  console.log('');
  console.log('  ╔══════════════════════════════════════════════════╗');
  console.log('  ║           DESK ARCADE — DEV LAN RELAY           ║');
  console.log('  ╚══════════════════════════════════════════════════╝');
  console.log(`  HTTP Server : http://${primaryIp}:${actualHttpPort}`);
  console.log(`  Localhost   : http://localhost:${actualHttpPort}`);
  console.log(`  WS Relay    : ws://${primaryIp}:${actualWsPort}`);
  if (ips.length > 1) {
    console.log(`  All LAN IPs : ${ips.join(', ')}`);
  }
  console.log('');
  if (!fs.existsSync(DIST_DIR)) {
    console.log('  ⚠  dist/ not found yet. Run "npm run build" in another terminal.');
  } else {
    console.log('  ✓  Serving dist/ — open Host in one tab, Guests in others!');
  }
  console.log('');
  console.log('  (hostConnectionId tracking active:', hostConnectionId === null ? 'ready' : hostConnectionId, ')');
}

main().catch((err) => {
  console.error('Failed to start Desk Arcade dev relay:', err);
  process.exit(1);
});


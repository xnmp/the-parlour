import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { engines } from '@parlour/games';
import type { ClientMessage } from '@parlour/shared';
import { Hub } from './hub.js';
import { createStaticHandler } from './static.js';
import type { Client } from './types.js';

const PORT = Number(process.env.PORT ?? 8090);
const here = dirname(fileURLToPath(import.meta.url));
// WEB_DIST override lets parallel e2e runners serve isolated builds.
const webDist = process.env.WEB_DIST
  ? resolve(process.env.WEB_DIST)
  : resolve(here, '../../web/dist');

const hub = new Hub(engines);
const serveStatic = createStaticHandler(webDist);

const server = createServer((req, res) => serveStatic(req, res));
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  if ((req.url ?? '').split('?')[0] !== '/ws') {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
});

wss.on('connection', (ws: WebSocket) => {
  const client: Client = {
    send: (msg) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    },
  };
  ws.on('message', (data) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(data.toString()) as ClientMessage;
    } catch {
      client.send({ type: 'error', code: 'bad-request', message: 'Invalid JSON.' });
      return;
    }
    if (typeof (msg as { type?: unknown })?.type !== 'string') {
      client.send({ type: 'error', code: 'bad-request', message: 'Malformed message.' });
      return;
    }
    hub.onMessage(client, msg);
  });
  ws.on('close', () => hub.onClose(client));
  ws.on('error', () => {
    /* a 'close' event follows; nothing extra to do here. */
  });
});

server.listen(PORT, () => {
  console.log(`parlour server listening on :${PORT}`);
});

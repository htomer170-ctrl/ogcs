import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
import { createClient } from 'redis';

const server = http.createServer((req, res) => res.end('Ironyard multiplayer is running'));
const wss = new WebSocketServer({ server, maxPayload: 1024 });
const CHANNEL = 'ironyard';

// send to players connected to THIS server instance
function local(m) {
  const text = JSON.stringify(m);
  for (const c of wss.clients)
    if (c.readyState === 1 && c.id !== m.id && (!m.to || m.to === c.id)) c.send(text);
}

// Redis links separate Vercel instances so everyone sees everyone
let pub = null;
if (process.env.REDIS_URL) (async () => {
  const p = createClient({ url: process.env.REDIS_URL }), sub = p.duplicate();
  p.on('error', console.error); sub.on('error', console.error);
  await Promise.all([p.connect(), sub.connect()]);
  await sub.subscribe(CHANNEL, s => local(JSON.parse(s)));
  pub = p;
})().catch(console.error);

const send = m => pub ? pub.publish(CHANNEL, JSON.stringify(m)).catch(console.error) : local(m);

wss.on('connection', ws => {
  ws.id = randomUUID();
  ws.on('error', console.error);
  ws.on('message', data => {
    let m; try { m = JSON.parse(data); } catch { return; }
    if (!m || !['join', 's', 'hit', 'died', 'shot'].includes(m.t)) return;
    m.id = ws.id;
    if (m.n !== undefined) m.n = String(m.n).slice(0, 16);
    send(m);
  });
  ws.on('close', () => send({ t: 'leave', id: ws.id }));
});

export default server;

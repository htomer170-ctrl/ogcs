// Multiplayer client. Needs api/ws.js on the server.
const others = new Map();
let ws, joined = false, lastSent = '', lastTime = 0;

const nameBox = document.createElement('label');
nameBox.innerHTML = 'Name<input id="pname" maxlength="16">';
$('go').before(nameBox);
$('pname').value = localStorage.getItem('iy_name') || 'Player' + (1000 + Math.random() * 9000 | 0);
const myName = () => $('pname').value.trim() || 'Player';

const chat = document.createElement('div');
chat.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:5;pointer-events:none;font:700 18px sans-serif;color:#fff;text-shadow:0 1px 3px #000';
document.body.append(chat);
function note(text) {
  const d = document.createElement('div');
  d.textContent = text; chat.append(d);
  setTimeout(() => d.remove(), 6000);
}

const send = m => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws');
  ws.onopen = () => { if (joined) send({ t: 'join', n: myName() }); };
  ws.onmessage = e => receive(JSON.parse(e.data));
  ws.onclose = () => setTimeout(connect, 2000);
}
connect();

$('go').addEventListener('click', () => {
  if (joined) return;
  joined = true;
  localStorage.setItem('iy_name', myName());
  send({ t: 'join', n: myName() });
  note(myName() + ' joined');
});

function drop(p) {
  if (!p.b) return;
  S.remove(p.b.g);
  bots = bots.filter(b => b !== p.b);
  p.b = null;
}
function avatar(p) {
  if (!TM) return;
  const w = wave; wave = 1; soldier(); wave = w;
  const b = bots[bots.length - 1];
  b.remote = p.id; b.type = 0; b.hp = 1e9; b.g.scale.setScalar(1);
  if (b.rig) b.rig.mats.forEach(m => m.color.set(0xffffff));
  b.p.set(...p.pos);
  p.b = b;
}

function receive(m) {
  let p = others.get(m.id);
  if (m.t === 'leave') { if (p) { note(p.n + ' left'); drop(p); others.delete(m.id); } return; }
  if (!p) { p = { id: m.id, n: 'Player', pos: [0, -100, 0], yaw: 0, map: -1, wait: 0, seen: Date.now() }; others.set(m.id, p); }
  p.seen = Date.now();
  if (m.n) p.n = m.n;
  if (m.t === 'join') note(p.n + ' joined');
  if (m.t === 's') { p.pos = m.p; p.yaw = m.y; p.map = m.m; }
  if (m.t === 'shot' && joined && p.b) { tracer(V(...m.a), V(...m.b), 0xffe08a); snd(.18, 2500, Math.max(.05, .4 - P.p.distanceTo(p.b.p) * .007)); }
  if (m.t === 'hit' && joined) {
    P.hp -= m.d; hurt = 1;
    if (P.hp <= 0) { send({ t: 'died', by: m.id, n: myName() }); note(p.n + ' killed you'); respawn(); }
  }
  if (m.t === 'died') {
    if (joined && p.b) { p.b.dead = .001; p.b.push = V(0, 0, 1); p.b = null; p.wait = Date.now() + 2000; }
    const k = others.get(m.by);
    if (k) note(k.n + ' killed ' + p.n); else { note('You killed ' + p.n); P.kills++; }
  }
}

// called by the game
function mpHit(b, dmg) { send({ t: 'hit', to: b.remote, d: Math.round(dmg) }); }
function mpShot(a, b) { send({ t: 'shot', a: a.toArray(), b: b.toArray() }); }
function mpMove(b, dt) {
  const p = others.get(b.remote);
  if (!p) return;
  const x = b.p.x, z = b.p.z;
  b.p.lerp(V(...p.pos), Math.min(1, dt * 12));
  b.g.position.copy(b.p);
  b.g.rotation.y = p.yaw;
  b.walk += Math.hypot(b.p.x - x, b.p.z - z) * 3;
  b.flash -= dt;
}

setInterval(() => {
  const now = Date.now();
  for (const [id, p] of others) {
    if (now - p.seen > 5000) { note(p.n + ' left'); drop(p); others.delete(id); continue; }
    if (!joined) continue;
    if (p.map !== cfg.map_) drop(p);
    else if ((!p.b || !bots.includes(p.b)) && now > p.wait) avatar(p);
  }
  if (!joined) return;
  const r = v => Math.round(v * 100) / 100;
  const m = { t: 's', n: myName(), p: [r(P.p.x), r(P.p.y), r(P.p.z)], y: r(yaw), m: cfg.map_ };
  const key = JSON.stringify(m);
  if (key !== lastSent || now - lastTime > 1000) { send(m); lastSent = key; lastTime = now; }
}, 100);

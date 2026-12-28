// Online play. Both computers run the same fight and only send button presses.
// Each guesses the other's next press, and when a guess was wrong it rewinds a
// few frames and replays them ("rollback"), so your own moves feel immediate.

const NET_VERSION = 1, BITS = ['l', 'r', 'u', 'd', 'p', 'k', 's', 'x'];
const toBits = o => BITS.reduce((n, k, i) => n | (o[k] ? 1 << i : 0), 0);
const fromBits = n => { const o = {}; BITS.forEach((k, i) => { o[k] = n >> i & 1; }); return o; };
const LATE = new Set(['round', 'fight', 'ko', 'match']); // shown only once both sides agree they happened

class NetPlay {
  constructor(world, side, onEvent) {
    this.w = world; this.side = side; this.onEvent = onEvent;
    this.delay = 2; this.max = 18;                       // frames of input delay; most frames to guess ahead
    this.frame = 0; this.checked = 0; this.flushed = 0;
    this.local = Array(this.delay).fill(0); this.remote = Array(this.delay).fill(0);
    this.used = []; this.saves = new Map(); this.late = new Map(); this.played = []; this.hashes = new Map();
    this.peerFrame = 0; this.peerLead = 0; this.ack = this.delay; this.beat = 0; this.shift = [0, 0]; this.desync = false; this.rollbacks = 0;
  }
  guess() { return this.remote[this.remote.length - 1] & 15; } // held directions stay held; presses do not repeat
  get lead() { return this.frame - this.peerFrame; }
  get waiting() { return this.frame - this.remote.length >= this.max; }

  // May the game advance one frame now? Also eases off when this side runs ahead of the other.
  ready() {
    this.reconcile();
    if (this.waiting) return false;
    this.beat++;
    return !((this.lead - this.peerLead) / 2 > 1 && this.beat % 6 === 0);
  }
  advance(input) {
    this.local[this.frame + this.delay] = toBits(input);
    this.run(this.frame++, false);
    this.reconcile();
  }
  run(f, again) {
    this.saves.set(f, this.w.save());
    const them = f < this.remote.length ? this.remote[f] : this.guess(); this.used[f] = them;
    const a = fromBits(this.local[f]), b = fromBits(them);
    this.side ? this.w.step(b, a) : this.w.step(a, b);
    const ev = this.w.events; this.w.events = []; this.late.delete(f);
    for (const e of ev) {
      if (LATE.has(e.type)) { if (!this.late.has(f)) this.late.set(f, []); this.late.get(f).push(e); continue; }
      const k = e.type + (e.f ? e.f.side : '') + (e.name || '');
      if (again && this.played.some(p => p.k === k && Math.abs(p.f - f) <= 3)) continue; // already seen
      this.played.push({ k, f }); this.onEvent(e);
    }
  }
  reconcile() {
    const end = Math.min(this.remote.length, this.frame); let f = this.checked;
    while (f < end && this.used[f] === this.remote[f]) f++;
    if (f < end) {
      const was = this.w.f.map(q => q.x); this.rollbacks++;
      this.w.load(this.saves.get(f));
      for (; f < this.frame; f++) this.run(f, true);
      this.w.f.forEach((q, i) => { this.shift[i] += was[i] - q.x; });
    }
    for (let i = this.checked; i < end; i++) {
      if (i % 60 === 0 && this.saves.has(i)) this.hashes.set(i, World.hash(this.saves.get(i)));
      this.saves.delete(i - 1);
    }
    this.checked = end;
    if (this.played.length > 80) this.played.splice(0, 40);
    for (; this.flushed < end; this.flushed++) {
      const l = this.late.get(this.flushed); this.late.delete(this.flushed); if (l) for (const e of l) this.onEvent(e);
    }
  }
  message() {
    const s = Math.max(this.ack, this.local.length - 240);
    const h = [...this.hashes.keys()].pop();
    return { f: this.frame, v: this.lead, a: this.remote.length, s, i: this.local.slice(s).map(n => (n | 256).toString(16).slice(1)).join(''), h: h === undefined ? null : [h, this.hashes.get(h)] };
  }
  receive(m) { // comes from another computer, so check everything
    const int = n => Number.isInteger(n) && n >= 0 && n < 1e7;
    if (!m || !int(m.f) || !int(m.a) || !int(m.s) || !Number.isInteger(m.v) || typeof m.i !== 'string' || m.i.length > 600 || !/^([0-9a-f]{2})*$/.test(m.i)) return;
    if (m.a <= this.local.length) this.ack = Math.max(this.ack, m.a);
    if (m.f >= this.peerFrame) { this.peerFrame = m.f; this.peerLead = m.v; }
    const n = m.i.length / 2;
    if (m.s <= this.remote.length && m.s + n <= this.frame + 600) for (let k = this.remote.length - m.s; k < n; k++) this.remote.push(parseInt(m.i.substr(k * 2, 2), 16));
    if (Array.isArray(m.h) && this.hashes.has(m.h[0]) && this.hashes.get(m.h[0]) !== m.h[1]) this.desync = true;
  }
}

// ---------- ways to reach the other player ----------
// Each has open(code, role, onMessage), send(object) and close().

class RoomLink { // on claude.ai: a live room between people who have the page open
  async open(code, role, got) {
    const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(Error('timeout')), ms))]);
    let room = null; try { room = await wait(window.claude.use('room'), 15000); } catch (e) { /* handled below */ }
    if (!room) throw Error('Online play needs you to be signed in to Claude and invited to this page.');
    try { this.room = await wait(room.join('nsf-' + code.toLowerCase()), 12000); } catch (e) { throw Error('Could not open the room. Please try again.'); }
    this.off = this.room.onPeers(c => { for (const p of [...c.joined, ...c.updated]) if (!p.sameTab && p.kind === 'viewer' && p.presence.g) got(p.presence.g); });
  }
  send(o) { this.room.presence({ g: o }).catch(() => {}); }
  close() { if (this.off) this.off(); if (this.room) this.room.leave().catch(() => {}); }
}

let RELAY = null; // set when the game is served by serve.py: { url: the public Cloudflare link }
async function findRelay() {
  if (window.claude || !/^http/.test(location.protocol)) return;
  try { const i = await (await fetch('info', { cache: 'no-store' })).json(); if (i.relay === true && /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(i.url)) RELAY = { url: i.url }; } catch (e) { /* not served by the launcher */ }
}

class RelayLink { // through "Play online": the host's PC passes the messages on
  constructor() { this.guests = new Set(); }
  open(code, role, got) {
    this.role = role;
    const read = t => { let m; try { m = JSON.parse(t); } catch (e) { return; } got(m); };
    return new Promise((ok, no) => {
      const ws = this.ws = new WebSocket(location.origin.replace(/^http/, 'ws') + `/relay/${role}/${code.toUpperCase()}`); ws.binaryType = 'arraybuffer';
      ws.onmessage = e => {
        if (e.data === 'ok') return ok();
        if (typeof e.data === 'string') return read(e.data);
        const b = new Uint8Array(e.data), id = b[0] << 8 | b[1]; // host: guest number, kind (0 text, 2 joined, 3 left), text
        if (b[2] === 2) this.guests.add(id); else if (b[2] === 3) this.guests.delete(id); else if (b[2] === 0) read(new TextDecoder().decode(b.subarray(3)));
      };
      ws.onclose = e => no(Error({ 4004: 'No room with that code.', 4013: 'That room is already full.', 4009: 'That code is taken. Create a room again.' }[e.code] || (role === 'guest' ? 'Could not join. Check the code, and that your friend is still waiting.' : 'Could not connect. Is the Play online window still open?')));
      setTimeout(() => no(Error('Could not connect. Please try again.')), 15000);
    });
  }
  send(o) {
    if (this.ws.readyState !== 1 || this.ws.bufferedAmount > 8000) return;
    const t = JSON.stringify(o); if (this.role === 'guest') return this.ws.send(t);
    const b = new TextEncoder().encode(t);
    for (const g of this.guests) { const m = new Uint8Array(b.length + 3); m[0] = g >> 8; m[1] = g & 255; m.set(b, 3); this.ws.send(m); }
  }
  close() { if (this.ws) this.ws.close(); }
}

class PeerLink { // anywhere else: a direct browser-to-browser link, introduced by the free PeerJS server
  constructor() { this.conns = []; }
  async open(code, role, got) {
    if (!window.Peer) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'lib/peerjs.min.js'; s.onload = ok; s.onerror = () => no(Error('Online play could not load.')); document.head.append(s); });
    const id = 'neon-shadow-fighters-' + code.toLowerCase();
    await new Promise((ok, no) => {
      const p = this.peer = role === 'host' ? new Peer(id) : new Peer();
      const use = c => { c.on('open', () => { this.conns.push(c); if (role === 'guest') ok(); }); c.on('data', got); };
      p.on('open', () => { if (role === 'host') ok(); else use(p.connect(id, { reliable: false, serialization: 'json' })); });
      p.on('connection', use);
      p.on('error', e => no(Error(e.type === 'peer-unavailable' ? 'No room with that code.' : 'Could not connect. Check your internet and try again.')));
      setTimeout(() => no(Error('Could not reach the other player.')), 15000);
    });
  }
  send(o) { for (const c of this.conns) if (c.open) c.send(o); }
  close() { if (this.peer) this.peer.destroy(); }
}

// Finds the opponent, starts matches and rematches, and notices when someone leaves.
class Lobby {
  constructor(on) { this.on = on; } // on = { start(match, side, fighters), end(reason) }
  static code() { const L = Lobby.LETTERS; return Array.from({ length: 4 }, () => L[Math.random() * L.length | 0]).join(''); }
  async open(role, code, ch, link) {
    this.me = { v: NET_VERSION, id: Math.random().toString(36).slice(2, 12), role, ch, rm: 1, to: null, c: 0 };
    this.match = 0; this.net = null; this.peer = null; this.last = Date.now();
    this.link = link || (window.claude && window.claude.use ? new RoomLink() : RELAY ? new RelayLink() : new PeerLink());
    try { await this.link.open(code, role, m => this.recv(m)); } catch (e) { if (!this.closed) this.stop(e.message); return; }
    if (this.closed) { this.link.close(); return; }
    this.last = Date.now(); this.timer = setInterval(() => this.pump(), 33); this.pump();
  }
  pump() {
    if (this.closed) return;
    this.me.c++; this.link.send({ ...this.me, m: this.match, n: this.net ? this.net.message() : null });
    const quiet = Date.now() - this.last;
    if (this.peer && quiet > 12000) this.stop('The connection was lost.');
    else if (!this.peer && this.me.role === 'guest' && quiet > 15000) this.stop('Nobody is in that room. Check the code.');
    else if (this.net && this.net.desync) this.stop('The two games went out of step, so the match was stopped.');
  }
  recv(m) {
    if (this.closed || !m || typeof m !== 'object' || typeof m.id !== 'string' || m.id === this.me.id || !Object.hasOwn(CHARS, m.ch)) return;
    if (!this.peer) {
      if (m.role === this.me.role || m.bye) return;
      if (m.v !== NET_VERSION) return this.stop('Your friend has a different version. Both of you should reload.');
      if (this.me.role === 'guest' && m.to && m.to !== this.me.id) return this.stop('That room is already full.');
      if (this.me.role === 'guest' && !m.to) return;
      this.peer = m.id; this.me.to = m.id;
    }
    if (m.id !== this.peer) return;
    this.last = Date.now();
    if (m.bye) return this.stop('Your opponent left.');
    this.theyWant = m.rm;
    if (m.to === this.me.id && m.rm === this.me.rm && this.match !== m.rm) {
      this.match = m.rm; const side = this.me.role === 'host' ? 0 : 1;
      this.net = this.on.start(this.match, side, side ? [m.ch, this.me.ch] : [this.me.ch, m.ch]);
    }
    if (this.net && m.m === this.match) this.net.receive(m.n);
  }
  rematch() { this.me.rm = this.match + 1; }
  stop(reason) { if (this.closed) return; this.close(); this.on.end(reason); }
  close() {
    if (this.closed) return; this.closed = true; clearInterval(this.timer);
    const l = this.link; if (!l) return;
    try { if (this.timer) l.send({ ...this.me, bye: 1 }); } catch (e) { /* already gone */ }
    setTimeout(() => l.close(), 250);
  }
}
Lobby.LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';

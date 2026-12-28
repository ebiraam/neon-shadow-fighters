// The fight itself: movement, attacks, blocking, rounds. No graphics in here,
// so it can also be run without a browser (see tools/balance.js).

const GROUND = 600, STAGE_W = 1700, WALL = 70, VIEW_W = 1280;
const RANK = { punch: 1, cpunch: 1, punch2: 2, kick: 3, ckick: 3, special: 4, super: 5 };
const METER = 100; // a full power bar; filled by hitting, by being hit and by blocking
const NO_INPUT = { l: 0, r: 0, u: 0, d: 0, p: 0, k: 0, s: 0, x: 0 };

class Fighter {
  constructor(id, side) {
    this.id = id; this.c = CHARS[id]; this.side = side; this.wins = 0; this.meter = 0; // power carries over between rounds
    this.reset();
  }
  reset() {
    this.x = STAGE_W / 2 + (this.side ? 170 : -170);
    this.y = 0; this.vx = 0; this.vy = 0;          // y is height above the roof
    this.face = this.side ? -1 : 1;
    this.hp = this.c.hp; this.state = 'idle'; this.t = 0;
    this.move = null; this.moveName = ''; this.landed = false;
    this.stun = 0; this.combo = 0; this.comboDmg = 0; this.shot = null;
    this.buf = { p: 0, k: 0, s: 0, x: 0 }; this.rush = null; this.finished = false; this.held = NO_INPUT; this.walkT = 0; this.walkDir = 0;
    this.lowHit = false; this.airHit = false;
    this.pose = this.c.idle.slice();
  }
  set(state) { this.state = state; this.t = 0; }
  get grounded() { return this.y <= 0; }
  get free() { return ['idle', 'walk', 'crouch'].includes(this.state); }
  get safe() { return this.state === 'attack' && !!this.move.super && this.phase !== 'recovery' || ['down', 'getup', 'ko', 'win'].includes(this.state); }
  get crouching() { return this.state === 'crouch' || this.moveName[0] === 'c' && this.state === 'attack' || this.state === 'block' && !!this.held.d; }
  get phase() {
    if (this.state !== 'attack') return '';
    const m = this.move;
    return this.t < m.startup ? 'startup' : this.t < m.startup + m.active ? 'active' : 'recovery';
  }
  hurtbox() {
    const s = this.c.build.scale, h = (this.crouching ? 135 : 200) * s, w = 30 * s;
    return [this.x - w, this.x + w, this.y + (this.grounded ? 0 : 30), this.y + h];
  }
  hitbox() {
    if (this.phase !== 'active' || this.landed || this.move.projectile) return null;
    let [n, f, b, t] = this.move.box;
    if (this.move.wave) { f += (this.t - this.move.startup) * this.move.wave; n = Math.max(0, f - 130); }
    const a = this.x + n * this.face, z = this.x + f * this.face;
    return [Math.min(a, z), Math.max(a, z), this.y + b, this.y + t];
  }

  read(input, frozen) { // presses are remembered for 7 frames, and do not expire during the freeze on impact
    for (const k of ['p', 'k', 's', 'x']) this.buf[k] = input[k] ? 7 : Math.max(0, this.buf[k] - (frozen ? 0 : 1));
    this.held = input;
  }
  start(name, w) {
    this.move = this.c.moves[name]; this.moveName = name; this.landed = false;
    this.set('attack'); this.buf.p = this.buf.k = this.buf.s = this.buf.x = 0;
    this.rush = null; this.finished = false;
    if (!this.move.air) this.vx = 0;
    if (this.move.super) {
      this.meter = 0; this.superScale = Math.max(0.55, 1 - 0.15 * this.combo);
      w.stop = 48; w.emit('super', { f: this });
    } else w.emit('swing', { f: this, name });
  }
  wantedMove() {
    const b = this.buf, d = this.held.d;
    if (b.x && this.meter >= METER) return 'super';
    if (b.s && !this.shot) return 'special';
    if (b.k) return d ? 'ckick' : 'kick';
    if (b.p) return d ? 'cpunch' : 'punch';
    return null;
  }

  step(w, foe) {
    const i = this.held, c = this.c;
    this.t++;
    if (this.free && this.grounded) this.face = foe.x >= this.x ? 1 : -1;

    if (this.free) {
      const m = this.wantedMove();
      if (m) this.start(m, w);
      else if (i.u) {
        this.set('jump'); this.vy = c.jumpV; this.y = 0.1;
        this.vx = (i.r - i.l) * c.jumpX; w.emit('jump', { f: this });
      } else if (i.d) { if (this.state !== 'crouch') this.set('crouch'); this.vx = 0; }
      else {
        const dir = i.r - i.l;
        if (dir) {
          if (this.state !== 'walk') this.set('walk');
          this.walkDir = dir * this.face; this.vx = dir * (this.walkDir > 0 ? c.walk : c.back);
          this.walkT += this.walkDir * (c.walk / 30);
        } else { if (this.state !== 'idle') this.set('idle'); this.vx = 0; }
      }
    } else if (this.state === 'jump') {
      if (this.buf.k) this.start('akick', w); else if (this.buf.p) this.start('apunch', w);
    } else if (this.state === 'attack') this.stepAttack(w, foe);
    else if (this.state === 'hit' || this.state === 'block') {
      this.vx *= 0.86;
      if (--this.stun <= 0) this.set('idle');
    } else if (this.state === 'land') { this.vx = 0; if (this.t > 4) this.set('idle'); }
    else if (this.state === 'down') {
      if (this.grounded) { this.vx *= 0.85; if (this.t > 34) this.set('getup'); }
    } else if (this.state === 'getup') { this.vx = 0; if (this.t > 18) this.set('idle'); }
    else if (this.state === 'ko' && this.grounded) this.vx *= 0.9;

    this.x += this.vx;
    if (this.y > 0) {
      this.y += this.vy; this.vy -= c.gravity;
      if (this.y <= 0) {
        this.y = 0; this.vy = 0;
        if (this.state === 'down' || this.state === 'ko') { this.t = 0; w.emit('thud', { f: this }); }
        else if (this.state === 'jump' || this.state === 'attack') { this.move = null; this.moveName = ''; this.set('land'); w.emit('land', { f: this }); }
      }
    }
    this.x = Math.max(WALL, Math.min(STAGE_W - WALL, this.x));
  }

  charge(n) { this.meter = Math.min(METER, this.meter + n); }

  stepAttack(w, foe) {
    const m = this.move, end = m.startup + m.active + m.recovery;
    if (this.rush) { // the locked part of Kaze's super
      const r = this.rush, F = m.flurry; this.vx = 0; this.t = m.startup + 1;
      const over = w.phase !== 'fight' || foe.state !== 'hit';
      if (!over && ++r.t % F.every === 0) {
        const last = ++r.n > F.hits, at = { x: foe.x - this.face * 14, y: foe.y + 95 + (r.n * 37 % 60) };
        w.hit(this, foe, last ? { super: true, dmg: F.finish, knock: true, vy: 15, push: 13, stop: 18, level: 'mid' }
                              : { super: true, hold: true, dmg: F.dmg, stun: 24, push: 0, stop: 1, level: 'mid' }, at, this.x);
        if (last) { this.rush = null; this.finished = true; this.t = m.startup + m.active; }
      } else if (over) { this.rush = null; this.t = m.startup + m.active; }
      return;
    }
    if (!m.air) {
      if (m.dash) this.vx = this.phase === 'active' && !this.landed ? m.dash * this.face : this.vx * 0.8;
      else this.vx = this.t >= m.startup - 2 && this.t < m.startup + 2 ? m.lunge * this.face : this.vx * 0.7;
    }
    if (m.projectile && this.t === m.startup) {
      this.shot = { owner: this, x: this.x + 70 * this.face, y: m.projectile.y, dir: this.face, m, t: 0 };
      w.shots.push(this.shot); w.emit('shot', { f: this });
    }
    // Once a hit connects, a stronger attack may interrupt this one: that is a combo.
    if (this.landed && !m.air && this.t >= m.startup + 1) {
      let next = this.wantedMove();
      if (next === 'punch' && this.moveName === 'punch') next = 'punch2';
      if (next && (RANK[next] || 0) > RANK[this.moveName]) { this.start(next, w); return; }
    }
    if (this.t >= end) {
      this.move = null; this.moveName = '';
      this.set(m.air ? 'jump' : 'idle');
    }
  }

  canBlock(level, from) {
    if (!this.grounded || !(this.free || this.state === 'block')) return false;
    const away = from >= this.x ? this.held.l : this.held.r;
    if (!away) return false;
    return level === 'low' ? !!this.held.d : level === 'high' ? !this.held.d : true;
  }
}

const SAVED = ['x', 'y', 'vx', 'vy', 'face', 'hp', 'state', 't', 'move', 'moveName', 'landed', 'stun', 'combo', 'comboDmg', 'held', 'walkT', 'walkDir', 'lowHit', 'wins', 'meter', 'superScale', 'finished'];

class World {
  constructor(a, b) {
    this.a = new Fighter(a, 0); this.b = new Fighter(b, 1);
    if (a === b) this.b.c = { ...this.b.c, ...this.b.c.alt }; // same fighter twice: second one gets other colours
    this.f = [this.a, this.b]; this.round = 1; this.events = [];
    this.beginRound();
  }
  // Copy and restore the whole fight, for rewinding in online play.
  save() {
    const s = { w: {}, f: this.f.map(f => { const o = {}; for (const k of SAVED) o[k] = f[k]; o.buf = { ...f.buf }; o.rush = f.rush && { ...f.rush }; return o; }), shots: this.shots.map(q => ({ ...q })) };
    for (const k of ['round', 'phase', 't', 'clock', 'stop', 'winner']) s.w[k] = this[k];
    return s;
  }
  load(s) {
    Object.assign(this, s.w); this.shots = s.shots.map(q => ({ ...q }));
    this.f.forEach((f, i) => { Object.assign(f, s.f[i]); f.buf = { ...f.buf }; f.rush = f.rush && { ...f.rush }; f.shot = this.shots.find(q => q.owner === f) || null; });
  }
  static hash(s) { // a short fingerprint, to notice if two computers disagree
    const t = JSON.stringify([s.w.round, s.w.phase, s.w.t, s.w.clock, s.w.stop, s.f.map(f => [f.x, f.y, f.vx, f.hp, f.state, f.t, f.moveName, f.wins, f.meter]), s.shots.map(q => q.x)]);
    let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0;
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  beginRound() {
    this.a.reset(); this.b.reset(); this.shots = [];
    this.phase = 'intro'; this.t = 0; this.clock = 60 * 60; this.stop = 0; this.winner = null;
    this.emit('round', { n: this.round });
  }

  step(ia, ib) {
    this.t++;
    const live = this.phase === 'fight';
    const frozen = this.stop > 0;
    this.a.read(live ? ia : NO_INPUT, frozen); this.b.read(live ? ib : NO_INPUT, frozen);
    if (this.stop > 0) { this.stop--; return; }
    if (this.phase === 'intro' && this.t === 100) { this.phase = 'fight'; this.emit('fight'); }
    if (this.phase === 'match') { this.a.step(this, this.b); this.b.step(this, this.a); return; }

    this.a.step(this, this.b); this.b.step(this, this.a);
    this.separate();
    this.stepShots();
    if (live) {
      // Find both hits before applying either, so two attacks can trade.
      const ha = this.touches(this.a, this.b), hb = this.touches(this.b, this.a);
      if (ha) this.hit(this.a, this.b, this.a.move, ha, this.a.x);
      if (hb) this.hit(this.b, this.a, hb.move, hb, this.b.x);
      // Decide the round only after every hit this frame, so a double knockout is a draw.
      if (this.a.hp <= 0 || this.b.hp <= 0) this.endRound(false);
      else if (--this.clock <= 0) this.endRound(true);
    }
    for (const f of this.f) {
      const foe = f === this.a ? this.b : this.a;
      if (foe.state !== 'hit' && foe.state !== 'down' && foe.state !== 'ko') { f.combo = 0; f.comboDmg = 0; }
    }
    if (this.phase === 'ko' && this.t > 190) this.nextRound();
  }

  touches(at, df) {
    const h = at.hitbox(); if (!h || df.safe) return null;
    const u = df.hurtbox();
    if (h[0] > u[1] || h[1] < u[0] || h[2] > u[3] || h[3] < u[2]) return null;
    return { move: at.move, x: at.face > 0 ? Math.max(u[0], Math.min(h[1], df.x)) : Math.min(u[1], Math.max(h[0], df.x)),
             y: (Math.max(h[2], u[2]) + Math.min(h[3], u[3])) / 2 };
  }

  hit(at, df, m, p, from) {
    if (!m.projectile) at.landed = true;
    const dir = df.x >= from ? 1 : -1;
    if (df.canBlock(m.level, from)) {
      df.set('block'); df.stun = m.block; df.vx = dir * m.push * 0.8;
      if (m === at.c.moves.special || m.super) df.hp = Math.max(1, df.hp - Math.round(m.dmg * 0.12));
      df.charge(4); if (!m.super) at.charge(2);
      this.stop = Math.max(this.stop, Math.ceil(m.stop * 0.6));
      this.emit('block', { f: df, x: p.x, y: p.y });
    } else {
      at.combo = df.state === 'hit' ? at.combo + 1 : 1;
      let dmg = Math.round(m.dmg * (m.super ? at.superScale : Math.max(0.4, 1 - 0.22 * (at.combo - 1))));
      if (m.hold) dmg = Math.min(dmg, df.hp - 1); // only the finisher can knock out
      if (!m.super) at.charge(dmg * 0.11);
      df.charge(dmg * 0.07);
      if (at.combo === 1) at.comboDmg = 0;
      at.comboDmg += dmg; df.hp = Math.max(0, df.hp - dmg);
      df.face = -dir; df.move = null; df.moveName = '';
      df.lowHit = p.y - df.y < 100;
      if (df.hp <= 0 || m.knock || !df.grounded && !m.hold) {
        df.set(df.hp <= 0 ? 'ko' : 'down');
        df.y = Math.max(df.y, 0.1); df.vy = m.vy || (df.hp <= 0 ? 13 : m.dash ? 11 : 8); df.vx = dir * (df.hp <= 0 ? 8 : m.push * 0.75);
      } else { df.set('hit'); df.stun = m.stun; df.vx = dir * m.push; }
      if (m.flurry) at.rush = { n: 0, t: 0 };
      this.stop = Math.max(this.stop, m.stop);
      this.emit('hit', { f: df, by: at, x: p.x, y: p.y, power: dmg, combo: at.combo, dir, big: !!m.super && !m.hold });
    }
    // Pinned against the edge: the attacker slides back instead.
    if (at.grounded && !m.dash && (df.x <= WALL + 4 || df.x >= STAGE_W - WALL - 4)) at.x -= dir * m.push * 3;
  }

  stepShots() {
    for (const s of this.shots) {
      s.t++; s.x += s.dir * s.m.projectile.speed;
      const r = s.m.projectile.r, foe = s.owner === this.a ? this.b : this.a;
      if (s.x < -60 || s.x > STAGE_W + 60) { s.dead = true; continue; }
      if (this.phase !== 'fight') continue;
      const h = foe.hitbox(), near = Math.abs(s.x - foe.x) < 130 && (foe.x - s.x) * s.dir > -20;
      if (h && foe.move.breaksShots && near) { s.dead = true; this.emit('break', { x: s.x, y: s.y, f: s.owner }); continue; }
      const u = foe.hurtbox();
      if (!foe.safe && s.x + r > u[0] && s.x - r < u[1] && s.y + 22 > u[2] && s.y - 22 < u[3]) {
        s.dead = true;
        this.hit(s.owner, foe, s.m, { x: foe.x - s.dir * 22, y: s.y }, s.x - s.dir * 60);
      }
    }
    for (const s of this.shots) if (s.dead) s.owner.shot = null;
    this.shots = this.shots.filter(s => !s.dead);
  }

  separate() {
    const { a, b } = this;
    if (a.state === 'down' || b.state === 'down' || a.state === 'ko' || b.state === 'ko' || Math.abs(a.y - b.y) > 130) { this.limitSpread(); return; }
    const need = 34 * (a.c.build.scale + b.c.build.scale), d = b.x - a.x, over = need - Math.abs(d);
    if (over > 0) {
      const s = d === 0 ? a.face : Math.sign(d);
      a.x -= s * over / 2; b.x += s * over / 2;
      for (const [f, g, k] of [[a, b, s], [b, a, -s]]) {
        const cl = Math.max(WALL, Math.min(STAGE_W - WALL, f.x));
        if (cl !== f.x) { g.x += cl - f.x; f.x = cl; }
      }
    }
    this.limitSpread();
  }
  limitSpread() { // keep both fighters on one screen
    const { a, b } = this, over = Math.abs(a.x - b.x) - (VIEW_W - 160);
    if (over > 0) { const s = Math.sign(b.x - a.x); a.x += s * over / 2; b.x -= s * over / 2; }
  }

  endRound(timeUp) {
    this.phase = 'ko'; this.t = 0;
    const ra = this.a.hp / this.a.c.hp, rb = this.b.hp / this.b.c.hp;
    this.winner = Math.abs(ra - rb) < 1e-9 ? null : ra > rb ? this.a : this.b;
    if (this.winner) this.winner.wins++;
    this.emit('ko', { timeUp, winner: this.winner });
  }
  nextRound() {
    const champ = this.f.find(f => f.wins >= 2);
    if (champ) { this.phase = 'match'; this.t = 0; this.emit('match', { winner: champ }); return; }
    this.round++; this.beginRound();
  }
}

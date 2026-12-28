// The game scene: input, menus, health bars, effects, and the loop that runs the fight.
const FONT = 'Bahnschrift, "DIN Condensed", "Arial Narrow", "Roboto Condensed", sans-serif';
const TICK = 1000 / 60;
const KEYS1 = { KeyA: 'l', KeyD: 'r', KeyW: 'u', KeyS: 'd', KeyF: 'p', KeyG: 'k', KeyH: 's', KeyR: 'x' };
const KEYS2 = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd', KeyJ: 'p', KeyK: 'k', KeyL: 's', KeyU: 'x', Numpad5: 'x', Numpad1: 'p', Numpad2: 'k', Numpad3: 's' };

class Pad { // one player's buttons; presses are kept until the next step reads them
  constructor(maps) { this.maps = maps; this.down = new Set(); this.tap = {}; this.stick = []; this.label = ''; }
  key(code, on) {
    for (const m of this.maps) if (m[code]) {
      if (on) { this.down.add(code); this.tap[m[code]] = 1; this.label = ''; } else this.down.delete(code);
      return true;
    }
    return false;
  }
  controller(c) { // add one controller's state
    for (const k of c.held) { if (k === 'jump') this.stick.push('u'); else if ('lrud'.includes(k)) this.stick.push(k); }
    for (const k of c.hit) if (!c.muted.has(k)) { if (k === 'jump') this.tap.u = 1; else if (k !== 'start') this.tap[k] = 1; }
    if (c.hit.length) this.label = c.labels[4];
  }
  read() {
    const o = { ...NO_INPUT }; for (const k of this.stick) o[k] = 1;
    for (const c of this.down) for (const m of this.maps) if ('lrud'.includes(m[c])) o[m[c]] = 1;
    for (const k of ['p', 'k', 's', 'x']) if (this.tap[k]) o[k] = 1;
    if (this.tap.u) o.u = 1; // a quick tap still jumps
    this.tap = {}; if (o.l && o.r) o.l = o.r = 0; return o;
  }
  clear() { this.down.clear(); this.tap = {}; this.stick = []; }
}

class Game extends Phaser.Scene {
  constructor() { super('game'); }

  create() {
    makeTextures(this); buildStage(this);
    this.cameras.main.setOrigin(0, 0).setZoom(Q); // the game is laid out at 1280 x 720 and drawn at Q times that
    this.view = this.renderer.type === Phaser.WEBGL ? ShaderFighterView : FighterView;
    this.opt = { players: 1, fighter: 'kaze', level: 'easy' };
    const add = (k, c, d = 15) => this.add.particles(0, 0, k, { emitting: false, blendMode: 'ADD', ...c }).setDepth(d);
    this.fx = {
      spark: add('spark', { speed: { min: 160, max: 760 }, angle: { min: 0, max: 360 }, lifespan: { min: 180, max: 480 }, scale: { start: 0.6, end: 0 }, gravityY: 900 }),
      ember: add('spark', { speed: { min: 10, max: 90 }, angle: { min: 200, max: 340 }, lifespan: { min: 200, max: 520 }, scale: { start: 0.9, end: 0 }, alpha: { start: 0.8, end: 0 } }),
      dust: add('soft', { speedX: { min: -130, max: 130 }, speedY: { min: -45, max: -5 }, lifespan: 420, scale: { start: 0.18, end: 0.5 }, alpha: { start: 0.3, end: 0 }, tint: 0xd9a6ff }, 13),
    };
    this.world2d = this.add.graphics().setDepth(14).setBlendMode('ADD');
    this.shotImgs = new Map();
    this.dim = this.add.rectangle(640, 360, 1280, 720, 0x080312, 0.5).setScrollFactor(0).setDepth(40);
    this.flashRect = this.add.rectangle(640, 360, 1280, 720, 0xffffff, 1).setScrollFactor(0).setDepth(30).setAlpha(0);
    // Super freeze: darkens the city behind the fighters and shows the fighter's symbol
    this.shade = this.add.rectangle(640, 360, 1280, 720, 0x05020c, 1).setScrollFactor(0).setDepth(7).setAlpha(0);
    this.symbol = this.add.text(640, 330, '', { fontFamily: '"Yu Gothic","Meiryo","Hiragino Sans","Noto Sans CJK JP",sans-serif', fontStyle: 'bold', fontSize: '460px', padding: { x: 40, y: 60 }, resolution: Q }).setOrigin(0.5).setScrollFactor(0).setDepth(7.5).setAlpha(0);
    this.superText = this.text(640, 230, '', 76, '#ffffff', 45).setAlpha(0);
    this.makeHud(); this.makeMenu();
    this.pad1 = new Pad([KEYS1, KEYS2]); this.pad2 = new Pad([]);
    this.controllers = new Controllers(); this.padCount = 0;
    this.acc = 0; this.bind(); this.openMenu();
    document.getElementById('loading').remove();
    findRelay().then(() => { // opened from an invite link: go straight to joining
      const code = (location.hash.match(/^#([A-Z]{4})$/) || [])[1]; if (!RELAY || !code || this.mode !== 'menu') return;
      history.replaceState(null, '', location.pathname);
      this.opt.players = 3; this.show('invited', [{ label: () => 'Join the fight', go: () => this.connect('guest', code) }, this.fighterRow(), { label: () => 'Main menu', back: 1, go: () => this.openMenu() }], 'YOU ARE INVITED', 'Pick your fighter, then join.');
    });
  }

  text(x, y, str, size, color = '#ffffff', depth = 50) {
    return this.add.text(x, y, str, { fontFamily: FONT, fontSize: size + 'px', fontStyle: 'bold', color, padding: { x: 14, y: 10 }, resolution: Q }).setOrigin(0.5).setScrollFactor(0).setDepth(depth);
  }
  neon(t, n) { t.setShadow(0, 0, css(n), 20, true, true).setStroke(css(n), 3); return t; }

  // ---------- input ----------
  bind() {
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      Sound.init();
      if (/^(Arrow|Space|Enter|Numpad|Backspace)/.test(e.code)) e.preventDefault();
      if (e.repeat) return;
      if (this.kind === 'code' && this.items) { // typing a room code
        if (/^[a-z]$/i.test(e.key)) { if (this.typed.length < 4) this.typed += e.key.toUpperCase(); return this.showTyped(); }
        if (e.code === 'Backspace') { this.typed = this.typed.slice(0, -1); return this.showTyped(); }
      }
      if (e.code === 'KeyM') return this.toggleSound();
      if (e.code === 'KeyV' && this.items) return this.toggleGraphics();
      if (this.items) return this.menuKey(e.code);
      if (e.code === 'Escape' || e.code === 'KeyP') return this.pause();
      this.pad1.key(e.code, true) || this.pad2.key(e.code, true);
    });
    addEventListener('keyup', e => { this.pad1.key(e.code, false); this.pad2.key(e.code, false); });
    addEventListener('blur', () => { this.pad1.clear(); this.pad2.clear(); if (this.mode === 'fight' && !this.items && !this.net) this.pause(); });
    addEventListener('pagehide', () => this.leaveOnline());
    addEventListener('pointerdown', () => { Sound.init(); window.focus(); });
  }
  pollControllers(delta) {
    const list = this.controllers.poll(delta), n = list.length;
    this.pad1.stick = []; this.pad2.stick = [];
    if (n !== this.padCount) {
      const less = n < this.padCount; this.padCount = n;
      this.tweens.killTweensOf(this.toast); this.toast.setText(less ? 'Controller disconnected' : 'Controller connected').setAlpha(1);
      this.tweens.add({ targets: this.toast, alpha: 0, delay: 2200, duration: 400 });
      if (less && this.mode === 'fight' && !this.items && !this.net) this.pause();
      if (this.items) this.drawMenu();
    }
    list.forEach((c, i) => {
      if (c.hit.length) Sound.init();
      if (this.items) {
        for (const k of [...c.hit, ...c.repeat]) { if (!this.items) break; this.menuButton(k); }
        if (!this.items) this.controllers.mute();
      } else if (c.hit.includes('start')) { this.pause(); this.controllers.mute(); }
      else (this.opt.players === 2 && i === 1 ? this.pad2 : this.pad1).controller(c); // in a 2 player match, the second controller is player 2
    });
  }
  menuButton(k) {
    if (this.kind === 'code' && 'lrud'.includes(k)) { // choosing a room code without a keyboard
      const L = Lobby.LETTERS, t = this.typed;
      if (k === 'l') this.typed = t.slice(0, -1);
      else if (k === 'r' || !t) { if (t.length < 4) this.typed += L[0]; }
      else this.typed = t.slice(0, -1) + L[(L.indexOf(t.slice(-1)) + (k === 'd' ? 1 : L.length - 1) + L.length) % L.length];
      Sound.blip(0); return this.showTyped();
    }
    const code = { u: 'ArrowUp', d: 'ArrowDown', l: 'ArrowLeft', r: 'ArrowRight', jump: 'Enter', start: 'Enter', s: 'Escape' }[k];
    if (code) this.menuKey(code);
  }
  rumble(side, ms, power) {
    const two = this.opt.players === 2;
    if (!two && side !== this.me) return;
    this.controllers.list.forEach((c, i) => { if (!two || Math.min(i, 1) === side) if ((two && side ? this.pad2 : this.pad1).label) Controllers.rumble(c, ms, power); });
  }
  toggleSound() { Sound.toggle(); this.sndText.setText(Sound.muted ? 'Sound off (M)' : 'Sound on (M)'); }

  toggleGraphics() { // needs a restart to repaint everything, so only from the main menu
    if (this.kind !== 'main') return;
    try { localStorage.setItem('nsf-graphics', GFX === 'fast' ? 'high' : 'fast'); } catch (e) { return; }
    location.reload();
  }

  // ---------- menus ----------
  makeMenu() {
    this.title = this.neon(this.text(640, 98, 'NEON SHADOW', 104), 0xff2e7e);
    this.sub = this.neon(this.text(640, 184, 'FIGHTERS', 62), 0x22e6ff);
    this.head = this.neon(this.text(640, 180, '', 84), 0x22e6ff);
    this.note = this.text(640, 478, '', 26, '#ffd9ec');
    this.rows = [0, 1, 2, 3].map(i => {
      const bg = this.add.rectangle(640, 0, 470, 50, 0xffffff, 0.12).setScrollFactor(0).setDepth(49).setInteractive({ useHandCursor: true });
      bg.on('pointerover', () => { if (this.sel !== i) { this.sel = i; this.drawMenu(); } });
      bg.on('pointerdown', p => { this.sel = i; const it = this.items[i]; it.change ? it.change(p.x / Q < 640 ? -1 : 1) : it.go(); Sound.blip(1); if (this.items) this.drawMenu(); });
      return { bg, t: this.text(640, 0, '', 32) };
    });
    this.helpBg = this.add.rectangle(640, 622, 850, 176, 0x0c0519, 0.85).setStrokeStyle(2, 0xff2e7e, 0.7).setScrollFactor(0).setDepth(48);
    this.help = [0, 1, 2].map(i => this.text(640, 564 + i * 40, '', 23, '#ffffff'));
    this.helpTip = this.text(640, 686, 'Hold away from your opponent to block. Crouch and hold away to block low kicks.', 21, '#ffc7de');
    this.sndText = this.text(1175, 690, 'Sound on (M)', 22, '#ffe3ef', 60).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.toggleSound());
    this.gfxText = this.text(1175, 654, `Graphics: ${GFX} (V)`, 22, '#ffe3ef', 60).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.toggleGraphics());
    this.toast = this.text(640, 22, '', 24, '#ffe14d', 60).setAlpha(0);
    this.fpsText = this.text(110, 690, '', 22, '#ffe3ef', 60);
    this.netText = this.text(640, 690, '', 24, '#ffe3ef', 60);
  }
  show(kind, items, head = '', note = '') {
    this.items = items; this.sel = items ? items.length - 1 : 0; this.kind = kind;
    const main = kind === 'main';
    if (main) this.sel = 3;
    else this.sel = 0;
    this.dim.setVisible(!!items).setAlpha(main ? 0.25 : 0.62);
    this.title.setVisible(main); this.sub.setVisible(main); this.helpBg.setVisible(!!items); this.helpTip.setVisible(!!items);
    this.head.setText(head).setVisible(!!items && !main); this.note.setText(note).setY(main ? 478 : 282 + (items ? items.length : 0) * 57);
    this.gfxText.setVisible(main); this.fpsText.setVisible(!!items);
    this.sndText.setVisible(!!items); this.hud.forEach(h => h.setVisible(this.mode === 'fight' && !main));
    this.drawMenu();
  }
  drawMenu() {
    const it = this.items, main = this.kind === 'main';
    this.rows.forEach((r, i) => {
      const on = !!it && i < it.length; r.bg.setVisible(on); r.t.setVisible(on); if (!on) return;
      const y = (main ? 262 : 290) + i * 57, s = i === this.sel, q = it[i];
      r.bg.setY(y).setFillStyle(s ? 0xff2e7e : 0x0c0519, s ? 0.95 : 0.78); r.t.setY(y);
      r.t.setText(q.change ? `‹   ${q.label()}   ›` : q.label()).setColor(s ? '#ffffff' : '#ffc7de');
    });
    const two = this.opt.players === 2, online = this.opt.players === 3;
    if (it) {
      this.help[0].setText(two ? 'Player 1:  W A S D to move    F punch    G kick    H special    R super' : 'A D move    W jump    S crouch    F punch    G kick    H special    R super');
      this.help[1].setText(two ? 'Player 2:  Arrows to move    J punch    K kick    L special    U super' : 'Or use the arrow keys with J punch, K kick, L special, U super');
      const c = this.controllers && this.controllers.list[0], b = c && c.labels;
      if (c) this.help[two ? 2 : 1].setText(`Controller:  Stick move   ${b[0]} jump   ${b[2]} punch   ${b[3]} kick   ${b[1]} special   ${b[4]} super`);
      if (!c || !two) this.help[2].setText('Combo:  punch, punch, kick, special.   Power bar full:  press super!');
    }
    this.help.forEach(h => h.setVisible(!!it));
    if (main) {
      this.note.setText(online ? 'Fight a friend on another computer, using a 4 letter room code.' : two ? 'Player 1 is on the left. Player 2 gets the other fighter.' : CHARS[this.opt.fighter].blurb);
      if (this.views) for (const v of this.views) { const mine = v.f.id === this.opt.fighter; v.dim(!mine && !two); }
    }
  }
  menuKey(code) {
    const it = this.items[this.sel], n = this.items.length;
    if (code === 'ArrowUp' || code === 'KeyW') this.sel = (this.sel + n - 1) % n;
    else if (code === 'ArrowDown' || code === 'KeyS') this.sel = (this.sel + 1) % n;
    else if (it.change && (code === 'ArrowLeft' || code === 'KeyA')) it.change(-1);
    else if (it.change && (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter' || code === 'Space')) it.change(1);
    else if (code === 'Enter' || code === 'Space' || code === 'KeyF') { Sound.blip(1); return it.go(); }
    else if (code === 'Escape' && this.kind === 'pause') return this.show(null, null);
    else if (code === 'Escape' && this.items[n - 1].back) return this.items[n - 1].go();
    else return;
    Sound.blip(0); this.drawMenu();
  }
  // ---------- online ----------
  fighterRow() {
    const o = this.opt;
    return { label: () => `Fighter: ${CHARS[o.fighter].name} (${CHARS[o.fighter].style.toLowerCase()})`, change: () => { o.fighter = o.fighter === 'kaze' ? 'oni' : 'kaze'; } };
  }
  openOnline(note = 'You can both pick the same fighter.') {
    if (this.mode !== 'menu') this.openMenu();
    this.show('online', [
      { label: () => 'Create a room', go: () => this.connect('host', Lobby.code()) },
      { label: () => 'Join a room', go: () => { this.typed = ''; this.show('code', [{ label: () => 'Join', go: () => { if (this.typed.length === 4) this.connect('guest', this.typed); } }, { label: () => 'Back', back: 1, go: () => this.openOnline() }], ''); this.showTyped(); } },
      this.fighterRow(),
      { label: () => 'Back', back: 1, go: () => this.openMenu() }], 'ONLINE', note);
  }
  showTyped() { this.head.setText((this.typed + '____').slice(0, 4).split('').join(' ')); this.note.setText(this.typed.length < 4 ? (this.padCount ? 'Type the 4 letters, or use up, down and right on the controller.' : 'Type the 4 letters your friend sent you.') : (this.padCount ? `Press Enter or ${this.controllers.list[0].labels[0]} to join.` : 'Press Enter to join.')); }
  connect(role, code) {
    this.leaveOnline();
    const lobby = this.lobby = new Lobby({
      start: (match, side, chars) => this.startOnline(side, chars),
      end: reason => { if (this.lobby !== lobby) return; this.lobby = null; this.net = null; this.openOnline(reason); },
    });
    const invite = RELAY && role === 'host' && `${RELAY.url}/#${code}`;
    const wait = (note, copy) => this.show('wait', [...(copy ? [{ label: () => 'Copy invite link', go: () => {
      navigator.clipboard.writeText(invite).then(() => this.note.setText('Copied! Paste it to your friend, then wait here.'), () => this.note.setText('Copying is blocked. Send them this: ' + invite));
    } }] : []), { label: () => 'Cancel', back: 1, go: () => { this.leaveOnline(); this.openOnline(); } }], code.split('').join(' '), note);
    wait('Connecting...');
    lobby.open(role, code, this.opt.fighter).then(() => {
      if (this.lobby === lobby && !this.net) wait(role === 'host' ? (invite ? 'Send your friend the invite link. Waiting for them to join...' : 'Send this code to your friend. Waiting for them to join...') : 'Looking for your friend...', invite);
    });
  }
  leaveOnline() { const l = this.lobby; this.lobby = null; this.net = null; if (l) l.close(); }
  startOnline(side, chars) {
    this.pad1 = new Pad([KEYS1, KEYS2]); this.pad2 = new Pad([]); this.ai = null; this.mode = 'fight';
    this.setWorld(...chars); this.me = side; this.show(null, null);
    this.net = new NetPlay(this.world, side, e => this.handle(e)); this.stall = 0; return this.net;
  }

  openMenu() {
    this.leaveOnline();
    this.mode = 'menu'; this.setWorld('kaze', 'oni');
    const w = this.world; w.phase = 'match'; w.still = true; w.events.length = 0;
    w.a.x = STAGE_W / 2 - 520; w.b.x = STAGE_W / 2 + 520;
    this.cameras.main.scrollX = STAGE_W / 2 - 640; this.big.setAlpha(0); this.small.setAlpha(0);
    const o = this.opt, L = ['easy', 'normal', 'hard'], cap = s => s[0].toUpperCase() + s.slice(1);
    this.show('main', [
      { label: () => ['1 player vs computer', '2 players, one keyboard', 'Online with a friend'][o.players - 1], change: d => { o.players = (o.players + d + 2) % 3 + 1; } },
      { label: () => `${o.players === 2 ? 'Player 1' : 'Fighter'}: ${CHARS[o.fighter].name} (${CHARS[o.fighter].style.toLowerCase()})`, change: () => { o.fighter = o.fighter === 'kaze' ? 'oni' : 'kaze'; } },
      { label: () => o.players > 1 ? 'Difficulty: not used' : `Difficulty: ${cap(o.level)}`, change: d => { o.level = L[(L.indexOf(o.level) + d + 3) % 3]; } },
      { label: () => o.players === 3 ? 'FIND A FRIEND' : 'FIGHT', go: () => o.players === 3 ? this.openOnline() : this.startMatch() },
    ]);
  }
  startMatch() {
    const o = this.opt, two = o.players === 2;
    this.pad1 = new Pad(two ? [KEYS1] : [KEYS1, KEYS2]); this.pad2 = new Pad(two ? [KEYS2] : []);
    this.ai = two ? null : new AI(o.level); this.net = null; this.me = 0;
    this.mode = 'fight'; this.setWorld(o.fighter, o.fighter === 'kaze' ? 'oni' : 'kaze'); this.show(null, null);
  }
  pause() {
    this.pad1.clear(); this.pad2.clear();
    if (this.net) return this.show('pause', [{ label: () => 'Keep fighting', go: () => this.show(null, null) }, { label: () => 'Leave match', go: () => this.openMenu() }], 'MENU', 'An online match keeps running while this is open.');
    this.show('pause', [
      { label: () => 'Resume', go: () => this.show(null, null) },
      { label: () => 'Restart match', go: () => this.startMatch() },
      { label: () => 'Main menu', go: () => this.openMenu() }], 'PAUSED');
  }
  setWorld(a, b) {
    const fx = [this.shade, this.symbol, this.superText, this.big, this.small]; this.tweens.killTweensOf(fx); fx.forEach(t => t.setAlpha(0));
    if (this.views) this.views.forEach(v => v.destroy());
    this.shotImgs.forEach(i => i.destroy()); this.shotImgs.clear();
    this.world = new World(a, b); this.acc = 0; this.slow = 0;
    this.views = this.world.f.map((f, i) => new this.view(this, f, 'fighter' + i));
    this.lag = [1, 1]; this.names.forEach((t, i) => this.neon(t.setText(this.world.f[i].c.name), this.world.f[i].c.color));
  }

  // ---------- health bars and messages ----------
  makeHud() {
    this.bars = this.add.graphics().setScrollFactor(0).setDepth(35);
    this.names = [this.text(50, 88, '', 32, '#fff', 36).setOrigin(0, 0.5), this.text(1230, 88, '', 32, '#fff', 36).setOrigin(1, 0.5)];
    this.timer = this.text(640, 52, '60', 56, '#ffffff', 36);
    this.combo = [this.text(50, 196, '', 34, '#fff', 36).setOrigin(0, 0.5), this.text(1230, 196, '', 34, '#fff', 36).setOrigin(1, 0.5)];
    this.ready = [this.text(354, 125, '', 24, '#fff', 36).setOrigin(0, 0.5), this.text(926, 125, '', 24, '#fff', 36).setOrigin(1, 0.5)];
    this.hud = [this.bars, ...this.names, this.timer, ...this.combo, ...this.ready];
    this.big = this.text(640, 290, '', 150, '#ffffff', 45).setAlpha(0); this.small = this.text(640, 400, '', 40, '#ffffff', 45).setAlpha(0);
  }
  say(txt, color, hold = 700, sub = '') {
    this.tweens.killTweensOf([this.big, this.small]);
    this.neon(this.big.setText(txt), color).setScale(REDUCED ? 1 : 1.9).setAlpha(0); this.small.setText(sub).setAlpha(sub ? 1 : 0);
    this.tweens.add({ targets: this.big, scale: 1, alpha: 1, duration: 170, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: [this.big, this.small], alpha: 0, delay: 170 + hold, duration: 200 });
  }
  drawHud() {
    const g = this.bars, w = this.world; g.clear();
    w.f.forEach((f, i) => {
      const r = f.hp / f.c.hp, W = 500, x0 = i ? 1230 : 50, d = i ? -1 : 1, sk = 14 * d;
      const foe = w.f[1 - i]; if (!foe.combo) this.lag[i] += (r - this.lag[i]) * 0.12; if (this.lag[i] < r) this.lag[i] = r;
      // The bar empties toward the outside edge, so what is left stays beside the timer.
      const bar = (a, b, c, al, p = 0) => { const X = q => x0 + d * W * q; g.fillStyle(c, al); g.fillPoints([{ x: X(a) - d * p, y: 34 - p }, { x: X(b) + d * p, y: 34 - p }, { x: X(b) + sk + d * p, y: 64 + p }, { x: X(a) + sk - d * p, y: 64 + p }], true); };
      bar(0, 1, f.c.color, 1, 4); bar(0, 1, 0x12081f, 1, 1);
      if (this.lag[i] > 0.002) bar(1 - this.lag[i], 1, 0xffffff, 0.85);
      if (r > 0) bar(1 - r, 1, r < 0.25 && w.t % 20 < 10 ? 0xffb13d : f.c.color, 1);
      for (let k = 0; k < 2; k++) { const cx = x0 + d * (W - 14 - k * 34); g.lineStyle(3, f.c.color, 1).strokeCircle(cx, 90, 10); if (f.wins > k) g.fillStyle(0xffffff, 1).fillCircle(cx, 90, 7); }
      // Power bar
      const m = f.meter / METER, full = m >= 1, my = 118, mw = 290, mx = q => x0 + d * (12 + mw * q);
      const strip = (b, c, al, p = 0) => { g.fillStyle(c, al); g.fillPoints([{ x: mx(0) - d * p, y: my - p }, { x: mx(b) + d * p, y: my - p }, { x: mx(b) + d * (6 + p), y: my + 14 + p }, { x: mx(0) + d * (6 - p), y: my + 14 + p }], true); };
      strip(1, full ? 0xffffff : 0x8a6fb0, 1, 2); strip(1, 0x12081f, 1);
      if (m > 0.01) strip(m, full ? (w.t % 16 < 8 ? 0xffe14d : 0xffb13d) : 0xc79bff, 1);
      const held = (this.opt.players === 2 && i ? this.pad2 : this.pad1).label; // name the button on what they are using
      const rt = full ? `SUPER ${held && (this.opt.players === 2 || i === this.me) ? held : this.net ? (i === this.me ? 'R' : '') : this.opt.players === 2 && i ? 'U' : this.ai && i ? '' : 'R'}`.trim() : '';
      if (this.ready[i].text !== rt) { this.ready[i].setText(rt).setColor('#ffe14d'); if (rt && !w.still) Sound.ready(); }
      const c = this.combo[i];
      if (f.combo > 1) { this.neon(c, f.c.color).setText(`${f.combo} hits\n${f.comboDmg} damage`).setAlpha(1); }
      else if (c.alpha > 0) c.setAlpha(Math.max(0, c.alpha - 0.025));
    });
    const s = String(Math.ceil(w.clock / 60)); if (this.timer.text !== s) this.timer.setText(s).setColor(w.clock < 600 ? '#ffb13d' : '#ffffff');
  }

  // ---------- effects ----------
  burst(key, x, y, tint, from, to, ms, a = 1) {
    from /= 2; to /= 2; // these sprites are painted at double size
    const i = this.add.image(x, y, key).setTint(tint).setBlendMode('ADD').setDepth(16).setScale(from).setAlpha(a).setAngle(Math.random() * 360);
    this.tweens.add({ targets: i, scale: to, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => i.destroy() });
  }
  spray(x, y, n, tint) { this.fx.spark.setParticleTint(tint); this.fx.spark.explode(n, x, y); }
  shakeCam(ms, k) { if (!REDUCED) this.cameras.main.shake(ms, k); }
  handle(e) {
    const f = e.f, X = e.x, Y = GROUND - e.y;
    switch (e.type) {
      case 'round': if (this.mode === 'fight') { this.say('ROUND ' + e.n, 0xff2e7e, 850); Sound.gong(); } break;
      case 'fight': this.say('FIGHT', 0x22e6ff, 450); Sound.blip(1); break;
      case 'swing': e.name === 'special' ? (f.id === 'oni' ? Sound.charge() : Sound.swing(1)) : Sound.swing(/kick/.test(e.name)); break;
      case 'super': {
        Sound.super(); const c = f.c; 
        this.tweens.killTweensOf([this.shade, this.symbol, this.superText, this.big, this.small]);
        this.big.setAlpha(0); this.small.setAlpha(0);
        this.shade.setAlpha(0.82); this.symbol.setText(c.kanji).setColor(css(c.color)).setAlpha(0.6).setScale(REDUCED ? 1 : 0.8);
        this.neon(this.superText.setText(c.superName), c.color).setAlpha(1);
        this.tweens.add({ targets: this.symbol, scale: 1, duration: 800 });
        this.tweens.add({ targets: [this.symbol, this.superText], alpha: 0, delay: 720, duration: 160 });
        this.tweens.add({ targets: this.shade, alpha: 0, delay: 1500, duration: 400 });
        this.burst('ring', f.x, GROUND - f.y - 110, c.color, 2.6, 0.2, 560); break;
      }
      case 'jump': case 'land': this.fx.dust.explode(6, f.x, GROUND); if (e.type === 'jump') Sound.jump(); break;
      case 'thud': this.fx.dust.explode(16, f.x, GROUND); Sound.thud(); this.shakeCam(140, 0.005); break;
      case 'shot': Sound.shot(); break;
      case 'break': this.burst('ring', X, Y, f.c.color, 0.2, 1.1, 260); this.spray(X, Y, 26, f.c.color); Sound.block(); break;
      case 'block': this.burst('ring', X, Y, 0xfff0b8, 0.15, 0.55, 190); this.spray(X, Y, 7, 0xfff0b8); Sound.block(); break;
      case 'hit': {
        const k = Math.min(1.5, e.power / 70), v = this.views.find(q => q.f === f); v.flash = 2;
        this.burst('burst', X, Y, 0xffffff, 0.25 + 0.2 * k, 0.6 + 0.55 * k, 170); this.burst('ring', X, Y, e.by.c.color, 0.15, 0.5 + 0.6 * k, 270);
        this.spray(X, Y, Math.round(10 + 16 * k), e.by.c.color); Sound.hit(e.power);
        this.rumble(f.side, 90 + 90 * k, Math.min(1, 0.35 + 0.4 * k)); this.rumble(e.by.side, 50, 0.2 * k);
        if (e.big) { Sound.quake(); this.shakeCam(380, 0.014); this.burst('burst', X, Y, e.by.c.color, 0.8, 2.6, 420); }
        else if (e.power > 60) this.shakeCam(120 + 90 * k, 0.005 * k); break;
      }
      case 'ko':
        this.world.lastWinner = e.winner; this.slow = e.timeUp ? 0 : 55;
        this.say(e.timeUp ? 'TIME UP' : 'K.O.', e.winner ? e.winner.c.color : 0xffb13d, 1500, e.winner ? `${e.winner.c.name} takes the round` : 'Draw. Play it again.');
        if (!e.timeUp) { Sound.ko(); this.shakeCam(420, 0.012); if (!REDUCED) this.tweens.add({ targets: this.flashRect.setAlpha(0.6), alpha: 0, duration: 380 }); } else Sound.gong();
        break;
      case 'match': {
        this.world.lastWinner = e.winner; Sound.win();
        const you = this.net || this.ai ? (e.winner.side === this.me ? 'YOU WIN' : 'YOU LOSE') : `PLAYER ${e.winner.side + 1} WINS`;
        const again = () => { // online: wait until both players ask for it
          this.lobby.rematch(); this.show('wait', [{ label: () => 'Leave', back: 1, go: () => this.openMenu() }], 'REMATCH', this.lobby.theyWant > this.lobby.match ? 'Starting...' : 'Waiting for your opponent...');
        };
        this.show('result', [{ label: () => 'Rematch', go: () => this.net ? again() : this.startMatch() }, { label: () => 'Main menu', go: () => this.openMenu() }], you, `${e.winner.c.name} wins ${this.world.a.wins} to ${this.world.b.wins}`.replace(/wins (\d) to (\d)/, () => `wins ${e.winner.wins} to ${this.world.f.find(q => q !== e.winner).wins}`));
      }
    }
  }

  // ---------- main loop: always 60 steps a second, whatever the screen's refresh rate ----------
  tick() {
    const w = this.world;
    if (this.net) {
      this.net.advance(this.pad1.read());
      this.net.shift.forEach((d, i) => { this.views[i].off += d; this.net.shift[i] = 0; }); // glide over corrections
    } else {
      if (w.phase === 'match') w.step(NO_INPUT, NO_INPUT);
      else w.step(this.pad1.read(), this.ai ? this.ai.think(w.b, w.a, w) : this.pad2.read());
      const ev = w.events; w.events = []; for (const e of ev) this.handle(e);
    }
    for (const v of this.views) {
      v.step(w); const f = v.f;
      if (f.state === 'attack' && f.moveName === 'special' && f.phase !== 'recovery' && v.j && w.t % 2 === 0) {
        const p = v.j[f.move.limb]; this.fx.ember.setParticleTint(f.c.color); this.fx.ember.explode(f.move.dash ? 4 : 2, f.x + p[0], GROUND - f.y + p[1]);
      }
    }
    for (const f of w.f) if (f.state === 'attack' && f.move.super && f.phase === 'active' && w.stop <= 0) {
      if (f.move.wave) {
        const age = f.t - f.move.startup, x = f.x + f.face * (50 + age * f.move.wave);
        if (age === 0) { Sound.quake(); this.shakeCam(520, 0.01); this.burst('ring', f.x + f.face * 50, GROUND, f.c.color, 0.3, 2.2, 420); }
        if (age % 2 === 0 && x > 0 && x < STAGE_W) {
          const p = this.add.image(x, GROUND + 12, 'pillar').setOrigin(0.5, 1).setBlendMode('ADD').setDepth(13).setScale(0.8, 0.2);
          this.tweens.add({ targets: p, scaleY: 0.75 + Math.random() * 0.3, duration: 110, yoyo: true, hold: 60, onComplete: () => p.destroy() });
          this.spray(x, GROUND - 10, 4, f.c.color);
        }
      } else if (!f.rush) { this.fx.ember.setParticleTint(f.c.color); this.fx.ember.explode(7, f.x - f.face * 20, GROUND - 60 - Math.random() * 110); }
    }
    if (this.slow > 0) this.slow--;
  }
  update(_, delta) {
    this.pollControllers(delta);
    const w = this.world, paused = this.kind === 'pause' && this.items && !this.net;
    if (!paused) {
      this.acc += Math.min(delta, 100) * (this.slow > 0 ? 0.3 : 1);
      while (this.acc >= TICK) { this.acc -= TICK; const cur = this.world; if (this.net && !this.net.ready()) continue; this.tick(); if (this.world !== cur) { this.acc = 0; break; } }
    }
    if (this.net) {
      this.stall = this.net.waiting ? this.stall + delta : 0;
      this.netText.setText(this.stall > 700 ? 'Waiting for your opponent...' : '');
    } else if (this.netText.text) this.netText.setText('');
    if (this.items && (this.fpsAt = (this.fpsAt || 0) + delta) > 500) { this.fpsAt = 0; this.fpsText.setText(Math.round(this.game.loop.actualFps) + ' fps'); }
    this.views.forEach(v => v.draw(Math.min(1, this.acc / TICK)));
    const g = this.world2d; g.clear(); this.views.forEach(v => v.drawTrail(g));
    for (const s of this.world.shots) {
      const side = s.owner.side, c = s.owner.c.color; // one blade per fighter at most
      let i = this.shotImgs.get(side); if (!i) { i = this.add.image(0, 0, 'blade' + c).setBlendMode('ADD').setDepth(15); this.shotImgs.set(side, i); }
      i.setPosition(s.x, GROUND - s.y).setFlipX(s.dir < 0).setScale((1 + 0.08 * Math.sin(s.t / 2)) / Q, 1.15 / Q);
      if (!paused) { this.fx.ember.setParticleTint(c); this.fx.ember.explode(1, s.x - s.dir * 20, GROUND - s.y + (Math.random() - 0.5) * 70); }
    }
    for (const [s, i] of this.shotImgs) if (!this.world.shots.some(q => q.owner.side === s)) { i.destroy(); this.shotImgs.delete(s); }
    if (this.mode === 'fight') {
      const cam = this.cameras.main, to = Phaser.Math.Clamp((this.world.a.x + this.world.b.x) / 2 - 640, 0, STAGE_W - 1280);
      cam.scrollX += (to - cam.scrollX) * Math.min(1, delta / 110); this.drawHud();
    }
  }
}

window.GAME = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: Math.round(1280 * Q), height: Math.round(720 * Q), backgroundColor: '#0b0620', banner: false,
  powerPreference: 'high-performance', antialias: true, audio: { noAudio: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }, scene: Game,
});

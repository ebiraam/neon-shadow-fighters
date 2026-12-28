// Draws a fighter: turns a pose into joints, then paints a dark body with a neon edge.
const FW = 680, FH = 480, FX = 340, FY = 400; // canvas size, and where the feet are in it
const css = (n, a = 1) => `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
const shade = (n, k) => `rgb(${(n >> 16 & 255) * k | 0},${(n >> 8 & 255) * k | 0},${(n & 255) * k | 0})`;
// Graphics quality. "high" matches the screen's resolution; "fast" renders at 720p.
let GFX = 'high'; try { GFX = localStorage.getItem('nsf-graphics') === 'fast' ? 'fast' : 'high'; } catch (e) { /* storage off */ }
const Q = GFX === 'fast' ? 1 : Math.min(2, Math.max(1, Math.round(Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) / 1280 * 4) / 4));
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

class FighterView {
  constructor(scene, f, key) {
    this.f = f; this.scene = scene;
    this.pose = f.c.idle.slice(); this.hip = 98; this.trail = []; this.cloth = null; this.flash = 0; this.tick = 0; this.shake = 0; this.off = 0;
    this.glow = scene.add.image(0, GROUND + 6, 'soft').setTint(f.c.color).setBlendMode('ADD').setAlpha(0.3).setDepth(8);
    this.make(key);
  }
  // Slow path, for browsers without WebGL: paint on a canvas and copy it to the screen.
  make(key) {
    const { scene } = this;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    this.tex = scene.textures.createCanvas(key, FW, FH); this.g = this.tex.getContext();
    this.refl = scene.add.image(0, 0, key).setOrigin(FX / FW, 1 - FY / FH).setFlipY(true).setAlpha(0.2).setDepth(9).setScale(1, 0.62);
    this.img = scene.add.image(0, 0, key).setOrigin(FX / FW, FY / FH).setDepth(12);
  }
  dim(on) { this.img.setAlpha(on ? 0.6 : 1); }
  destroy() { this.refl.destroy(); this.img.destroy(); this.glow.destroy(); }

  target(w) {
    const f = this.f, c = f.c, P = POSES, s = Math.sin(this.tick / 14);
    if (f.state === 'attack') {
      const m = f.move, ph = f.phase;
      if (f.rush) { const c4 = [c.moves.punch.hit, c.moves.punch2.hit, c.moves.kick.hit, c.moves.punch2.hit]; return [c4[f.rush.n % 4], 0.7]; }
      if (f.finished && f.t < m.startup + m.active + 14) return [m.finish, 0.7];
      if (ph === 'startup' && f.t < m.startup - 1) return [m.wind, f.t > m.startup - 3 ? 0.6 : 0.4];
      if (ph !== 'recovery' || f.t < m.startup + m.active + 3) return [m.hit, 0.72];
      return [m.air ? P.jumpDown : m === c.moves.cpunch || m === c.moves.ckick ? P.crouch : c.idle, 0.2];
    }
    if ((w.phase === 'ko' && w.t > 40 || w.phase === 'match') && !w.still && f === w.lastWinner && f.grounded)
      return [f.id === 'kaze' ? [-4, -8, 168, 176, 14, 60, 14, -4, -14, -22] : [-6, -10, 104, 190, -96, -180, 24, -4, -24, -30], 0.12];
    switch (f.state) {
      case 'walk': {
        const a = f.walkT, i = c.idle, big = c.build.scale > 1.05 ? 24 : 30;
        const leg = q => { const th = 6 + big * Math.sin(q); return [th, th - 16 - 34 * Math.max(0, Math.cos(q))]; };
        const [x, y] = leg(a), [u, v] = leg(a + Math.PI);
        return [[i[0] + (f.walkDir > 0 ? 5 : -7), i[1], i[2] - 8 * Math.sin(a), i[3], i[4] + 8 * Math.sin(a), i[5], x, y, u, v], 0.4];
      }
      case 'crouch': return [P.crouch.map((v, i) => i > 1 && i < 6 ? v + s * 2 : v), 0.38];
      case 'jump': return [f.vy > 2 ? P.jumpUp : P.jumpDown, 0.25];
      case 'land': return [P.land, 0.5];
      case 'hit': return [f.lowHit ? P.hitLow : P.hitHigh, 0.55];
      case 'block': return [f.held.d ? P.blockLow : P.blockHigh, 0.6];
      case 'down': case 'ko': return [f.grounded ? P.lie : P.fall, 0.25];
      case 'getup': return [f.t < 11 ? P.getup : P.crouch, 0.25];
    }
    return [c.idle.map((v, i) => v + (i === 0 ? s * 1.6 : i > 1 && i < 6 ? s * 3.5 : 0)), 0.22];
  }

  joints() {
    const p = this.pose, k = this.f.c.build.scale, R = Math.PI / 180;
    const go = (o, a, l) => [o[0] + Math.sin(a * R) * l * k, o[1] + Math.cos(a * R) * l * k];
    const hip = [0, 0], sh = [Math.sin(p[0] * R) * 66 * k, -Math.cos(p[0] * R) * 66 * k];
    const hr = this.f.c.build.head, head = [sh[0] + Math.sin(p[1] * R) * (hr + 11) * k, sh[1] - Math.cos(p[1] * R) * (hr + 11) * k];
    const j = { hip, sh, head };
    j.afE = go(sh, p[2], 38); j.af = go(j.afE, p[3], 40); j.abE = go(sh, p[4], 38); j.ab = go(j.abE, p[5], 40);
    j.lfK = go(hip, p[6], 52); j.lf = go(j.lfK, p[7], 52); j.lbK = go(hip, p[8], 52); j.lb = go(j.lbK, p[9], 52);
    return j;
  }

  // Runs once per simulation step.
  step(w) {
    const f = this.f; this.tick++; this.old = this.j && { j: this.j, x: this.x1, y: this.y1, cloth: this.cloth.map(p => [p[0], p[1]]) };
    this.off *= 0.78; if (Math.abs(this.off) > 160 || Math.abs(this.off) < 0.2) this.off = 0;
    // Poses keep moving during the short freeze on impact, so the blow reads as fully extended.
    this.shake = w.stop > 0 && (f.state === 'hit' || f.state === 'down' || f.state === 'ko') ? w.stop : 0; if (this.flash > 0) this.flash--;
    const [t, r] = this.target(w);
    for (let i = 0; i < 10; i++) this.pose[i] += (t[i] - this.pose[i]) * r;
    const j = this.j = this.joints(), lw = f.c.build.limb / 2;
    let want = 98 * f.c.build.scale, rate = 0.3;
    if (f.grounded) {
      rate = 0.75;
      want = Math.max(j.lf[1] + lw, j.lb[1] + lw, j.lfK[1] + lw, j.lbK[1] + lw, f.c.build.torso / 2, j.sh[1] + f.c.build.torso / 2, j.head[1] + 14);
    }
    this.hip += (want - this.hip) * rate;
    for (const n in j) j[n] = [j[n][0] * f.face, j[n][1] - this.hip];
    // Weapon trail
    if (f.state === 'attack' && f.t >= f.move.startup - 2 && f.t <= f.move.startup + f.move.active + 1) {
      const q = j[f.move.limb]; this.trail.push([f.x + q[0], GROUND - f.y + q[1]]); if (this.trail.length > 9) this.trail.shift();
    } else this.trail.shift();
    // Scarf (Kaze) or mane (Oni): a short chain that follows the neck
    const n = f.id === 'kaze' ? 9 : 6, seg = f.id === 'kaze' ? 13 : 9;
    const ax = f.x + j.sh[0] - 5 * f.face, ay = GROUND - f.y + j.sh[1] - 6;
    if (!this.cloth || Math.abs(this.cloth[0][0] - ax) > 200) this.cloth = Array.from({ length: n }, (_, i) => [ax - f.face * i * seg, ay + i * 3, ax - f.face * i * seg, ay + i * 3]);
    const C = this.cloth;
    for (let i = 1; i < n; i++) {
      const c = C[i], vx = (c[0] - c[2]) * 0.86, vy = (c[1] - c[3]) * 0.86; c[2] = c[0]; c[3] = c[1];
      c[0] += vx - f.face * 0.55 + Math.sin(this.tick / 9 + i) * 0.22; c[1] += vy + 0.32 + Math.sin(this.tick / 7 + i * 0.9) * 0.34;
    }
    C[0][0] = ax; C[0][1] = ay;
    for (let q = 0; q < 3; q++) for (let i = 1; i < n; i++) {
      const a = C[i - 1], b = C[i], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, e = (d - seg) / d;
      b[0] -= dx * e; b[1] -= dy * e; b[1] = Math.min(b[1], GROUND - 3);
    }
    this.x1 = f.x; this.y1 = f.y;
  }

  draw() {
    const f = this.f, g = this.g, j = this.j, b = f.c.build, k = b.scale; if (!j) return;
    const col = css(f.c.color), acc = css(f.c.accent), hurt = this.flash > 0, dark = hurt ? '#ffffff' : '#0a0714';
    const jx = this.shake ? (Math.random() - 0.5) * 9 : 0, y = GROUND - f.y;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, FW, FH);
    g.setTransform(1, 0, 0, 1, FX, FY); g.lineCap = g.lineJoin = 'round';
    const L = b.limb, legW = L * 1.18;
    const line = (pts, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
    const dot = (p, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.fill(); };
    const foot = (kn, an) => { // toe points forward, at a right angle to the shin
      const dx = an[0] - kn[0], dy = an[1] - kn[1], d = Math.hypot(dx, dy) || 1; return [an[0] + dy / d * 17 * k * f.face, an[1] - dx / d * 17 * k * f.face];
    };
    const tf = foot(j.lfK, j.lf), tb = foot(j.lbK, j.lb);
    // Torso outline: wide at the shoulders, narrow at the waist
    const nx = -(j.sh[1] - j.hip[1]) / (66 * k), ny = (j.sh[0] - j.hip[0]) / (66 * k), T = b.torso * 0.5 - 7, W = T * 0.52;
    const torso = [[j.sh[0] - nx * T, j.sh[1] - ny * T], [j.sh[0] + nx * T, j.sh[1] + ny * T], [j.hip[0] + nx * W, j.hip[1] + ny * W], [j.hip[0] - nx * W, j.hip[1] - ny * W]];
    const body = (grow, c) => { g.fillStyle = g.strokeStyle = c; g.lineWidth = 14 + grow; g.beginPath(); torso.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); g.stroke(); };
    const parts = [
      (e, c) => { line([j.sh, j.abE, j.ab], L + e, c); dot(j.ab, b.fist + e / 2, c); },
      (e, c) => { line([j.hip, j.lbK, j.lb], legW + e, c); line([j.lb, tb], L * 0.8 + e, c); },
      (e, c) => { line([j.sh, j.head], 13 * k + e, c); body(e, c); },
      (e, c) => { line([j.hip, j.lfK, j.lf], legW + e, c); line([j.lf, tf], L * 0.8 + e, c); },
      (e, c) => { this.headShape(g, j, e, c, k); },
      (e, c) => { line([j.sh, j.afE, j.af], L + e, c); dot(j.af, b.fist + e / 2, c); },
    ];
    const cloth = () => {
      const C = this.cloth, pts = C.map(p => [p[0] - f.x, p[1] - y]);
      for (let i = 1; i < pts.length; i++) {
        const u = 1 - i / pts.length;
        line([pts[i - 1], pts[i]], (f.id === 'kaze' ? 5 + 7 * u : 6 + 18 * u), shade(f.c.color, f.id === 'kaze' ? 0.4 + 0.6 * u : 0.3 + 0.35 * u));
      }
    };
    g.shadowColor = col; g.shadowBlur = 22; cloth(); parts.forEach(p => p(5, col)); g.shadowBlur = 0;
    parts.forEach(p => { p(4, css(f.c.color, 0.6)); p(0, dark); });
    if (hurt) { this.place(jx, y); return; }
    // Glowing details
    g.shadowColor = col; g.shadowBlur = 10;
    const mix = (a, c, t) => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    const band = (a, c, t, w) => { const m = mix(a, c, t), n = mix(a, c, t + 0.1); g.lineCap = 'butt'; line([m, n], w, col); g.lineCap = 'round'; };
    band(j.afE, j.af, 0.62, L); band(j.abE, j.ab, 0.62, L); band(j.lfK, j.lf, 0.72, legW); band(j.lbK, j.lb, 0.72, legW);
    line([mix(torso[3], torso[0], 0.12), mix(torso[2], torso[1], 0.12)], 5, col);
    if (f.id === 'oni') line([mix(torso[1], torso[2], 0.15), mix(torso[0], torso[3], 0.55)], 3, css(f.c.color, 0.8));
    const a = Math.atan2(j.head[0] - j.sh[0], -(j.head[1] - j.sh[1]));
    g.save(); g.translate(j.head[0], j.head[1]); g.rotate(a); g.scale(f.face, 1);
    if (f.state !== 'ko') { g.strokeStyle = acc; g.lineWidth = 4; g.beginPath(); g.moveTo(4 * k, -3 * k); g.lineTo(13 * k, f.id === 'oni' ? 0 : -2 * k); g.stroke(); }
    if (f.id === 'oni') { g.lineWidth = 2.5; g.strokeStyle = acc; g.beginPath(); g.moveTo(8, 10); g.lineTo(11, 5); g.lineTo(14, 10); g.stroke(); }
    else { g.lineWidth = 5; g.strokeStyle = col; g.beginPath(); g.moveTo(-14, -9); g.lineTo(13, -10); g.stroke(); }
    g.restore(); g.shadowBlur = 0;
    this.place(jx, y);
  }
  headShape(g, j, e, c, k) {
    const f = this.f, r = f.c.build.head * k, a = Math.atan2(j.head[0] - j.sh[0], -(j.head[1] - j.sh[1]));
    g.save(); g.translate(j.head[0], j.head[1]); g.rotate(a); g.scale(f.face, 1); g.fillStyle = g.strokeStyle = c; g.lineWidth = Math.max(0.01, e);
    const poly = p => { g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q[0] * r, q[1] * r) : g.moveTo(q[0] * r, q[1] * r)); g.closePath(); g.fill(); if (e) g.stroke(); };
    g.beginPath(); g.ellipse(0, 0, r * 0.94 + e / 2, r + e / 2, 0, 0, 7); g.fill();
    if (f.id === 'oni') {
      poly([[0.1, -0.8], [0.72, -0.62], [1.15, -1.75]]); poly([[-0.6, -0.72], [-0.05, -0.92], [0.1, -1.95]]);
      poly([[0.2, 0.5], [0.95, 0.2], [0.75, 1.15], [0, 1]]); poly([[-0.4, -0.9], [-1.5, -0.6], [-1.05, 0], [-1.6, 0.55], [-0.5, 0.95]]);
    } else poly([[0.75, -0.65], [0.7, -1.35], [0.15, -1.05], [-0.15, -1.65], [-0.5, -1.05], [-1.25, -1.3], [-0.95, -0.55], [-1.5, -0.25], [-0.7, 0.3]]);
    g.restore();
  }
  place(jx, y) {
    this.tex.refresh(); this.put(this.f.x + this.off + jx, GROUND - y);
  }
  put(x, h) { // h = height above the roof
    this.img.setPosition(x, GROUND - h); this.refl.setPosition(x, GROUND + 5 + h * 0.62);
    const s = Math.max(0.35, 1 - h / 330); this.glow.setPosition(x, GROUND + 6).setScale(2.1 * s, 0.26 * s);
  }
  drawTrail(g) {
    const t = this.trail, n = t.length, c = this.f.c;
    for (let i = 1; i < n; i++) {
      const u = i / n;
      g.lineStyle(c.build.limb * 2.1 * u, c.color, 0.3 * u); g.lineBetween(t[i - 1][0], t[i - 1][1], t[i][0], t[i][1]);
      g.lineStyle(c.build.limb * 0.7 * u, 0xffffff, 0.75 * u); g.lineBetween(t[i - 1][0], t[i - 1][1], t[i][0], t[i][1]);
    }
  }
}

// Fast path: the graphics card draws the fighter from about 40 rounded shapes.
// Edges and glow are computed per pixel, so they stay sharp at any size.
const SHAPES = 40;
const FIGURE_FRAG = `
precision highp float;
uniform vec4 uA[${SHAPES}];   // line from xy to zw
uniform vec4 uB[${SHAPES}];   // start radius, end radius, layer (-1 = end of list)
uniform vec3 uColor, uAccent;
uniform float uFade, uFlip, uPx, uHurt;
varying vec2 fragCoord;
float cover(float d) { return clamp(0.5 - d / uPx, 0.0, 1.0); }
void main() {
  float top = ${FH}.0 - fragCoord.y;
  vec2 p = vec2(fragCoord.x - ${FX}.0, uFlip > 0.5 ? ${FH - FY}.0 - top : top - ${FY}.0);
  float layer = -1.0, d = 1e4, all = 1e4, cov = 0.0; vec3 col = vec3(0.0);
  for (int i = 0; i < ${SHAPES}; i++) {
    float g = uB[i].z;
    if (g != layer) {
      if (layer > 7.5) {                       // glowing details, only on the body
        vec3 c = layer > 8.5 ? uAccent : uColor;
        col += uColor * 0.4 * exp(-max(d, 0.0) / 3.5) * cov * (1.0 - uHurt);
        col = mix(col, c, cover(d) * cov * (1.0 - uHurt));
      } else if (layer > 0.5) {                // body part: neon edge, dark inside with a soft rim
        float edge = cover(d - 2.6);
        vec3 body = vec3(0.036, 0.024, 0.075) + uColor * 0.30 * smoothstep(-10.0, 0.0, d);
        col = mix(col, uColor * 0.82, edge); col = mix(col, mix(body, vec3(1.0), uHurt), cover(d));
        cov = max(cov, edge); all = min(all, d - 2.6);
      } else if (layer > -0.5) {               // scarf or mane
        float a = cover(d); col = mix(col, uColor * 0.78, a); cov = max(cov, a); all = min(all, d);
      }
      d = 1e4; layer = g;
    }
    if (g < 0.0) break;
    vec2 a = uA[i].xy, ba = uA[i].zw - a, pa = p - a;
    float h = clamp(dot(pa, ba) / max(dot(ba, ba), 0.001), 0.0, 1.0);
    d = min(d, length(pa - ba * h) - mix(uB[i].x, uB[i].y, h));
  }
  col = mix(col, uColor + 0.35, 0.65 * smoothstep(2.2, 0.0, abs(all + 1.2)) * cov);
  float o = max(all, 0.0), glow = 0.62 * exp(-o / 6.0) + 0.24 * exp(-o / 22.0);
  float fade = uFade * (uFlip > 0.5 ? clamp(1.0 + p.y / 250.0, 0.0, 1.0) : 1.0);
  gl_FragColor = vec4(col * cov + uColor * glow * (1.0 - cov), cov + 0.22 * glow * (1.0 - cov)) * fade;
}`;

class ShaderFighterView extends FighterView {
  make() {
    const v3 = n => ({ x: (n >> 16 & 255) / 255, y: (n >> 8 & 255) / 255, z: (n & 255) / 255 }), c = this.f.c;
    this.A = new Float32Array(SHAPES * 4); this.B = new Float32Array(SHAPES * 4); this.h = { type: '1f', value: 0 };
    const make = (flip, fade, depth) => {
      const base = new Phaser.Display.BaseShader('figure', FIGURE_FRAG, undefined, {
        uA: { type: '4fv', value: this.A }, uB: { type: '4fv', value: this.B }, uColor: { type: '3f', value: v3(c.color) }, uAccent: { type: '3f', value: v3(c.accent) },
        uFade: { type: '1f', value: fade }, uFlip: { type: '1f', value: flip }, uPx: { type: '1f', value: 1.3 / Q }, uHurt: { type: '1f', value: 0 } });
      const s = this.scene.add.shader(base, 0, 0, FW, FH).setOrigin(FX / FW, flip ? 1 - FY / FH : FY / FH).setDepth(depth);
      s.blendMode = Phaser.BlendModes.NORMAL;
      s.uniforms.uA.value = this.A; s.uniforms.uB.value = this.B; return s; // both copies share one list
    };
    this.refl = make(1, 0.34, 9).setScale(1, 0.62); this.img = make(0, 1, 12);
  }
  dim(on) { this.img.setUniform('uFade.value', on ? 0.6 : 1); }

  // t = how far we are between the last two steps, so motion is smooth on 120 and 144 Hz screens too.
  draw(t = 1) {
    const f = this.f, b = f.c.build, k = b.scale; if (!this.j) return;
    const o = this.old && Math.abs(this.old.x - f.x) < 60 ? this.old : null, L = (a, c) => a + (c - a) * t;
    const x = o ? L(o.x, f.x) : f.x, y = o ? L(o.y, f.y) : f.y, j = {};
    for (const n in this.j) j[n] = o ? [L(o.j[n][0], this.j[n][0]), L(o.j[n][1], this.j[n][1])] : this.j[n];
    let n = 0; const A = this.A, B = this.B;
    const add = (g, p, q, r1, r2 = r1) => { if (n >= SHAPES - 1) return; A.set([p[0], p[1], q[0], q[1]], n * 4); B.set([r1, r2, g, 0], n * 4); n++; };
    const mix = (p, q, u) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u];
    const kaze = f.id === 'kaze', arm = b.limb / 2, leg = arm * 1.18, r = b.head * k;
    const foot = (kn, an) => { const dx = an[0] - kn[0], dy = an[1] - kn[1], d = Math.hypot(dx, dy) || 1; return [an[0] + dy / d * 17 * k * f.face, an[1] - dx / d * 17 * k * f.face]; };
    const C = this.cloth.map((p, i) => o ? [L(o.cloth[i][0], p[0]) - x, L(o.cloth[i][1], p[1]) - (GROUND - y)] : [p[0] - x, p[1] - (GROUND - y)]);
    const wide = i => kaze ? 6.5 - 5 * i / C.length : 12 - 9 * i / C.length;
    for (let i = 1; i < C.length; i++) add(0, C[i - 1], C[i], wide(i - 1), wide(i));
    add(1, j.sh, j.abE, arm * 1.12, arm * 0.9); add(1, j.abE, j.ab, arm * 0.95, arm * 0.85); add(1, j.ab, j.ab, b.fist);
    add(2, j.hip, j.lbK, leg * 1.18, leg * 0.92); add(2, j.lbK, j.lb, leg, leg * 0.78); add(2, j.lb, foot(j.lbK, j.lb), arm * 0.85, arm * 0.65);
    const waist = (b.torso * 0.5 - 7) * 0.52 + 6, chest = mix(j.hip, j.sh, 0.84);
    add(3, j.hip, chest, waist, b.torso * 0.5 - 1); add(3, j.sh, j.head, 6.5 * k);
    add(4, j.hip, j.lfK, leg * 1.18, leg * 0.92); add(4, j.lfK, j.lf, leg, leg * 0.78); add(4, j.lf, foot(j.lfK, j.lf), arm * 0.85, arm * 0.65);
    const a = Math.atan2(j.head[0] - j.sh[0], -(j.head[1] - j.sh[1])), ca = Math.cos(a), sa = Math.sin(a);
    const H = (u, v) => { u *= r * f.face; v *= r; return [j.head[0] + u * ca - v * sa, j.head[1] + u * sa + v * ca]; };
    add(5, j.head, j.head, r * 0.97);
    const spikes = kaze ? [[0.35, -0.5, 0.75, -1.4, 0.36], [-0.05, -0.55, -0.15, -1.7, 0.4], [-0.4, -0.4, -1.25, -1.35, 0.4], [-0.5, -0.1, -1.55, -0.3, 0.36]]
      : [[0.45, -0.6, 1.15, -1.8, 0.24], [-0.25, -0.7, 0.05, -2, 0.24], [-0.5, -0.2, -1.55, -0.6, 0.5], [-0.5, 0.3, -1.6, 0.6, 0.5], [0.35, 0.55, 0.5, 0.75, 0.45]];
    for (const [u, v, p, q, w] of spikes) add(5, H(u, v), H(p, q), w * r, kaze || w < 0.45 ? (w === 0.45 ? 0.3 * r : 0.8) : w === 0.45 ? 0.35 * r : 1);
    add(6, j.sh, j.afE, arm * 1.12, arm * 0.9); add(6, j.afE, j.af, arm * 0.95, arm * 0.85); add(6, j.af, j.af, b.fist);
    // Details: wrist and ankle bands, belt, headband or sash, eyes
    const band = (p, q, u, w, g) => { const m = mix(p, q, u), dx = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dx, dy) || 1; add(g, [m[0] - dy / d * w, m[1] + dx / d * w], [m[0] + dy / d * w, m[1] - dx / d * w], 2.4); };
    band(j.afE, j.af, 0.7, arm * 0.7, 8); band(j.lfK, j.lf, 0.8, leg * 0.62, 8); band(j.hip, j.sh, 0.13, waist * 0.8, 8);
    if (kaze) add(8, H(-0.85, -0.5), H(0.8, -0.55), 2.6); else add(8, [j.sh[0] - 8 * f.face, j.sh[1] + 10], mix(j.hip, j.sh, 0.3), 1.6);
    if (f.state !== 'ko') add(9, H(0.3, -0.15), H(0.82, kaze ? -0.1 : 0.02), 2.1);
    B[n * 4 + 2] = -1;
    const jx = this.shake && !REDUCED ? (Math.random() - 0.5) * 9 : 0, hurt = this.flash > 0 ? 1 : 0;
    this.img.uniforms.uHurt.value = this.refl.uniforms.uHurt.value = hurt;
    this.put(x + this.off + jx, y);
  }
}

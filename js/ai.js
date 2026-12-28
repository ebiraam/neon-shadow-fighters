// Computer opponent. It presses the same buttons a player does.
const LEVELS = {
  easy:   { think: 26, block: 0.22, smart: 0.3, attack: 0.38, combo: 0.15, react: 12 },
  normal: { think: 16, block: 0.52, smart: 0.6, attack: 0.6,  combo: 0.5,  react: 7 },
  hard:   { think: 9,  block: 0.8,  smart: 0.88, attack: 0.78, combo: 0.9, react: 4 },
};
class AI {
  constructor(level) { this.L = LEVELS[level]; this.wait = 0; this.plan = {}; this.seen = null; this.guard = 0; this.comboRoll = null; }
  chance(p) { return Math.random() < p; }
  think(me, foe, w) {
    const L = this.L, out = { ...NO_INPUT }, dir = foe.x >= me.x ? 1 : -1, dist = Math.abs(foe.x - me.x);
    const fwd = dir > 0 ? 'r' : 'l', back = dir > 0 ? 'l' : 'r';

    // Notice a new attack, then decide once whether to block it.
    const shot = foe.shot, threat = foe.state === 'attack' && !foe.move.projectile ? foe.move : shot;
    if (threat && threat !== this.seen) {
      this.seen = threat; this.guard = this.chance(L.block) ? 1 : 0;
      this.guardLow = this.chance(L.smart); this.jumpShot = this.chance(0.35); this.reactAt = w.t + L.react;
    }
    if (!threat) this.seen = null;
    if (threat && this.guard && w.t >= this.reactAt) {
      if (shot === threat) {
        const gap = (me.x - shot.x) * shot.dir;
        if (gap > 0 && gap < 210) {
          if (me.id === 'oni' && this.guardLow && gap > 120) { out.s = 1; return out; }
          if (this.jumpShot && gap > 120 && me.free) { out.u = 1; out[fwd] = 1; return out; }
          out[back] = 1; return out;
        }
      } else if (dist < 210 || foe.move.super || foe.move.dash && dist < 420) {
        out[back] = 1;
        out.d = (foe.move.level === 'low') === this.guardLow ? 1 : 0;
        if (foe.move.level === 'mid') out.d = 0;
        return out;
      }
    }

    // Continue a combo after a clean hit.
    if (me.state === 'attack' && me.landed) {
      if (this.comboRoll !== me.move) { this.comboRoll = me.move; this.go = this.chance(L.combo); }
      if (this.go && foe.state === 'hit' && me.t === me.move.startup + 2) {
        const n = me.moveName;
        if (me.meter >= METER && (n === 'kick' || n === 'cpunch' || n === 'punch2')) out.x = 1;
        else if (n === 'punch') out[this.chance(0.7) ? 'p' : 'k'] = 1;
        else if (n === 'kick' || n === 'cpunch' && this.chance(0.4)) out.s = 1;
        else { out.k = 1; out.d = n === 'cpunch' || this.chance(0.35) ? 1 : 0; }
      }
      return out;
    }
    if (me.state === 'jump') { if (dist < 150 && me.vy < 2 && this.chance(0.3)) out.k = 1; return out; }
    if (!me.free) return out;

    if (--this.wait <= 0) {
      this.wait = L.think * (0.6 + Math.random() * 0.8);
      const p = this.plan = {}, r = Math.random();
      if (me.meter >= METER && !foe.safe && foe.y <= 0 && dist < 300 && this.chance(L.smart * (foe.state === 'attack' ? 0.5 : 0.12))) p.tap = 'x';
      else if (foe.y > 30 && dist < 190 && this.chance(L.smart)) p.tap = 'k';
      else if (foe.safe) p.hold = dist < 170 ? back : dist > 260 ? fwd : '';
      else if (dist < 150) {
        if (this.chance(L.attack)) {
          p.tap = r < 0.45 ? 'p' : r < 0.75 ? 'k' : r < 0.95 ? 'p' : 's';
          p.d = r > 0.6 && r < 0.95;
        } else p.hold = r < 0.6 ? back : '';
      } else if (dist < 330) {
        if (r < 0.62) p.hold = fwd;
        else if (r < 0.74) { p.hold = fwd; p.jump = 1; }
        else if (r < 0.74 + 0.14 * L.attack) p.tap = 's';
        else p.hold = r > 0.93 ? back : '';
      } else {
        if (me.id === 'kaze' && r < 0.4 * L.attack + 0.1) p.tap = 's';
        else if (r < 0.88) p.hold = fwd;
        else { p.hold = fwd; p.jump = 1; }
      }
    }
    const p = this.plan;
    if (p.hold) out[p.hold] = 1;
    if (p.d) out.d = 1;
    if (p.jump) { out.u = 1; p.jump = 0; }
    if (p.tap) { out[p.tap] = 1; p.tap = ''; }
    // Do not walk past punching range.
    if (p.hold === fwd && dist < 110) out[fwd] = 0;
    return out;
  }
}

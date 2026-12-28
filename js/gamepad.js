// Game controllers (Xbox, PlayStation, Switch and others the browser knows).
// Buttons by position: bottom = jump, left = punch, top = kick, right = special, right shoulder = super.
const PAD_BUTTONS = { 0: 'jump', 1: 's', 2: 'p', 3: 'k', 5: 'x', 7: 'x', 9: 'start', 12: 'u', 13: 'd', 14: 'l', 15: 'r' };
const PAD_LABELS = [ // names printed on the controller, in the order: bottom, right, left, top, shoulder
  [/054c|playstation|dualsense|dualshock|^wireless controller/i, ['✕', '○', '□', '△', 'R1']],
  [/057e|nintendo|joy-?con|switch/i, ['B', 'A', 'Y', 'X', 'R']],
  [/./, ['A', 'B', 'X', 'Y', 'RB']],
];

class Controllers {
  constructor() { this.known = new Map(); this.list = []; }
  // Reads every controller. Each entry: { held, hit (pressed just now), repeat (for menus), labels, raw }.
  poll(ms) {
    let raw = []; try { raw = [...(navigator.getGamepads() || [])].filter(p => p && p.connected); } catch (e) { /* this page may not use controllers */ }
    for (const i of this.known.keys()) if (!raw.some(p => p.index === i)) this.known.delete(i);
    this.list = raw.map(p => {
      if (!this.known.has(p.index)) this.known.set(p.index, { down: new Set(), muted: new Set(), time: {}, labels: (PAD_LABELS.find(([r]) => r.test(p.id || '?')) || PAD_LABELS[2])[1] });
      const c = this.known.get(p.index), now = new Set();
      for (const b in PAD_BUTTONS) { const q = p.buttons[b]; if (q && (q.pressed || q.value > 0.4)) now.add(PAD_BUTTONS[b]); }
      const x = p.axes[0] || 0, y = p.axes[1] || 0, was = c.down, edge = (k, n) => was.has(k) ? n - 0.12 : n; // a little slack stops flicker
      if (x < -edge('l', 0.42)) now.add('l'); if (x > edge('r', 0.42)) now.add('r');
      if (y < -edge('u', 0.6)) now.add('u'); if (y > edge('d', 0.5)) now.add('d');
      c.hit = [...now].filter(k => !was.has(k)); c.repeat = [];
      for (const k of now) { c.time[k] = was.has(k) ? c.time[k] + ms : 0; if ('lrud'.includes(k) && c.time[k] > 420) { c.time[k] -= 130; c.repeat.push(k); } }
      for (const k of c.muted) if (!now.has(k)) c.muted.delete(k);
      c.down = now; c.held = [...now].filter(k => !c.muted.has(k)); c.raw = p; return c;
    });
    return this.list;
  }
  // Buttons held while a menu closes do nothing in the fight until they are let go.
  mute() { for (const c of this.list) c.muted = new Set(c.down); }
  static rumble(c, ms, strong) {
    try { const v = c.raw.vibrationActuator; if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: Math.min(1, strong * 1.3) }).catch(() => {}); } catch (e) { /* no motor */ }
  }
}

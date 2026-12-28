// Checks the fight rules without graphics. Run: node tools/test.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
vm.runInThisContext(['fighters', 'sim'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n') + '\nglobalThis.G={World,METER,CHARS,NO_INPUT,STAGE_W,WALL};');
const { World, METER, NO_INPUT, STAGE_W, WALL } = G, I = o => ({ ...NO_INPUT, ...o });
const setup = (a, b, d) => { const w = new World(a, b); w.phase = 'fight'; w.t = 200; w.a.x = 850 - d / 2; w.b.x = 850 + d / 2; return w; };
const run = (w, n, a = {}, b = {}) => { for (let i = 0; i < n; i++) w.step(I(i ? { ...a, p: 0, k: 0, s: 0, x: 0 } : a), I(i ? { ...b, p: 0, k: 0, s: 0, x: 0 } : b)); };
let n = 0; const test = (name, fn) => { fn(); n++; console.log('ok  ' + name); };
const other = { kaze: 'oni', oni: 'kaze' };

for (const id of ['kaze', 'oni']) for (const delay of [1, 4, 8]) test(`${id}: punch, punch, kick, special combos (next press ${delay} frames after each hit)`, () => {
  const w = setup(id, other[id], 125); let hits = 0;
  for (const b of [{ p: 1 }, { p: 1 }, { k: 1 }, { s: 1 }]) { run(w, 1, b); for (let i = 0; i < 70 && w.a.combo === hits; i++) run(w, 1); assert.equal(w.a.combo, ++hits, `stopped at ${hits - 1}`); run(w, delay); }
});
for (const id of ['kaze', 'oni']) {
  const hp = (m, foe, pre = {}) => { const w = setup(id, other[id], 85); run(w, 3, pre, foe); run(w, 45, { ...pre, ...m }, foe); return w.b.c.hp - w.b.hp; };
  test(`${id}: standing block stops punch and kick, not the sweep`, () => { assert.equal(hp({ p: 1 }, { r: 1 }), 0); assert.equal(hp({ k: 1 }, { r: 1 }), 0); assert(hp({ k: 1 }, { r: 1 }, { d: 1 }) > 0); });
  test(`${id}: crouching block stops the sweep`, () => assert.equal(hp({ k: 1 }, { r: 1, d: 1 }, { d: 1 }), 0));
  test(`${id}: jump kick beats crouching block, not standing block`, () => {
    const go = foe => { const w = setup(id, other[id], 290); run(w, 24, { u: 1, r: 1 }, foe); run(w, 30, { k: 1 }, foe); return w.b.c.hp - w.b.hp; };
    assert(go({ d: 1, r: 1 }) > 0); assert.equal(go({ r: 1 }), 0);
  });
}
test('demon charge breaks the wind blade', () => { const w = setup('kaze', 'oni', 560); run(w, 20, { s: 1 }); let broke = 0; for (let i = 0; i < 60; i++) { w.step(NO_INPUT, I(i === 4 ? { s: 1 } : {})); broke += w.events.some(e => e.type === 'break'); } assert(broke); assert.equal(w.b.hp, w.b.c.hp); });
test('simultaneous knockouts are a draw and the round is replayed', () => { const w = setup('kaze', 'kaze', 120); w.a.hp = w.b.hp = 1; run(w, 12, { p: 1 }, { p: 1 }); assert.equal(w.phase, 'ko'); assert.equal(w.winner, null); run(w, 230); assert.equal(w.a.wins + w.b.wins, 0); assert.equal(w.round, 2); });
test('time up gives the round to the healthier fighter', () => { const w = setup('kaze', 'oni', 400); w.a.hp -= 50; w.clock = 2; run(w, 3); assert.equal(w.winner, w.b); });
test('two round wins end the match', () => { const w = setup('kaze', 'oni', 125); w.a.wins = 1; w.b.hp = 1; run(w, 260, { p: 1 }); assert.equal(w.phase, 'match'); });
test('fighters stay on the stage and never overlap when pushed into the wall', () => { const w = setup('kaze', 'oni', 200); run(w, 400, { r: 1 }, { r: 1 }); assert(w.b.x <= STAGE_W - WALL); assert(w.b.x - w.a.x > 55); });
for (const id of ['kaze', 'oni']) {
  const lost = w => w.b.c.hp - w.b.hp;
  test(`${id}: super needs a full bar, and empties it`, () => {
    const w = setup(id, other[id], 200); w.a.meter = METER - 1; run(w, 5, { x: 1 }); assert.equal(w.a.state, 'idle');
    run(w, 10); w.a.meter = METER; run(w, 5, { x: 1 }); assert.equal(w.a.moveName, 'super'); assert.equal(w.a.meter, 0);
  });
  test(`${id}: super hits for 230 to 280, and ends`, () => { const w = setup(id, other[id], 200); w.a.meter = METER; run(w, 300, { x: 1 }); assert(lost(w) >= 230 && lost(w) <= 280, 'damage ' + lost(w)); assert.equal(w.a.state, 'idle'); assert.equal(w.b.state, 'idle'); });
  test(`${id}: blocked super does only small damage`, () => { const w = setup(id, other[id], 200); w.a.meter = METER; run(w, 200, { x: 1 }, { r: 1 }); assert(lost(w) > 0 && lost(w) < 40, 'damage ' + lost(w)); });
  test(`${id}: kick into super is a combo`, () => { const w = setup(id, other[id], 125); w.a.meter = METER; run(w, 1, { k: 1 }); while (!w.a.combo) run(w, 1); run(w, 1, { x: 1 }); let best = 0; for (let i = 0; i < 200; i++) { run(w, 1); best = Math.max(best, w.a.combo); } assert.equal(best, id === 'kaze' ? 11 : 2); });
  test(`${id}: super can win the round`, () => { const w = setup(id, other[id], 200); w.a.meter = METER; w.b.hp = 40; run(w, 160, { x: 1 }); assert.equal(w.winner, w.a); });
  test(`${id}: time running out during a super ends cleanly`, () => { const w = setup(id, other[id], 110); w.a.meter = METER; w.clock = 22; run(w, 500, { x: 1 }); assert.equal(w.round, 2); assert.equal(w.a.state, 'idle'); });
}
test('the shockwave can be jumped', () => { const w = setup('oni', 'kaze', 420); w.a.meter = METER; run(w, 50, { x: 1 }); run(w, 7); run(w, 60, {}, { u: 1 }); assert.equal(w.b.hp, w.b.c.hp); });
test('fighting fills the bar, and it carries into the next round', () => { const w = setup('kaze', 'oni', 125); run(w, 30, { k: 1 }); const m = w.a.meter; assert(m > 5 && w.b.meter > 0); w.beginRound(); assert.equal(w.a.meter, m); });
console.log(n + ' checks passed');

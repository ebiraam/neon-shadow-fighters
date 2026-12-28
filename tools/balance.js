// Plays computer-vs-computer matches without graphics and prints win rates.
// Run: node tools/balance.js [matches] [fighterA fighterB levelA levelB]
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = ['fighters', 'sim', 'ai'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n');
vm.runInThisContext(src + '\nglobalThis.G={World,AI,CHARS};');
const { World, AI } = G, N = +process.argv[2] || 200;
function match(a, b, la, lb) {
  const w = new World(a, b), x = new AI(la), y = new AI(lb), s = { hits: {}, blocks: 0, maxCombo: 0, timeups: 0, frames: 0 };
  while (w.phase !== 'match' && s.frames < 60 * 60 * 15) {
    w.step(x.think(w.a, w.b, w), y.think(w.b, w.a, w)); s.frames++;
    for (const f of w.f) if (![f.x, f.y, f.vx, f.hp].every(Number.isFinite)) throw Error('bad number');
    for (const e of w.events) {
      if (e.type === 'swing') s.last = e;
      if (e.type === 'hit') s.maxCombo = Math.max(s.maxCombo, e.combo);
      if (e.type === 'block') s.blocks++;
      if (e.type === 'super') s.supers = (s.supers || 0) + 1;
      if (e.type === 'ko' && e.timeUp) s.timeups++;
      if (e.type === 'hit') s.nhits = (s.nhits || 0) + 1;
    }
    w.events.length = 0;
  }
  s.stuck = w.phase !== 'match'; s.win = w.a.wins > w.b.wins; s.rounds = w.round; return s;
}
function run(a, b, la, lb) {
  let wins = 0, r = 0, fr = 0, tu = 0, mc = 0, h = 0, bl = 0, st = 0, su = 0;
  for (let i = 0; i < N; i++) { const s = match(a, b, la, lb); wins += s.win; r += s.rounds; fr += s.frames; tu += s.timeups; mc = Math.max(mc, s.maxCombo); h += s.nhits; bl += s.blocks; su += s.supers || 0; st += s.stuck; }
  console.log(`${a}(${la}) vs ${b}(${lb}): ${(100 * wins / N).toFixed(0)}% wins | ${(fr / r / 60).toFixed(0)}s per round | timeouts ${(100 * tu / r).toFixed(0)}% | hits/round ${(h / r).toFixed(0)} blocks/round ${(bl / r).toFixed(0)} | supers/round ${(su / r).toFixed(1)} | best combo ${mc} | stuck ${st}`);
}
const pick = process.argv.slice(3); // optional: one matchup, e.g. kaze oni hard easy
if (pick.length === 4) run(...pick);
else {
  for (const l of ['easy', 'normal', 'hard']) run('kaze', 'oni', l, l);
  run('kaze', 'oni', 'hard', 'easy'); run('oni', 'kaze', 'hard', 'easy');
}

// Plays online matches between two copies of the game over a pretend bad internet
// connection, and checks both copies always agree. Run: node tools/nettest.js
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
vm.runInThisContext(['fighters', 'sim', 'net', 'ai'].map(f => fs.readFileSync(path.join(__dirname, '../js', f + '.js'), 'utf8')).join('\n') + '\nglobalThis.G={World,NetPlay,AI,CHARS,toBits,fromBits};');
const { World, NetPlay, AI, toBits, fromBits } = G;
function play({ name, delay, jitter, loss, every, startLate = 0, drift = 1, chars = ['kaze', 'oni'] }) {
  const side = i => { const w = new World(...chars), s = { w, ai: new AI('hard'), ev: [], box: [], stalls: 0, ticks: 0 }; s.net = new NetPlay(w, i, e => s.ev.push(e.type + (e.n || ''))); return s; };
  const S = [side(0), side(1)]; let ms = 0, acc = [0, 0], maxLead = 0;
  for (; ms < 1000 * 60 * 8; ms++) {
    for (const i of [0, 1]) {
      const me = S[i], foe = S[1 - i];
      if (i && ms < startLate) continue;
      if (ms % every === 0 && Math.random() >= loss) foe.box.push([ms + delay + Math.random() * jitter, JSON.stringify(me.net.message())]);
      me.box = me.box.filter(([t, m]) => { if (t > ms) return true; me.net.receive(JSON.parse(m)); return false; });
      acc[i] += i ? drift : 1;
      while (acc[i] >= 1000 / 60) {
        acc[i] -= 1000 / 60; me.ticks++;
        if (!me.net.ready()) { me.stalls++; continue; }
        const w = me.w; me.net.advance(w.phase === 'match' ? {} : me.ai.think(w.f[i], w.f[1 - i], w));
        maxLead = Math.max(maxLead, me.net.frame - me.net.remote.length);
      }
    }
    if (S.every(s => s.ev.includes('match'))) break;
  }
  assert(S.every(s => s.ev.includes('match')), name + ': match never finished');
  assert(!S[0].net.desync && !S[1].net.desync, name + ': games disagree');
  const n = Math.min(...S.map(s => s.net.checked)); const ref = new World(...chars); // replay the agreed presses
  for (let f = 0; f < n; f++) { ref.step(fromBits(S[0].net.local[f]), fromBits(S[1].net.local[f])); ref.events.length = 0; }
  let same = 0; for (const [f, h] of S[0].net.hashes) if (S[1].net.hashes.has(f)) { assert.equal(h, S[1].net.hashes.get(f)); same++; }
  assert(same > 20); for (const s of S) assert.deepEqual(s.w.f.map(f => f.wins), ref.f.map(f => f.wins));
  const key = s => s.ev.filter(e => /^(round|ko|match|fight)/.test(e)).join(); assert.equal(key(S[0]), key(S[1]));
  console.log(`ok  ${name}: ${(n / 60).toFixed(0)}s match, ${same} matching checkpoints, paused ${(100 * S[0].stalls / S[0].ticks).toFixed(1)}% / ${(100 * S[1].stalls / S[1].ticks).toFixed(1)}%, most frames guessed ${maxLead}, rewinds ${S[0].net.rollbacks}`);
}
const cases = [
  { name: 'good connection', delay: 25, jitter: 5, loss: 0, every: 16 },
  { name: 'shared room, 30 messages a second', delay: 70, jitter: 30, loss: 0, every: 33 },
  { name: 'far away', delay: 130, jitter: 40, loss: 0.02, every: 33 },
  { name: 'bad wifi, one in five messages lost', delay: 80, jitter: 90, loss: 0.2, every: 33 },
  { name: 'one side starts 2 seconds late, clock 1% fast', delay: 70, jitter: 30, loss: 0.02, every: 33, startLate: 2000, drift: 1.01 },
  { name: 'same fighter twice', delay: 70, jitter: 30, loss: 0.05, every: 33, chars: ['kaze', 'kaze'] },
];
const one = process.argv[2]; (one ? [cases[one]] : cases).forEach(play);
const w = new NetPlay(new World('kaze', 'oni'), 0, () => {}); // junk from a stranger must be ignored
for (const m of [null, 5, {}, { f: -1 }, { f: 1, v: 0, a: 0, s: 0, i: 'zz' }, { f: 1, v: 0, a: 1e9, s: 0, i: '00' }, { f: 1, v: 0, a: 0, s: 0, i: '0'.repeat(1e4) }, { f: 1, v: 0, a: 0, s: 0, i: [] }]) w.receive(m);
assert.equal(w.remote.length, 2); if (!one || one === '0') console.log('ok  junk messages are ignored');

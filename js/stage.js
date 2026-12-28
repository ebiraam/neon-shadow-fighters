// The rooftop: sky, moon, three rows of buildings, neon signs, roof and rain.
function makeTextures(s) {
  // Everything is painted at the screen's real resolution (Q), then shown at normal size.
  const tex = (key, w, h, fn, q = Q) => { const t = s.textures.createCanvas(key, Math.ceil(w * q), Math.ceil(h * q)), g = t.getContext(); g.scale(q, q); g.q = q; fn(g, w, h); t.refresh(); };
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const radial = (g, x, y, r, stops) => { const q = g.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; };

  tex('soft', 128, 128, g => { radial(g, 64, 64, 64, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 128, 128); }, 1);
  tex('spark', 32, 32, g => { radial(g, 16, 16, 16, [[0, '#fff'], [0.3, 'rgba(255,255,255,.85)'], [1, 'rgba(255,255,255,0)']]); g.fillRect(0, 0, 32, 32); }, 1);
  tex('drop', 4, 46, g => { const q = g.createLinearGradient(0, 0, 0, 46); q.addColorStop(0, 'rgba(180,215,255,0)'); q.addColorStop(1, 'rgba(200,225,255,.8)'); g.fillStyle = q; g.fillRect(1, 0, 2, 46); }, 1);
  tex('burst', 256, 256, g => {
    g.translate(128, 128); g.fillStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10 * g.q; g.beginPath();
    for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = i % 2 ? 26 : 62 + rnd() * 58; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
  }, 2);
  tex('ring', 256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 9; g.shadowColor = '#fff'; g.shadowBlur = 14 * g.q; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke(); }, 2);
  for (const k of [CHARS.kaze, CHARS.kaze.alt]) tex('blade' + k.color, 150, 150, g => {
    // Crescent: an outer arc, then a flatter curve back between its tips
    g.translate(75, 75); g.shadowColor = css(k.color); g.shadowBlur = 20 * g.q;
    for (const [c, r, inner] of [[css(k.color), 60, 12], ['#f4ffff', 54, 48]]) {
      g.fillStyle = c; g.beginPath(); g.arc(-22, 0, r, -1.25, 1.25); g.quadraticCurveTo(inner, 0, -22 + r * Math.cos(1.25), -r * Math.sin(1.25)); g.fill();
    }
  });

  tex('pillar', 120, 340, g => { // one column of Oni's shockwave, brightest at the ground
    for (const [c, w, h] of [['255,46,126', 54, 330], ['255,120,175', 34, 270], ['255,240,248', 15, 200]]) {
      const q = g.createLinearGradient(0, 340 - h, 0, 340); q.addColorStop(0, `rgba(${c},0)`); q.addColorStop(1, `rgba(${c},.95)`); g.fillStyle = q;
      g.beginPath(); g.moveTo(60 - w, 340); g.quadraticCurveTo(60 - w * 0.4, 340 - h * 0.4, 60, 340 - h); g.quadraticCurveTo(60 + w * 0.4, 340 - h * 0.4, 60 + w, 340); g.fill();
    }
  }, 1);

  tex('sky', 1280, 720, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, 600);
    [[0, '#0b0620'], [0.4, '#2b0d4e'], [0.72, '#7d1c6b'], [0.92, '#e2476f'], [1, '#ff8d62']].forEach(([o, c]) => q.addColorStop(o, c)); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(255,235,255,${0.2 + rnd() * 0.6})`; g.fillRect(rnd() * w, rnd() * 290, rnd() < 0.15 ? 3 : 1.6, 1.6); }
  });
  tex('moon', 520, 520, g => {
    radial(g, 260, 260, 260, [[0, 'rgba(255,190,220,.55)'], [0.62, 'rgba(255,140,200,.26)'], [1, 'rgba(255,120,190,0)']]); g.fillRect(0, 0, 520, 520);
    const q = g.createLinearGradient(0, 110, 0, 410); q.addColorStop(0, '#fff3e6'); q.addColorStop(1, '#ff9fb8'); g.fillStyle = q; g.beginPath(); g.arc(260, 260, 150, 0, 7); g.fill();
    g.fillStyle = 'rgba(214,96,140,.22)'; for (const [x, y, r] of [[210, 215, 34], [305, 190, 20], [320, 290, 42], [230, 320, 24], [180, 275, 14], [265, 250, 12]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  });

  const city = (key, w, base, lo, hi, minW, maxW, body, lights, density) => tex(key, w, 640, g => {
    let x = -20;
    while (x < w) {
      const bw = minW + rnd() * (maxW - minW), bh = lo + rnd() * (hi - lo), y = 640 - base - bh;
      const q = g.createLinearGradient(0, y, 0, 640); q.addColorStop(0, body[0]); q.addColorStop(1, body[1]); g.fillStyle = q;
      g.fillRect(x, y, bw, 640 - y);
      const top = rnd();
      if (top < 0.35) { g.fillRect(x + bw * 0.2, y - 22, bw * 0.45, 24); }
      else if (top < 0.6) { g.fillRect(x + bw / 2 - 2, y - 60, 4, 62); g.fillStyle = '#ff5470'; g.fillRect(x + bw / 2 - 3, y - 63, 6, 6); }
      const cw = 9, chh = 13;
      for (let i = x + 9; i < x + bw - 12; i += cw + 7) for (let k = y + 14; k < 640; k += chh + 9)
        if (rnd() < density) { g.globalAlpha = 0.35 + rnd() * 0.6; g.fillStyle = lights[rnd() * lights.length | 0]; g.fillRect(i, k, cw, chh); }
      g.globalAlpha = 1; x += bw + (rnd() < 0.3 ? 12 : 0);
    }
  });
  city('far', 1360, 0, 160, 390, 50, 120, ['#5a1b66', '#8f2c6c'], ['#ffb27a', '#ff86a8'], 0.2);
  city('mid', 1460, 0, 110, 360, 80, 170, ['#2c0f4b', '#501a5e'], ['#ffd08a', '#ff7eb0', '#7fe9ff'], 0.26);
  city('near', 1560, 0, 60, 250, 130, 240, ['#140826', '#250d3c'], ['#ffd98f', '#8beeff', '#ff8fc0'], 0.2);

  const sign = (key, txt, w, h, col, size, vertical) => tex(key, w + 60, h + 60, g => {
    g.translate(30, 30); g.fillStyle = 'rgba(10,4,22,.92)'; g.fillRect(0, 0, w, h);
    g.shadowColor = col; g.shadowBlur = 22 * g.q; g.strokeStyle = col; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10); g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#fff'; g.font = `bold ${size}px "Yu Gothic","Meiryo","Hiragino Sans","Noto Sans CJK JP",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const L = vertical ? [...txt] : [txt];
    for (let r = 0; r < 2; r++) L.forEach((c, i) => { g.fillStyle = r ? '#fff' : col; g.fillText(c, w / 2, h * (i + 0.5) / L.length + 3); });
  });
  sign('sign1', '影武者', 84, 236, '#22e6ff', 58, true);
  sign('sign2', '拳', 116, 116, '#ff2e7e', 78, true);
  sign('sign3', 'ラーメン', 230, 74, '#ffb13d', 44, false);

  tex('roof', STAGE_W, 300, (g, w) => {
    // Things standing at the back of the roof. The floor begins at y = 130 here (550 on screen).
    const F = 130, block = (x, y, ww, h, c = '#120821') => { g.fillStyle = c; g.fillRect(x, y, ww, h); g.fillStyle = 'rgba(255,110,170,.5)'; g.fillRect(x, y, ww, 2); };
    for (let x = 0; x < w; x += 74) { g.fillStyle = '#1b0c30'; g.fillRect(x, 66, 6, 64); }
    g.fillStyle = '#1b0c30'; g.fillRect(0, 92, w, 4); block(0, 64, w, 5, '#26113f');
    for (const x of [90, 1330]) { block(x, 52, 118, 78); g.strokeStyle = '#33195a'; g.lineWidth = 3; g.beginPath(); g.arc(x + 59, 91, 28, 0, 7); g.stroke(); for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x + 59, 91); g.lineTo(x + 59 + 28 * Math.cos(i * 2.1), 91 + 28 * Math.sin(i * 2.1)); g.stroke(); } }
    block(560, 78, 200, 52); block(590, 60, 40, 20); block(1010, 40, 76, 90); block(1000, 34, 96, 9);
    const q = g.createLinearGradient(0, F, 0, 300); q.addColorStop(0, '#3a1650'); q.addColorStop(0.35, '#1d0c33'); q.addColorStop(1, '#0a0516'); g.fillStyle = q; g.fillRect(0, F, w, 170);
    g.fillStyle = 'rgba(255,140,190,.55)'; g.fillRect(0, F, w, 2);
    g.strokeStyle = 'rgba(255,140,220,.09)'; g.lineWidth = 2;
    for (let x = -900; x < w + 900; x += 120) { g.beginPath(); g.moveTo(w / 2 + (x - w / 2) * 0.8, F); g.lineTo(w / 2 + (x - w / 2) * 1.35, 300); g.stroke(); }
    for (const y of [148, 176, 220]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 15; i++) { const x = rnd() * w, y = F + 28 + rnd() * 125, r = 50 + rnd() * 100; g.save(); g.translate(x, y); g.scale(1, 0.13); radial(g, 0, 0, r, [[0, i % 2 ? 'rgba(34,230,255,.2)' : 'rgba(255,80,150,.24)'], [0.8, i % 2 ? 'rgba(34,230,255,.1)' : 'rgba(255,80,150,.12)'], [1, 'rgba(0,0,0,0)']]); g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.restore(); }
  });
}

function buildStage(s) {
  const img = (x, y, key) => s.add.image(x, y, key).setScale(1 / Q);
  img(0, 0, 'sky').setOrigin(0).setScrollFactor(0).setDepth(0);
  img(640, 270, 'moon').setScrollFactor(0.05).setDepth(1);
  img(0, 570, 'far').setOrigin(0, 1).setScrollFactor(0.15).setDepth(2);
  img(0, 590, 'mid').setOrigin(0, 1).setScrollFactor(0.35).setDepth(3);
  img(0, 610, 'near').setOrigin(0, 1).setScrollFactor(0.6).setDepth(4);
  const signs = [['sign1', 205, 345], ['sign2', 1120, 375], ['sign3', 1385, 440]].map(([k, x, y]) => img(x, y, k).setScrollFactor(0.6).setDepth(5));
  img(0, 420, 'roof').setOrigin(0).setDepth(6);
  // Light mist along the street behind the roof, for depth
  const mist = s.add.graphics().setScrollFactor(0).setDepth(4.5);
  mist.fillGradientStyle(0xff5f9e, 0xff5f9e, 0xff8f70, 0xff8f70, 0, 0, 0.3, 0.3).fillRect(0, 380, 1280, 175);
  if (!REDUCED) {
    s.time.addEvent({ delay: 2300, loop: true, callback: () => { const q = Phaser.Utils.Array.GetRandom(signs); s.tweens.add({ targets: q, alpha: 0.45, duration: 50, yoyo: true, repeat: 2, onComplete: () => q.setAlpha(1) }); } });
    s.add.particles(0, 0, 'drop', { x: { min: -60, max: 1420 }, y: -50, lifespan: 850, speedY: { min: 850, max: 1050 }, speedX: -130, rotate: 8, alpha: { min: 0.12, max: 0.4 }, quantity: 2, frequency: 16, advance: 900 }).setScrollFactor(0).setDepth(20);
  }
}

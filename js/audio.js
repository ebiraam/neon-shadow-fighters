// All sound is generated here with the Web Audio API. No audio files.
const Sound = {
  ctx: null, muted: false, step: 0, next: 0,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.out = c.createGain(); this.out.gain.value = this.muted ? 0 : 0.8;
    const comp = c.createDynamicsCompressor(); this.out.connect(comp); comp.connect(c.destination);
    this.sfx = c.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.out);
    this.mus = c.createGain(); this.mus.gain.value = 0.26; this.mus.connect(this.out);
    const n = this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1;
    setInterval(() => this.music(), 40);
  },
  toggle() { this.muted = !this.muted; if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.02); },
  tone(type, f0, f1, dur, vol, at = 0, bus = this.sfx, cut = 0) {
    const c = this.ctx; if (!c || c.state !== 'running') return; // browsers keep sound off until a key or click
    const t = Math.max(c.currentTime, at || c.currentTime), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    let last = o;
    if (cut) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; f.Q.value = 5; o.connect(f); last = f; }
    last.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.02);
  },
  noise(type, f0, f1, dur, vol, at = 0, bus = this.sfx, q = 1) {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    const t = Math.max(c.currentTime, at || c.currentTime), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  },
  swing(heavy) { this.noise('bandpass', heavy ? 500 : 900, heavy ? 1500 : 2600, heavy ? 0.16 : 0.1, 0.22, 0, this.sfx, 1.4); },
  hit(power) {
    const k = Math.min(1, power / 100);
    this.noise('lowpass', 5200, 300, 0.12 + 0.12 * k, 0.55 + 0.3 * k);
    this.tone('sine', 190 - 60 * k, 38, 0.18 + 0.16 * k, 0.8);
    this.tone('square', 320, 70, 0.06, 0.16);
  },
  block() { this.tone('triangle', 1250, 640, 0.13, 0.28); this.noise('highpass', 3000, 5200, 0.07, 0.22); },
  jump() { this.tone('sine', 190, 420, 0.13, 0.13); },
  thud() { this.tone('sine', 110, 34, 0.28, 0.7); this.noise('lowpass', 700, 90, 0.2, 0.45); },
  shot() { this.tone('sawtooth', 340, 1500, 0.24, 0.14, 0, this.sfx, 2600); this.noise('bandpass', 700, 4200, 0.32, 0.3, 0, this.sfx, 2); },
  charge() { this.tone('sawtooth', 65, 250, 0.42, 0.34, 0, this.sfx, 900); this.noise('bandpass', 260, 1300, 0.42, 0.35); },
  super() { this.tone('sawtooth', 90, 1100, 0.65, 0.26, 0, this.sfx, 2200); this.noise('bandpass', 300, 6000, 0.7, 0.3, 0, this.sfx, 1.5); this.tone('sine', 70, 30, 0.8, 0.8); },
  quake() { this.tone('sine', 85, 22, 0.9, 0.95); this.noise('lowpass', 1600, 60, 0.9, 0.75); },
  ready() { this.tone('triangle', 660, 660, 0.12, 0.2); this.tone('triangle', 990, 990, 0.3, 0.2, this.ctx ? this.ctx.currentTime + 0.1 : 0); },
  blip(hi) { this.tone('square', hi ? 660 : 440, hi ? 990 : 440, 0.07, 0.09); },
  gong() { for (const [m, v] of [[1, 0.3], [2.01, 0.16], [2.77, 0.12], [4.1, 0.06]]) this.tone('sine', 174 * m, 170 * m, 1.3, v); this.noise('highpass', 2500, 2000, 0.4, 0.07); },
  ko() { this.tone('sawtooth', 420, 28, 1.3, 0.4, 0, this.sfx, 1600); this.noise('lowpass', 7000, 80, 1.3, 0.7); this.tone('sine', 90, 24, 1.1, 0.9); },
  win() { const t = this.ctx ? this.ctx.currentTime : 0; [440, 523, 659, 880].forEach((f, i) => this.tone('sawtooth', f, f, 0.5, 0.13, t + 0.01 + i * 0.12, this.sfx, 2600)); },
  // Looping synth track: Am, F, C, G at 118 beats per minute.
  music() {
    const c = this.ctx, s16 = 60 / 118 / 4; if (c.state !== 'running') return;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const roots = [55, 43.65, 65.41, 49], minor = [1, 0, 0, 0];
    while (this.next < c.currentTime + 0.14) {
      const n = this.step++, t = this.next, i = n % 16, bar = n >> 4, ch = (bar >> 1) % 4, r = roots[ch], full = bar % 16 >= 4;
      this.next += s16;
      const b = this.mus;
      if (i % 4 === 0) this.tone('sine', 140, 40, 0.17, 0.95, t, b);
      if (i === 4 || i === 12) { this.noise('highpass', 1300, 2200, 0.15, 0.5, t, b); this.tone('triangle', 230, 120, 0.09, 0.35, t, b); }
      if (i % 2 === 0) this.noise('highpass', 8500, 8500, i % 4 === 2 ? 0.09 : 0.03, 0.2, t, b);
      this.tone('sawtooth', i % 4 === 3 ? r * 2 : r, i % 4 === 3 ? r * 2 : r, s16 * 0.95, 0.55, t, b, 420 + 200 * Math.sin(n / 20));
      if (full) {
        const arp = [4, 4 * (minor[ch] ? 1.189 : 1.26), 6, 8, 6, 8, 4 * (minor[ch] ? 2.378 : 2.52), 8];
        if (i % 2 === 0) { const f = r * arp[(n >> 1) % 8]; this.tone('square', f, f, 0.15, 0.13, t, b, 2300); }
        if (i === 0 && bar % 2 === 0) for (const m of [4, minor[ch] ? 4.757 : 5.04, 6]) this.tone('sawtooth', r * m, r * m * 1.004, s16 * 30, 0.1, t, b, 1000);
      }
    }
  },
};

// Character data: poses, moves and stats. Tweak numbers here to rebalance the game.
//
// A pose is 10 angles in degrees:
//   [torso, head, frontUpperArm, frontForearm, backUpperArm, backForearm,
//    frontThigh, frontShin, backThigh, backShin]
// Limbs: 0 = straight down, 90 = forward, -90 = backward, 180 = up.
// Torso and head: 0 = upright, positive = leaning forward.
//
// A move: startup / active / recovery are frames (60 per second).
// box = [near, far, bottom, top]: hit area, measured from the feet, in pixels.
// level: 'mid' any block, 'low' must crouch-block, 'high' must stand-block.

const POSES = {
  hitHigh:   [-26, -34, 20, 50, -30, 10, 24, -6, -22, -40],
  hitLow:    [38, 45, 40, 80, 20, 70, 38, -16, -14, -44],
  blockHigh: [-6, 4, 62, 158, 48, 150, 30, -8, -24, -44],
  blockLow:  [10, 14, 66, 160, 55, 150, 86, -28, 34, -62],
  crouch:    [18, 10, 40, 128, 20, 122, 88, -30, 30, -66],
  jumpUp:    [12, 6, 50, 120, 10, 100, 70, -20, 10, -60],
  jumpDown:  [6, 10, 70, 110, -40, 10, 40, -10, -10, -50],
  land:      [24, 14, 30, 90, -10, 70, 70, -26, 16, -58],
  fall:      [-68, -70, -20, 10, -120, -100, 70, 40, 50, 20],
  lie:       [-88, -90, -70, -88, -110, -92, 88, 84, 80, 89],
  getup:     [34, 26, 30, 40, -10, 20, 96, -20, 20, -80],
};

const CHARS = {
  kaze: {
    name: 'KAZE', kanji: '風', style: 'Fast', color: 0x22e6ff, accent: 0xc8fbff, alt: { color: 0xa4ff3c, accent: 0xecffd0 },
    hp: 1060, walk: 4.9, back: 3.9, jumpV: 18.6, jumpX: 6.6, gravity: 0.92,
    build: { scale: 1, limb: 15, torso: 25, fist: 9, head: 16 },
    blurb: 'Quick feet, long combos and a wind blade that crosses the roof.',
    specialName: 'Wind Blade', superName: 'THOUSAND WINDS',
    idle: [10, 6, 48, 128, 12, 118, 32, -8, -22, -46],
    moves: {
      punch:  { startup: 5, active: 3, recovery: 9, dmg: 52, stun: 17, block: 12, push: 5.5, stop: 6, level: 'mid', box: [10, 112, 125, 185], limb: 'af', lunge: 2.5,
                wind: [2, 6, 10, 120, 40, 130, 32, -8, -22, -46], hit: [20, 10, 92, 90, -20, 80, 40, -10, -32, -44] },
      punch2: { startup: 4, active: 3, recovery: 10, dmg: 52, stun: 18, block: 12, push: 6, stop: 6, level: 'mid', box: [10, 118, 120, 185], limb: 'ab', lunge: 4,
                wind: [0, 6, 60, 130, -30, 90, 32, -8, -22, -46], hit: [26, 12, 10, 100, 94, 92, 46, -10, -40, -40] },
      kick:   { startup: 8, active: 4, recovery: 15, dmg: 90, stun: 22, block: 15, push: 8, stop: 9, level: 'mid', box: [10, 138, 90, 190], limb: 'lb', lunge: 3,
                wind: [-6, 6, 50, 120, 10, 110, 14, -8, 60, -40], hit: [-32, -6, 30, 100, -40, -20, 4, -6, 108, 108] },
      cpunch: { startup: 5, active: 3, recovery: 8, dmg: 44, stun: 16, block: 11, push: 5, stop: 5, level: 'mid', box: [10, 108, 60, 115], limb: 'af', lunge: 0,
                wind: [14, 10, 10, 120, 20, 122, 88, -30, 30, -66], hit: [30, 14, 90, 88, 0, 100, 88, -30, 26, -68] },
      ckick:  { startup: 7, active: 4, recovery: 17, dmg: 82, stun: 0, block: 14, push: 6, stop: 8, level: 'low', knock: true, box: [10, 135, 0, 45], limb: 'lf', lunge: 0,
                wind: [10, 10, 20, 100, 0, 100, 70, -60, 34, -66], hit: [-14, 4, 10, 60, -50, -20, 82, 84, 40, -70] },
      apunch: { startup: 4, active: 8, recovery: 10, dmg: 58, stun: 18, block: 13, push: 5, stop: 6, level: 'high', air: true, box: [0, 95, 40, 150], limb: 'af', lunge: 0,
                wind: [10, 10, 100, 170, 10, 100, 70, -20, 10, -60], hit: [34, 24, 60, 56, -30, 60, 60, -30, 0, -70] },
      akick:  { startup: 5, active: 10, recovery: 10, dmg: 84, stun: 21, block: 15, push: 6, stop: 8, level: 'high', air: true, box: [0, 120, -10, 100], limb: 'lf', lunge: 0,
                wind: [0, 10, 40, 120, 0, 100, 90, -30, 10, -60], hit: [-18, 8, 20, 90, -50, -10, 62, 60, 50, -50] },
      special:{ startup: 13, active: 3, recovery: 20, dmg: 74, stun: 22, block: 17, push: 9, stop: 8, level: 'mid', projectile: { speed: 10.5, y: 108, r: 34 }, limb: 'ab', lunge: 0,
                wind: [-14, 4, -40, 30, -60, 10, 46, -4, -10, -50], hit: [28, 10, 88, 92, 80, 96, 52, -8, -44, -42] },
      // Super: dash in, and if it lands, a locked flurry with a launching finisher. Blocking the dash stops it.
      super:  { startup: 8, active: 18, recovery: 26, dmg: 30, stun: 40, block: 20, push: 0, stop: 8, level: 'mid', super: true, hold: true, dash: 17, box: [0, 105, 60, 185], limb: 'af', lunge: 0,
                flurry: { hits: 8, every: 5, dmg: 19, finish: 75 },
                wind: [34, 8, -40, 30, -70, -20, 66, -14, -24, -68], hit: [36, 14, 92, 90, -60, -20, 60, -8, -50, -50], finish: [-40, -10, 30, 100, -50, -20, 2, -4, 128, 126] },
    },
  },
  oni: {
    name: 'ONI', kanji: '鬼', style: 'Strong', color: 0xff2e7e, accent: 0xffd0e2, alt: { color: 0xff9a1f, accent: 0xffe9c9 },
    hp: 1100, walk: 3.7, back: 2.9, jumpV: 18.2, jumpX: 5.4, gravity: 0.95,
    build: { scale: 1.1, limb: 22, torso: 40, fist: 15, head: 18 },
    blurb: 'Slow and heavy. His charge breaks through wind blades.',
    specialName: 'Demon Charge', superName: 'HELL QUAKE',
    idle: [16, 4, 30, 104, 0, 96, 40, -10, -30, -48],
    moves: {
      punch:  { startup: 5, active: 3, recovery: 9, dmg: 54, stun: 19, block: 13, push: 6, stop: 8, level: 'mid', box: [10, 124, 125, 195], limb: 'af', lunge: 2.5,
                wind: [4, 4, -20, 90, 20, 100, 40, -10, -30, -48], hit: [26, 8, 92, 90, -30, 70, 48, -10, -40, -46] },
      punch2: { startup: 7, active: 3, recovery: 13, dmg: 58, stun: 21, block: 14, push: 7, stop: 9, level: 'mid', box: [10, 128, 120, 200], limb: 'ab', lunge: 4,
                wind: [-4, 4, 40, 110, -70, 20, 40, -10, -30, -48], hit: [32, 10, 0, 90, 96, 100, 54, -10, -48, -44] },
      kick:   { startup: 11, active: 4, recovery: 16, dmg: 100, stun: 26, block: 17, push: 10, stop: 12, level: 'mid', box: [10, 146, 70, 165], limb: 'lb', lunge: 4,
                wind: [-10, 4, 40, 110, 10, 100, 20, -10, 84, -30], hit: [-24, 0, 20, 90, -40, 10, 8, -6, 94, 92] },
      cpunch: { startup: 5, active: 3, recovery: 10, dmg: 54, stun: 18, block: 12, push: 5, stop: 7, level: 'mid', box: [10, 120, 60, 125], limb: 'af', lunge: 0,
                wind: [16, 10, -10, 90, 10, 110, 88, -30, 30, -66], hit: [34, 14, 88, 88, -10, 90, 88, -30, 26, -68] },
      ckick:  { startup: 10, active: 4, recovery: 20, dmg: 80, stun: 0, block: 16, push: 7, stop: 10, level: 'low', knock: true, box: [10, 142, 0, 48], limb: 'lf', lunge: 0,
                wind: [10, 10, 20, 100, 0, 100, 70, -60, 34, -66], hit: [-14, 4, 10, 60, -50, -20, 82, 84, 40, -70] },
      apunch: { startup: 6, active: 9, recovery: 10, dmg: 78, stun: 21, block: 15, push: 6, stop: 9, level: 'high', air: true, box: [0, 105, 30, 160], limb: 'af', lunge: 0,
                wind: [-6, 6, 150, 200, 10, 100, 70, -20, 10, -60], hit: [40, 30, 56, 50, -20, 60, 60, -30, 0, -70] },
      akick:  { startup: 7, active: 10, recovery: 10, dmg: 90, stun: 23, block: 16, push: 7, stop: 10, level: 'high', air: true, box: [0, 122, -10, 100], limb: 'lf', lunge: 0,
                wind: [0, 10, 40, 110, 0, 90, 90, -30, 10, -60], hit: [-14, 8, 20, 90, -50, -10, 62, 60, 50, -50] },
      special:{ startup: 15, active: 16, recovery: 22, dmg: 135, stun: 0, block: 19, push: 12, stop: 14, level: 'mid', knock: true, breaksShots: true, dash: 13, box: [0, 112, 70, 190], limb: 'ab', lunge: 0,
                wind: [-16, 0, 50, 100, -100, -20, 60, -10, -10, -56], hit: [46, 20, -10, 60, 92, 94, 76, 0, -56, -52] },
      // Super: slams the roof and sends a shockwave along the ground. Block it or jump over it.
      super:  { startup: 13, active: 28, recovery: 24, dmg: 255, stun: 0, block: 24, push: 13, stop: 18, level: 'mid', super: true, knock: true, vy: 16, wave: 22, box: [0, 60, 0, 130], limb: 'af', lunge: 0,
                wind: [-16, -8, 168, 188, 156, 184, 30, -10, -34, -50], hit: [58, 40, 34, 20, 14, 10, 92, -24, 20, -72] },
    },
  },
};

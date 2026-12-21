// Timeline for "The Never-Blink Gate" (38.12 s, 16 shots, 1144 frames @ 30 fps)
// rendered in the Zelva flat-2D-characters-in-painted-3D-Three.js style (mromidev/claude-animated-shorts).
export const FPS = 30;
export const TOTAL = 1144;
export const D0 = 6.0; // bank top + bridge deck height (m)
export const HALF = 27; // towers at z = +-27, span 54 m
export const FILES = [-1.65, -0.55, 0.55, 1.65];
export const ROW_GAP = 1.3;
export const COUNT = 0;
export const PARK: V3 = [70, D0, -75];
export type V3 = [number, number, number];

// Cast staging on the bridge span (well inside towers z = +-27 and rails x = +-2.42)
export const KAI_AT: V3 = [0.0, D0, -24.0];
export const MIRA_AT: V3 = [-1.05, D0, -24.6];
export const KING_AT: V3 = [0.0, D0, -10.5];
export const KING_SCALE = 3.15;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// Compatibility helpers kept for world.ts / cast.ts imports
export const front = (_tau: number) => -24;
export const marchPhase = (_tau: number) => 0;
export const SNAP = 999;
export const DROP0 = 999;
export const DROP1 = 999;
export const DROP_H = 6.6;
export const amp = (_tau: number) => 0;
export const stomp = (_tau: number) => 0;
export const shapeZ = (z: number) => (Math.abs(z) < HALF ? Math.cos((Math.PI * z) / (2 * HALF)) : 0);
export const dropW = (z: number) => smooth((20 - z) / 26);
export const dropU = (_tau: number) => 0;

export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const deckY = (z: number, b: BridgeState) => D0 + b.bounce * shapeZ(z) - b.drop * DROP_H * dropW(z);

// Key story beats (seconds / frames)
export const STOMP_T = 10.55;
export const LIGHTNING_A = 10.57;
export const LIGHTNING_B = 27.74;
export const SILENCE_A = 22.4;
export const MANGA_A = 822; // 27.40 s ("Hold on... BLINK?!")
export const MANGA_B = 832; // 27.72 s
export const REVEAL_T = 27.72;
export const FLASH_AT = MANGA_B; // 3-frame white flash entering the shock reveal

// ---------------- shots (exact match to story/zelva/never_blink.json) ----------------
export type Light = "day" | "golden";
export type Crowd = "showdown";
export type ShotDef = {
  id: number;
  slug: string;
  a: number;
  b: number;
  light: Light;
  crowd: Crowd;
  tau: (t: number) => number;
  towns?: boolean;
  camera: string;
  speaker: string;
  text: string;
  caption_pre: string;
  caption_gold: string;
  cap_pos: "top" | "bottom";
  title_card?: boolean;
  kai_expr: string;
  king_expr: string;
  mira_expr: string;
  wind_aura?: boolean;
  foot_aura?: boolean;
  stomp?: number;
  lightning?: number;
  manga_flash?: number;
};

export const SHOTS: ShotDef[] = [
  { id: 1, slug: "s1_topdown", a: 0, b: 90, light: "day", crowd: "showdown", tau: (t) => t, towns: true, camera: "topdown", speaker: "narrator", text: "In this town, blinking steals your shadow.", caption_pre: "Blinking steals", caption_gold: "YOUR SHADOW.", cap_pos: "bottom", title_card: true, kai_expr: "neutral", king_expr: "smirk", mira_expr: "worried" },
  { id: 2, slug: "s2_king_cu", a: 90, b: 174, light: "day", crowd: "showdown", tau: (t) => t, towns: true, camera: "king_cu", speaker: "king", text: "Stare at me. Don't blink once.", caption_pre: "Don't blink", caption_gold: "ONCE.", cap_pos: "bottom", kai_expr: "neutral", king_expr: "angry", mira_expr: "scared" },
  { id: 3, slug: "s3_mira_cu", a: 174, b: 249, light: "day", crowd: "showdown", tau: (t) => t, towns: true, camera: "mira_cu", speaker: "mira", text: "Kai, his eyes burn like lamps!", caption_pre: "His eyes", caption_gold: "BURN!", cap_pos: "top", kai_expr: "neutral", king_expr: "angry", mira_expr: "scared" },
  { id: 4, slug: "s4_kai_cu", a: 249, b: 309, light: "day", crowd: "showdown", tau: (t) => t, towns: true, camera: "kai_cu", speaker: "narrator", text: "", caption_pre: "", caption_gold: "", cap_pos: "bottom", kai_expr: "smirk", king_expr: "angry", mira_expr: "worried" },
  { id: 5, slug: "s5_stomp_low", a: 309, b: 375, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "stomp_low", speaker: "king", text: "Look at the storm!", caption_pre: "LOOK AT", caption_gold: "THE STORM!", cap_pos: "top", kai_expr: "smirk", king_expr: "angry", mira_expr: "scared", wind_aura: true, stomp: STOMP_T, lightning: LIGHTNING_A },
  { id: 6, slug: "s6_kai_low", a: 375, b: 450, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "kai_low", speaker: "narrator", text: "", caption_pre: "Wind hit his", caption_gold: "FACE.", cap_pos: "bottom", kai_expr: "neutral", king_expr: "angry", mira_expr: "wow", wind_aura: true },
  { id: 7, slug: "s7_mira_cu", a: 450, b: 522, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "mira_cu", speaker: "mira", text: "Wait, his eyes are wide open!", caption_pre: "Still wide", caption_gold: "OPEN!", cap_pos: "top", kai_expr: "smirk", king_expr: "shock", mira_expr: "wow", wind_aura: true },
  { id: 8, slug: "s8_topdown", a: 522, b: 594, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "topdown", speaker: "narrator", text: "", caption_pre: "Silence swept", caption_gold: "THE GATE.", cap_pos: "bottom", kai_expr: "smirk", king_expr: "shock", mira_expr: "worried" },
  { id: 9, slug: "s9_king_cu", a: 594, b: 672, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "king_cu", speaker: "king", text: "Your eyes must be drying out.", caption_pre: "Must be", caption_gold: "BURNING.", cap_pos: "bottom", kai_expr: "smile", king_expr: "smirk", mira_expr: "worried" },
  { id: 10, slug: "s10_kai_cu", a: 672, b: 762, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "kai_cu", speaker: "kai", text: "What if I close them right now?", caption_pre: "What if I", caption_gold: "CLOSE THEM?", cap_pos: "bottom", kai_expr: "grin", king_expr: "shock", mira_expr: "scared", foot_aura: true },
  { id: 11, slug: "s11_king_cu", a: 762, b: 822, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "king_cu", speaker: "king", text: "Then you lose everything.", caption_pre: "Then you", caption_gold: "LOSE.", cap_pos: "bottom", kai_expr: "grin", king_expr: "angry", mira_expr: "scared", foot_aura: true },
  { id: 12, slug: "s12_wide_shock", a: 822, b: 832, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "wide_shock", speaker: "narrator", text: "", caption_pre: "Hold on...", caption_gold: "BLINK?!", cap_pos: "bottom", kai_expr: "grin", king_expr: "shock", mira_expr: "wow", foot_aura: true, manga_flash: 27.4 },
  { id: 13, slug: "s13_wide_shock", a: 832, b: 916, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "wide_shock", speaker: "king", text: "You blinked! Wait... where's your shadow?!", caption_pre: "WHERE'S YOUR", caption_gold: "SHADOW?!", cap_pos: "bottom", kai_expr: "grin", king_expr: "shock", mira_expr: "wow", foot_aura: true, lightning: LIGHTNING_B },
  { id: 14, slug: "s14_kai_low", a: 916, b: 1000, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "kai_low", speaker: "kai", text: "Holding your gate open.", caption_pre: "Holding your", caption_gold: "GATE OPEN.", cap_pos: "bottom", kai_expr: "grin", king_expr: "shock", mira_expr: "smile", foot_aura: true },
  { id: 15, slug: "s15_mira_cu", a: 1000, b: 1066, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "mira_cu", speaker: "mira", text: "No way he just pulled that off!", caption_pre: "No way", caption_gold: "BRO!", cap_pos: "top", kai_expr: "smile", king_expr: "shock", mira_expr: "wow", foot_aura: true },
  { id: 16, slug: "s16_wide_shock", a: 1066, b: TOTAL, light: "golden", crowd: "showdown", tau: (t) => t, towns: true, camera: "wide_shock", speaker: "narrator", text: "Could you beat the blink test?", caption_pre: "Could you", caption_gold: "BEAT IT?", cap_pos: "bottom", kai_expr: "smile", king_expr: "shock", mira_expr: "smile", foot_aura: true },
];

// Crossfade on the golden sunset shift (s4 -> s5); sharp comic cuts elsewhere
export const XFADE: Record<number, number> = { 5: 6 };

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// Bridge stays intact; Storm King stomp sends a decaying shockwave bounce through the deck
export const bridgeState = (_id: number, t: number): BridgeState => {
  const dt = t - STOMP_T;
  const stompBounce = dt >= 0 && dt < 2.6 ? -0.34 * Math.exp(-dt * 2.1) * Math.sin(dt * 18.0) : 0;
  const dt2 = t - REVEAL_T;
  const revealTremor = dt2 >= 0 && dt2 < 1.2 ? -0.14 * Math.exp(-dt2 * 3.0) * Math.sin(dt2 * 22.0) : 0;
  return { bounce: stompBounce + revealTremor, drop: 0, snap: 0, collapsed: false };
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;
const pushK = (f: number, f0: number, rate: number, punch = 0, n = 28) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) {
    for (let i = 0; i < Math.min(x, n); i++) {
      s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
    }
  }
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot => ({
  pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k],
  look,
  ...rest,
});

export const ANCHOR: V3 = [-2.7, D0 + 0.62, -37];
export const snapEnd = (_snap: number): V3 => [ANCHOR[0], ANCHOR[1], ANCHOR[2]];

// Continuous motion on every shot (zero static holds); all sightlines verified clear of towers (z=-27) & portrait 9:16 FOV
const CAMS: Record<number, Key[]> = {
  // s1: high establishing crane above the z=-27 lintel showing Kai, Mira, Storm King, town & river
  1: [
    { f: 0, s: (f) => dolly([1.8, 25.5, -28.0], [0.0, 6.8, -16.5], pushK(f, 0, 0.0028), { fov: 54, roll: -0.015 }) },
  ],
  // s2: menacing upward Storm King close-up inside bridge span
  2: [
    { f: 90, s: (f) => dolly([1.15, D0 + 1.8, -18.5], [0.0, D0 + 4.4, KING_AT[2]], pushK(f, 90, 0.0024, 0.005, 22), { fov: 44, roll: 0.015 }) },
  ],
  // s3: Mira worried CU (framed slightly low so top caption stays above her hair)
  3: [
    { f: 174, s: (f) => dolly([-0.35, D0 + 1.48, -21.2], [MIRA_AT[0], D0 + 1.66, MIRA_AT[2]], pushK(f, 174, 0.0022), { fov: 38, roll: -0.02 }) },
  ],
  // s4: Kai dead-calm smirk CU
  4: [
    { f: 249, s: (f) => dolly([0.52, D0 + 1.54, -20.8], [KAI_AT[0], D0 + 1.46, KAI_AT[2]], pushK(f, 249, 0.0032), { fov: 36 }) },
  ],
  // s5: golden sunset stomp low-angle looking past Kai up to the colossal backlit Storm King
  5: [
    { f: 309, s: (f) => dolly([1.35, D0 + 0.85, -25.8], [0.0, D0 + 3.4, KING_AT[2]], pushK(f, 309, 0.002, 0.0055, 20), { fov: 54, roll: -0.048 }) },
  ],
  // s6: low heroic Kai holding his stare in the wind
  6: [
    { f: 375, s: (f) => dolly([-1.05, D0 + 0.9, -20.9], [KAI_AT[0], D0 + 1.42, KAI_AT[2]], pushK(f, 375, 0.0024), { fov: 40, roll: 0.032 }) },
  ],
  // s7: golden Mira shocked CU
  7: [
    { f: 450, s: (f) => dolly([0.28, D0 + 1.48, -21.4], [MIRA_AT[0], D0 + 1.65, MIRA_AT[2]], pushK(f, 450, 0.0025), { fov: 38, roll: 0.02 }) },
  ],
  // s8: sweeping golden high wide above the gate
  8: [
    { f: 522, s: (f) => dolly([-2.1, 24.0, -28.2], [0.0, 6.8, -16.8], pushK(f, 522, 0.0026), { fov: 54, roll: 0.015 }) },
  ],
  // s9: tighter golden Storm King taunting CU
  9: [
    { f: 594, s: (f) => dolly([-1.0, D0 + 2.4, -17.6], [0.0, D0 + 4.45, KING_AT[2]], pushK(f, 594, 0.0026), { fov: 42, roll: -0.02 }) },
  ],
  // s10: dead silence slow push into Kai's confident eyes
  10: [
    { f: 672, s: (f) => dolly([-0.42, D0 + 1.5, -21.1], [KAI_AT[0], D0 + 1.45, KAI_AT[2]], pushK(f, 672, 0.0038), { fov: 34 }) },
  ],
  // s11: furious Storm King tight CU before the blink
  11: [
    { f: 762, s: (f) => dolly([0.88, D0 + 2.65, -16.9], [0.0, D0 + 4.5, KING_AT[2]], pushK(f, 762, 0.0035, 0.006, 20), { fov: 39, roll: 0.028 }) },
  ],
  // s12: manga flash wide framing Kai (left), Mira (right, fully in frame), stretched shadow + towering Storm King
  12: [
    { f: 822, s: (f) => dolly([-0.52, D0 + 3.1, -33.4], [-0.28, D0 + 2.15, -14.0], pushK(f, 822, 0.004), { fov: 56, roll: 0.042 }) },
  ],
  // s13: shock reveal wide showing Kai's shadow stretched all the way past the King!
  13: [
    { f: 832, s: (f) => dolly([-0.52, D0 + 3.15, -33.2], [-0.28, D0 + 2.1, -14.0], pushK(f, 832, 0.0026, 0.005, 18), { fov: 56, roll: 0.022 }) },
  ],
  // s14: Kai low hero reveal grin with glowing shadow ribbon trailing out of frame
  14: [
    { f: 916, s: (f) => dolly([0.72, D0 + 0.92, -20.8], [KAI_AT[0], D0 + 1.42, KAI_AT[2]], pushK(f, 916, 0.0032), { fov: 38, roll: -0.025 }) },
  ],
  // s15: Mira stunned/smiling CU
  15: [
    { f: 1000, s: (f) => dolly([-0.32, D0 + 1.46, -21.5], [MIRA_AT[0], D0 + 1.66, MIRA_AT[2]], pushK(f, 1000, 0.0024), { fov: 38, roll: 0.018 }) },
  ],
  // s16: sweeping crane pull-back through the sunset gate over the cheering townsfolk
  16: [
    { f: 1066, s: (f) => {
      const s = glide((f - 1066) / (TOTAL - 1066));
      return {
        pos: [-0.52 + 0.3 * s, D0 + 3.1 + 4.8 * s, -33.2 - 3.6 * s],
        look: [-0.28, D0 + 2.1 + 0.6 * s, -14.0 - 2.0 * s],
        fov: 56 + 2 * s,
        roll: 0.01 * (1 - s),
      };
    } },
  ],
};

// 7-frame alternating impact kicks on the Storm King stomp & shadow reveal
const KICKS: [number, number][] = [[STOMP_T, 1.55], [LIGHTNING_B, 1.25]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.005 };
};
export const keyEnd = (id: number, f: number) => {
  let e = 0;
  for (const k of CAMS[id]) if (f >= k.f) e = k.f + (k.cut ? 0 : k.dur ?? 24);
  return Math.max(f, e);
};

// ---------------- lens depth of field ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 }, // s1 topdown establishing sharp
  { f: 90, cInf: 12, focus: () => [KING_AT[0], D0 + 4.4, KING_AT[2]] }, // s2 king_cu
  { f: 174, cInf: 14, focus: () => [MIRA_AT[0], D0 + 1.45, MIRA_AT[2]] }, // s3 mira_cu
  { f: 249, cInf: 15, focus: () => [KAI_AT[0], D0 + 1.45, KAI_AT[2]] }, // s4 kai_cu
  { f: 309, cInf: 6, focus: () => [KING_AT[0], D0 + 3.2, KING_AT[2]] }, // s5 stomp_low
  { f: 375, cInf: 13, focus: () => [KAI_AT[0], D0 + 1.45, KAI_AT[2]] }, // s6 kai_low
  { f: 450, cInf: 14, focus: () => [MIRA_AT[0], D0 + 1.45, MIRA_AT[2]] }, // s7 mira_cu
  { f: 522, cInf: 0 }, // s8 topdown golden sharp
  { f: 594, cInf: 12, focus: () => [KING_AT[0], D0 + 4.45, KING_AT[2]] }, // s9 king_cu
  { f: 672, cInf: 15, focus: () => [KAI_AT[0], D0 + 1.45, KAI_AT[2]] }, // s10 kai_cu
  { f: 762, cInf: 13, focus: () => [KING_AT[0], D0 + 4.5, KING_AT[2]] }, // s11 king_cu
  { f: 822, cInf: 0 }, // s12 manga flash sharp
  { f: 832, cInf: 0 }, // s13 wide reveal sharp so the long shadow reads crystal clear
  { f: 916, cInf: 12, focus: () => [KAI_AT[0], D0 + 1.45, KAI_AT[2]] }, // s14 kai_low
  { f: 1000, cInf: 14, focus: () => [MIRA_AT[0], D0 + 1.45, MIRA_AT[2]] }, // s15 mira_cu
  { f: 1066, cInf: 0 }, // s16 crane pull-out sharp
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};
export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];

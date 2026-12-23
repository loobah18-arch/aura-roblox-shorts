// Dynamic word-synced timeline for "The Lantern Bridge" (under 180s YouTube Shorts cap)
// driven directly by timings.json produced by zelva/audio/build_lantern_audio.py.
import timingsRaw from "../timings.json";

export type Light = "day" | "golden" | "storm" | "sunrise";
export type V3 = [number, number, number];
export type Crowd = "lantern";

export type WordCue = { w: string; t0: number; t1: number; seg: number };
export type SegRaw = {
  id: string;
  idx: number;
  act: number;
  light: Light;
  scene: string;
  mood: string;
  rain?: boolean;
  thunder?: boolean;
  weather?: "clear" | "rain" | "fog" | "snow" | "petals";
  sfx?: string | null;
  actor?: "hero" | "partner" | "third";
  who?: "duo" | "hero" | "partner" | "third" | "crowd";
  hero_prop?: string | null;
  partner_prop?: string | null;
  hero_expr?: string;
  partner_expr?: string;
  third_expr?: string;
  text: string;
  start: number;
  spoken_end: number;
  end: number;
  a: number;
  b: number;
};

export type CastOutfit = {
  name?: string;
  jacket?: string;
  pants?: string;
  boots?: string;
  hat?: string | null;
  hair?: string;
  cap?: string;
  sash?: string;
  scarfTail?: boolean;
  buttons?: string;
  skin?: string;
  moustache?: string;
  dress?: string;
  build?: "adult" | "stout" | "kid";
};
export type CastMap = { hero?: CastOutfit; partner?: CastOutfit; third?: CastOutfit };

type TimingsFile = {
  id: string;
  title: string;
  kicker: string;
  premise?: string;
  use_lanterns?: boolean;
  cast?: CastMap;
  fps: number;
  duration: number;
  total_frames: number;
  segments: SegRaw[];
  words: WordCue[];
};

export const TIMINGS = timingsRaw as TimingsFile;
export const FPS = TIMINGS.fps || 24;
export const TOTAL = Math.max(1, TIMINGS.total_frames || 240);
export const D0 = 6.0;
export const HALF = 27;
export const FILES = [-1.65, -0.55, 0.55, 1.65];
export const ROW_GAP = 1.3;
export const COUNT = 0;
export const PARK: V3 = [70, D0, -75];

// Cast anchors (facing +z puts +x on screen LEFT, -x on screen RIGHT)
export const LEO_AT: V3 = [0.52, D0, -23.0];
export const NORA_AT: V3 = [-0.56, D0, -23.2];
// Mom stands directly in front of the near-left riverfront cottage facade (z = -36.5)
export const MOM_AT: V3 = [-12.0, D0, -35.8];
// Leo watches from the stone tower cornice top (flat ledge y = 17.9, clear of flagpole x=0 & caps x=+-3.35)
export const BALCONY_AT: V3 = [1.45, 17.9, -27.0];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;

// Compatibility exports for world.ts
export const front = (_tau: number) => -23;
export const marchPhase = (_tau: number) => 0;
export const SNAP = 9999;
export const DROP0 = 9999;
export const DROP1 = 9999;
export const DROP_H = 6.6;
export const amp = (_tau: number) => 0;
export const stomp = (_tau: number) => 0;
export const shapeZ = (z: number) => (Math.abs(z) < HALF ? Math.cos((Math.PI * z) / (2 * HALF)) : 0);
export const dropW = (z: number) => smooth((20 - z) / 26);
export const dropU = (_tau: number) => 0;
export type BridgeState = { bounce: number; drop: number; snap: number; collapsed: boolean };
export const deckY = (z: number, b: BridgeState) => D0 + b.bounce * shapeZ(z) - b.drop * DROP_H * dropW(z);

export type ShotDef = {
  id: number;
  slug: string;
  a: number;
  b: number;
  light: Light;
  crowd: Crowd;
  tau: (t: number) => number;
  towns?: boolean;
  act: number;
  scene: string;
  mood: string;
  rain: boolean;
  thunder: boolean;
  weather: "clear" | "rain" | "fog" | "snow" | "petals";
  sfx: string | null;
  actor?: "hero" | "partner" | "third";
  who?: "duo" | "hero" | "partner" | "third" | "crowd";
  hero_prop?: string | null;
  partner_prop?: string | null;
  hero_expr?: string;
  partner_expr?: string;
  third_expr?: string;
  text: string;
  start: number;
  end: number;
};

export const SHOTS: ShotDef[] = TIMINGS.segments.map((s, i) => ({
  id: i + 1,
  slug: s.id,
  a: s.a,
  b: Math.max(s.a + 1, s.b),
  light: (s.light === "golden" || s.light === "storm" || s.light === "sunrise" ? s.light : "day") as Light,
  crowd: "lantern",
  tau: (t: number) => t,
  towns: true,
  act: s.act,
  scene: s.scene,
  mood: s.mood,
  rain: !!s.rain || s.weather === "rain",
  thunder: !!s.thunder,
  weather: (s.weather === "rain" || s.weather === "fog" || s.weather === "snow" || s.weather === "petals" ? s.weather : (s.rain ? "rain" : "clear")),
  sfx: s.sfx ?? null,
  actor: s.actor,
  who: s.who,
  hero_prop: s.hero_prop ?? null,
  partner_prop: s.partner_prop ?? null,
  hero_expr: s.hero_expr,
  partner_expr: s.partner_expr,
  third_expr: s.third_expr,
  text: s.text,
  start: s.start,
  end: s.end,
}));

export const SHATTER_SEG = SHOTS.find((s) => s.sfx === "shatter" || s.scene === "shatter");
export const CLIMAX_SEG = SHATTER_SEG ?? SHOTS.find((s) => s.scene === "climax_moment");
export const HAS_SHATTER_FLASH = Boolean(SHATTER_SEG && SHATTER_SEG.sfx === "shatter");
export const SHATTER_T = SHATTER_SEG ? SHATTER_SEG.start + Math.min(1.1, (SHATTER_SEG.end - SHATTER_SEG.start) * 0.35) : 9999;
export const CLIMAX_T = CLIMAX_SEG ? CLIMAX_SEG.start + Math.min(1.1, (CLIMAX_SEG.end - CLIMAX_SEG.start) * 0.35) : 9999;
export const AFTER_SHATTER = (SHATTER_SEG ? SHATTER_T : CLIMAX_T) + 0.1;
export const SUNRISE_IDS = SHOTS.filter((s) => s.scene === "sunrise_wide").map((s) => s.id);

export const XFADE: Record<number, number> = {};
for (let i = 1; i < SHOTS.length; i++) {
  if (SHOTS[i].light !== SHOTS[i - 1].light) XFADE[SHOTS[i].id] = 8;
}
export const FLASH_AT = 999999;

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

export const bridgeState = (_id: number, t: number): BridgeState => ({
  bounce: 0.015 * Math.sin(t * 1.4),
  drop: 0, snap: 0, collapsed: false,
});

export type Cam = { pos: V3; look: V3; fov: number; roll: number };
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
export const ANCHOR: V3 = [-2.7, D0 + 0.62, -37];
export const snapEnd = (_snap: number): V3 => [ANCHOR[0], ANCHOR[1], ANCHOR[2]];

export const camAt = (id: number, f: number): Cam => {
  const s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
  const u = clamp01((f - s.a) / Math.max(1, s.b - s.a));
  const g = glide(u);
  const lerpV = (a: V3, b: V3, k: number): V3 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  const L = (a: number, b: number, k: number) => a + (b - a) * k;
  const alt = s.id % 2 === 0;

  switch (s.scene) {
    case "bridge_wide":
      if (alt) {
        // Alternate angle: lower sweeping 3/4 rail glimpse so back-to-back wides always feel fresh
        return { pos: lerpV([-1.7, D0 + 2.2, -16.8], [-1.0, D0 + 1.8, -19.2], g), look: [0.05, D0 + 1.35, -23.1], fov: L(48, 43, g), roll: 0.018 };
      }
      return { pos: lerpV([0.45, D0 + 3.5, -33.2], [-0.35, D0 + 2.6, -29.0], g), look: [0.0, D0 + 1.35, -22.5], fov: L(52, 46, g), roll: L(-0.014, 0.012, g) };
    case "duo_bridge":
      // Subtle split mid-shot on long narration lines (> 7.5 s)
      if ((s.end - s.start) > 7.5 && u > 0.52) {
        const g2 = glide((u - 0.52) / 0.48);
        return { pos: lerpV([0.65, D0 + 1.56, -19.6], [0.42, D0 + 1.48, -20.4], g2), look: [-0.02, D0 + 1.24, -23.1], fov: L(41, 37, g2), roll: -0.012 };
      }
      return { pos: lerpV([-0.25, D0 + 1.65, -17.3], [-0.05, D0 + 1.48, -19.2], g), look: [-0.05, D0 + 1.22, -23.1], fov: L(45, 39, g), roll: L(0.012, -0.01, g) };
    case "leo_cu":
    case "hero_cu":
      return { pos: lerpV([0.92, D0 + 1.60, -19.4], [0.70, D0 + 1.54, -20.3], g), look: [LEO_AT[0], D0 + 1.38, LEO_AT[2]], fov: L(41, 36, g), roll: alt ? 0.014 : -0.014 };
    case "nora_cu":
    case "partner_cu":
      return { pos: lerpV([-0.96, D0 + 1.24, -19.6], [-0.72, D0 + 1.18, -20.5], g), look: [NORA_AT[0], D0 + 1.06, NORA_AT[2]], fov: L(41, 36, g), roll: alt ? -0.012 : 0.012 };
    case "town_window":
      return { pos: lerpV([-12.5, D0 + 1.85, -30.5], [-12.2, D0 + 1.72, -31.8], g), look: [MOM_AT[0], D0 + 1.55, -36.3], fov: L(44, 38, g), roll: -0.01 };
    case "nora_alone":
    case "partner_alone":
      return { pos: lerpV([0.2, D0 + 1.55, -17.8], [-0.55, D0 + 1.06, -20.4], g), look: [-1.15, D0 + 0.85, -23.4], fov: L(46, 37, g), roll: 0.018 };
    case "swing_park":
      return { pos: lerpV([PARK[0] + 0.65, D0 + 1.78, PARK[2] - 8.6], [PARK[0] - 0.55, D0 + 1.92, PARK[2] - 7.5], g), look: [PARK[0] + 0.2, D0 + 1.70, PARK[2]], fov: L(44, 40, g), roll: L(-0.012, 0.012, g) };
    case "bridge_run": {
      const bob = 0.08 * Math.sin(f * 0.72);
      return { pos: lerpV([0.85, D0 + 1.12 + bob, -16.8], [0.42, D0 + 1.25 + bob, -19.4], g), look: [0.18, D0 + 1.28, -23.2], fov: L(48, 41, g), roll: -0.04 + 0.012 * Math.sin(f * 0.35) };
    }
    case "shatter":
    case "climax_moment": {
      const t = f / FPS;
      const shake = Math.abs(t - CLIMAX_T) < 0.22 ? 0.07 * Math.sin((t - CLIMAX_T) * 70) : 0;
      return { pos: lerpV([0.12, D0 + 1.16, -18.8], [0.0, D0 + 1.08, -19.9], g), look: [shake, D0 + 0.96, -23.1], fov: L(44, 38, g), roll: 0.015 };
    }
    case "tower_balcony":
      // Character standing atop the stone tower cornice (y=17.9) overlooking the town!
      return { pos: lerpV([1.85, 19.65, -31.8], [1.65, 19.4, -30.5], g), look: [BALCONY_AT[0], 19.25, BALCONY_AT[2]], fov: L(44, 38, g), roll: -0.01 };
    case "river_view":
      // Looking over the wooden deck railing toward the painted blue river & town banks
      return { pos: lerpV([0.65, D0 + 2.65, -18.5], [-0.45, D0 + 2.35, -16.2], g), look: [5.5, D0 - 3.6, -2.0], fov: L(52, 48, g), roll: 0.01 };
    case "town_square":
      // Sweeping view of the cobblestone town square, painted houses, and gathered townsfolk
      return { pos: lerpV([2.6, D0 + 2.6, -26.5], [1.4, D0 + 2.2, -29.0], g), look: [-5.5, D0 + 1.5, -34.5], fov: L(52, 48, g), roll: -0.01 };
    case "sunrise_wide":
    default: {
      const si = SUNRISE_IDS.indexOf(s.id);
      if (s.slug === "lb23_sunrise" || (SUNRISE_IDS.length >= 2 && si === 0)) {
        return { pos: lerpV([-1.05, D0 + 1.38, -17.6], [-0.82, D0 + 1.30, -19.0], g), look: [NORA_AT[0], D0 + 1.06, NORA_AT[2]], fov: L(46, 42, g), roll: 0.01 };
      }
      if (s.slug === "lb24_mom" || (SUNRISE_IDS.length >= 3 && si === 1)) {
        return { pos: lerpV([-1.35, D0 + 1.62, -19.6], [-1.05, D0 + 1.54, -20.8], g), look: [-1.1, D0 + 1.32, -23.8], fov: L(44, 40, g), roll: -0.01 };
      }
      // Final wide sunrise shot: joyful characters framed through the stone tower archway.
      return { pos: lerpV([-0.3, D0 + 3.2, -33.5], [0.25, 13.8, -42.5], g), look: [-0.15, 12.2, -25.0], fov: L(56, 62, g), roll: 0.0 };
    }
  }
};

export const keyEnd = (_id: number, f: number) => f;
export const dofAt = (_f: number) => ({ cInf: 0, focus: undefined as ((f: number) => V3) | undefined });
export const focusAt = (id: number, f: number): V3 => camAt(id, f).look;
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];

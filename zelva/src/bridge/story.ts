// Dynamic word-synced timeline for "The Lantern Bridge" (2.5-3 min emotional short)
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
  sfx?: string | null;
  text: string;
  start: number;
  spoken_end: number;
  end: number;
  a: number;
  b: number;
};

type TimingsFile = {
  id: string;
  title: string;
  kicker: string;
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

// Cast anchors on the bridge deck (facing +z puts +x on screen LEFT, -x on screen RIGHT)
export const LEO_AT: V3 = [0.50, D0, -23.0];
export const NORA_AT: V3 = [-0.56, D0, -23.2];
export const MOM_AT: V3 = [-3.6, D0, -39.2];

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
  sfx: string | null;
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
  rain: !!s.rain,
  thunder: !!s.thunder,
  sfx: s.sfx ?? null,
  start: s.start,
  end: s.end,
}));

export const SHATTER_SEG = SHOTS.find((s) => s.sfx === "shatter" || s.scene === "shatter");
export const SHATTER_T = SHATTER_SEG ? SHATTER_SEG.start + Math.min(1.1, (SHATTER_SEG.end - SHATTER_SEG.start) * 0.35) : 9999;
export const AFTER_SHATTER = SHATTER_T + 0.1;

// Soft crossfades only when time-of-day / lighting mood shifts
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

// ---------------- camera choreography per scene (gentle cinema glides, zero static holds!) ----------------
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

  switch (s.scene) {
    case "bridge_wide":
      return { pos: lerpV([0.4, D0 + 3.4, -33.2], [-0.3, D0 + 2.8, -29.2], g), look: [0.0, D0 + 1.4, -22.5], fov: L(52, 48, g), roll: L(-0.012, 0.01, g) };
    case "duo_bridge":
      return { pos: lerpV([-0.15, D0 + 1.62, -17.6], [-0.05, D0 + 1.48, -19.2], g), look: [-0.05, D0 + 1.24, -23.1], fov: L(44, 39, g), roll: L(0.01, -0.01, g) };
    case "leo_cu":
      return { pos: lerpV([0.85, D0 + 1.60, -19.8], [0.68, D0 + 1.54, -20.6], g), look: [LEO_AT[0], D0 + 1.44, LEO_AT[2]], fov: L(39, 35, g), roll: -0.012 };
    case "nora_cu":
      return { pos: lerpV([-0.92, D0 + 1.26, -20.0], [-0.74, D0 + 1.20, -20.8], g), look: [NORA_AT[0], D0 + 1.12, NORA_AT[2]], fov: L(39, 35, g), roll: 0.012 };
    case "town_window":
      return { pos: lerpV([-5.6, D0 + 1.9, -34.2], [-4.8, D0 + 1.65, -35.8], g), look: [MOM_AT[0], D0 + 1.42, MOM_AT[2]], fov: L(42, 38, g), roll: -0.01 };
    case "nora_alone":
      return { pos: lerpV([0.25, D0 + 1.48, -18.2], [-0.25, D0 + 1.12, -20.4], g), look: [NORA_AT[0], D0 + 0.90, NORA_AT[2]], fov: L(45, 38, g), roll: 0.015 };
    case "swing_park":
      return { pos: lerpV([PARK[0] + 0.7, D0 + 1.78, PARK[2] - 8.8], [PARK[0] - 0.5, D0 + 1.95, PARK[2] - 7.6], g), look: [PARK[0] + 0.25, D0 + 1.72, PARK[2]], fov: L(44, 41, g), roll: L(-0.012, 0.012, g) };
    case "bridge_run": {
      const bob = 0.07 * Math.sin(f * 0.7);
      return { pos: lerpV([0.75, D0 + 1.12 + bob, -16.8], [0.45, D0 + 1.24 + bob, -19.5], g), look: [0.1, D0 + 1.32, -23.4], fov: L(48, 42, g), roll: -0.038 + 0.01 * Math.sin(f * 0.35) };
    }
    case "shatter": {
      const t = f / FPS;
      const shake = Math.abs(t - SHATTER_T) < 0.22 ? 0.08 * Math.sin((t - SHATTER_T) * 75) : 0;
      return { pos: lerpV([0.15, D0 + 1.12, -19.2], [0.0, D0 + 1.04, -20.2], g), look: [-0.04 + shake, D0 + 0.96, -23.1], fov: L(42, 37, g), roll: 0.016 };
    }
    case "tower_balcony":
      return { pos: lerpV([1.25, D0 + 1.85, -20.2], [0.95, D0 + 1.68, -21.0], g), look: [LEO_AT[0], D0 + 1.46, LEO_AT[2]], fov: L(42, 37, g), roll: -0.01 };
    case "sunrise_wide":
    default:
      return { pos: lerpV([-0.25, D0 + 2.85, -31.8], [0.35, D0 + 4.8, -36.4], g), look: [0.0, D0 + 1.5, -23.0], fov: L(50, 56, g), roll: 0.0 };
  }
};

export const keyEnd = (_id: number, f: number) => f;
export const dofAt = (_f: number) => ({ cInf: 0, focus: undefined as ((f: number) => V3) | undefined });
export const focusAt = (id: number, f: number): V3 => camAt(id, f).look;
export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [];

export type ShotSpec = {
  id: string;
  start: number;
  end: number;
  camera: string;
  speaker: string;
  text: string;
  caption_pre: string;
  caption_gold: string;
  cap_pos?: 'top' | 'bottom';
  title_card?: boolean;
  kai_expr: string;
  king_expr: string;
  mira_expr: string;
  flash?: number;
  stomp?: number;
  lightning?: number;
  wind_aura?: boolean;
  foot_aura?: boolean;
  manga_flash?: number;
  shake?: number;
  roll?: number;
};

export type TimingsData = {
  story: {
    id: string;
    title: string;
    kicker: string;
    theme?: string;
    duration: number;
    fps: number;
    width: number;
    height: number;
    shots: ShotSpec[];
  };
  total_frames: number;
  fps: number;
  duration: number;
  mouth_env: Record<string, number[]>;
};

export const clamp = (v: number, lo: number, hi: number) =>
  v < lo ? lo : v > hi ? hi : v;

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const smooth = (t: number) => {
  const u = clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

export type DebrisSeed = {
  angle: number;
  radius: number;
  vx: number;
  vz: number;
  vy: number;
  rx: number;
  ry: number;
  rz: number;
  sx: number;
  sy: number;
  sz: number;
};

/** Deterministic seeded rock debris ring shared conceptually with Blender Cycles engine. */
export function makeDebrisSeeds(count = 24): DebrisSeed[] {
  const out: DebrisSeed[] = [];
  let s = 1337;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const radius = 2.0 + rnd() * 2.2;
    const speed = 2.1 + rnd() * 3.0;
    out.push({
      angle,
      radius,
      vx: Math.cos(angle) * speed,
      vz: Math.sin(angle) * speed,
      vy: 4.4 + rnd() * 4.8,
      rx: (rnd() - 0.5) * 6.0,
      ry: (rnd() - 0.5) * 6.0,
      rz: (rnd() - 0.5) * 6.0,
      sx: 0.28 + rnd() * 0.34,
      sy: 0.14 + rnd() * 0.18,
      sz: 0.28 + rnd() * 0.32,
    });
  }
  return out;
}

export function evalDebris(d: DebrisSeed, t: number, stompT: number) {
  const dt = Math.max(0, t - stompT);
  const g = 13.5;
  const y0 = 0.08;
  const x0 = Math.cos(d.angle) * d.radius;
  const z0 = Math.sin(d.angle) * d.radius;
  if (dt <= 0) {
    return { x: x0, y: y0, z: z0, rotX: 0, rotY: d.angle, rotZ: 0 };
  }
  // Single clean bounce for realism
  const tLand = (d.vy + Math.sqrt(d.vy * d.vy + 2 * g * y0)) / g;
  if (dt <= tLand) {
    return {
      x: x0 + d.vx * dt,
      y: Math.max(0.1, y0 + d.vy * dt - 0.5 * g * dt * dt),
      z: z0 + d.vz * dt,
      rotX: d.rx * dt,
      rotY: d.angle + d.ry * dt,
      rotZ: d.rz * dt,
    };
  }
  const dt2 = dt - tLand;
  const vy2 = 0.34 * d.vy;
  const tLand2 = (2 * vy2) / g;
  const bDt = Math.min(dt2, tLand2);
  const settleT = tLand + bDt;
  return {
    x: x0 + d.vx * (tLand + bDt * 0.45),
    y: Math.max(0.1, 0.1 + vy2 * bDt - 0.5 * g * bDt * bDt),
    z: z0 + d.vz * (tLand + bDt * 0.45),
    rotX: d.rx * settleT * 0.8,
    rotY: d.angle + d.ry * settleT * 0.8,
    rotZ: d.rz * settleT * 0.8,
  };
}

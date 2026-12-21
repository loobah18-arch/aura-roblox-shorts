// Cast staging for "The Never-Blink Gate" in the Zelva flat-2D-sprites-in-3D-world style.
// Reuses Pool, Actor, Fx, cardShade, blobMaterial, Pen, bodyFront, townsfolk, fx* from the Zelva repo.
import * as THREE from "three";
import {
  Pen, bodyFront, townsfolk, KAI, MIRA, STORM_KING, KID,
  fxBurst, fxSplash, fxCreak, fxPuff, fxShadow, fxContact, fxLongShadow, fxAuraWind, fxGlowRing,
  Outfit, Expr, FrontOpts,
} from "./toon";
import {
  FPS, D0, SHOTS, KAI_AT, MIRA_AT, KING_AT, KING_SCALE, STOMP_T, REVEAL_T, MANGA_A, MANGA_B,
  deckY, clamp01, smooth, BridgeState, V3,
} from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

// ---------------- canvas pool ----------------
type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };
const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  return { cv, tex, w, h };
};
export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) { const l = want.get(r.key); if (l) l.push(r); else want.set(r.key, [r]); }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, e.w, e.h); g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

// ---------------- sprite meshes ----------------
const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216;
export const SU_SWING = 2.3 / 1830;
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);
const ROOTS = new Set<THREE.Object3D>();

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D, geo: THREE.BufferGeometry = BODY) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => { const rt = r.getRenderTarget(); CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920; };
    this.mesh.castShadow = false; this.mesh.receiveShadow = true; this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ"; this.mesh.renderOrder = 1; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
    ROOTS.add(parent);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}

export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false; this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = this.r!.key.includes("longshadow") ? 0.6 : 0;
    }
  }
}

export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; geo?: "body" | "swing"; roll?: number; size?: [number, number, number];
};
export type FxPlace = { key: string; cw: number; ch: number; draw: (p: Pen) => void; x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean };
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 120) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const tier = (d: number): [number, number, number] =>
  d < 3.6 ? [1800, 3000, 3.0] : d < 7.2 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

// ---------------- lighting ----------------
const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" = "day";
const sunOf = (root: THREE.Object3D) => {
  let s: THREE.DirectionalLight | null = null;
  root.traverse((o) => { if (!s && o instanceof THREE.DirectionalLight && o.castShadow) s = o; });
  return s as THREE.DirectionalLight | null;
};
const findSun = (cam: CamInfo, out: THREE.Vector3) => {
  if (cam.sun) return out.copy(cam.sun).normalize();
  let best: THREE.DirectionalLight | null = null, err = Infinity;
  for (const r of ROOTS) {
    if (!r.parent) continue;
    const s = sunOf(r);
    if (!s) continue;
    const d = tmp.copy(s.target.position).sub(cam.pos), e = Math.abs(d.dot(cam.right)) / (d.length() || 1);
    if (e < err) { err = e; best = s; }
  }
  return best ? out.copy(best.position).sub(best.target.position).normalize() : out;
};
const light2D = (cam: CamInfo) => {
  const sx = SUN.dot(cam.right), sy = -SUN.y;
  return Math.round(Math.atan2(sy, sx) / (Math.PI / 4)) * (Math.PI / 4);
};

// ---------------- blinks & expression mapping ----------------
const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number) => {
  const f = Math.round(t * FPS);
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 400; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(35 + 65 * hh(i * 31 + n, 13));
  }
  return 0;
};
const mapExpr = (e: string): Expr => {
  switch (e) {
    case "angry": return "angry";
    case "smirk": return "smirk";
    case "scared": case "worried": return "nervous";
    case "wow": case "shock": return "shock";
    case "grin": return "grin";
    case "smile": return "smile";
    default: return "neutral";
  }
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

const person = (cam: CamInfo, okey: string, o: Outfit, seed: number, x: number, y: number, z: number, fo: FrontOpts, scale = 1): Place => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const f2: FrontOpts = { ...fo, light: light2D(cam), seed };
  return {
    key: `F|${okey}|${fkey(f2)}`,
    x, y, z, scale,
    draw: (p) => bodyFront(p, o, f2),
    size: [w, h, k],
  };
};

// ---------------- contact shadows ----------------
const CONTACT: Record<"day" | "golden", [number, number, number]> = { day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33] };
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.4, Math.max(0.5, 1.6 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c, w: 0.72 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc, w: 0.56 * sc, h: 0.44 * sc, flat: true, rot });
};

// ---------------- main stage ----------------
export const SIGN_AT: V3 = [2.25, D0, -30.9];

export const stage = (id: number, t: number, b: BridgeState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  const f = Math.round(t * FPS);
  LNAME = s.light;
  findSun(cam, SUN);

  // ---- KAI (hero, never blinks until s12 manga flash!) ----
  const kaiY = deckY(KAI_AT[2], b);
  const kaiExpr = mapExpr(s.kai_expr);
  const kaiBlink = f >= MANGA_A && f < MANGA_B ? 1 : t < REVEAL_T ? 0 : lidAt(t - 3.0, 11);
  const kaiPhase = q((t * (s.wind_aura ? 1.8 : 0.75)) % 1, 30);
  const kaiHeadTilt = s.id === 4 || s.id === 10 || s.id === 14 ? -3 : 0;
  out.places.push(person(cam, "kai", KAI, 1, KAI_AT[0], kaiY, KAI_AT[2], {
    mode: "stand", expr: kaiExpr, blink: kaiBlink, phase: kaiPhase, facing: 1, headTilt: kaiHeadTilt,
    tilt: s.wind_aura ? -2.2 : 0,
  }, 1.0));
  blob(out, KAI_AT[0], kaiY, KAI_AT[2], 1.05);

  // ---- MIRA (best friend watching from just behind-left of Kai) ----
  const miraY = deckY(MIRA_AT[2], b);
  const miraExpr = t >= STOMP_T && t < STOMP_T + 0.55 ? "nervous" : mapExpr(s.mira_expr);
  const miraWave = s.id === 3 || s.id === 7 ? q(0.35 * Math.sin(t * 7.5), 30) : s.id >= 15 ? q(Math.sin(t * 9), 30) : undefined;
  out.places.push(person(cam, "mira", MIRA, 3, MIRA_AT[0], miraY, MIRA_AT[2], {
    mode: "stand", expr: miraExpr, blink: lidAt(t, 22), phase: q((t * (s.wind_aura ? 1.6 : 0.7)) % 1, 30),
    facing: 1, wave: miraWave,
  }, 0.94));
  blob(out, MIRA_AT[0], miraY, MIRA_AT[2], 0.95);

  // ---- STORM KING (colossal guardian, towering on the far half of the span) ----
  const kingY = deckY(KING_AT[2], b);
  const kingStompDip = t >= STOMP_T && t < STOMP_T + 0.35 ? -0.18 * Math.sin(((t - STOMP_T) / 0.35) * Math.PI) : 0;
  const kingExpr = mapExpr(s.king_expr);
  const kingTilt = s.id === 5 && t >= STOMP_T && t < STOMP_T + 0.5 ? 2.5 : s.id >= 13 ? -2.0 : 0;
  const kingWave = s.id === 5 || s.id === 13 ? q(Math.sin(t * 6) * 0.4, 30) : undefined;
  out.places.push(person(cam, "king", STORM_KING, 5, KING_AT[0], kingY + kingStompDip, KING_AT[2], {
    mode: "stand", expr: kingExpr, blink: 0, phase: q((t * 0.6) % 1, 30),
    facing: -1, tilt: kingTilt, wave: kingWave,
  }, KING_SCALE));
  blob(out, KING_AT[0], kingY, KING_AT[2], KING_SCALE * 0.95);

  // ---- TWIST PAYOFF: Kai's long shadow creeping across the planks past the King! ----
  if (s.foot_aura || t >= 22.4) {
    const ext = t < 27.4 ? 0.25 + 0.58 * smooth((t - 22.4) / 5.0) : 1.0;
    const eyesGlow = t >= REVEAL_T;
    // Card stays fixed at 15.8 m spanning z=-24.8..-9.0; rot=PI puts canvas bottom (feet) at -24.0 and tip (+eyes) past the King (-10.5)
    out.fx.push({
      key: `longshadow|${q(ext, 30)}|${eyesGlow ? 1 : 0}`,
      cw: 240, ch: 1200,
      draw: (p) => fxLongShadow(p, ext, eyesGlow),
      x: 0.0, y: D0 + 0.055, z: KAI_AT[2] + 7.7,
      w: 1.55, h: 15.8, flat: true, rot: Math.PI, soft: true,
    });
  }

  // ---- TOWNSFOLK watching on the near quay (cheer after the twist!) ----
  const cheer = t >= REVEAL_T;
  for (let i = 0; i < 16; i++) {
    const sx = i % 2 ? 1 : -1;
    const k = i >> 1;
    const x = sx * (5.2 + (k % 4) * 1.9 + hh(i) * 0.4);
    const z = -31.8 - Math.floor(k / 4) * 2.2 - hh(i, 2) * 0.8;
    const kid = i % 5 === 2;
    const hop = kid && cheer ? Math.max(0, Math.sin(t * 7 + i)) * 0.16 : 0;
    const o = kid ? KID : FOLK[i % 6];
    const ex: Expr = cheer ? (i % 2 ? "grin" : "laugh") : (i % 3 === 0 ? "nervous" : "neutral");
    out.places.push(person(cam, kid ? "tkid" : `tf${i % 6}`, o, 10 + (i % 7), x, D0 + hop, z, {
      mode: "stand", expr: ex, blink: lidAt(t, i + 40),
      wave: cheer && i % 3 === 0 ? q(Math.sin(t * 9 + i), 30) : undefined,
    }, kid ? 0.72 : 1.0));
    blob(out, x, D0, z, kid ? 0.72 : 1.0);
  }

  // ---- VFX: Storm King stomp burst, golden shock ring, dust puffs, chain creaks ----
  if (t >= STOMP_T && t < STOMP_T + 0.52) {
    const u = (t - STOMP_T) / 0.52;
    out.fx.push({ key: `burst|${q(u, 30)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, q(u, 30), "#ffd86a", 12, 50, 240), x: KING_AT[0], y: kingY + 0.65, z: KING_AT[2] - 1.2, w: 4.5, h: 4.5 });
    out.fx.push({ key: `puff|${q(u, 30)}`, cw: 300, ch: 300, draw: (p) => fxPuff(p, q(u, 30)), x: -1.4, y: kingY + 0.85, z: KING_AT[2] - 0.8, w: 3.4, h: 3.4, soft: true });
    out.fx.push({ key: `puff|${q(u, 30)}`, cw: 300, ch: 300, draw: (p) => fxPuff(p, q(u, 30)), x: 1.4, y: kingY + 0.85, z: KING_AT[2] - 0.8, w: 3.4, h: 3.4, soft: true });
  }
  if (t >= STOMP_T && t < STOMP_T + 1.05) {
    const u = (t - STOMP_T) / 1.05;
    out.fx.push({ key: `glowring|${q(u, 30)}`, cw: 600, ch: 600, draw: (p) => fxGlowRing(p, q(u, 30), "#ffd15c"), x: KING_AT[0], y: D0 + 0.08, z: KING_AT[2], w: 9.5, h: 9.5, flat: true, soft: true });
  }
  if (s.wind_aura) {
    const u = q((t * 0.9) % 1, 30);
    out.fx.push({ key: `wind|${u}`, cw: 500, ch: 300, draw: (p) => fxAuraWind(p, u), x: 0.0, y: D0 + 1.55, z: KAI_AT[2] - 0.4, w: 4.2, h: 2.5, soft: true });
    out.fx.push({ key: `creak|${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x: -2.6, y: D0 + 3.8, z: -18.0, w: 1.1, h: 1.1, rot: -0.3 });
    out.fx.push({ key: `creak|${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x: 2.6, y: D0 + 3.8, z: -18.0, w: 1.1, h: 1.1, rot: 0.3 });
  }
  if (t >= REVEAL_T && t < REVEAL_T + 0.7) {
    const u = (t - REVEAL_T) / 0.7;
    out.fx.push({ key: `revburst|${q(u, 30)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, q(u, 30), "#ff4d6a", 12, 48, 240), x: KING_AT[0], y: kingY + 4.4, z: KING_AT[2] + 0.3, w: 4.8, h: 4.8 });
    out.fx.push({ key: `revring|${q(u, 30)}`, cw: 600, ch: 600, draw: (p) => fxGlowRing(p, q(u, 30), "#ff3b52"), x: 0.0, y: D0 + 0.08, z: KING_AT[2] + 1.0, w: 7.5, h: 7.5, flat: true, soft: true });
  }
  return out;
};

// Compatibility exports kept for world.ts imports
export const snapFx = (_tau: number, _at: V3, _out: Stage) => {};
export const splashFx = (_tau: number, _out: Stage) => {};
export const creakFx = (t: number, pts: V3[], out: Stage, size = 0.8) =>
  pts.forEach(([x, y, z], i) => {
    const u = q((t * 1.3 + i * 0.37) % 1, 30);
    out.fx.push({ key: `creak${u}`, cw: 300, ch: 300, draw: (p) => fxCreak(p, u), x, y, z, w: size, h: size, rot: i * 0.6 - 0.6 });
  });
export { FPS };

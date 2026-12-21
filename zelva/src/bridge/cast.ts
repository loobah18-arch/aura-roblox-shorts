// Cast staging for "The Lantern Bridge" (2.5-3 min emotional story) in the Zelva style.
// Reuses Pool, Actor, Fx, cardShade, blobMaterial, Pen, bodyFront, bodySide, swingKid, townsfolk, fx* from Zelva.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, swingKid, townsfolk, LEO, NORA, MOM, KID,
  fxLantern, fxShatterBurst, fxRain, fxWarmSparks, fxPaperBoat, fxChalkStars,
  fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import {
  FPS, D0, PARK, SHOTS, LEO_AT, NORA_AT, MOM_AT, SHATTER_T, AFTER_SHATTER,
  deckY, clamp01, smooth, BridgeState, V3,
} from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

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
      this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = this.r!.key.includes("lantern") ? 2 : 0;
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
const q = (v: number, n = 60) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const tier = (d: number): [number, number, number] =>
  d < 3.6 ? [1800, 3000, 3.0] : d < 7.2 ? [1080, 1800, 1.8] : d < 16 ? [480, 800, 0.8] : [240, 400, 0.4];

const SUN = new THREE.Vector3(0.5, 0.75, -0.4).normalize();
const tmp = new THREE.Vector3();
let LNAME: "day" | "golden" | "storm" | "sunrise" = "day";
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

const LID = [0.5, 1, 1, 0.5];
const lidAt = (t: number, i: number) => {
  const f = Math.round(t * FPS);
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 800; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return LID[k];
    s += Math.round(32 + 56 * hh(i * 31 + n, 13));
  }
  return 0;
};
const fkey = (o: object) => JSON.stringify(o, (_k, v) => (typeof v === "number" ? q(v) : v));

const person = (cam: CamInfo, okey: string, o: Outfit, seed: number, x: number, y: number, z: number, fo: FrontOpts, scale = 1): Place => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2 * scale, z)) / scale;
  const [w, h, k] = tier(d);
  const f2: FrontOpts = { ...fo, light: light2D(cam), seed };
  return { key: `F|${okey}|${fkey(f2)}`, x, y, z, scale, draw: (p) => bodyFront(p, o, f2), size: [w, h, k] };
};

const CONTACT: Record<"day" | "golden" | "storm" | "sunrise", [number, number, number]> = {
  day: [0.2, 0.21, 0.33], golden: [0.24, 0.2, 0.33], storm: [0.14, 0.16, 0.28], sunrise: [0.25, 0.2, 0.34],
};
const TAIL: [number, number, number] = [0.42, 0.44, 0.62];
const toSrgb = (v: number) => { const c = clamp01(v); return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055; };
const hexOf = (c: [number, number, number], k: number) => "#" + c.map((v) => Math.round(255 * toSrgb(1 - (1 - v) * k)).toString(16).padStart(2, "0")).join("");
const blob = (out: Stage, x: number, y: number, z: number, sc = 1, k = 1) => {
  const hl = Math.hypot(SUN.x, SUN.z) || 1, ox = -SUN.x / hl, oz = -SUN.z / hl, rot = Math.atan2(-ox, -oz);
  if (LNAME === "day") {
    const el = Math.asin(Math.min(0.99, Math.max(0.1, SUN.y)));
    const len = Math.min(2.2, Math.max(0.5, 1.5 / Math.tan(el))) * sc, h = len + 0.55 * sc, c = 0.3 * h;
    const tc = hexOf(TAIL, k);
    out.fx.push({ key: `blob|shadow|${tc}`, cw: 128, ch: 256, draw: (p) => fxShadow(p, tc), x: x + ox * c, y: y + 0.018, z: z + oz * c, w: 0.7 * sc, h, flat: true, rot });
  }
  const cc = hexOf(CONTACT[LNAME], k);
  out.fx.push({ key: `blob|contact|${cc}`, cw: 128, ch: 128, draw: (p) => fxContact(p, cc), x: x + ox * 0.03 * sc, y: y + 0.022, z: z + oz * 0.03 * sc, w: 0.56 * sc, h: 0.44 * sc, flat: true, rot });
};

const addLantern = (out: Stage, x: number, y: number, z: number, brightness: number, tint: string, broken = false, size = 0.72) => {
  const bq = q(brightness, 20);
  out.fx.push({
    key: `lantern|${bq}|${tint}|${broken ? 1 : 0}`,
    cw: 320, ch: 420,
    draw: (p) => fxLantern(p, bq, tint, broken),
    x, y, z, w: size, h: size * (420 / 320), soft: true,
  });
};

export const SIGN_AT: V3 = [2.25, D0, -30.9];

export const stage = (id: number, t: number, b: BridgeState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
  LNAME = s.light;
  findSun(cam, SUN);

  const postShatter = t >= AFTER_SHATTER || s.scene === "tower_balcony" || s.scene === "sunrise_wide";
  const flicker = 0.06 * Math.sin(t * 11.0) + 0.04 * Math.sin(t * 19.3);

  // Nora's warmth level drops from Act 1 -> Act 5 ember -> blazes golden after shatter!
  const noraBright = postShatter
    ? 1.15
    : s.act <= 1 ? 0.52 + flicker
    : s.act === 2 ? 0.36 + flicker
    : s.act === 3 ? 0.22 + flicker
    : s.act === 4 ? 0.26 + flicker
    : 0.12 + 0.05 * Math.sin(t * 18.0);
  const leoBright = postShatter ? 0.0 : 0.96;

  const leoMoodExpr: Expr =
    s.scene === "tower_balcony" || s.scene === "sunrise_wide" ? "soft_smile"
    : s.mood === "sad" ? "sad"
    : s.mood === "joy" ? "grin"
    : s.mood === "tense" || s.mood === "climax" ? "nervous"
    : s.mood === "gentle" ? "soft_smile"
    : "smile";
  const noraMoodExpr: Expr =
    postShatter ? "laugh"
    : s.scene === "nora_alone" ? "cry"
    : s.mood === "sad" ? "sad"
    : s.mood === "joy" ? "laugh"
    : s.mood === "tense" || s.mood === "climax" ? "pained"
    : "smile";

  // -------- SPECIAL SCENE: Park Swing (Act 4 Best Day Ever!) --------
  if (s.scene === "swing_park") {
    const th = 0.38 * Math.sin(t * 2.1);
    const vel = Math.cos(t * 2.1);
    const kick = q(0.35 + 0.5 * vel, 30);
    const light = light2D(cam), lid = lidAt(t, 78);
    out.places.push({
      key: `swing|nora|${kick}|${q(light)}|${lid}`, geo: "swing",
      x: PARK[0], y: PARK[1] + 2.88, z: PARK[2], yaw: Math.PI, roll: th,
      draw: (p) => swingKid(p, NORA, kick, "laugh", light, lid), size: [490, 1610, 0.7],
    });
    const px = PARK[0] + 1.15, pz = PARK[2] + 0.1;
    const so: SideOpts = { mode: "push", pose: q(Math.max(0, Math.sin(t * 2.1)), 30), expr: "grin", blink: lidAt(t, 77), light: light2D(cam), seed: 1 };
    out.places.push({
      key: `S|leo|${fkey(so)}`, x: px, y: D0, z: pz, mirror: false, yaw: Math.PI,
      draw: (p) => bodySide(p, LEO, so), size: [1080, 1800, 1.8],
    });
    blob(out, px, D0, pz, 1.0);
    addLantern(out, PARK[0] + 0.85, D0 + 1.05, PARK[2] - 0.5, 0.92, "#ffcb5e", false, 0.65);
    out.fx.push({ key: "chalk", cw: 420, ch: 260, draw: fxChalkStars, x: PARK[0] + 0.3, y: D0 + 0.04, z: PARK[2] - 2.4, w: 3.2, h: 2.0, flat: true, soft: true });
    return out;
  }

  // -------- MAIN BRIDGE SCENES --------
  const yLeo = deckY(LEO_AT[2], b), yNora = deckY(NORA_AT[2], b);
  const leoX = s.scene === "nora_alone" ? 1.15 : LEO_AT[0];
  const leoZ = s.scene === "nora_alone" ? -27.2 : LEO_AT[2];
  const noraX = s.scene === "shatter" ? 0.05 : NORA_AT[0];
  const noraZ = s.scene === "shatter" ? -23.05 : NORA_AT[2];
  const leoRun = s.scene === "bridge_run";
  const leoKneel = s.scene === "shatter";

  out.places.push(person(cam, "leo", LEO, 1, leoX, leoKneel ? yLeo - 0.14 : yLeo, leoZ, {
    mode: leoRun ? "march" : "stand",
    expr: leoMoodExpr,
    blink: lidAt(t, 11),
    phase: q((t * (leoRun ? 2.6 : 0.7)) % 1, 30),
    facing: -1,
    tilt: leoRun ? 6 : leoKneel ? -5 : 0,
    headTilt: s.mood === "sad" || s.scene === "tower_balcony" ? 3 : 0,
  }, 1.0));
  blob(out, leoX, yLeo, leoZ, 1.02);

  if (s.scene !== "tower_balcony") {
    out.places.push(person(cam, "nora", NORA, 3, noraX, s.scene === "nora_alone" ? yNora - 0.12 : yNora, noraZ, {
      mode: s.scene === "nora_alone" ? "sit" : "stand",
      expr: noraMoodExpr,
      blink: noraMoodExpr === "cry" ? 0 : lidAt(t, 22),
      phase: q((t * (s.mood === "joy" ? 1.5 : 0.7)) % 1, 30),
      facing: 1,
      wave: s.mood === "joy" || postShatter ? q(Math.sin(t * 7.5), 24) : undefined,
    }, 0.76));
    blob(out, noraX, yNora, noraZ, 0.80);
  }

  // Lantern props floating cleanly beside Leo & Nora's hands
  if (s.scene === "shatter") {
    const pre = t < SHATTER_T;
    addLantern(out, leoX - 0.34, yLeo + 0.92, leoZ + 0.36, pre ? 1.15 : 0.0, "#ffd45e", !pre, 0.78);
    addLantern(out, noraX + 0.25, yNora + 0.88, noraZ + 0.38, pre ? 0.18 : 1.25, pre ? "#ff9254" : "#ffe066", false, pre ? 0.56 : 0.88);
    if (t >= SHATTER_T - 0.05 && t < SHATTER_T + 1.15) {
      const u = clamp01((t - SHATTER_T + 0.05) / 1.2);
      out.fx.push({ key: `shat|${q(u, 30)}`, cw: 600, ch: 600, draw: (p) => fxShatterBurst(p, q(u, 30)), x: 0.1, y: yNora + 0.96, z: noraZ + 0.45, w: 3.4, h: 3.4, soft: true });
    }
  } else {
    addLantern(out, leoX - 0.38, yLeo + (leoRun ? 1.18 : 1.04), leoZ + 0.35, leoBright, "#ffcf5c", postShatter, 0.68);
    if (s.scene !== "tower_balcony") {
      addLantern(out, noraX + 0.32, yNora + (s.scene === "nora_alone" ? 0.62 : 0.84), noraZ + 0.35, noraBright, postShatter ? "#ffe066" : "#ff9b5c", false, postShatter ? 0.82 : 0.52);
    }
  }

  // Joy props: paper boats on deck & river, chalk stars on quay
  if (s.act === 4) {
    out.fx.push({ key: "pboat1", cw: 260, ch: 180, draw: fxPaperBoat, x: -0.95, y: D0 + 0.14, z: -22.2, w: 0.55, h: 0.38 });
    out.fx.push({ key: "pboat2", cw: 260, ch: 180, draw: fxPaperBoat, x: 0.9, y: D0 + 0.14, z: -21.8, w: 0.48, h: 0.34, rot: 0.15 });
    out.fx.push({ key: "chalk", cw: 420, ch: 260, draw: fxChalkStars, x: 0.0, y: D0 + 0.04, z: -21.2, w: 2.2, h: 1.4, flat: true, soft: true });
  }

  // Golden floating sparks around Nora after Leo gives her all his light!
  if (postShatter && s.scene !== "tower_balcony") {
    const u = q((t * 0.42) % 1, 24);
    out.fx.push({ key: `sparks|${u}`, cw: 300, ch: 400, draw: (p) => fxWarmSparks(p, u), x: noraX, y: yNora + 1.4, z: noraZ + 0.45, w: 2.0, h: 2.6, soft: true });
  }

  // Mom behind cottage window (Act 2 dread) or celebrating on sunrise bridge!
  if (s.scene === "town_window") {
    out.places.push(person(cam, "mom", MOM, 7, MOM_AT[0], D0, MOM_AT[2], {
      mode: "stand", expr: "cry", blink: 0, facing: 1,
    }, 0.98));
    blob(out, MOM_AT[0], D0, MOM_AT[2], 1.0);
    addLantern(out, MOM_AT[0] + 0.5, D0 + 1.12, MOM_AT[2] + 0.4, 0.72, "#ffca62", false, 0.65);
  } else if (s.scene === "sunrise_wide") {
    out.places.push(person(cam, "mom", MOM, 7, -1.65, D0, -24.4, {
      mode: "stand", expr: "laugh", blink: lidAt(t, 55), wave: q(Math.sin(t * 7), 24),
    }, 0.98));
    blob(out, -1.65, D0, -24.4, 1.0);
  }

  // Townsfolk gently watching from the quay (cheering at sunrise!)
  for (let i = 0; i < 10; i++) {
    const sx = i % 2 ? 1 : -1;
    const x = sx * (5.8 + (i >> 1) * 1.9);
    const z = -32.2 - (i % 3) * 1.8;
    const kid = i % 4 === 2;
    const ex: Expr = postShatter ? "laugh" : s.light === "storm" ? "nervous" : "soft_smile";
    out.places.push(person(cam, kid ? "tk" : `tf${i % 6}`, kid ? KID : FOLK[i % 6], 10 + (i % 7), x, D0, z, {
      mode: "stand", expr: ex, blink: lidAt(t, i + 40),
    }, kid ? 0.72 : 1.0));
    blob(out, x, D0, z, kid ? 0.72 : 1.0);
  }

  return out;
};

export const snapFx = (_tau: number, _at: V3, _out: Stage) => {};
export const splashFx = (_tau: number, _out: Stage) => {};
export const creakFx = (_t: number, _pts: V3[], _out: Stage, _size = 0.8) => {};
export { FPS };

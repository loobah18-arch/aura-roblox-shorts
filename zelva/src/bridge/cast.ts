// Cast staging for "The Lantern Bridge" (Round 2 polished edition):
// - Lanterns are HELD in characters' raised hands (zero floating disconnected lanterns!)
// - Mom stands right in front of a glowing cottage window (z=-36.5)
// - Leo climbs atop the stone tower cornice (y=17.9) overlooking sunrise!
// - Unobstructed swing park scene + intimate kneeling shatter scene.
import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, swingKid, townsfolk, LEO, NORA, MOM, KID,
  fxLantern, fxShatterBurst, fxWarmSparks, fxPaperBoat, fxChalkStars, fxWindowGlow, fxFogMist,
  fxShadow, fxContact, Outfit, Expr, FrontOpts, SideOpts, HandPropKind,
} from "./toon";

const VALID_EXPRS = new Set<Expr>(["neutral", "stern", "angry", "smirk", "grin", "laugh", "whistle", "nervous", "shock", "relief", "relief_open", "dazed", "smile", "smile_closed", "sad", "cry", "soft_smile"]);
const VALID_HAND_PROPS = new Set<HandPropKind>(["letter", "umbrella", "flower", "teacup", "bell", "key", "book", "paper_boat", "gift_box"]);
const safeExpr = (raw: string | undefined, fb: Expr): Expr => (raw && VALID_EXPRS.has(raw as Expr) ? (raw as Expr) : fb);
const safeHandProp = (raw: string | null | undefined): HandPropKind | null => (raw && VALID_HAND_PROPS.has(raw as HandPropKind) ? (raw as HandPropKind) : null);
import {
  FPS, D0, PARK, SHOTS, TIMINGS, LEO_AT, NORA_AT, MOM_AT, BALCONY_AT, SHATTER_T, CLIMAX_T, HAS_SHATTER_FLASH, AFTER_SHATTER,
  deckY, clamp01, BridgeState, V3, CastOutfit,
} from "./story";

const mergeOutfit = (base: Outfit, ov?: CastOutfit): Outfit => {
  if (!ov) return base;
  return {
    ...base,
    ...(ov.jacket ? { jacket: ov.jacket } : {}),
    ...(ov.pants ? { pants: ov.pants } : {}),
    ...(ov.boots ? { boots: ov.boots } : {}),
    ...(ov.hat !== undefined ? { hat: ov.hat } : {}),
    ...(ov.hair ? { hair: ov.hair } : {}),
    ...(ov.cap ? { cap: ov.cap } : {}),
    ...(ov.sash ? { sash: ov.sash } : {}),
    ...(ov.scarfTail !== undefined ? { scarfTail: ov.scarfTail } : {}),
    ...(ov.buttons ? { buttons: ov.buttons } : {}),
    ...(ov.skin ? { skin: ov.skin } : {}),
    ...(ov.moustache ? { moustache: ov.moustache } : {}),
    ...(ov.dress ? { dress: ov.dress } : {}),
    ...(ov.build ? { build: ov.build } : {}),
  };
};
const HERO_CAST = mergeOutfit(LEO, TIMINGS.cast?.hero);
const PARTNER_CAST = mergeOutfit(NORA, TIMINGS.cast?.partner);
const THIRD_CAST = mergeOutfit(MOM, TIMINGS.cast?.third);
const USE_LANTERNS = TIMINGS.use_lanterns !== undefined ? !!TIMINGS.use_lanterns : true;
const PARTNER_SCALE = PARTNER_CAST.build === "kid" ? 0.76 : PARTNER_CAST.build === "stout" ? 1.04 : 0.96;
const HERO_SCALE = HERO_CAST.build === "kid" ? 0.78 : HERO_CAST.build === "stout" ? 1.05 : 1.0;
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
      this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = this.r!.key.includes("window") ? 0 : 2;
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
const q = (v: number, n = 40) => Math.round(v * n) / n;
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

export const SIGN_AT: V3 = [2.25, D0, -30.9];

export const stage = (id: number, t: number, b: BridgeState, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))];
  LNAME = s.light;
  findSun(cam, SUN);

  const postShatter = t >= AFTER_SHATTER || s.scene === "tower_balcony" || s.scene === "sunrise_wide";
  const flicker = 0.06 * Math.sin(t * 11.0) + 0.04 * Math.sin(t * 19.3);

  const noraBright = postShatter
    ? 1.15
    : s.act <= 1 ? 0.54 + flicker
    : s.act === 2 ? 0.38 + flicker
    : s.act === 3 ? 0.22 + flicker
    : s.act === 4 ? 0.26 + flicker
    : 0.14 + 0.05 * Math.sin(t * 18.0);
  const leoBright = postShatter ? 0.0 : 0.96;

  const leoMoodExpr: Expr = safeExpr(
    s.hero_expr,
    s.scene === "tower_balcony" || s.scene === "sunrise_wide" ? "soft_smile"
    : s.mood === "sad" ? "sad"
    : s.mood === "joy" ? "grin"
    : s.mood === "tense" || s.mood === "climax" ? "nervous"
    : s.mood === "gentle" ? "soft_smile"
    : "smile"
  );
  const isPartnerAlone = s.scene === "nora_alone" || s.scene === "partner_alone";
  const isClimax = s.scene === "shatter" || s.scene === "climax_moment";
  const noraMoodExpr: Expr = safeExpr(
    s.partner_expr,
    postShatter && (s.light === "sunrise" || s.mood === "joy" || s.mood === "hope") ? "laugh"
    : isPartnerAlone ? (s.mood === "sad" || s.mood === "tense" ? "cry" : "sad")
    : s.mood === "sad" ? "sad"
    : s.mood === "joy" ? "laugh"
    : s.mood === "tense" || s.mood === "climax" ? "nervous"
    : "smile"
  );
  const thirdMoodExpr: Expr = safeExpr(
    s.third_expr,
    s.mood === "sad" ? "cry" : s.mood === "joy" ? "laugh" : s.mood === "tense" ? "nervous" : "soft_smile"
  );
  const heroHand = safeHandProp(s.hero_prop);
  const partnerHand = safeHandProp(s.partner_prop);

  // Soft drifting background fog mist when weather is "fog"
  if (s.weather === "fog") {
    const dx = Math.sin(t * 0.4) * 2.4;
    out.fx.push({ key: "fogmist", cw: 640, ch: 260, draw: fxFogMist, x: dx, y: D0 + 3.2, z: -6.0, w: 32, h: 12, soft: true });
    out.fx.push({ key: "fogmist", cw: 640, ch: 260, draw: fxFogMist, x: -dx * 0.8, y: D0 + 1.8, z: -12.0, w: 28, h: 9, soft: true });
  }

  // -------- SPECIAL SCENE: Park Swing (chalk stars & warm sky!) --------
  if (s.scene === "swing_park") {
    const th = 0.38 * Math.sin(t * 2.1);
    const vel = Math.cos(t * 2.1);
    const kick = q(0.35 + 0.5 * vel, 30);
    const light = light2D(cam), lid = lidAt(t, 78);
    out.places.push({
      key: `swing|partner|${kick}|${q(light)}|${lid}`, geo: "swing",
      x: PARK[0], y: PARK[1] + 2.88, z: PARK[2], yaw: Math.PI, roll: th,
      draw: (p) => swingKid(p, PARTNER_CAST, kick, "laugh", light, lid), size: [490, 1610, 0.7],
    });
    const px = PARK[0] + 1.25, pz = PARK[2] + 0.1;
    const so: SideOpts = { mode: "push", pose: q(Math.max(0, Math.sin(t * 2.1)), 30), expr: "grin", blink: lidAt(t, 77), light: light2D(cam), seed: 1 };
    out.places.push({
      key: `S|hero|${fkey(so)}`, x: px, y: D0, z: pz, mirror: false, yaw: Math.PI,
      draw: (p) => bodySide(p, HERO_CAST, so), size: [1080, 1800, 1.8],
    });
    blob(out, px, D0, pz, HERO_SCALE);
    if (USE_LANTERNS) {
      out.fx.push({
        key: `lantern|park|${q(0.92 + 0.04 * Math.sin(t * 7), 16)}`, cw: 320, ch: 420,
        draw: (p) => fxLantern(p, 0.92, "#ffcb5e", false),
        x: PARK[0] + 2.15, y: D0 + 0.42, z: PARK[2] - 0.1, w: 0.58, h: 0.76, soft: true,
      });
    }
    out.fx.push({ key: "chalk", cw: 420, ch: 260, draw: fxChalkStars, x: PARK[0] + 0.2, y: D0 + 0.04, z: PARK[2] - 2.3, w: 3.2, h: 2.0, flat: true, soft: true });
    return out;
  }

  // -------- SPECIAL SCENE: Character by softly glowing cottage window --------
  if (s.scene === "town_window") {
    const wRole = s.actor === "hero" ? "hero" : s.actor === "partner" ? "partner" : "third";
    const wOutfit = wRole === "hero" ? HERO_CAST : wRole === "partner" ? PARTNER_CAST : THIRD_CAST;
    const wExpr = wRole === "hero" ? leoMoodExpr : wRole === "partner" ? noraMoodExpr : thirdMoodExpr;
    const wHand = wRole === "hero" ? heroHand : wRole === "partner" ? partnerHand : (heroHand || partnerHand);
    const wScale = wRole === "partner" ? PARTNER_SCALE : wRole === "hero" ? HERO_SCALE : 0.96;
    out.fx.push({
      key: "windowglow", cw: 280, ch: 360, draw: fxWindowGlow,
      x: MOM_AT[0] + 0.35, y: D0 + 1.55, z: -36.18, w: 2.8, h: 2.8, soft: true,
    });
    out.places.push(person(cam, wRole, wOutfit, wRole === "third" ? 7 : wRole === "partner" ? 3 : 1, MOM_AT[0] + 0.3, D0, MOM_AT[2], {
      mode: "stand", expr: wExpr,
      blink: wExpr === "cry" ? 0 : lidAt(t, 55), facing: 1, headTilt: s.mood === "sad" ? 4 : 0,
      ...(wHand ? { handProp: { kind: wHand, side: 1 as const } } : {}),
      ...(USE_LANTERNS && !wHand ? { lantern: { bright: 0.72, tint: "#ffca62", side: 1 as const, scale: 0.92 } } : {}),
    }, wScale));
    blob(out, MOM_AT[0] + 0.3, D0, MOM_AT[2], wScale);
    return out;
  }

  // -------- SPECIAL SCENE: River view (floating paper boats drifting below the bridge!) --------
  if (s.scene === "river_view") {
    const drift = (t * 0.65) % 6.0;
    out.fx.push({ key: "pboat1", cw: 260, ch: 180, draw: fxPaperBoat, x: 4.5 + Math.sin(t * 0.9) * 0.4, y: 0.55, z: -12 + drift * 2.2, w: 1.55, h: 1.05 });
    out.fx.push({ key: "pboat2", cw: 260, ch: 180, draw: fxPaperBoat, x: 7.2 + Math.cos(t * 0.7) * 0.5, y: 0.55, z: -6 + drift * 1.8, w: 1.25, h: 0.85, rot: 0.14 });
    return out;
  }

  // -------- SPECIAL SCENE: Character standing atop the stone tower balcony overlooking the town --------
  if (s.scene === "tower_balcony") {
    const bRole = s.actor === "partner" ? "partner" : s.actor === "third" ? "third" : "hero";
    const bOutfit = bRole === "partner" ? PARTNER_CAST : bRole === "third" ? THIRD_CAST : HERO_CAST;
    const bExpr = bRole === "partner" ? noraMoodExpr : bRole === "third" ? thirdMoodExpr : leoMoodExpr;
    const bHand = bRole === "partner" ? partnerHand : bRole === "third" ? (heroHand || partnerHand) : heroHand;
    const bScale = bRole === "partner" ? PARTNER_SCALE : bRole === "third" ? 0.98 : HERO_SCALE;
    out.places.push(person(cam, bRole, bOutfit, bRole === "third" ? 7 : bRole === "partner" ? 3 : 1, BALCONY_AT[0], BALCONY_AT[1], BALCONY_AT[2], {
      mode: "stand", expr: bExpr, blink: bExpr === "cry" ? 0 : lidAt(t, 11), phase: q((t * 0.6) % 1, 24),
      facing: -1, headTilt: s.mood === "sad" ? 3 : 2,
      ...(bHand ? { handProp: { kind: bHand, side: -1 as const } } : {}),
      ...(s.mood === "joy" && !USE_LANTERNS && !bHand ? { wave: q(Math.sin(t * 7.0), 20) } : {}),
      ...(USE_LANTERNS && bRole === "hero" && !bHand ? { lantern: { bright: 0.0, tint: "#ffcf5c", broken: true, side: -1 as const, scale: 0.92 } } : {}),
    }, bScale));
    blob(out, BALCONY_AT[0], BALCONY_AT[1], BALCONY_AT[2], 0.95);
    return out;
  }

  // -------- MAIN BRIDGE SCENES --------
  const yLeo = deckY(LEO_AT[2], b), yNora = deckY(NORA_AT[2], b);
  const leoX = isPartnerAlone ? 1.25 : isClimax ? 0.36 : LEO_AT[0];
  const leoZ = isPartnerAlone ? -27.5 : LEO_AT[2];
  const noraX = isPartnerAlone ? -1.15 : isClimax ? -0.36 : NORA_AT[0];
  const noraZ = isPartnerAlone ? -23.4 : isClimax ? -23.05 : NORA_AT[2];
  const leoRun = s.scene === "bridge_run";
  const leoKneel = isClimax;

  // Hero: on sunrise_wide watches proudly from high atop the stone tower cornice!
  if (s.scene === "sunrise_wide") {
    out.places.push(person(cam, "hero", HERO_CAST, 1, BALCONY_AT[0], BALCONY_AT[1], BALCONY_AT[2], {
      mode: "stand", expr: "soft_smile", blink: lidAt(t, 11), phase: q((t * 0.6) % 1, 24),
      facing: -1,
      ...(USE_LANTERNS ? { lantern: { bright: 0.0, tint: "#ffcf5c", broken: true, side: -1 as const, scale: 0.9 } } : {}),
    }, HERO_SCALE));
    out.places.push(person(cam, "third", THIRD_CAST, 7, -1.62, D0, -24.2, {
      mode: "stand", expr: "laugh", blink: lidAt(t, 55), wave: q(Math.sin(t * 7), 20),
    }, 0.98));
    blob(out, -1.62, D0, -24.2, 1.0);
  } else if (s.who !== "partner" && s.who !== "third") {
    out.places.push(person(cam, "hero", HERO_CAST, 1, leoX, leoKneel ? yLeo - 0.04 : yLeo, leoZ, {
      mode: leoRun ? "march" : "stand",
      expr: leoMoodExpr,
      blink: lidAt(t, 11),
      phase: q((t * (leoRun ? 2.6 : 0.7)) % 1, 24),
      facing: -1,
      tilt: leoRun ? 6 : leoKneel ? -4 : 0,
      headTilt: s.mood === "sad" ? 3 : 0,
      ...(heroHand ? { handProp: { kind: heroHand, side: -1 as const } } : {}),
      ...(USE_LANTERNS && !heroHand ? { lantern: { bright: leoBright, tint: "#ffcf5c", broken: postShatter, side: -1 as const, scale: leoKneel ? 1.1 : 1.0 } } : {}),
      ...(!USE_LANTERNS && !heroHand && (s.mood === "joy" || s.mood === "hope") ? { wave: q(Math.sin(t * 6.0), 20) } : {}),
    }, HERO_SCALE));
    blob(out, leoX, yLeo, leoZ, HERO_SCALE);
  }

  // Partner on bridge
  if (s.who !== "hero" && s.who !== "third") {
    out.places.push(person(cam, "partner", PARTNER_CAST, 3, noraX, yNora, noraZ, {
      mode: isPartnerAlone ? "sit" : "stand",
      expr: noraMoodExpr,
      blink: noraMoodExpr === "cry" ? 0 : lidAt(t, 22),
      phase: q((t * (s.mood === "joy" ? 1.5 : 0.7)) % 1, 24),
      facing: 1,
      wave: !partnerHand && (s.mood === "joy" || (postShatter && s.light === "sunrise")) ? q(Math.sin(t * 7.5), 20) : undefined,
      ...(partnerHand ? { handProp: { kind: partnerHand, side: 1 as const } } : {}),
      ...(USE_LANTERNS && !partnerHand ? { lantern: { bright: noraBright, tint: postShatter ? "#ffe066" : "#ff9b5c", side: 1 as const, scale: postShatter ? 1.16 : 0.96 } } : {}),
    }, PARTNER_SCALE));
    blob(out, noraX, yNora, noraZ, PARTNER_SCALE + 0.04);
  }
  // If hero sits alone (who === "hero" on solo bridge line), draw hero centered gently
  if (s.scene === "bridge_wide" && s.who === "hero" && !s.hero_prop && !USE_LANTERNS) {
    // Handled above cleanly with hero_cu/bridge_wide positioning
  }

  // Shatter/climax golden warmth burst (only when story triggers shatter or climax_moment!)
  if (isClimax && HAS_SHATTER_FLASH && t >= SHATTER_T - 0.05 && t < SHATTER_T + 1.2) {
    const u = clamp01((t - SHATTER_T + 0.05) / 1.25);
    out.fx.push({
      key: `shat|${q(u, 24)}`, cw: 600, ch: 600, draw: (p) => fxShatterBurst(p, q(u, 24)),
      x: 0.0, y: yNora + 0.74, z: noraZ + 0.42, w: 3.1, h: 3.1, soft: true,
    });
  } else if (isClimax && t >= CLIMAX_T - 0.1 && t < CLIMAX_T + 1.8) {
    const u = q((t * 0.45) % 1, 20);
    out.fx.push({ key: `csparks|${u}`, cw: 300, ch: 400, draw: (p) => fxWarmSparks(p, u), x: 0.0, y: yNora + 1.25, z: noraZ + 0.45, w: 2.2, h: 2.8, soft: true });
  }

  // Playful props (paper boats + chalk stars ONLY when the story uses them!)
  if (s.sfx === "paper_boat" || s.hero_prop === "paper_boat" || s.partner_prop === "paper_boat") {
    out.fx.push({ key: "pboat1", cw: 260, ch: 180, draw: fxPaperBoat, x: -0.95, y: D0 + 0.14, z: -22.2, w: 0.55, h: 0.38 });
    out.fx.push({ key: "pboat2", cw: 260, ch: 180, draw: fxPaperBoat, x: 0.9, y: D0 + 0.14, z: -21.8, w: 0.48, h: 0.34, rot: 0.15 });
  }
  if (s.scene === "swing_park" || s.act === 4) {
    out.fx.push({ key: "chalk", cw: 420, ch: 260, draw: fxChalkStars, x: 0.0, y: D0 + 0.04, z: -21.2, w: 2.2, h: 1.4, flat: true, soft: true });
  }

  // Golden floating sparks around partner during hopeful/joyful resolution
  if (postShatter && (s.light === "sunrise" || USE_LANTERNS)) {
    const u = q((t * 0.42) % 1, 20);
    out.fx.push({ key: `sparks|${u}`, cw: 300, ch: 400, draw: (p) => fxWarmSparks(p, u), x: noraX, y: yNora + 1.4, z: noraZ + 0.45, w: 2.1, h: 2.7, soft: true });
  }

  // Townsfolk on the near quay (cheering at sunrise!)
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

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export type WeaveKind =
  | 'cable'
  | 'knit'
  | 'denim'
  | 'leather'
  | 'stone'
  | 'armor'
  | 'hair'
  | 'skin'
  | 'cobble';

const TEX_CACHE = new Map<string, THREE.CanvasTexture>();
const GLOW_CACHE = new Map<string, THREE.CanvasTexture>();

function shadeHex(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, k);
  return '#' + c.getHexString();
}

/** Soft radial glow sprite texture for instant CPU-friendly Aura bloom halos (no heavy post-fx pass!). */
export function makeGlowSprite(colorHex: string, scale: number, opacity = 0.72): THREE.Sprite {
  let tex = GLOW_CACHE.get(colorHex);
  if (!tex) {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.18, colorHex);
    grad.addColorStop(0.55, colorHex + '55');
    grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    GLOW_CACHE.set(colorHex, tex);
  }
  const mat = new THREE.SpriteMaterial({
    map: tex,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    opacity,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale, scale, 1);
  return sp;
}

export function makeWeaveTexture(
  base: string,
  kind: WeaveKind,
  bumpOnly = false,
  repX = 1,
  repY = 1
): THREE.CanvasTexture {
  const key = `${base}_${kind}_${bumpOnly ? 1 : 0}_${repX}_${repY}`;
  if (TEX_CACHE.has(key)) return TEX_CACHE.get(key)!;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d')!;
  const col = (k: number) => {
    if (bumpOnly) {
      const v = Math.max(0, Math.min(255, Math.round(128 + k * 900)));
      return `rgb(${v},${v},${v})`;
    }
    return shadeHex(base, k);
  };

  g.fillStyle = col(0);
  g.fillRect(0, 0, size, size);

  let s = 17 + kind.length * 91;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };

  if (kind === 'cable') {
    for (let x = 0; x < size; x += 32) {
      g.fillStyle = col(-0.09);
      g.fillRect(x, 0, 5, size);
      for (let y = 0; y < size; y += 22) {
        g.strokeStyle = col(0.095);
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + 9, y);
        g.bezierCurveTo(x + 25, y + 7, x + 25, y + 15, x + 9, y + 22);
        g.stroke();
        g.strokeStyle = col(-0.06);
        g.beginPath();
        g.moveTo(x + 25, y);
        g.bezierCurveTo(x + 9, y + 7, x + 9, y + 15, x + 25, y + 22);
        g.stroke();
      }
    }
  } else if (kind === 'knit') {
    for (let y = 0; y < size; y += 10) {
      for (let x = 0; x < size; x += 10) {
        const k = (rnd() - 0.5) * 0.04;
        g.fillStyle = col(0.05 + k);
        g.beginPath();
        g.ellipse(x + 2.5, y + 5, 2.3, 4.5, 0.45, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(x + 7.5, y + 5, 2.3, 4.5, -0.45, 0, Math.PI * 2);
        g.fill();
      }
    }
  } else if (kind === 'denim') {
    for (let i = -size; i < size * 2; i += 5) {
      g.strokeStyle = col(rnd() < 0.5 ? 0.035 : -0.03);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + size * 0.55, size);
      g.stroke();
    }
    for (let i = 0; i < 1200; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.09);
      g.fillRect(rnd() * size, rnd() * size, 2, 1.5);
    }
  } else if (kind === 'leather') {
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.08);
      g.beginPath();
      g.arc(rnd() * size, rnd() * size, 1 + rnd() * 2.2, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'hair') {
    // Rich smooth sculpted sheen (no barcode UV stripes)
    for (let i = 0; i < 1400; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.06);
      g.beginPath();
      g.ellipse(rnd() * size, rnd() * size, 14 + rnd() * 22, 5 + rnd() * 9, (rnd() - 0.5) * 0.4, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'armor' || kind === 'stone') {
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = col((rnd() - 0.5) * (kind === 'stone' ? 0.18 : 0.12));
      g.fillRect(rnd() * size, rnd() * size, 2 + rnd() * 9, 2 + rnd() * 6);
    }
    g.strokeStyle = col(-0.16);
    g.lineWidth = kind === 'armor' ? 4 : 3;
    for (let y = 64; y < size; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
    }
    if (kind === 'stone') {
      g.strokeStyle = col(-0.22);
      g.lineWidth = 2;
      for (let i = 0; i < 14; i++) {
        let px = rnd() * size;
        let py = rnd() * size;
        g.beginPath();
        g.moveTo(px, py);
        for (let k = 0; k < 4; k++) {
          px += (rnd() - 0.5) * 48;
          py += (rnd() - 0.5) * 48;
          g.lineTo(px, py);
        }
        g.stroke();
      }
    }
  } else if (kind === 'cobble') {
    g.fillStyle = col(-0.22);
    g.fillRect(0, 0, size, size);
    const rows = 4;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      const cols = 4;
      const cw = size / cols;
      const off = r % 2 === 1 ? cw * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + off + 4;
        const y = r * rh + 4;
        const k = (rnd() - 0.5) * 0.13;
        g.fillStyle = col(k + 0.03);
        g.beginPath();
        g.roundRect(x, y, cw - 8, rh - 8, 8);
        g.fill();
        g.strokeStyle = col(k + 0.1);
        g.lineWidth = 2;
        g.stroke();
      }
    }
  } else {
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.024);
      g.fillRect(rnd() * size, rnd() * size, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  if (!bumpOnly) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repX, repY);
  tex.anisotropy = 4;
  TEX_CACHE.set(key, tex);
  return tex;
}

export function fabricMat(
  base: string,
  kind: WeaveKind,
  opts?: { rep?: number; bump?: number; rough?: number; metal?: number }
): THREE.MeshStandardMaterial {
  const rep = opts?.rep ?? 1;
  return new THREE.MeshStandardMaterial({
    map: makeWeaveTexture(base, kind, false, rep, rep),
    bumpMap: makeWeaveTexture(base, kind, true, rep, rep),
    bumpScale: opts?.bump ?? 0.025,
    roughness: opts?.rough ?? (kind === 'leather' ? 0.38 : kind === 'armor' ? 0.34 : 0.78),
    metalness: opts?.metal ?? (kind === 'armor' ? 0.42 : 0.0),
  });
}

/** Expressive anime-Roblox face painter informed by rea-video breakdown (docs/VIDEO.md). */
export function paintFace(
  ctx: CanvasRenderingContext2D,
  opts: {
    skin: string;
    expr: string;
    talk: number;
    blink: boolean;
    isKing?: boolean;
    browColor?: string;
    blush?: boolean;
    irisColor?: string;
  }
) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = opts.skin;
  ctx.fillRect(0, 0, W, H);

  // Soft 3D cheekbone & forehead shading (looks alive under dramatic Aura lighting!)
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.44, W * 0.14, W * 0.5, H * 0.5, W * 0.65);
  grad.addColorStop(0, 'rgba(255,248,240,0.08)');
  grad.addColorStop(1, 'rgba(18,12,28,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (opts.blush) {
    ctx.fillStyle = 'rgba(238,100,118,0.22)';
    ctx.beginPath();
    ctx.ellipse(W * 0.22, H * 0.60, 22, 10, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.78, H * 0.60, 22, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const expr = opts.expr;
  const lx = W * 0.32;
  const rx = W * 0.68;
  const ey = H * 0.47;

  // Tapered anime-Roblox eyebrows
  ctx.strokeStyle = opts.browColor || '#1e1410';
  ctx.lineCap = 'round';
  ctx.lineWidth = opts.isKing ? 18 : 11;
  let bAng = 0;
  let bLift = 0;
  if (expr === 'angry') {
    bAng = 0.30;
    bLift = 8;
  } else if (expr === 'smirk' || expr === 'grin') {
    bAng = 0.12;
    bLift = 0;
  } else if (expr === 'wow' || expr === 'shock' || expr === 'scared') {
    bAng = -0.18;
    bLift = -20;
  } else if (expr === 'worried') {
    bAng = -0.26;
    bLift = -10;
  }
  ctx.beginPath();
  ctx.moveTo(lx - 28, ey - 31 + bLift - Math.sin(bAng) * 26);
  ctx.lineTo(lx + 24, ey - 31 + bLift + Math.sin(bAng) * 26);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rx - 24, ey - 31 + bLift + Math.sin(bAng) * 26);
  ctx.lineTo(rx + 28, ey - 31 + bLift - Math.sin(bAng) * 26);
  ctx.stroke();

  // Eyes (upper eyelid crease + shaped sclera + iris gradient + catchlight — NO goofy plain circles!)
  if (opts.isKing) {
    ctx.fillStyle = '#0e101c';
    ctx.beginPath();
    ctx.roundRect(lx - 36, ey - 22, 72, 42, 8);
    ctx.roundRect(rx - 36, ey - 22, 72, 42, 8);
    ctx.fill();
  } else if (opts.blink) {
    ctx.strokeStyle = '#151014';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(lx - 22, ey + 2);
    ctx.quadraticCurveTo(lx, ey + 8, lx + 22, ey + 2);
    ctx.moveTo(rx - 22, ey + 2);
    ctx.quadraticCurveTo(rx, ey + 8, rx + 22, ey + 2);
    ctx.stroke();
  } else {
    const big = expr === 'wow' || expr === 'shock' || expr === 'scared';
    const cool = expr === 'smirk' || expr === 'grin';
    const ew = big ? 23 : 20;
    const eh = big ? 25 : cool ? 14 : 18;
    const irisHex = opts.irisColor || '#2f5d96';

    for (const cx of [lx, rx]) {
      // sclera
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.roundRect(cx - ew, ey - eh, ew * 2, eh * 2, 10);
      ctx.fill();

      // iris + pupil + bottom sheen
      const irW = big ? 9.5 : 11;
      const irH = big ? 13 : Math.min(12.5, eh - 1);
      ctx.fillStyle = '#131b30';
      ctx.beginPath();
      ctx.ellipse(cx, ey + 1, irW, irH, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = irisHex;
      ctx.beginPath();
      ctx.ellipse(cx, ey + 3, irW * 0.78, irH * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0c1020';
      ctx.beginPath();
      ctx.ellipse(cx, ey + 1, irW * 0.42, irH * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();

      // crisp upper eyelid lash line
      ctx.strokeStyle = '#120d14';
      ctx.lineWidth = 8.5;
      ctx.beginPath();
      ctx.moveTo(cx - ew - 3, ey - eh + 2);
      ctx.quadraticCurveTo(cx, ey - eh - 5, cx + ew + 3, ey - eh + 2);
      ctx.stroke();

      // twin catchlights
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(cx - 5, ey - 5, 4.2, 0, Math.PI * 2);
      ctx.arc(cx + 4, ey + 4, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // subtle sculpted nose shadow
    ctx.fillStyle = 'rgba(40,22,18,0.16)';
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.61, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth (expression + lip sync)
  const my = H * (opts.isKing ? 0.77 : 0.74);
  const open = Math.max(0, Math.min(1, opts.talk));
  if (open > 0.14) {
    const mh = 11 + open * 28;
    const mw = opts.isKing ? 44 + open * 16 : 24 + open * 14;
    ctx.fillStyle = '#240f14';
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(W * 0.5 - mw, my - mh * 0.5, mw * 2, mh, 12);
    ctx.fill();
    ctx.stroke();
    if (open > 0.25) {
      ctx.fillStyle = '#f8f5ef';
      ctx.fillRect(W * 0.5 - mw * 0.65, my - mh * 0.42, mw * 1.3, 7);
    }
    if (open > 0.45) {
      ctx.fillStyle = '#d65d68';
      ctx.beginPath();
      ctx.ellipse(W * 0.5, my + mh * 0.28, mw * 0.46, mh * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (expr === 'grin') {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#171014';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(W * 0.34, my - 4);
    ctx.quadraticCurveTo(W * 0.5, my + 24, W * 0.66, my - 6);
    ctx.quadraticCurveTo(W * 0.5, my + 4, W * 0.34, my - 4);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'smile') {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(W * 0.5, my - 10, 26, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  } else if (expr === 'smirk') {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(W * 0.40, my + 2);
    ctx.quadraticCurveTo(W * 0.55, my + 10, W * 0.66, my - 9);
    ctx.stroke();
  } else if (expr === 'wow' || expr === 'shock' || expr === 'scared') {
    ctx.fillStyle = '#240f14';
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(W * 0.5, my, opts.isKing ? 40 : 20, opts.isKing ? 24 : 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'angry') {
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    ctx.moveTo(W * 0.34, my + 8);
    ctx.quadraticCurveTo(W * 0.5, my - 12, W * 0.66, my + 8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(W * 0.40, my);
    ctx.lineTo(W * 0.60, my);
    ctx.stroke();
  }
}

export type RigHandles = {
  group: THREE.Group;
  head: THREE.Group;
  torso: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  faceCanvas: HTMLCanvasElement;
  faceCtx: CanvasRenderingContext2D;
  faceTex: THREE.CanvasTexture;
  eyeGlowMat?: THREE.MeshStandardMaterial;
  eyeHalos?: THREE.Sprite[];
  flames?: THREE.Mesh[];
  flameHalos?: THREE.Sprite[];
  orbs?: THREE.Mesh[];
  orbHalos?: THREE.Sprite[];
  scarfTail?: THREE.Group;
  skinHex: string;
  browHex: string;
  isKing: boolean;
  blush: boolean;
  irisHex: string;
};

export type RigSpec = {
  id: 'kai' | 'king' | 'mira';
  scale: number;
  skin: string;
  top: string;
  topWeave: WeaveKind;
  pants: string;
  boots: string;
  hair: string;
  scarf?: string;
  cape?: string;
  gold?: string;
  orbs?: string;
  isKing?: boolean;
};

export function buildRobloxRig(spec: RigSpec): RigHandles {
  const root = new THREE.Group();
  root.scale.setScalar(spec.scale);
  const isKing = !!spec.isKing;

  const topMat = fabricMat(spec.top, spec.topWeave, { rep: 2, bump: isKing ? 0.048 : 0.036 });
  const cuffMat = fabricMat(shadeHex(spec.top, -0.06), 'knit', { rep: 2, bump: 0.032 });
  const pantsMat = fabricMat(spec.pants, isKing ? 'armor' : 'denim', { rep: 2, bump: 0.026 });
  const bootMat = fabricMat(spec.boots, 'leather', { rep: 2, bump: 0.022, rough: 0.38 });
  const skinMat = fabricMat(spec.skin, 'skin', { rep: 1, bump: 0.006, rough: 0.60 });
  const hairMat = fabricMat(spec.hair, 'hair', { rep: 1, bump: 0.015, rough: 0.48 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: spec.gold || '#f5b832',
    metalness: 0.85,
    roughness: 0.20,
  });

  // Legs (Roblox proportions + chunky boots with soles)
  const makeLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.88, 0);
    const thigh = new THREE.Mesh(new RoundedBoxGeometry(0.40, 0.62, 0.42, 3, 0.07), pantsMat);
    thigh.position.set(0, -0.31, 0);
    thigh.castShadow = thigh.receiveShadow = true;
    g.add(thigh);
    const boot = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.26, 0.54, 3, 0.08), bootMat);
    boot.position.set(0, -0.71, 0.06);
    boot.castShadow = boot.receiveShadow = true;
    g.add(boot);
    const sole = new THREE.Mesh(
      new RoundedBoxGeometry(0.47, 0.07, 0.56, 2, 0.02),
      new THREE.MeshStandardMaterial({ color: '#17110d', roughness: 0.85 })
    );
    sole.position.set(0, -0.84, 0.06);
    g.add(sole);
    return g;
  };
  const legL = makeLeg(-0.22);
  const legR = makeLeg(0.22);
  root.add(legL, legR);

  // Torso
  const torso = new THREE.Group();
  torso.position.set(0, 0.90, 0);
  root.add(torso);

  const chestW = isKing ? 1.22 : 0.90;
  const chestH = isKing ? 0.98 : 0.88;
  const chestD = isKing ? 0.66 : 0.48;
  const chest = new THREE.Mesh(new RoundedBoxGeometry(chestW, chestH, chestD, 4, 0.09), topMat);
  chest.position.set(0, chestH * 0.5, 0);
  chest.castShadow = chest.receiveShadow = true;
  torso.add(chest);

  // Layered ribbed hem / stitched patch on Kai sweater
  if (spec.id === 'kai') {
    const hem = new THREE.Mesh(new RoundedBoxGeometry(chestW + 0.03, 0.13, chestD + 0.03, 2, 0.03), cuffMat);
    hem.position.set(0, 0.14, 0);
    torso.add(hem);
    const patch = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.18, 0.03, 2, 0.01),
      fabricMat('#5c4632', 'denim', { rep: 1, bump: 0.02 })
    );
    patch.position.set(-0.24, 0.36, chestD * 0.5 + 0.01);
    patch.rotation.z = -0.06;
    torso.add(patch);
  }

  // Belt + brass buckle
  const belt = new THREE.Mesh(
    new RoundedBoxGeometry(chestW + 0.06, 0.12, chestD + 0.06, 2, 0.03),
    isKing ? goldMat : bootMat
  );
  belt.position.set(0, 0.07, 0);
  torso.add(belt);
  if (!isKing) {
    const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.13, 0.06, 2, 0.02), goldMat);
    buckle.position.set(0, 0.07, chestD * 0.5 + 0.03);
    torso.add(buckle);
  }

  // Arms with ribbed cuffs + pauldrons/cyan gauntlets
  const makeArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * (chestW * 0.5 + 0.20), chestH - 0.10, 0);
    const sleeve = new THREE.Mesh(
      new RoundedBoxGeometry(isKing ? 0.45 : 0.37, 0.66, isKing ? 0.47 : 0.39, 3, 0.08),
      topMat
    );
    sleeve.position.set(0, -0.31, 0);
    sleeve.castShadow = sleeve.receiveShadow = true;
    g.add(sleeve);

    if (!isKing) {
      const cuff = new THREE.Mesh(
        new RoundedBoxGeometry(0.39, 0.11, 0.41, 2, 0.03),
        spec.id === 'mira'
          ? new THREE.MeshStandardMaterial({ color: '#22e3ff', emissive: '#14b8d4', emissiveIntensity: 2.2, roughness: 0.25 })
          : cuffMat
      );
      cuff.position.set(0, -0.60, 0);
      g.add(cuff);
    }
    const hand = new THREE.Mesh(
      new RoundedBoxGeometry(isKing ? 0.40 : 0.31, 0.22, isKing ? 0.40 : 0.31, 3, 0.08),
      skinMat
    );
    hand.position.set(0, -0.73, 0);
    hand.castShadow = true;
    g.add(hand);

    if (isKing) {
      const pauldron = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.25, 0.58, 3, 0.08), goldMat);
      pauldron.position.set(0, 0.04, 0);
      g.add(pauldron);
    }
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  // Flowing sculpted red scarf + fluttering multi-segment tail (Kai / Mira collar)
  let scarfTail: THREE.Group | undefined;
  if (spec.scarf) {
    const scMat = fabricMat(spec.scarf, 'knit', { rep: 2, bump: 0.035 });
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.115, 12, 24), scMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, chestH + 0.02, 0.02);
    torso.add(collar);

    const knot = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.18, 0.18, 2, 0.06), scMat);
    knot.position.set(0.18, chestH - 0.06, chestD * 0.5 + 0.06);
    torso.add(knot);

    scarfTail = new THREE.Group();
    scarfTail.position.set(0.34, chestH - 0.02, 0.02);
    const seg1 = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.15, 0.08, 2, 0.03), scMat);
    seg1.position.set(0.20, -0.02, -0.08);
    seg1.rotation.y = -0.35;
    seg1.rotation.z = -0.18;
    const seg2 = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.13, 0.06, 2, 0.025), scMat);
    seg2.position.set(0.56, -0.10, -0.22);
    seg2.rotation.y = -0.45;
    seg2.rotation.z = -0.08;
    scarfTail.add(seg1, seg2);
    torso.add(scarfTail);
  }

  // Storm King crimson mantle + glowing royal diamond chest crest
  if (spec.cape) {
    const capeMat = fabricMat(spec.cape, 'denim', { rep: 2, bump: 0.028, rough: 0.72 });
    const cape = new THREE.Mesh(new RoundedBoxGeometry(chestW + 0.30, 1.62, 0.10, 2, 0.03), capeMat);
    cape.position.set(0, chestH - 0.70, -(chestD * 0.5 + 0.09));
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    torso.add(cape);

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#171928', roughness: 0.35, metalness: 0.55 })
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.set(0, chestH * 0.62, chestD * 0.5 + 0.015);
    torso.add(backing);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.034, 10, 24), goldMat);
    rim.position.set(0, chestH * 0.62, chestD * 0.5 + 0.032);
    torso.add(rim);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.09, 0),
      new THREE.MeshStandardMaterial({ color: '#ffe380', emissive: '#ffaa11', emissiveIntensity: 3.0, roughness: 0.12 })
    );
    gem.position.set(0, chestH * 0.62, chestD * 0.5 + 0.05);
    torso.add(gem);
    const gHalo = makeGlowSprite('#ffaa22', 0.65, 0.55);
    gHalo.position.set(0, chestH * 0.62, chestD * 0.5 + 0.08);
    torso.add(gHalo);
  }

  // Mira glowing cyan shoulder orbs + soft additive halos (NO face blowout!)
  let orbs: THREE.Mesh[] | undefined;
  let orbHalos: THREE.Sprite[] | undefined;
  if (spec.orbs) {
    const orbMat = new THREE.MeshStandardMaterial({
      color: spec.orbs,
      emissive: spec.orbs,
      emissiveIntensity: 2.8,
      roughness: 0.12,
    });
    orbs = [];
    orbHalos = [];
    for (const sx of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), orbMat);
      o.position.set(sx * 0.68, chestH + 0.16, -0.05);
      torso.add(o);
      const hl = makeGlowSprite('#22e3ff', 0.72, 0.55);
      hl.position.copy(o.position);
      torso.add(hl);
      orbs.push(o);
      orbHalos.push(hl);
    }
    const oLight = new THREE.PointLight(spec.orbs, 0.42, 3.2);
    oLight.position.set(0, chestH + 0.35, -0.5);
    torso.add(oLight);
  }

  // Head + face decal
  const head = new THREE.Group();
  head.position.set(0, chestH + 0.06, 0);
  torso.add(head);

  const headSize = isKing ? 0.82 : 0.68;
  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(headSize, headSize, headSize, 4, 0.15),
    skinMat
  );
  headMesh.position.set(0, headSize * 0.5, 0);
  headMesh.castShadow = headMesh.receiveShadow = true;
  head.add(headMesh);

  const irisHex = spec.id === 'mira' ? '#38a3b8' : '#2f5e9c';
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = 256;
  faceCanvas.height = 256;
  const faceCtx = faceCanvas.getContext('2d')!;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  paintFace(faceCtx, {
    skin: spec.skin,
    expr: 'neutral',
    talk: 0,
    blink: false,
    isKing,
    browColor: spec.hair,
    blush: spec.id === 'mira',
    irisColor: irisHex,
  });
  faceTex.needsUpdate = true;

  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(headSize * 0.88, headSize * 0.88),
    new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.58, metalness: 0 })
  );
  facePlane.position.set(0, headSize * 0.5, headSize * 0.5 + 0.008);
  head.add(facePlane);

  // Storm King angular carved brow/nose + glowing concentric ring eyes + halo bloom + diamond crown!
  let eyeGlowMat: THREE.MeshStandardMaterial | undefined;
  let eyeHalos: THREE.Sprite[] | undefined;
  let flames: THREE.Mesh[] | undefined;
  let flameHalos: THREE.Sprite[] | undefined;
  if (isKing) {
    const stoneMat = fabricMat('#596075', 'stone', { rep: 2, bump: 0.045 });
    // Sculpted stone nose bridge & brow ridge (keeps a fierce clean gap above the mouth!)
    const nose = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.16, 0.13, 2, 0.03), stoneMat);
    nose.position.set(0, headSize * 0.51, headSize * 0.5 + 0.035);
    head.add(nose);
    const brow = new THREE.Mesh(new RoundedBoxGeometry(0.78, 0.095, 0.13, 2, 0.02), stoneMat);
    brow.position.set(0, headSize * 0.67, headSize * 0.5 + 0.038);
    head.add(brow);

    eyeGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffe169',
      emissive: '#ff9d00',
      emissiveIntensity: 3.6,
      roughness: 0.1,
    });
    eyeHalos = [];
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.10, 0.03, 2, 0.02), eyeGlowMat);
      eye.position.set(sx * 0.16, headSize * 0.53, headSize * 0.5 + 0.02);
      head.add(eye);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.032, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      pupil.position.set(sx * 0.16, headSize * 0.53, headSize * 0.5 + 0.038);
      head.add(pupil);

      const eHalo = makeGlowSprite('#ffaa11', 0.46, 0.72);
      eHalo.position.set(sx * 0.16, headSize * 0.53, headSize * 0.5 + 0.09);
      head.add(eHalo);
      eyeHalos.push(eHalo);
    }

    // Faceted crystal stone beard
    const beardMat = fabricMat('#484e62', 'stone', { rep: 2, bump: 0.045 });
    for (let i = -2; i <= 2; i++) {
      const h = i === 0 ? 0.38 : Math.abs(i) === 1 ? 0.29 : 0.21;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.095, h, 4), beardMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(i * 0.135, 0.03, headSize * 0.45);
      head.add(tooth);
    }

    const kHair = new THREE.Mesh(new RoundedBoxGeometry(headSize + 0.18, headSize + 0.08, 0.40, 3, 0.09), hairMat);
    kHair.position.set(0, headSize * 0.52, -0.26);
    head.add(kHair);

    // Tall 8-spire golden crown with glowing diamond candle flames + halo bloom sprites!
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(headSize * 0.58, headSize * 0.51, 0.24, 16),
      goldMat
    );
    crownBand.position.set(0, headSize + 0.06, 0);
    head.add(crownBand);

    flames = [];
    flameHalos = [];
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#fff1a6',
      emissive: '#ff9d00',
      emissiveIntensity: 4.5,
      roughness: 0.1,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = headSize * 0.49;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.34, 4), goldMat);
      spire.position.set(Math.cos(a) * r, headSize + 0.30, Math.sin(a) * r);
      head.add(spire);
      const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), flameMat);
      flame.scale.set(0.68, 1.45, 0.68);
      flame.position.set(Math.cos(a) * r, headSize + 0.52, Math.sin(a) * r);
      head.add(flame);
      const fHalo = makeGlowSprite('#ffaa22', 0.38, 0.68);
      fHalo.position.copy(flame.position);
      head.add(fHalo);
      flames.push(flame);
      flameHalos.push(fHalo);
    }
    const cLight = new THREE.PointLight('#ffaa22', 2.4, 18);
    cLight.position.set(0, headSize + 0.72, 0.3);
    head.add(cLight);
  } else {
    // Full fitted hair cap (sits flush around top, back & temples — NO floating visor bar!)
    const capW = headSize + 0.10;
    const capTop = new THREE.Mesh(
      new RoundedBoxGeometry(capW, headSize * 0.34, headSize + 0.09, 3, 0.11),
      hairMat
    );
    capTop.position.set(0, headSize * 0.90, -0.02);
    capTop.castShadow = true;
    head.add(capTop);

    // Crown volume dome hugging capTop cleanly (pulled slightly back so it never juts over brows)
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(headSize * 0.55, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    crown.scale.set(1.06, 0.68, 1.02);
    crown.position.set(0, headSize * 0.80, -0.05);
    crown.castShadow = true;
    head.add(crown);

    // Back hair shell
    const backH = spec.id === 'mira' ? headSize * 1.05 : headSize * 0.82;
    const back = new THREE.Mesh(new RoundedBoxGeometry(capW, backH, 0.24, 3, 0.10), hairMat);
    back.position.set(0, headSize * 0.92 - backH * 0.5, -headSize * 0.42);
    head.add(back);

    // Tapered side hair framing the cheeks flush against the head
    for (const sx of [-1, 1]) {
      const sideH = spec.id === 'mira' ? headSize * 0.92 : headSize * 0.48;
      const side = new THREE.Mesh(new RoundedBoxGeometry(0.14, sideH, headSize * 0.56, 3, 0.06), hairMat);
      side.position.set(sx * (headSize * 0.50), headSize * 0.84 - sideH * 0.5, -0.08);
      head.add(side);
    }

    // Smooth swept curtain bangs tapered cleanly over the forehead (no blocky brownie cubes!)
    const fz = headSize * 0.50 + 0.018;
    const bangParts = [
      { x: -0.26, y: 0.59, rTop: 0.04, rBot: 0.105, h: 0.27, rz: 0.34 },
      { x: -0.14, y: 0.62, rTop: 0.035, rBot: 0.098, h: 0.23, rz: 0.44 },
      { x: -0.02, y: 0.64, rTop: 0.03, rBot: 0.088, h: 0.19, rz: 0.24 },
      { x: 0.10, y: 0.63, rTop: 0.035, rBot: 0.095, h: 0.22, rz: -0.34 },
      { x: 0.22, y: 0.60, rTop: 0.04, rBot: 0.105, h: 0.26, rz: -0.40 },
      { x: 0.30, y: 0.56, rTop: 0.04, rBot: 0.092, h: 0.26, rz: -0.20 },
    ];
    for (const b of bangParts) {
      // Wide rounded base tucked under capTop, tapering gently downward into soft tips
      const lock = new THREE.Mesh(new THREE.CylinderGeometry(b.rBot, b.rTop, b.h, 8), hairMat);
      lock.scale.set(1.18, 1.0, 0.58);
      lock.position.set(b.x, b.y, fz);
      lock.rotation.set(-0.08, 0, b.rz);
      head.add(lock);
    }

    if (spec.id === 'kai') {
      // Sleek swept top volume resting flush on the crown
      for (const t of [
        { x: -0.13, y: headSize + 0.09, z: -0.02, r: 0.15, len: 0.28, rz: 0.95 },
        { x: 0.11, y: headSize + 0.10, z: -0.05, r: 0.14, len: 0.26, rz: -0.88 },
      ]) {
        const tuft = new THREE.Mesh(new THREE.CapsuleGeometry(t.r * 0.65, t.len, 6, 10), hairMat);
        tuft.scale.set(1.0, 1.0, 0.85);
        tuft.position.set(t.x, t.y, t.z);
        tuft.rotation.set(0.12, 0, t.rz);
        head.add(tuft);
      }
    } else if (spec.id === 'mira') {
      // Draped twin long shoulder locks flowing naturally DOWN (NO stiff wing cones!)
      for (const sx of [-1, 1]) {
        const upper = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.48, 0.22, 3, 0.08), hairMat);
        upper.position.set(sx * (headSize * 0.56), headSize * 0.26, -0.08);
        upper.rotation.z = sx * 0.08;
        head.add(upper);
        const lower = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.34, 0.20, 3, 0.07), hairMat);
        lower.position.set(sx * (headSize * 0.59), -0.05, -0.06);
        lower.rotation.z = sx * 0.12;
        head.add(lower);
      }
    }
  }

  return {
    group: root,
    head,
    torso,
    armL,
    armR,
    legL,
    legR,
    faceCanvas,
    faceCtx,
    faceTex,
    eyeGlowMat,
    eyeHalos,
    flames,
    flameHalos,
    orbs,
    orbHalos,
    scarfTail,
    skinHex: spec.skin,
    browHex: spec.hair,
    isKing,
    blush: spec.id === 'mira',
    irisHex,
  };
}

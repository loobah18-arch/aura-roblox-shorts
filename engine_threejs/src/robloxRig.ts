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

function shadeHex(hex: string, k: number): string {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, k);
  return '#' + c.getHexString();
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
      g.fillStyle = col(-0.08);
      g.fillRect(x, 0, 5, size);
      for (let y = 0; y < size; y += 24) {
        g.strokeStyle = col(0.085);
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x + 9, y);
        g.bezierCurveTo(x + 25, y + 7, x + 25, y + 17, x + 9, y + 24);
        g.stroke();
        g.strokeStyle = col(-0.055);
        g.beginPath();
        g.moveTo(x + 25, y);
        g.bezierCurveTo(x + 9, y + 7, x + 9, y + 17, x + 25, y + 24);
        g.stroke();
      }
    }
  } else if (kind === 'knit') {
    for (let y = 0; y < size; y += 10) {
      for (let x = 0; x < size; x += 10) {
        const k = (rnd() - 0.5) * 0.04;
        g.fillStyle = col(0.045 + k);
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
      g.strokeStyle = col(rnd() < 0.5 ? 0.032 : -0.028);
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
    // Soft organic matte sheen (no vertical barcode stripes on UV-mapped bangs)
    for (let i = 0; i < 1600; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.055);
      g.beginPath();
      g.ellipse(rnd() * size, rnd() * size, 10 + rnd() * 18, 4 + rnd() * 8, (rnd() - 0.5) * 0.5, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'armor' || kind === 'stone') {
    for (let i = 0; i < 2400; i++) {
      g.fillStyle = col((rnd() - 0.5) * (kind === 'stone' ? 0.16 : 0.11));
      g.fillRect(rnd() * size, rnd() * size, 2 + rnd() * 8, 2 + rnd() * 5);
    }
    // carved panel lines / cracks
    g.strokeStyle = col(-0.14);
    g.lineWidth = kind === 'armor' ? 4 : 3;
    for (let y = 64; y < size; y += 64) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(size, y);
      g.stroke();
    }
    if (kind === 'stone') {
      g.strokeStyle = col(-0.2);
      g.lineWidth = 2;
      for (let i = 0; i < 12; i++) {
        let px = rnd() * size;
        let py = rnd() * size;
        g.beginPath();
        g.moveTo(px, py);
        for (let k = 0; k < 4; k++) {
          px += (rnd() - 0.5) * 45;
          py += (rnd() - 0.5) * 45;
          g.lineTo(px, py);
        }
        g.stroke();
      }
    }
  } else if (kind === 'cobble') {
    g.fillStyle = col(-0.18);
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
        const k = (rnd() - 0.5) * 0.12;
        g.fillStyle = col(k + 0.03);
        g.beginPath();
        g.roundRect(x, y, cw - 8, rh - 8, 8);
        g.fill();
        g.strokeStyle = col(k + 0.09);
        g.lineWidth = 2;
        g.stroke();
      }
    }
  } else {
    for (let i = 0; i < 2000; i++) {
      g.fillStyle = col((rnd() - 0.5) * 0.025);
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
    roughness: opts?.rough ?? (kind === 'leather' ? 0.42 : kind === 'armor' ? 0.38 : 0.78),
    metalness: opts?.metal ?? (kind === 'armor' ? 0.35 : 0.0),
  });
}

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
  }
) {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = opts.skin;
  ctx.fillRect(0, 0, W, H);

  // subtle skin warmth shading around edges
  const grad = ctx.createRadialGradient(W * 0.5, H * 0.46, W * 0.14, W * 0.5, H * 0.5, W * 0.62);
  grad.addColorStop(0, 'rgba(255,245,235,0.06)');
  grad.addColorStop(1, 'rgba(15,10,20,0.22)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  if (opts.blush) {
    ctx.fillStyle = 'rgba(235,105,115,0.24)';
    ctx.beginPath();
    ctx.ellipse(W * 0.23, H * 0.60, 22, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(W * 0.77, H * 0.60, 22, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const expr = opts.expr;
  const lx = W * 0.33;
  const rx = W * 0.67;
  const ey = H * 0.46;

  // Brows
  ctx.strokeStyle = opts.browColor || '#1f1612';
  ctx.lineCap = 'round';
  ctx.lineWidth = opts.isKing ? 18 : 11;
  let bAng = 0;
  let bLift = 0;
  if (expr === 'angry') {
    bAng = 0.28;
    bLift = 8;
  } else if (expr === 'smirk' || expr === 'grin') {
    bAng = 0.10;
    bLift = -4;
  } else if (expr === 'wow' || expr === 'shock' || expr === 'scared') {
    bAng = -0.18;
    bLift = -22;
  } else if (expr === 'worried') {
    bAng = -0.25;
    bLift = -10;
  }
  ctx.beginPath();
  ctx.moveTo(lx - 26, ey - 38 + bLift - Math.sin(bAng) * 24);
  ctx.lineTo(lx + 24, ey - 38 + bLift + Math.sin(bAng) * 24);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(rx - 24, ey - 38 + bLift + Math.sin(bAng) * 24);
  ctx.lineTo(rx + 26, ey - 38 + bLift - Math.sin(bAng) * 24);
  ctx.stroke();

  // Eyes
  if (opts.isKing) {
    // Deep sockets behind the 3D emissive gold eyes
    ctx.fillStyle = '#12131c';
    ctx.beginPath();
    ctx.roundRect(lx - 34, ey - 20, 68, 40, 8);
    ctx.roundRect(rx - 34, ey - 20, 68, 40, 8);
    ctx.fill();
  } else if (opts.blink) {
    ctx.strokeStyle = '#151212';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(lx - 20, ey);
    ctx.lineTo(lx + 20, ey);
    ctx.moveTo(rx - 20, ey);
    ctx.lineTo(rx + 20, ey);
    ctx.stroke();
  } else {
    const big = expr === 'wow' || expr === 'shock' || expr === 'scared';
    const rxE = big ? 20 : 16;
    const ryE = big ? 24 : 20;
    // whites
    ctx.fillStyle = '#f8f9fc';
    ctx.strokeStyle = '#151317';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(lx, ey, rxE, ryE, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(rx, ey, rxE, ryE, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // irises
    const pScale = big ? 0.62 : 0.85;
    ctx.fillStyle = '#1b2236';
    ctx.beginPath();
    ctx.ellipse(lx, ey + 1, 9 * pScale, 12 * pScale, 0, 0, Math.PI * 2);
    ctx.ellipse(rx, ey + 1, 9 * pScale, 12 * pScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(lx - 5, ey - 6, 4.5, 0, Math.PI * 2);
    ctx.arc(rx - 5, ey - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mouth (expression + lip-sync talk opening 0..1)
  const my = H * 0.72;
  const open = Math.max(0, Math.min(1, opts.talk));
  if (open > 0.14) {
    const mh = 12 + open * 30;
    const mw = opts.isKing ? 44 + open * 16 : 26 + open * 14;
    ctx.fillStyle = '#240f14';
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.roundRect(W * 0.5 - mw, my - mh * 0.5, mw * 2, mh, 14);
    ctx.fill();
    ctx.stroke();
    // teeth bar
    if (open > 0.25) {
      ctx.fillStyle = '#f8f5ef';
      ctx.fillRect(W * 0.5 - mw * 0.65, my - mh * 0.42, mw * 1.3, 8);
    }
    // tongue
    if (open > 0.45) {
      ctx.fillStyle = '#d65d68';
      ctx.beginPath();
      ctx.ellipse(W * 0.5, my + mh * 0.30, mw * 0.48, mh * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (expr === 'grin' || expr === 'smile') {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(W * 0.5, my - 10, expr === 'grin' ? 36 : 28, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();
  } else if (expr === 'smirk') {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(W * 0.40, my + 4);
    ctx.quadraticCurveTo(W * 0.54, my + 12, W * 0.64, my - 8);
    ctx.stroke();
  } else if (expr === 'wow' || expr === 'shock' || expr === 'scared') {
    ctx.fillStyle = '#240f14';
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(W * 0.5, my, opts.isKing ? 44 : 22, opts.isKing ? 28 : 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (expr === 'angry') {
    ctx.strokeStyle = '#120a0d';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(W * 0.34, my + 8);
    ctx.quadraticCurveTo(W * 0.5, my - 12, W * 0.66, my + 8);
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#1a1214';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(W * 0.39, my);
    ctx.lineTo(W * 0.61, my);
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
  flames?: THREE.Mesh[];
  orbs?: THREE.Mesh[];
  scarfTail?: THREE.Mesh;
  skinHex: string;
  browHex: string;
  isKing: boolean;
  blush: boolean;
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

  const topMat = fabricMat(spec.top, spec.topWeave, { rep: 2, bump: isKing ? 0.045 : 0.032 });
  const pantsMat = fabricMat(spec.pants, isKing ? 'armor' : 'denim', { rep: 2, bump: 0.025 });
  const bootMat = fabricMat(spec.boots, 'leather', { rep: 2, bump: 0.02, rough: 0.42 });
  const skinMat = fabricMat(spec.skin, 'skin', { rep: 1, bump: 0.008, rough: 0.62 });
  const hairMat = fabricMat(spec.hair, 'hair', { rep: 2, bump: 0.03, rough: 0.52 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: spec.gold || '#f5b832',
    metalness: 0.82,
    roughness: 0.24,
  });

  // Legs (Roblox proportions: legs almost as tall as torso!)
  const makeLeg = (x: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0.88, 0);
    const thigh = new THREE.Mesh(new RoundedBoxGeometry(0.41, 0.62, 0.42, 3, 0.06), pantsMat);
    thigh.position.set(0, -0.31, 0);
    thigh.castShadow = thigh.receiveShadow = true;
    g.add(thigh);
    const boot = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.30, 0.52, 3, 0.07), bootMat);
    boot.position.set(0, -0.73, 0.05);
    boot.castShadow = boot.receiveShadow = true;
    g.add(boot);
    return g;
  };
  const legL = makeLeg(-0.22);
  const legR = makeLeg(0.22);
  root.add(legL, legR);

  // Torso group
  const torso = new THREE.Group();
  torso.position.set(0, 0.90, 0);
  root.add(torso);

  const chestW = isKing ? 1.18 : 0.88;
  const chestH = isKing ? 0.96 : 0.86;
  const chestD = isKing ? 0.64 : 0.46;
  const chest = new THREE.Mesh(
    new RoundedBoxGeometry(chestW, chestH, chestD, 4, 0.08),
    topMat
  );
  chest.position.set(0, chestH * 0.5, 0);
  chest.castShadow = chest.receiveShadow = true;
  torso.add(chest);

  // Belt / waist trim
  const belt = new THREE.Mesh(
    new RoundedBoxGeometry(chestW + 0.05, 0.13, chestD + 0.05, 2, 0.03),
    isKing ? goldMat : bootMat
  );
  belt.position.set(0, 0.09, 0);
  torso.add(belt);

  // Arms (flush to shoulders)
  const makeArm = (side: -1 | 1) => {
    const g = new THREE.Group();
    g.position.set(side * (chestW * 0.5 + 0.21), chestH - 0.10, 0);
    const sleeve = new THREE.Mesh(
      new RoundedBoxGeometry(isKing ? 0.44 : 0.37, 0.68, isKing ? 0.46 : 0.39, 3, 0.07),
      topMat
    );
    sleeve.position.set(0, -0.32, 0);
    sleeve.castShadow = sleeve.receiveShadow = true;
    g.add(sleeve);
    const hand = new THREE.Mesh(
      new RoundedBoxGeometry(isKing ? 0.40 : 0.32, 0.22, isKing ? 0.40 : 0.32, 3, 0.07),
      skinMat
    );
    hand.position.set(0, -0.74, 0);
    hand.castShadow = true;
    g.add(hand);
    if (isKing) {
      const pauldron = new THREE.Mesh(
        new RoundedBoxGeometry(0.56, 0.24, 0.56, 3, 0.07),
        goldMat
      );
      pauldron.position.set(0, 0.04, 0);
      g.add(pauldron);
    }
    return g;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torso.add(armL, armR);

  // Kai scarf + tail
  let scarfTail: THREE.Mesh | undefined;
  if (spec.scarf) {
    const scMat = fabricMat(spec.scarf, 'knit', { rep: 2, bump: 0.03 });
    const collar = new THREE.Mesh(
      new RoundedBoxGeometry(chestW + 0.12, 0.18, chestD + 0.18, 3, 0.07),
      scMat
    );
    collar.position.set(0, chestH + 0.02, 0.02);
    torso.add(collar);
    scarfTail = new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.56, 0.09, 2, 0.03), scMat);
    scarfTail.position.set(0.22, chestH - 0.12, -(chestD * 0.5 + 0.14));
    scarfTail.rotation.x = 0.45;
    torso.add(scarfTail);
  }

  // Storm King royal cape + flush filled golden chest crest medallion
  if (spec.cape) {
    const capeMat = fabricMat(spec.cape, 'denim', { rep: 2, bump: 0.025, rough: 0.72 });
    const cape = new THREE.Mesh(new RoundedBoxGeometry(chestW + 0.22, 1.55, 0.10, 2, 0.03), capeMat);
    cape.position.set(0, chestH - 0.68, -(chestD * 0.5 + 0.08));
    cape.rotation.x = 0.14;
    cape.castShadow = true;
    torso.add(cape);

    const backing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.19, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: '#1b1d28', roughness: 0.4, metalness: 0.5 })
    );
    backing.rotation.x = Math.PI / 2;
    backing.position.set(0, chestH * 0.62, chestD * 0.5 + 0.015);
    torso.add(backing);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 10, 24), goldMat);
    rim.position.set(0, chestH * 0.62, chestD * 0.5 + 0.03);
    torso.add(rim);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.085, 0),
      new THREE.MeshStandardMaterial({ color: '#ffd966', emissive: '#ffaa11', emissiveIntensity: 2.2, roughness: 0.15 })
    );
    gem.position.set(0, chestH * 0.62, chestD * 0.5 + 0.045);
    torso.add(gem);
  }

  // Mira floating cyan shoulder orbs (subtle rim light behind shoulders so face never blows out)
  let orbs: THREE.Mesh[] | undefined;
  if (spec.orbs) {
    const orbMat = new THREE.MeshStandardMaterial({
      color: spec.orbs,
      emissive: spec.orbs,
      emissiveIntensity: 2.6,
      roughness: 0.12,
    });
    orbs = [];
    for (const sx of [-1, 1]) {
      const o = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 18), orbMat);
      o.position.set(sx * 0.72, chestH + 0.18, -0.05);
      torso.add(o);
      orbs.push(o);
    }
    const oLight = new THREE.PointLight(spec.orbs, 0.48, 3.6);
    oLight.position.set(0, chestH + 0.35, -0.45);
    torso.add(oLight);
  }

  // Head + dynamic face CanvasTexture
  const head = new THREE.Group();
  head.position.set(0, chestH + 0.06, 0);
  torso.add(head);

  const headSize = isKing ? 0.80 : 0.68;
  const headMesh = new THREE.Mesh(
    new RoundedBoxGeometry(headSize, headSize, headSize, 4, 0.14),
    skinMat
  );
  headMesh.position.set(0, headSize * 0.5, 0);
  headMesh.castShadow = headMesh.receiveShadow = true;
  head.add(headMesh);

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
  });
  faceTex.needsUpdate = true;

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.62,
    metalness: 0,
  });
  const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(headSize * 0.88, headSize * 0.88), faceMat);
  facePlane.position.set(0, headSize * 0.5, headSize * 0.5 + 0.008);
  head.add(facePlane);

  // Storm King glowing eyes + jagged stone beard + golden candle crown
  let eyeGlowMat: THREE.MeshStandardMaterial | undefined;
  let flames: THREE.Mesh[] | undefined;
  if (isKing) {
    eyeGlowMat = new THREE.MeshStandardMaterial({
      color: '#ffd447',
      emissive: '#ffaa00',
      emissiveIntensity: 3.4,
      roughness: 0.1,
    });
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.095, 0.03, 2, 0.02), eyeGlowMat);
      eye.position.set(sx * 0.15, headSize * 0.53, headSize * 0.5 + 0.02);
      head.add(eye);
      const pupil = new THREE.Mesh(
        new THREE.SphereGeometry(0.028, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      pupil.position.set(sx * 0.15, headSize * 0.53, headSize * 0.5 + 0.036);
      head.add(pupil);
    }

    // Jagged stone beard
    const beardMat = fabricMat('#52586a', 'stone', { rep: 2, bump: 0.04 });
    for (let i = -2; i <= 2; i++) {
      const h = i === 0 ? 0.36 : Math.abs(i) === 1 ? 0.28 : 0.20;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.095, h, 4), beardMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(i * 0.135, 0.04, headSize * 0.44);
      head.add(tooth);
    }

    // Sculpted back hair slab
    const kHair = new THREE.Mesh(
      new RoundedBoxGeometry(headSize + 0.18, headSize + 0.08, 0.42, 3, 0.08),
      hairMat
    );
    kHair.position.set(0, headSize * 0.52, -0.26);
    head.add(kHair);

    // Golden 8-spire candle crown!
    const crownBand = new THREE.Mesh(
      new THREE.CylinderGeometry(headSize * 0.56, headSize * 0.51, 0.22, 16, 1, false),
      goldMat
    );
    crownBand.position.set(0, headSize + 0.05, 0);
    head.add(crownBand);

    flames = [];
    const flameMat = new THREE.MeshStandardMaterial({
      color: '#ffe57f',
      emissive: '#ff9900',
      emissiveIntensity: 4.5,
      roughness: 0.1,
    });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const r = headSize * 0.47;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.30, 5), goldMat);
      spire.position.set(Math.cos(a) * r, headSize + 0.28, Math.sin(a) * r);
      head.add(spire);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), flameMat);
      flame.scale.set(0.7, 1.5, 0.7);
      flame.position.set(Math.cos(a) * r, headSize + 0.48, Math.sin(a) * r);
      head.add(flame);
      flames.push(flame);
    }
    const cLight = new THREE.PointLight('#ffaa22', 2.4, 16);
    cLight.position.set(0, headSize + 0.65, 0.3);
    head.add(cLight);
  } else {
    // Chunky sculpted Roblox hair (crown + bangs + sides + back)
    const cap = new THREE.Mesh(
      new RoundedBoxGeometry(headSize + 0.12, 0.26, headSize + 0.14, 3, 0.09),
      hairMat
    );
    cap.position.set(0, headSize - 0.04, -0.02);
    cap.castShadow = true;
    head.add(cap);
    const backHair = new THREE.Mesh(
      new RoundedBoxGeometry(headSize + 0.10, headSize * 0.72, 0.24, 3, 0.08),
      hairMat
    );
    backHair.position.set(0, headSize * 0.48, -headSize * 0.44);
    head.add(backHair);
    for (let i = -2; i <= 2; i++) {
      const bang = new THREE.Mesh(
        new RoundedBoxGeometry(0.16, 0.16 + (i % 2 === 0 ? 0.05 : 0), 0.18, 2, 0.05),
        hairMat
      );
      bang.position.set(i * 0.125, headSize - 0.12, headSize * 0.43);
      bang.rotation.x = 0.28;
      bang.rotation.z = i * -0.08;
      head.add(bang);
    }
    if (spec.id === 'mira') {
      // twin bouncy pigtails
      for (const sx of [-1, 1]) {
        const tail = new THREE.Mesh(
          new RoundedBoxGeometry(0.22, 0.56, 0.22, 3, 0.09),
          hairMat
        );
        tail.position.set(sx * (headSize * 0.58), headSize * 0.44, -0.14);
        tail.rotation.z = sx * -0.22;
        head.add(tail);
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
    flames,
    orbs,
    scarfTail,
    skinHex: spec.skin,
    browHex: spec.hair,
    isKing,
    blush: spec.id === 'mira',
  };
}

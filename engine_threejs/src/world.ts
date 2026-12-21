import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fabricMat, makeGlowSprite } from './robloxRig';
import { DebrisSeed, evalDebris, makeDebrisSeeds } from './sceneData';

function makeVerticalFadeTex(topHex: string, midHex: string, peakAlpha = 1.0): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, 'rgba(0,0,0,0.0)');
  grad.addColorStop(0.35, topHex + Math.round(peakAlpha * 110).toString(16).padStart(2, '0'));
  grad.addColorStop(0.75, midHex + Math.round(peakAlpha * 235).toString(16).padStart(2, '0'));
  grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftDotTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,248,210,1.0)');
  grad.addColorStop(0.32, 'rgba(255,190,70,0.85)');
  grad.addColorStop(0.72, 'rgba(255,120,20,0.22)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export type WorldHandles = {
  group: THREE.Group;
  runeRing: THREE.Group;
  kaiAura: THREE.Mesh;
  auraRings: THREE.Mesh[];
  auraFlare: THREE.Sprite;
  auraBeam: THREE.Mesh;
  windStreaks: THREE.Mesh[];
  fissures: THREE.Mesh[];
  debris: { mesh: THREE.Mesh; seed: DebrisSeed }[];
  lightningA: THREE.Group;
  lightningB: THREE.Group;
  emberPts: THREE.Points;
  emberBase: Float32Array;
  circleLight: THREE.PointLight;
  update: (
    t: number,
    stompT: number,
    footAura: boolean,
    windAura: boolean,
    lightA: number,
    lightB: number
  ) => void;
};

/** Double-layer glowing 3D lightning bolt (blazing white core + electric outer glow sheath). */
function makeLightningBolt(points: [number, number, number][], glowColor: string): THREE.Group {
  const grp = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0 });
  const sheathMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]);
    const b = new THREE.Vector3(...points[i + 1]);
    const dv = b.clone().sub(a);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.clone().normalize());

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, dv.length(), 6), coreMat);
    core.position.copy(mid);
    core.quaternion.copy(q);

    const sheath = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, dv.length() * 1.04, 6), sheathMat);
    sheath.position.copy(mid);
    sheath.quaternion.copy(q);
    grp.add(sheath, core);
  }
  return grp;
}

export type WorldTheme = {
  skyStops: [string, string, string, string, string];
  bg: string;
  fog: string;
  rim: string;
  floorHex: string;
  pillarHex: string;
  lanternEmissive: string;
  ringColor: string;
  auraColor: string;
  boltA: string;
  boltB: string;
  emberColor: string;
};

export const WORLD_THEMES: Record<string, WorldTheme> = {
  arena_gold: {
    skyStops: ['#07091a', '#0c1842', '#28133c', '#6d2d24', '#120c14'],
    bg: '#0c0c24',
    fog: '#111330',
    rim: '#5ab0ff',
    floorHex: '#323850',
    pillarHex: '#363b54',
    lanternEmissive: '#ff9d1c',
    ringColor: '#ffaa11',
    auraColor: '#ffaa22',
    boltA: '#55b8ff',
    boltB: '#ffc947',
    emberColor: '#ffd06a',
  },
  eclipse_violet: {
    skyStops: ['#080614', '#1a0e3d', '#3a145c', '#5e1a44', '#0e0818'],
    bg: '#0c0820',
    fog: '#181034',
    rim: '#b07cff',
    floorHex: '#2f2c4a',
    pillarHex: '#362f52',
    lanternEmissive: '#c06bff',
    ringColor: '#b76dff',
    auraColor: '#c084ff',
    boltA: '#c084ff',
    boltB: '#ffd166',
    emberColor: '#d9a4ff',
  },
  storm_crimson: {
    skyStops: ['#0c060c', '#260b1c', '#4a1026', '#7d2024', '#12080a'],
    bg: '#140812',
    fog: '#260e1a',
    rim: '#ff667a',
    floorHex: '#352b38',
    pillarHex: '#3e2d3b',
    lanternEmissive: '#ff4d3d',
    ringColor: '#ff5242',
    auraColor: '#ff6b42',
    boltA: '#ff6b6b',
    boltB: '#ffcf5c',
    emberColor: '#ff8a6b',
  },
  ocean_cobalt: {
    skyStops: ['#040c1f', '#0c2b66', '#0c3c84', '#1b649c', '#081426'],
    bg: '#071630',
    fog: '#0c2248',
    rim: '#4ce0ff',
    floorHex: '#273a58',
    pillarHex: '#293c5e',
    lanternEmissive: '#2bdfff',
    ringColor: '#36dcff',
    auraColor: '#36e4ff',
    boltA: '#66f0ff',
    boltB: '#ffd966',
    emberColor: '#88efff',
  },
};

export function getWorldTheme(name?: string): WorldTheme {
  return WORLD_THEMES[name || 'arena_gold'] || WORLD_THEMES.arena_gold;
}

export function buildArenaWorld(themeName?: string): WorldHandles {
  const thm = getWorldTheme(themeName);
  const group = new THREE.Group();

  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 256;
  const sg = skyCanvas.getContext('2d')!;
  const grad = sg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, thm.skyStops[0]);
  grad.addColorStop(0.45, thm.skyStops[1]);
  grad.addColorStop(0.76, thm.skyStops[2]);
  grad.addColorStop(0.92, thm.skyStops[3]);
  grad.addColorStop(1.0, thm.skyStops[4]);
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  group.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(95, 24, 24),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
    )
  );

  // Stars
  const starPos = new Float32Array(280 * 3);
  let ss = 9001;
  const rnd = () => {
    ss = (ss * 16807) % 2147483647;
    return ss / 2147483647;
  };
  for (let i = 0; i < 280; i++) {
    const th = rnd() * Math.PI * 2;
    const ph = rnd() * Math.PI * 0.44 + 0.08;
    const r = 78;
    starPos[i * 3] = Math.sin(ph) * Math.cos(th) * r;
    starPos[i * 3 + 1] = Math.cos(ph) * r;
    starPos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  group.add(
    new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: '#e6edff', size: 0.55, transparent: true, opacity: 0.85 })
    )
  );

  // Wet/carved cobblestone arena floor
  const floorMat = fabricMat(thm.floorHex, 'cobble', { rep: 14, bump: 0.085, rough: 0.46, metal: 0.12 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 0.4, 48), floorMat);
  floor.position.set(0, -0.2, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Colossal stone coliseum arches + glowing lantern halos
  const pillarMat = fabricMat(thm.pillarHex, 'stone', { rep: 3, bump: 0.075, rough: 0.72 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe599',
    emissive: thm.lanternEmissive,
    emissiveIntensity: 3.4,
    roughness: 0.15,
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const r = 13.5;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const pillar = new THREE.Mesh(new RoundedBoxGeometry(2.1, 14.0, 2.1, 2, 0.14), pillarMat);
    pillar.position.set(px, 7.0, pz);
    pillar.lookAt(0, 7.0, 0);
    pillar.castShadow = pillar.receiveShadow = true;
    group.add(pillar);

    const beam = new THREE.Mesh(new RoundedBoxGeometry(8.6, 1.9, 2.0, 2, 0.12), pillarMat);
    beam.position.set(Math.cos(a + Math.PI / 10) * r, 14.0, Math.sin(a + Math.PI / 10) * r);
    beam.rotation.y = -(a + Math.PI / 10) + Math.PI / 2;
    group.add(beam);

    const lampPos = new THREE.Vector3(Math.cos(a) * (r - 1.3), 4.6, Math.sin(a) * (r - 1.3));
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.75, 0.55, 2, 0.12), lanternMat);
    lamp.position.copy(lampPos);
    const lHalo = makeGlowSprite(thm.lanternEmissive, 2.4, 0.42);
    lHalo.position.copy(lampPos);
    group.add(lamp, lHalo);
  }

  // Glowing rune circle + radial additive pool
  const runeRing = new THREE.Group();
  runeRing.position.set(0, 0.03, 0);
  const glowGold = new THREE.MeshStandardMaterial({
    color: '#fff0be',
    emissive: thm.ringColor,
    emissiveIntensity: 3.8,
    roughness: 0.1,
    side: THREE.DoubleSide,
  });
  const outer = new THREE.Mesh(new THREE.RingGeometry(1.76, 2.04, 64), glowGold);
  outer.rotation.x = -Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.RingGeometry(1.20, 1.32, 64), glowGold);
  inner.rotation.x = -Math.PI / 2;
  const outerGlow = new THREE.Mesh(
    new THREE.RingGeometry(1.55, 2.28, 64),
    new THREE.MeshBasicMaterial({
      color: thm.auraColor,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  outerGlow.rotation.x = -Math.PI / 2;
  outerGlow.position.y = -0.005;
  runeRing.add(outerGlow, outer, inner);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.46), glowGold);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -a;
    tick.position.set(Math.cos(a) * 1.56, 0.005, Math.sin(a) * 1.56);
    runeRing.add(tick);
  }
  group.add(runeRing);

  const circleLight = new THREE.PointLight(thm.auraColor, 5.2, 12);
  circleLight.position.set(0, 0.72, 0);
  group.add(circleLight);

  // Glowing ground fissures radiating out when the Storm King stomps!
  const fissures: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.15;
    const fis = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 4.4),
      new THREE.MeshBasicMaterial({
        color: thm.auraColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    fis.rotation.x = -Math.PI / 2;
    fis.rotation.z = -a;
    fis.position.set(Math.cos(a) * 3.8, 0.04, Math.sin(a) * 3.8);
    group.add(fis);
    fissures.push(fis);
  }

  // Soft tapered wind/aura wisps curving closely around Kai (NO thick white sticks in front of lens!)
  const wispTex = makeVerticalFadeTex('#fff4cf', '#ffcf66', 0.9);
  const windStreaks: THREE.Mesh[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const st = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 1.5 + rnd() * 1.1),
      new THREE.MeshBasicMaterial({
        map: wispTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    const rr = 0.85 + rnd() * 0.65;
    st.position.set(Math.cos(a) * rr, 1.2, Math.sin(a) * rr);
    st.rotation.y = -a + Math.PI / 2;
    group.add(st);
    windStreaks.push(st);
  }

  // Kai's igniting amber foot aura + feathered vertical aura shimmer + rising rings (NO boxy cylinder!)
  const kaiAura = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.25, 40),
    new THREE.MeshBasicMaterial({
      color: thm.auraColor,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  kaiAura.rotation.x = -Math.PI / 2;
  kaiAura.position.set(0, 0.06, 0);
  group.add(kaiAura);

  const auraRings: THREE.Mesh[] = [];
  for (let i = 0; i < 2; i++) {
    const rg = new THREE.Mesh(
      new THREE.TorusGeometry(0.76 + i * 0.22, 0.032, 8, 40),
      new THREE.MeshBasicMaterial({
        color: i === 0 ? '#fff0bd' : thm.auraColor,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    rg.rotation.x = Math.PI / 2;
    rg.position.set(0, 0.14 + i * 0.42, 0);
    group.add(rg);
    auraRings.push(rg);
  }

  const auraFlare = makeGlowSprite(thm.auraColor, 2.5, 0.0);
  auraFlare.position.set(0, 0.38, 0.25);
  group.add(auraFlare);

  const beamTex = makeVerticalFadeTex(thm.auraColor, thm.ringColor, 0.42);
  const auraBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 0.78, 3.0, 28, 1, true),
    new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  auraBeam.position.set(0, 1.5, 0);
  group.add(auraBeam);

  // 36 spinning ballistic rock debris slabs
  const rockMat = fabricMat('#525870', 'stone', { rep: 1, bump: 0.09, rough: 0.85 });
  const seeds = makeDebrisSeeds(36);
  const debris = seeds.map((seed) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(seed.sx, seed.sy, seed.sz, 2, 0.04), rockMat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, seed };
  });

  // Thick double-layer sky lightning bolts
  const lightningA = makeLightningBolt(
    [
      [-6.8, 24, -14],
      [-4.6, 17.5, -13.5],
      [-6.5, 12.5, -13],
      [-3.6, 7.5, -12.5],
      [-5.1, 2.0, -12],
    ],
    thm.boltA
  );
  const lightningB = makeLightningBolt(
    [
      [6.2, 24, -14],
      [4.0, 18.5, -13.5],
      [6.0, 13.0, -13],
      [3.4, 8.0, -12.5],
      [4.9, 2.0, -12],
    ],
    thm.boltB
  );
  group.add(lightningA, lightningB);

  // Soft circular rising embers (NO ugly square WebGL dots!)
  const dotTex = makeSoftDotTex();
  const emberCount = 130;
  const emberBase = new Float32Array(emberCount * 3);
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    emberBase[i * 3] = (rnd() - 0.5) * 14;
    emberBase[i * 3 + 1] = rnd() * 11;
    emberBase[i * 3 + 2] = (rnd() - 0.5) * 14;
  }
  const emberGeo = new THREE.BufferGeometry();
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPts = new THREE.Points(
    emberGeo,
    new THREE.PointsMaterial({
      map: dotTex,
      color: thm.emberColor,
      size: 0.22,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  group.add(emberPts);

  const update = (
    t: number,
    stompT: number,
    footAura: boolean,
    windAura: boolean,
    lightA: number,
    lightB: number
  ) => {
    runeRing.rotation.y = t * 0.40;
    circleLight.intensity = 4.8 + Math.sin(t * 5.0) * 0.7 + (footAura ? 4.2 : 0);

    for (const d of debris) {
      const p = evalDebris(d.seed, t, stompT);
      d.mesh.position.set(p.x, p.y, p.z);
      d.mesh.rotation.set(p.rotX, p.rotY, p.rotZ);
    }

    // Cracked fissures glow right after stomp
    const fisAlpha = t >= stompT ? Math.max(0.28, 1.0 - (t - stompT) * 0.18) : 0;
    fissures.forEach((f) => {
      (f.material as THREE.MeshBasicMaterial).opacity = fisAlpha * 0.78;
    });

    // Soft swirling wind wisps around Kai
    windStreaks.forEach((st, i) => {
      const mat = st.material as THREE.MeshBasicMaterial;
      if (windAura) {
        mat.opacity = 0.42 + Math.sin(t * 16 + i) * 0.20;
        const a = (i / windStreaks.length) * Math.PI * 2 + t * 4.4;
        const rr = 0.88 + (i % 3) * 0.25;
        st.position.set(Math.cos(a) * rr, 0.75 + ((t * 5.2 + i * 0.65) % 2.6), Math.sin(a) * rr);
        st.rotation.y = -a + Math.PI / 2;
      } else {
        mat.opacity = 0;
      }
    });

    // Boot aura + flare + feathered beam + rising shock rings
    const aMat = kaiAura.material as THREE.MeshBasicMaterial;
    const bMat = auraBeam.material as THREE.MeshBasicMaterial;
    if (footAura) {
      aMat.opacity = 0.92;
      const sc = 1.0 + Math.sin(t * 14) * 0.16;
      kaiAura.scale.set(sc, sc, 1);
      (auraFlare.material as THREE.SpriteMaterial).opacity = 0.72 + Math.sin(t * 14) * 0.14;
      bMat.opacity = 0.24 + Math.sin(t * 10) * 0.06;
      auraRings.forEach((rg, idx) => {
        // Keep rising energy rings around boots/waist so no line crosses Kai's chin/chest in close-ups!
        const ph = (t * 1.25 + idx * 0.5) % 1.0;
        rg.position.y = 0.08 + ph * 0.88;
        rg.scale.setScalar(0.85 + ph * 0.42);
        (rg.material as THREE.MeshBasicMaterial).opacity = (1.0 - ph) * 0.48;
      });
    } else {
      aMat.opacity = 0;
      (auraFlare.material as THREE.SpriteMaterial).opacity = 0;
      bMat.opacity = 0;
      auraRings.forEach((rg) => {
        (rg.material as THREE.MeshBasicMaterial).opacity = 0;
      });
    }

    // Lightning opacity (both core & glow sheath!)
    lightningA.children.forEach((c, idx) => {
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = lightA * (idx % 2 === 0 ? 0.55 : 0.98);
    });
    lightningB.children.forEach((c, idx) => {
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = lightB * (idx % 2 === 0 ? 0.55 : 0.98);
    });

    const attr = emberPts.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < emberCount; i++) {
      attr.setXYZ(
        i,
        emberBase[i * 3] + Math.sin(t * 1.4 + i) * 0.35,
        (emberBase[i * 3 + 1] + t * 1.45) % 11.5,
        emberBase[i * 3 + 2] + Math.cos(t * 1.2 + i) * 0.35
      );
    }
    attr.needsUpdate = true;
  };

  return {
    group,
    runeRing,
    kaiAura,
    auraRings,
    auraFlare,
    auraBeam,
    windStreaks,
    fissures,
    debris,
    lightningA,
    lightningB,
    emberPts,
    emberBase,
    circleLight,
    update,
  };
}

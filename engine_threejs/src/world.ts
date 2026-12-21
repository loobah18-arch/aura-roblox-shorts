import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fabricMat, makeGlowSprite } from './robloxRig';
import { DebrisSeed, evalDebris, makeDebrisSeeds } from './sceneData';

export type WorldHandles = {
  group: THREE.Group;
  runeRing: THREE.Group;
  kaiAura: THREE.Mesh;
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

export function buildArenaWorld(): WorldHandles {
  const group = new THREE.Group();

  // Measured V2 Aura palette: deep midnight indigo #0c0c24 -> cobalt #0c2454 -> crimson shadow #240c24 -> warm ember
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 256;
  const sg = skyCanvas.getContext('2d')!;
  const grad = sg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#07091a');
  grad.addColorStop(0.45, '#0c1842');
  grad.addColorStop(0.76, '#28133c');
  grad.addColorStop(0.92, '#6d2d24');
  grad.addColorStop(1.0, '#120c14');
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
  const floorMat = fabricMat('#323850', 'cobble', { rep: 14, bump: 0.085, rough: 0.46, metal: 0.12 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 0.4, 48), floorMat);
  floor.position.set(0, -0.2, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Colossal stone coliseum arches + glowing lantern halos
  const pillarMat = fabricMat('#363b54', 'stone', { rep: 3, bump: 0.075, rough: 0.72 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe599',
    emissive: '#ff9d1c',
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
    const lHalo = makeGlowSprite('#ffaa33', 2.4, 0.42);
    lHalo.position.copy(lampPos);
    group.add(lamp, lHalo);
  }

  // Glowing golden rune circle + radial additive pool
  const runeRing = new THREE.Group();
  runeRing.position.set(0, 0.03, 0);
  const glowGold = new THREE.MeshStandardMaterial({
    color: '#ffe588',
    emissive: '#ffaa11',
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
      color: '#ffaa22',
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

  const circleLight = new THREE.PointLight('#ffaa33', 5.2, 12);
  circleLight.position.set(0, 0.72, 0);
  group.add(circleLight);

  // Glowing ground fissures radiating out when the Storm King stomps!
  const fissures: THREE.Mesh[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.15;
    const fis = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 4.4),
      new THREE.MeshBasicMaterial({
        color: '#ffaa33',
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

  // Vertical wind/aura shockwave streaks whipping around Kai inside the circle (from V2 5.7s/8.5s!)
  const windStreaks: THREE.Mesh[] = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const st = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.05, 1.8 + rnd() * 1.4, 5),
      new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? '#ffffff' : '#ffd87a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const rr = 1.15 + rnd() * 0.75;
    st.position.set(Math.cos(a) * rr, 1.6, Math.sin(a) * rr);
    group.add(st);
    windStreaks.push(st);
  }

  // Kai's igniting amber foot aura + rising aura beam + additive flare sprite
  const kaiAura = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 1.25, 40),
    new THREE.MeshBasicMaterial({
      color: '#ffaa22',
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

  const auraFlare = makeGlowSprite('#ff9922', 2.8, 0.0);
  auraFlare.position.set(0, 0.35, 0.25);
  group.add(auraFlare);

  const auraBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 1.35, 4.6, 20, 1, true),
    new THREE.MeshBasicMaterial({
      color: '#ff9d22',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  auraBeam.position.set(0, 2.3, 0);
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
    '#55b8ff'
  );
  const lightningB = makeLightningBolt(
    [
      [6.2, 24, -14],
      [4.0, 18.5, -13.5],
      [6.0, 13.0, -13],
      [3.4, 8.0, -12.5],
      [4.9, 2.0, -12],
    ],
    '#ffc947'
  );
  group.add(lightningA, lightningB);

  // Rising golden embers
  const emberCount = 150;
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
      color: '#ffca5a',
      size: 0.18,
      transparent: true,
      opacity: 0.88,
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

    // Whipping vertical wind streaks around Kai
    windStreaks.forEach((st, i) => {
      const mat = st.material as THREE.MeshBasicMaterial;
      if (windAura) {
        mat.opacity = 0.55 + Math.sin(t * 20 + i) * 0.25;
        const a = (i / windStreaks.length) * Math.PI * 2 + t * 5.2;
        const rr = 1.2 + (i % 3) * 0.28;
        st.position.set(Math.cos(a) * rr, 0.9 + ((t * 6.0 + i * 0.7) % 3.2), Math.sin(a) * rr);
      } else {
        mat.opacity = 0;
      }
    });

    // Boot aura + flare + rising beam
    const aMat = kaiAura.material as THREE.MeshBasicMaterial;
    const bMat = auraBeam.material as THREE.MeshBasicMaterial;
    if (footAura) {
      aMat.opacity = 0.95;
      const sc = 1.0 + Math.sin(t * 14) * 0.18;
      kaiAura.scale.set(sc, sc, 1);
      (auraFlare.material as THREE.SpriteMaterial).opacity = 0.78 + Math.sin(t * 16) * 0.14;
      bMat.opacity = 0.16 + Math.sin(t * 12) * 0.05;
    } else {
      aMat.opacity = 0;
      (auraFlare.material as THREE.SpriteMaterial).opacity = 0;
      bMat.opacity = 0;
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

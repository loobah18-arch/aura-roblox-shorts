import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { fabricMat } from './robloxRig';
import { DebrisSeed, evalDebris, makeDebrisSeeds } from './sceneData';

export type WorldHandles = {
  group: THREE.Group;
  runeRing: THREE.Group;
  kaiAura: THREE.Mesh;
  debris: { mesh: THREE.Mesh; seed: DebrisSeed }[];
  lightningA: THREE.Group;
  lightningB: THREE.Group;
  emberPts: THREE.Points;
  emberBase: Float32Array;
  circleLight: THREE.PointLight;
  update: (t: number, stompT: number, footAura: boolean, lightA: number, lightB: number) => void;
};

function makeLightningBolt(points: [number, number, number][], color: string): THREE.Group {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0 });
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]);
    const b = new THREE.Vector3(...points[i + 1]);
    const dv = b.clone().sub(a);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.16, dv.length(), 6), mat);
    seg.position.copy(a.clone().add(b).multiplyScalar(0.5));
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.clone().normalize());
    grp.add(seg);
  }
  return grp;
}

export function buildArenaWorld(): WorldHandles {
  const group = new THREE.Group();

  // Deep indigo sky dome with ember horizon
  const skyCanvas = document.createElement('canvas');
  skyCanvas.width = 64;
  skyCanvas.height = 256;
  const sg = skyCanvas.getContext('2d')!;
  const grad = sg.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0.0, '#070a1c');
  grad.addColorStop(0.55, '#131b42');
  grad.addColorStop(0.80, '#2a224d');
  grad.addColorStop(0.95, '#6e3326');
  grad.addColorStop(1.0, '#1a1118');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 256);
  const skyTex = new THREE.CanvasTexture(skyCanvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(95, 24, 24),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide })
  );
  group.add(sky);

  // Stars
  const starPos = new Float32Array(260 * 3);
  let ss = 9001;
  const rnd = () => {
    ss = (ss * 16807) % 2147483647;
    return ss / 2147483647;
  };
  for (let i = 0; i < 260; i++) {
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

  // Cobblestone plaza floor (procedural bump + slight sheen)
  const floorMat = fabricMat('#393f56', 'cobble', { rep: 14, bump: 0.08, rough: 0.52, metal: 0.08 });
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(36, 36, 0.4, 48), floorMat);
  floor.position.set(0, -0.2, 0);
  floor.receiveShadow = true;
  group.add(floor);

  // Colossal stone coliseum arches ringing the arena (for parallax & depth)
  const pillarMat = fabricMat('#3e435a', 'stone', { rep: 3, bump: 0.07, rough: 0.72 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe28a',
    emissive: '#ff9d1c',
    emissiveIntensity: 3.0,
    roughness: 0.15,
  });
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25;
    const r = 13.5;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const pillar = new THREE.Mesh(new RoundedBoxGeometry(2.1, 13.5, 2.1, 2, 0.14), pillarMat);
    pillar.position.set(px, 6.75, pz);
    pillar.lookAt(0, 6.75, 0);
    pillar.castShadow = pillar.receiveShadow = true;
    group.add(pillar);

    // lintel bar connecting toward next pillar
    const beam = new THREE.Mesh(new RoundedBoxGeometry(8.5, 1.8, 2.0, 2, 0.12), pillarMat);
    beam.position.set(
      Math.cos(a + Math.PI / 10) * r,
      13.6,
      Math.sin(a + Math.PI / 10) * r
    );
    beam.rotation.y = -(a + Math.PI / 10) + Math.PI / 2;
    group.add(beam);

    // warm lantern flame
    const lamp = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.75, 0.55, 2, 0.12), lanternMat);
    lamp.position.set(Math.cos(a) * (r - 1.3), 4.6, Math.sin(a) * (r - 1.3));
    group.add(lamp);
  }

  // Glowing golden rune circle under Kai
  const runeRing = new THREE.Group();
  runeRing.position.set(0, 0.03, 0);
  const glowGold = new THREE.MeshStandardMaterial({
    color: '#ffe07a',
    emissive: '#ffaa11',
    emissiveIntensity: 3.4,
    roughness: 0.1,
    side: THREE.DoubleSide,
  });
  const outer = new THREE.Mesh(new THREE.RingGeometry(1.78, 2.02, 64), glowGold);
  outer.rotation.x = -Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.RingGeometry(1.22, 1.32, 64), glowGold);
  inner.rotation.x = -Math.PI / 2;
  runeRing.add(outer, inner);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.42), glowGold);
    tick.rotation.x = -Math.PI / 2;
    tick.rotation.z = -a;
    tick.position.set(Math.cos(a) * 1.56, 0.005, Math.sin(a) * 1.56);
    runeRing.add(tick);
  }
  group.add(runeRing);

  const circleLight = new THREE.PointLight('#ffaa33', 4.5, 11);
  circleLight.position.set(0, 0.7, 0);
  group.add(circleLight);

  // Kai's igniting amber foot aura (shot 6 & 7 twist!)
  const auraMat = new THREE.MeshStandardMaterial({
    color: '#ffdf78',
    emissive: '#ff7700',
    emissiveIntensity: 4.5,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const kaiAura = new THREE.Mesh(new THREE.RingGeometry(0.65, 1.15, 40), auraMat);
  kaiAura.rotation.x = -Math.PI / 2;
  kaiAura.position.set(0, 0.06, 0);
  group.add(kaiAura);

  // Deterministic flying stone debris slabs (burst on Storm King stomp!)
  const rockMat = fabricMat('#555b70', 'stone', { rep: 1, bump: 0.09, rough: 0.85 });
  const seeds = makeDebrisSeeds(24);
  const debris = seeds.map((seed) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(seed.sx, seed.sy, seed.sz, 2, 0.04), rockMat);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return { mesh, seed };
  });

  // Thick 3D sky lightning bolts (WebGL Line clamps to 1px!)
  const lightningA = makeLightningBolt(
    [
      [-7, 24, -14],
      [-4.8, 17.5, -13.5],
      [-6.5, 12.5, -13],
      [-3.8, 7.5, -12.5],
      [-5.2, 2.5, -12],
    ],
    '#e4f2ff'
  );
  const lightningB = makeLightningBolt(
    [
      [6.2, 24, -14],
      [4.0, 18.5, -13.5],
      [6.0, 13.0, -13],
      [3.4, 8.0, -12.5],
      [4.9, 2.5, -12],
    ],
    '#ffe99a'
  );
  group.add(lightningA, lightningB);

  // Rising golden embers
  const emberCount = 120;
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
    new THREE.PointsMaterial({ color: '#ffbe4f', size: 0.16, transparent: true, opacity: 0.85 })
  );
  group.add(emberPts);

  const update = (t: number, stompT: number, footAura: boolean, lightA: number, lightB: number) => {
    runeRing.rotation.y = t * 0.35;
    circleLight.intensity = 4.2 + Math.sin(t * 5.0) * 0.65 + (footAura ? 3.5 : 0);

    // Debris physics
    for (const d of debris) {
      const p = evalDebris(d.seed, t, stompT);
      d.mesh.position.set(p.x, p.y, p.z);
      d.mesh.rotation.set(p.rotX, p.rotY, p.rotZ);
    }

    // Foot aura pulse
    const aMat = kaiAura.material as THREE.MeshStandardMaterial;
    if (footAura) {
      aMat.opacity = 0.9;
      const sc = 1.0 + Math.sin(t * 14) * 0.18;
      kaiAura.scale.set(sc, sc, 1);
    } else {
      aMat.opacity = 0;
    }

    // Lightning opacity
    lightningA.children.forEach((c) => {
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = lightA;
    });
    lightningB.children.forEach((c) => {
      ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = lightB;
    });

    // Rising embers
    const attr = emberPts.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < emberCount; i++) {
      attr.setXYZ(
        i,
        emberBase[i * 3] + Math.sin(t * 1.4 + i) * 0.35,
        (emberBase[i * 3 + 1] + t * 1.2) % 11.5,
        emberBase[i * 3 + 2] + Math.cos(t * 1.2 + i) * 0.35
      );
    }
    attr.needsUpdate = true;
  };

  return { group, runeRing, kaiAura, debris, lightningA, lightningB, emberPts, emberBase, circleLight, update };
}

import React, { useMemo, useRef } from 'react';
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import timingsRaw from './timings.json';
import { buildRobloxRig, paintFace, RigHandles } from './robloxRig';
import { buildArenaWorld, getWorldTheme } from './world';
import { clamp, lerp, smooth, TimingsData } from './sceneData';

type AuraShot = {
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

const timings = timingsRaw as TimingsData;

function getShot(t: number): AuraShot {
  const shots = timings.story.shots as AuraShot[];
  for (const s of shots) {
    if (t >= s.start && t < s.end) return s;
  }
  return shots[shots.length - 1];
}

function getTalk(charId: string, frame: number): number {
  const env = timings.mouth_env?.[charId];
  if (!env || frame < 0 || frame >= env.length) return 0;
  return env[frame] || 0;
}

const AuraScene: React.FC<{ frame: number; fps: number }> = ({ frame, fps }) => {
  const { camera } = useThree();
  const t = frame / fps;
  const shot = getShot(t);
  const st = clamp((t - shot.start) / Math.max(0.01, shot.end - shot.start), 0, 1);

  const theme = getWorldTheme(timings.story.theme);
  const bundle = useMemo(() => {
    const world = buildArenaWorld(timings.story.theme);
    const kai = buildRobloxRig({
      id: 'kai',
      scale: 1.0,
      skin: '#f0c8a8',
      top: '#2d6b3a',
      topWeave: 'cable',
      pants: '#5c4a32',
      boots: '#3a2616',
      hair: '#3b2418',
      scarf: '#c22929',
    });
    const king = buildRobloxRig({
      id: 'king',
      scale: 3.85,
      skin: '#7c8090',
      top: '#262942',
      topWeave: 'armor',
      pants: '#222638',
      boots: '#171926',
      hair: '#2a2e42',
      cape: '#7e1a24',
      gold: '#f5b832',
      isKing: true,
    });
    const mira = buildRobloxRig({
      id: 'mira',
      scale: 0.96,
      skin: '#f2cab0',
      top: '#2a8c8f',
      topWeave: 'knit',
      pants: '#243044',
      boots: '#1d222e',
      hair: '#482d20',
      scarf: '#d8f1f7',
      orbs: '#22e3ff',
    });

    kai.group.position.set(0, 0, 0);
    king.group.position.set(-0.25, 0, -6.2);
    mira.group.position.set(2.85, 0, -0.7);
    mira.group.rotation.y = -0.58;

    return { world, kai, king, mira };
  }, []);

  const faceLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  const stompShot = (timings.story.shots as AuraShot[]).find((s) => typeof s.stomp === 'number');
  const stompT = stompShot?.stomp ?? 4.18;
  const lightShots = (timings.story.shots as AuraShot[]).filter((s) => typeof s.lightning === 'number');
  let lightA = 0;
  let lightB = 0;
  lightShots.forEach((ls, idx) => {
    const lt = ls.lightning!;
    if (t >= lt && t < lt + 0.44) {
      const v = 1.0 - (t - lt) / 0.44;
      if (idx % 2 === 0) lightA = Math.max(lightA, v);
      else lightB = Math.max(lightB, v);
    }
    if (t >= lt + 0.08 && t < lt + 0.50) {
      const v = 1.0 - (t - (lt + 0.08)) / 0.42;
      if (idx % 2 === 0) lightB = Math.max(lightB, v);
      else lightA = Math.max(lightA, v);
    }
  });

  bundle.world.update(
    t,
    stompT,
    !!shot.foot_aura,
    !!shot.wind_aura,
    clamp(lightA, 0, 1),
    clamp(lightB, 0, 1)
  );

  const updateRig = (rig: RigHandles, expr: string, talk: number, blinkPhase: number) => {
    const blink = (t + blinkPhase) % 3.1 > 2.98;
    paintFace(rig.faceCtx, {
      skin: rig.skinHex,
      expr,
      talk,
      blink,
      isKing: rig.isKing,
      browColor: rig.browHex,
      blush: rig.blush,
      irisColor: rig.irisHex,
    });
    rig.faceTex.needsUpdate = true;

    if (rig.eyeGlowMat) {
      rig.eyeGlowMat.emissiveIntensity = expr === 'shock' ? 7.8 : expr === 'angry' ? 4.8 : 3.4;
    }
    if (rig.eyeHalos) {
      const op = expr === 'shock' ? 0.95 : expr === 'angry' ? 0.78 : 0.58;
      const sc = expr === 'shock' ? 0.62 : 0.46;
      rig.eyeHalos.forEach((h) => {
        (h.material as THREE.SpriteMaterial).opacity = op;
        h.scale.set(sc, sc, 1);
      });
    }
    if (rig.flames && rig.flameHalos) {
      rig.flames.forEach((fl, i) => {
        fl.scale.y = 1.35 + Math.sin(t * 14 + i * 1.9) * 0.25;
        (rig.flameHalos![i].material as THREE.SpriteMaterial).opacity = 0.58 + Math.sin(t * 16 + i) * 0.16;
      });
    }
    if (rig.orbs && rig.orbHalos) {
      rig.orbs.forEach((ob, i) => {
        ob.position.y = 1.0 + Math.sin(t * 4.5 + i * Math.PI) * 0.12;
        rig.orbHalos![i].position.y = ob.position.y;
      });
    }
    if (rig.scarfTail) {
      rig.scarfTail.rotation.y = Math.sin(t * 6.5) * 0.22;
      rig.scarfTail.rotation.z = Math.cos(t * 5.2) * 0.12;
    }
  };

  const miraExpr = t >= stompT && t < stompT + 0.24 ? 'worried' : shot.mira_expr;
  updateRig(bundle.kai, shot.kai_expr, getTalk('kai', frame), 0.3);
  updateRig(bundle.king, shot.king_expr, getTalk('king', frame), 1.4);
  updateRig(bundle.mira, miraExpr, getTalk('mira', frame), 0.9);

  // Dynamic 3/4 acting poses (NO stiff front-facing mannequin arms!)
  bundle.kai.group.rotation.y = shot.camera === 'kai_cu' ? -0.18 : shot.camera === 'kai_low' ? 0.14 : 0.08;
  bundle.kai.torso.position.y = 0.90 + Math.sin(t * 2.4) * 0.015;
  if (shot.camera === 'kai_cu' || shot.camera === 'kai_low') {
    bundle.kai.armL.rotation.set(-0.28 + Math.sin(t * 2.8) * 0.05, 0, 0.18);
    bundle.kai.armR.rotation.set(-0.42, 0, -0.16);
    bundle.kai.head.rotation.set(shot.camera === 'kai_low' ? -0.06 : 0.02, shot.camera === 'kai_cu' ? 0.16 : -0.08, -0.03);
  } else {
    bundle.kai.armL.rotation.set(-0.14, 0, 0.12);
    bundle.kai.armR.rotation.set(-0.14, 0, -0.12);
    bundle.kai.head.rotation.set(0, 0, 0);
  }

  // Storm King stomp anticipation -> slam -> shock recoil
  if (typeof shot.stomp === 'number') {
    const dt = t - shot.start;
    const hitOffset = Math.max(0.12, shot.stomp - shot.start);
    if (dt < hitOffset) {
      bundle.king.legR.rotation.x = -0.68 * (dt / hitOffset);
      bundle.king.torso.position.y = 1.02;
    } else {
      const slam = smooth((dt - hitOffset) / 0.14);
      bundle.king.legR.rotation.x = lerp(-0.68, 0.10, slam);
      bundle.king.torso.position.y = lerp(1.02, 0.85, slam);
    }
    bundle.king.armL.rotation.set(-0.45, 0, 0.22);
    bundle.king.armR.rotation.set(-0.45, 0, -0.22);
  } else {
    bundle.king.legR.rotation.x = 0;
    bundle.king.torso.position.y = 0.90 + Math.sin(t * 1.4) * 0.02;
    const armLift = shot.camera === 'wide_shock' ? -0.72 : -0.18;
    bundle.king.armL.rotation.set(armLift, 0, 0.14);
    bundle.king.armR.rotation.set(armLift, 0, -0.14);
  }

  // Mira expressive reaction pose
  if (shot.camera === 'mira_cu') {
    bundle.mira.armL.rotation.set(-1.55, 0.2, 0.35);
    bundle.mira.armR.rotation.set(-1.55, -0.2, -0.35);
    bundle.mira.head.rotation.set(-0.05, 0.12, 0.04);
  } else {
    bundle.mira.armL.rotation.set(-0.22, 0, 0.14);
    bundle.mira.armR.rotation.set(-0.22, 0, -0.14);
    bundle.mira.head.rotation.set(0, 0, 0);
  }

  // Camera choreography (wild swings + push-ins + slight Aura roll!)
  const cam = camera as THREE.PerspectiveCamera;
  let pos: [number, number, number] = [0, 2.2, 6.0];
  let tgt: [number, number, number] = [0, 1.5, 0];
  let fov = 46;

  switch (shot.camera) {
    case 'topdown':
      pos = [lerp(0.65, 0.0, st), lerp(11.4, 8.6, st), lerp(5.1, 3.6, st)];
      tgt = [0, 0.4, -1.0];
      fov = lerp(52, 46, st);
      break;
    case 'king_cu':
      pos = [lerp(1.1, 0.4, st), lerp(8.6, 8.9, st), lerp(3.1, 1.5, st)];
      tgt = [-0.25, 9.0, -6.2];
      fov = lerp(48, 42, st);
      break;
    case 'kai_cu':
      pos = [lerp(0.65, 0.28, st), lerp(2.04, 2.02, st), lerp(3.35, 2.75, st)];
      tgt = [0, 1.94, 0];
      fov = lerp(40, 35, st);
      break;
    case 'stomp_low':
      pos = [lerp(3.7, 3.1, st), lerp(1.32, 1.55, st), lerp(3.3, 4.1, st)];
      tgt = [-0.15, 2.2, -3.5];
      fov = 58;
      break;
    case 'mira_cu':
      pos = [lerp(1.35, 1.65, st), lerp(1.98, 1.94, st), lerp(2.35, 1.85, st)];
      tgt = [2.85, 1.90, -0.7];
      fov = lerp(42, 37, st);
      break;
    case 'kai_low':
      pos = [lerp(-0.75, -0.32, st), lerp(0.86, 1.18, st), lerp(4.0, 3.2, st)];
      tgt = [0, 1.38, 0];
      fov = lerp(48, 42, st);
      break;
    case 'wide_shock':
      pos = [lerp(0.45, 0.0, st), lerp(2.4, 4.9, st), lerp(5.8, 10.6, st)];
      tgt = [-0.1, 4.2, -3.4];
      fov = lerp(54, 60, st);
      break;
  }

  let sx = 0;
  let sy = 0;
  if (shot.shake && t >= stompT && t < stompT + 0.55) {
    const k = (1 - (t - stompT) / 0.55) * shot.shake;
    sx = Math.sin(t * 95) * k;
    sy = Math.cos(t * 112) * k;
  }
  cam.position.set(pos[0] + sx, pos[1] + sy, pos[2]);
  cam.fov = fov;
  cam.updateProjectionMatrix();
  cam.lookAt(tgt[0], tgt[1], tgt[2]);
  if (shot.roll) cam.rotateZ(shot.roll);

  if (faceLightRef.current) {
    faceLightRef.current.position.set(tgt[0] + 4.5, tgt[1] + 5.0, tgt[2] + 5.0);
    faceLightRef.current.target.position.set(tgt[0], tgt[1], tgt[2]);
    faceLightRef.current.target.updateMatrixWorld();
  }
  if (rimLightRef.current) {
    rimLightRef.current.position.set(tgt[0] - 4.2, tgt[1] + 3.6, tgt[2] - 6.0);
    rimLightRef.current.target.position.set(tgt[0], tgt[1], tgt[2]);
    rimLightRef.current.target.updateMatrixWorld();
  }

  const lf = Math.max(lightA, lightB) * 0.65;

  return (
    <>
      <color attach="background" args={[theme.bg]} />
      <fog attach="fog" args={[theme.fog, 14, 60]} />

      <hemisphereLight args={['#6e94ff', '#4b241c', 1.25 + lf * 1.4]} />
      <directionalLight
        ref={faceLightRef}
        color="#ffe6c4"
        intensity={2.65 + lf * 2.0}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight ref={rimLightRef} color={theme.rim} intensity={1.9 + lf * 1.3} />

      <primitive object={bundle.world.group} />
      <primitive object={bundle.kai.group} />
      <primitive object={bundle.king.group} />
      <primitive object={bundle.mira.group} />
    </>
  );
};

export const AuraVideo: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  const shot = getShot(t);

  const flashAlpha =
    shot.flash && t >= shot.flash && t < shot.flash + 0.14
      ? (1 - (t - shot.flash) / 0.14) * 0.85
      : 0;

  // Signature Aura B&W manga impact panel beat (radial speed lines + selective-color text OUTSIDE filter!)
  const isManga = typeof shot.manga_flash === 'number' && t >= shot.manga_flash && t < shot.manga_flash + 0.34;
  const capTop = shot.cap_pos === 'top';

  const speedLines = useMemo(() => {
    const arr: { a: number; w: number; r0: number }[] = [];
    for (let i = 0; i < 42; i++) {
      const a = (i / 42) * 360 + ((i * 17) % 5);
      const w = i % 3 === 0 ? 4.5 : 2.1;
      const r0 = 160 + (i % 4) * 38;
      arr.push({ a, w, r0 });
    }
    return arr;
  }, []);

  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c24' }}>
      <style>{`
        @font-face {
          font-family: 'PlayfairDisplay';
          src: url('${staticFile('playfair-display.woff2')}') format('woff2');
          font-weight: 400 900;
          font-style: normal;
        }
        @font-face {
          font-family: 'PlayfairDisplay';
          src: url('${staticFile('playfair-display-italic.woff2')}') format('woff2');
          font-weight: 400 900;
          font-style: italic;
        }
      `}</style>

      {/* Apply B&W comic filter ONLY to the 3D scene layer so captions & red pop stay razor-sharp! */}
      <AbsoluteFill
        style={{
          filter: isManga ? 'grayscale(1) contrast(2.15) brightness(1.18)' : 'none',
        }}
      >
        <ThreeCanvas
          width={width}
          height={height}
          shadows="percentage"
          camera={{ fov: 46, near: 0.1, far: 140, position: [0, 2.5, 6] }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.15,
          }}
        >
          <AuraScene frame={frame} fps={fps} />
        </ThreeCanvas>
      </AbsoluteFill>

      {/* Radial comic speed lines during manga flash (matching V2 shots #28 & #39!) */}
      {isManga && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        >
          {speedLines.map((l, idx) => {
            const rad = (l.a * Math.PI) / 180;
            const cx = width * 0.5;
            const cy = height * 0.56;
            const x1 = cx + Math.cos(rad) * l.r0;
            const y1 = cy + Math.sin(rad) * l.r0;
            const x2 = cx + Math.cos(rad) * 1350;
            const y2 = cy + Math.sin(rad) * 1350;
            return (
              <line
                key={idx}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={idx % 5 === 0 ? '#ffffff' : '#080808'}
                strokeWidth={l.w * 2.2}
                strokeOpacity={idx % 5 === 0 ? 0.65 : 0.72}
              />
            );
          })}
          {/* Selective-color crimson accent slash matching V2 red-scarf pop */}
          <line
            x1={width * 0.12}
            y1={height * 0.66}
            x2={width * 0.88}
            y2={height * 0.58}
            stroke="#e11d38"
            strokeWidth={7}
            strokeOpacity={0.78}
          />
        </svg>
      )}

      {/* Cinema vignette + bottom caption readability scrim */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 54%, rgba(6,6,18,0.56) 100%)',
          pointerEvents: 'none',
        }}
      />
      {!capTop && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 540,
            background: 'linear-gradient(to top, rgba(6,6,16,0.68) 0%, rgba(6,6,16,0.22) 55%, rgba(6,6,16,0) 100%)',
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Opening title card */}
      {shot.title_card && (
        <div
          style={{
            position: 'absolute',
            top: 140,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: "'PlayfairDisplay', Georgia, serif",
            pointerEvents: 'none',
            opacity: t < 1.5 ? 1 : clamp(1 - (t - 1.5) / 0.2, 0, 1),
          }}
        >
          <div
            style={{
              fontSize: 34,
              letterSpacing: 8,
              color: '#ffd14a',
              fontWeight: 700,
              textShadow: '0 4px 12px #000',
            }}
          >
            {timings.story.kicker}
          </div>
          <div
            style={{
              fontSize: 64,
              color: '#ffffff',
              fontWeight: 900,
              marginTop: 6,
              WebkitTextStroke: '3.5px #000',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 20px rgba(0,0,0,0.88)',
            }}
          >
            {timings.story.title}
          </div>
        </div>
      )}

      {/* Dynamic captions: upper-third on dramatic reaction/stomp beats, lower-third otherwise */}
      <div
        style={{
          position: 'absolute',
          ...(capTop ? { top: 210 } : { bottom: 290 }),
          left: 56,
          right: 56,
          textAlign: 'center',
          fontFamily: "'PlayfairDisplay', Georgia, serif",
          pointerEvents: 'none',
        }}
      >
        {shot.caption_pre && (
          <div
            style={{
              fontSize: 54,
              fontWeight: 700,
              color: '#ffffff',
              lineHeight: 1.08,
              WebkitTextStroke: '4.5px #000000',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 20px rgba(0,0,0,0.96)',
            }}
          >
            {shot.caption_pre}
          </div>
        )}
        {shot.caption_gold && (
          <div
            style={{
              fontSize: 84,
              fontWeight: 900,
              color: isManga ? '#ff3344' : '#ffd14a',
              lineHeight: 1.04,
              marginTop: 4,
              WebkitTextStroke: '6.5px #000000',
              paintOrder: 'stroke fill',
              textShadow: '0 8px 26px rgba(0,0,0,0.98)',
            }}
          >
            {shot.caption_gold}
          </div>
        )}
      </div>

      {flashAlpha > 0 && (
        <AbsoluteFill
          style={{
            backgroundColor: `rgba(255,250,235,${flashAlpha.toFixed(3)})`,
            pointerEvents: 'none',
          }}
        />
      )}
    </AbsoluteFill>
  );
};

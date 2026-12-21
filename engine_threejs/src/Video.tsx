import React, { useMemo, useRef } from 'react';
import { AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import timingsRaw from './timings.json';
import { buildRobloxRig, paintFace, RigHandles } from './robloxRig';
import { buildArenaWorld } from './world';
import { clamp, lerp, ShotSpec, smooth, TimingsData } from './sceneData';

const timings = timingsRaw as TimingsData;

function getShot(t: number): ShotSpec {
  const shots = timings.story.shots;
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

type SceneProps = { frame: number; fps: number };

const AuraScene: React.FC<SceneProps> = ({ frame, fps }) => {
  const { camera } = useThree();
  const t = frame / fps;
  const shot = getShot(t);
  const st = clamp((t - shot.start) / Math.max(0.01, shot.end - shot.start), 0, 1);

  const bundle = useMemo(() => {
    const world = buildArenaWorld();
    const kai = buildRobloxRig({
      id: 'kai',
      scale: 1.0,
      skin: '#f0c8a8',
      top: '#2f6b3c',
      topWeave: 'cable',
      pants: '#5c4a32',
      boots: '#3c2818',
      hair: '#3e271b',
      scarf: '#b82c2c',
    });
    const king = buildRobloxRig({
      id: 'king',
      scale: 3.85,
      skin: '#7c8090',
      top: '#2c2f44',
      topWeave: 'armor',
      pants: '#282c3e',
      boots: '#1b1d28',
      hair: '#2d3145',
      cape: '#7a1d24',
      gold: '#f5b832',
      isKing: true,
    });
    const mira = buildRobloxRig({
      id: 'mira',
      scale: 0.96,
      skin: '#f2cab0',
      top: '#2a8c8f',
      topWeave: 'knit',
      pants: '#263244',
      boots: '#1f2430',
      hair: '#4a3022',
      scarf: '#7dd3fc',
      orbs: '#22e3ff',
    });

    kai.group.position.set(0, 0, 0);
    king.group.position.set(-0.25, 0, -6.2);
    mira.group.position.set(2.85, 0, -0.7);
    mira.group.rotation.y = -0.55;

    return { world, kai, king, mira };
  }, []);

  const faceLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);

  // Stomp & lightning timing
  const stompT = 4.78;
  const lightA =
    (t >= 4.78 && t < 5.10 ? 1.0 - (t - 4.78) / 0.32 : 0) +
    (t >= 8.95 && t < 9.35 ? 1.0 - (t - 8.95) / 0.40 : 0);
  const lightB = t >= 4.86 && t < 5.20 ? 1.0 - (t - 4.86) / 0.34 : 0;

  bundle.world.update(t, stompT, !!shot.foot_aura, clamp(lightA, 0, 1), clamp(lightB, 0, 1));

  // Animate characters (subtle alive poses + delayed reaction + lip sync!)
  const updateRig = (
    rig: RigHandles,
    expr: string,
    talk: number,
    blinkPhase: number
  ) => {
    const blink = (t + blinkPhase) % 3.1 > 2.98;
    paintFace(rig.faceCtx, {
      skin: rig.skinHex,
      expr,
      talk,
      blink,
      isKing: rig.isKing,
      browColor: rig.browHex,
      blush: rig.blush,
    });
    rig.faceTex.needsUpdate = true;

    if (rig.eyeGlowMat) {
      rig.eyeGlowMat.emissiveIntensity =
        expr === 'shock' ? 7.5 : expr === 'angry' ? 4.8 : 3.2;
    }
    if (rig.flames) {
      rig.flames.forEach((fl, i) => {
        fl.scale.y = 1.35 + Math.sin(t * 14 + i * 1.9) * 0.25;
      });
    }
    if (rig.orbs) {
      rig.orbs.forEach((ob, i) => {
        ob.position.y = 0.98 + Math.sin(t * 4.5 + i * Math.PI) * 0.12;
      });
    }
    if (rig.scarfTail) {
      rig.scarfTail.rotation.x = 0.42 + Math.sin(t * 7.5) * 0.18;
    }
  };

  // Delayed reaction for Mira on stomp (6 frames = 0.2s late!)
  const miraExpr = t >= 4.78 && t < 4.98 ? 'worried' : shot.mira_expr;
  updateRig(bundle.kai, shot.kai_expr, getTalk('kai', frame), 0.3);
  updateRig(bundle.king, shot.king_expr, getTalk('king', frame), 1.4);
  updateRig(bundle.mira, miraExpr, getTalk('mira', frame), 0.9);

  // Body acting per shot
  bundle.kai.armL.rotation.x = Math.sin(t * 2.5) * 0.05;
  bundle.kai.armR.rotation.x = -Math.sin(t * 2.5) * 0.05;
  bundle.kai.torso.position.y = 0.90 + Math.sin(t * 2.2) * 0.015;
  bundle.kai.head.rotation.y = shot.camera === 'kai_cu' ? 0.06 : 0;

  // King stomp leg lift + slam!
  if (shot.id === 's4_stomp') {
    const dt = t - shot.start;
    if (dt < 0.18) {
      bundle.king.legR.rotation.x = -0.65 * (dt / 0.18);
      bundle.king.torso.position.y = 0.98;
    } else {
      const slam = smooth((dt - 0.18) / 0.14);
      bundle.king.legR.rotation.x = lerp(-0.65, 0.08, slam);
      bundle.king.torso.position.y = lerp(0.98, 0.86, slam);
    }
    bundle.king.armL.rotation.x = -0.35;
    bundle.king.armR.rotation.x = -0.35;
  } else {
    bundle.king.legR.rotation.x = 0;
    bundle.king.torso.position.y = 0.90 + Math.sin(t * 1.4) * 0.02;
    bundle.king.armL.rotation.x = shot.id === 's7_shock' ? -0.55 : 0.08;
    bundle.king.armR.rotation.x = shot.id === 's7_shock' ? -0.55 : 0.08;
  }

  // Mira shock hands up on s5
  if (shot.id === 's5_mira') {
    bundle.mira.armL.rotation.x = -1.65;
    bundle.mira.armL.rotation.z = 0.35;
    bundle.mira.armR.rotation.x = -1.65;
    bundle.mira.armR.rotation.z = -0.35;
  } else {
    bundle.mira.armL.rotation.x = -0.15;
    bundle.mira.armL.rotation.z = 0;
    bundle.mira.armR.rotation.x = -0.15;
    bundle.mira.armR.rotation.z = 0;
  }

  // Camera choreography matching STYLE_CARD.md (wild swings + push-ins + shake!)
  const cam = camera as THREE.PerspectiveCamera;
  let pos: [number, number, number] = [0, 2.2, 6.0];
  let tgt: [number, number, number] = [0, 1.5, 0];
  let fov = 46;

  switch (shot.camera) {
    case 'topdown':
      pos = [lerp(0.6, 0.0, st), lerp(11.4, 8.8, st), lerp(5.2, 3.8, st)];
      tgt = [0, 0.4, -1.0];
      fov = lerp(52, 46, st);
      break;
    case 'king_cu':
      // Show FULL golden candle crown + glowing eyes + stone beard + royal shoulders!
      pos = [lerp(0.9, 0.35, st), lerp(8.5, 8.8, st), lerp(2.8, 1.4, st)];
      tgt = [-0.25, 9.0, -6.2];
      fov = lerp(48, 42, st);
      break;
    case 'kai_cu':
      pos = [lerp(0.45, 0.16, st), lerp(2.05, 2.02, st), lerp(3.4, 2.85, st)];
      tgt = [0, 1.92, 0];
      fov = lerp(40, 36, st);
      break;
    case 'stomp_low':
      // Show defiant Kai + King's slamming boot + bursting slabs + sky lightning!
      pos = [lerp(3.6, 3.1, st), lerp(1.35, 1.55, st), lerp(3.2, 4.1, st)];
      tgt = [-0.15, 2.2, -3.5];
      fov = 58;
      break;
    case 'mira_cu':
      pos = [lerp(1.4, 1.65, st), lerp(1.98, 1.94, st), lerp(2.3, 1.85, st)];
      tgt = [2.85, 1.88, -0.7];
      fov = lerp(42, 37, st);
      break;
    case 'kai_low':
      // Show igniting amber ring at Kai's boots + hero grin!
      pos = [lerp(-0.65, -0.30, st), lerp(0.85, 1.20, st), lerp(4.1, 3.3, st)];
      tgt = [0, 1.35, 0];
      fov = lerp(48, 42, st);
      break;
    case 'wide_shock':
      pos = [lerp(0.4, 0.0, st), lerp(2.4, 4.8, st), lerp(5.8, 10.6, st)];
      tgt = [-0.1, 4.2, -3.4];
      fov = lerp(54, 60, st);
      break;
  }

  // Impact camera shake at stomp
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

  // 45° Face Key Light + Rim light tracking the shot's subject (Drive Ep4 R3 rule!)
  if (faceLightRef.current) {
    faceLightRef.current.position.set(tgt[0] + 4.5, tgt[1] + 5.0, tgt[2] + 5.0);
    faceLightRef.current.target.position.set(tgt[0], tgt[1], tgt[2]);
    faceLightRef.current.target.updateMatrixWorld();
  }
  if (rimLightRef.current) {
    rimLightRef.current.position.set(tgt[0] - 4.0, tgt[1] + 3.5, tgt[2] - 6.0);
    rimLightRef.current.target.position.set(tgt[0], tgt[1], tgt[2]);
    rimLightRef.current.target.updateMatrixWorld();
  }

  const lightningFlash = Math.max(lightA, lightB) * 0.5;

  return (
    <>
      <color attach="background" args={['#0d1230']} />
      <fog attach="fog" args={['#14193a', 14, 62]} />

      <hemisphereLight args={['#7ba2ff', '#4b2a1c', 1.25 + lightningFlash * 1.4]} />
      <directionalLight
        ref={faceLightRef}
        color="#ffe6c4"
        intensity={2.6 + lightningFlash * 2.0}
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight
        ref={rimLightRef}
        color="#73b9ff"
        intensity={1.7 + lightningFlash * 1.2}
      />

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

  return (
    <AbsoluteFill style={{ backgroundColor: '#0d1230' }}>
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

      <ThreeCanvas
        width={width}
        height={height}
        shadows="percentage"
        camera={{ fov: 46, near: 0.1, far: 140, position: [0, 2.5, 6] }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.12,
        }}
      >
        <AuraScene frame={frame} fps={fps} />
      </ThreeCanvas>

      {/* Subtle cinema vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(4,6,18,0.52) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Opening title card */}
      {shot.title_card && (
        <div
          style={{
            position: 'absolute',
            top: 150,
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
              color: '#f5cb5c',
              fontWeight: 700,
              textShadow: '0 4px 12px #000, 0 0 3px #000',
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
              WebkitTextStroke: '3px #000',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 20px rgba(0,0,0,0.85)',
            }}
          >
            {timings.story.title}
          </div>
        </div>
      )}

      {/* White serif + gold CAPS captions (lower-mid third, matching the 3 Aura refs) */}
      <div
        style={{
          position: 'absolute',
          bottom: 290,
          left: 60,
          right: 60,
          textAlign: 'center',
          fontFamily: "'PlayfairDisplay', Georgia, serif",
          pointerEvents: 'none',
        }}
      >
        {shot.caption_pre && (
          <div
            style={{
              fontSize: 56,
              fontWeight: 700,
              color: '#ffffff',
              lineHeight: 1.08,
              WebkitTextStroke: '3.5px #000000',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 18px rgba(0,0,0,0.9)',
            }}
          >
            {shot.caption_pre}
          </div>
        )}
        {shot.caption_gold && (
          <div
            style={{
              fontSize: 82,
              fontWeight: 900,
              color: '#ffd14a',
              lineHeight: 1.04,
              marginTop: 4,
              WebkitTextStroke: '5px #000000',
              paintOrder: 'stroke fill',
              textShadow: '0 8px 24px rgba(0,0,0,0.95)',
            }}
          >
            {shot.caption_gold}
          </div>
        )}
      </div>

      {/* Impact white flash frame */}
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

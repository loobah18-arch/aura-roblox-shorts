// "The Never-Blink Gate" rendered with the full Zelva studio pipeline (mromidev/claude-animated-shorts):
//   InkPass (world ink lines) -> LensBlur (thin-lens DOF) -> Bloom (emissive only) -> ToneMapping (NEUTRAL) -> GradeEffect.
// Layered with Playfair Display title card + dynamic captions + B&W comic speed-line manga beat on s12 ("BLINK?!").
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { LensBlur, GrainEffect } from "./lensblur";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Kit } from "./build";
import { TOTAL, FPS, FLASH_AT, MANGA_A, MANGA_B, LIGHTNING_A, LIGHTNING_B, SHOTS, shotAt, layersAt, dofAt } from "./story";

export const BRIDGE_FRAMES = TOTAL;

type PostToggles = { ink: boolean; lens: boolean; pre: boolean; bloom: boolean; grade: boolean; grain: boolean };
const toggles = (): PostToggles => ({
  // LensBlur (DEPTH+CONVOLUTION) triggers GL_INVALID_OPERATION framebuffer feedback loop on CPU swangle; keep Ink+Bloom+ToneMap+Grade
  ink: true, lens: false, pre: false, bloom: true, grade: true, grain: false,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}),
});

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const fwd = new THREE.Vector3(), fpt = new THREE.Vector3();

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("zelva kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const SPEED_LINES = Array.from({ length: 44 }, (_, i) => {
  const a = (i / 44) * 360 + ((i * 19) % 7) - 3;
  const r0 = 155 + (i % 4) * 45;
  const w = 1.6 + (i % 3) * 1.4;
  return { a, r0, w };
});

const fontCss = `
@font-face {
  font-family: 'PlayfairDisplay';
  src: url('${staticFile("playfair-display.woff2")}') format('woff2');
  font-weight: 400 900;
  font-style: normal;
  font-display: block;
}
@font-face {
  font-family: 'PlayfairDisplay';
  src: url('${staticFile("playfair-display-italic.woff2")}') format('woff2');
  font-weight: 400 900;
  font-style: italic;
  font-display: block;
}`;

const Inner: React.FC<{ id: number; kit: Kit }> = ({ id, kit }) => {
  const f = useCurrentFrame();
  const { camera, scene } = useThree();
  const world = useMemo(() => new World(kit), [kit]);
  const target = useMemo(() => new THREE.Vector3(), []);
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
    grain: new GrainEffect({ amount: 0.025, cellPx: 1.5 }),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={0}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.lens && on.pre ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {on.lens ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
      {on.grain ? <primitive object={fx.grain} dispose={null} /> : null}
    </EffectComposer>
  ), [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  target.copy(world.update(id, f, cam, scene));
  noInkFallback(world.root);
  const d = dofAt(f);
  cam.getWorldDirection(fwd);
  if (d.focus) fpt.set(...d.focus(f)); else fpt.copy(target);
  fx.lens.focus = Math.max(0.3, fpt.sub(cam.position).dot(fwd));
  fx.lens.cInf = d.cInf;
  gradeFor(fx.grade, SHOTS[id - 1].light);
  fx.grain.seed = f;
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 40, near: 0.2, far: 1500 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

export const BridgeShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;

  const t = f / FPS;
  const shot = shotAt(f);
  const isManga = f >= MANGA_A && f < MANGA_B;
  const flash = f >= FLASH_AT && f < FLASH_AT + 3 ? [0.92, 0.56, 0.24][f - FLASH_AT] : 0;
  const boltA = t >= LIGHTNING_A && t < LIGHTNING_A + 0.14 ? 0.52 * (1 - (t - LIGHTNING_A) / 0.14) : 0;
  const boltB = t >= LIGHTNING_B && t < LIGHTNING_B + 0.12 ? 0.42 * (1 - (t - LIGHTNING_B) / 0.12) : 0;
  const whiteAlpha = Math.max(flash, boltA, boltB);
  const capTop = shot.cap_pos === "top";
  const popK = Math.min(1, (f - shot.a) / 5);
  const popScale = 1.0 + 0.08 * (1 - popK);

  return (
    <AbsoluteFill style={{ background: "#cfe3f2" }}>
      <style>{fontCss}</style>
      <AbsoluteFill style={{ filter: isManga ? "grayscale(1) contrast(1.9) brightness(1.06)" : undefined }}>
        {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}
      </AbsoluteFill>

      {/* Manga speed lines + selective crimson slash outside grayscale filter */}
      {isManga && (
        <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {SPEED_LINES.map((l, idx) => {
            const rad = (l.a * Math.PI) / 180;
            const cx = 540, cy = 1040;
            return (
              <line
                key={idx}
                x1={cx + Math.cos(rad) * l.r0}
                y1={cy + Math.sin(rad) * l.r0}
                x2={cx + Math.cos(rad) * 1350}
                y2={cy + Math.sin(rad) * 1350}
                stroke={idx % 5 === 0 ? "#ffffff" : "#080808"}
                strokeWidth={l.w * 2.4}
                strokeOpacity={idx % 5 === 0 ? 0.72 : 0.76}
              />
            );
          })}
          <line x1={120} y1={1250} x2={960} y2={1080} stroke="#e11d38" strokeWidth={8} strokeOpacity={0.86} />
        </svg>
      )}

      {/* Subtle caption readability scrim */}
      {!capTop && (shot.caption_pre || shot.caption_gold) && (
        <div style={{
          position: "absolute", left: 0, right: 0, bottom: 0, height: 480,
          background: "linear-gradient(to top, rgba(16,10,24,0.62) 0%, rgba(16,10,24,0.18) 55%, rgba(16,10,24,0) 100%)",
          pointerEvents: "none",
        }} />
      )}

      {/* Opening title card */}
      {shot.title_card && t < 2.2 && (
        <div style={{
          position: "absolute", top: 132, left: 0, right: 0, textAlign: "center",
          fontFamily: "'PlayfairDisplay', Georgia, serif", pointerEvents: "none",
          opacity: t < 1.8 ? 1 : Math.max(0, 1 - (t - 1.8) / 0.4),
        }}>
          <div style={{ fontSize: 34, letterSpacing: 8, color: "#ffd14a", fontWeight: 700, WebkitTextStroke: "2px #241726", paintOrder: "stroke fill", textShadow: "0 4px 12px rgba(0,0,0,0.85)" }}>
            IN THIS TOWN
          </div>
          <div style={{ fontSize: 64, color: "#ffffff", fontWeight: 900, marginTop: 6, WebkitTextStroke: "4px #241726", paintOrder: "stroke fill", textShadow: "0 6px 20px rgba(0,0,0,0.88)" }}>
            The Never-Blink Gate
          </div>
        </div>
      )}

      {/* Dynamic Playfair serif captions */}
      {(shot.caption_pre || shot.caption_gold) && (
        <div style={{
          position: "absolute",
          ...(capTop ? { top: 145 } : { bottom: 265 }),
          left: 56, right: 56, textAlign: "center",
          fontFamily: "'PlayfairDisplay', Georgia, serif",
          pointerEvents: "none",
          transform: `scale(${popScale.toFixed(3)})`,
        }}>
          {shot.caption_pre && (
            <div style={{
              fontSize: 54, fontWeight: 700, color: "#ffffff", lineHeight: 1.08,
              WebkitTextStroke: "4.5px #241726", paintOrder: "stroke fill",
              textShadow: "0 6px 20px rgba(0,0,0,0.9)",
            }}>
              {shot.caption_pre}
            </div>
          )}
          {shot.caption_gold && (
            <div style={{
              fontSize: 84, fontWeight: 900, color: isManga ? "#ff3344" : "#ffd14a", lineHeight: 1.04, marginTop: 4,
              WebkitTextStroke: "6.5px #241726", paintOrder: "stroke fill",
              textShadow: "0 8px 26px rgba(0,0,0,0.94)",
            }}>
              {shot.caption_gold}
            </div>
          )}
        </div>
      )}

      {whiteAlpha > 0 && <AbsoluteFill style={{ background: "#fffaf0", opacity: whiteAlpha, pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

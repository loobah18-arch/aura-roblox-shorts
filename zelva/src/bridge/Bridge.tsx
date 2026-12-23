// "The Lantern Bridge" rendered in the Zelva flat-2D-characters-in-painted-3D-world style:
//   InkPass -> Bloom -> ToneMapping(NEUTRAL) -> GradeEffect (day / golden / storm / sunrise).
//   Synced with word-level @SUNBLOXSHORT-style captions, rain overlay, lightning flicker & title card.
import React, { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { AbsoluteFill, continueRender, delayRender, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { World, loadKit } from "./world";
import { InkPass, noInkFallback } from "./ink";
import { GradeEffect, GRADES, GRADE_STRENGTH, gradeFor } from "./grade";
import { Kit } from "./build";
import { TOTAL, FPS, SHOTS, TIMINGS, SHATTER_T, HAS_SHATTER_FLASH, shotAt, layersAt } from "./story";

export const BRIDGE_FRAMES = TOTAL;
export const BRIDGE_FPS = FPS;

type PostToggles = { ink: boolean; bloom: boolean; grade: boolean };
const toggles = (): PostToggles => ({
  ink: true, bloom: true, grade: true,
  ...((getInputProps() as { post?: Partial<PostToggles> }).post ?? {}),
});

const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.56, luminanceThreshold: 1.0, luminanceSmoothing: 0.25, mipmapBlur: true, levels: 6, radius: 0.65 });
  const mip = b.mipmapBlurPass;
  const setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};

const useKit = () => {
  const [kit, setKit] = useState<Kit | null>(null);
  const [handle] = useState(() => delayRender("zelva kit"));
  useEffect(() => { loadKit().then((k) => { setKit(k); continueRender(handle); }); }, [handle]);
  return kit;
};

const RAIN_DROPS = Array.from({ length: 48 }, (_, i) => ({
  x: (i * 73.7) % 1120,
  y0: (i * 197.3) % 2000,
  len: 68 + (i % 4) * 28,
  spd: 1450 + (i % 3) * 420,
  op: i % 3 === 0 ? 0.36 : 0.22,
}));
const SNOW_FLAKES = Array.from({ length: 44 }, (_, i) => ({
  x: (i * 89.3) % 1100,
  y0: (i * 173.1) % 1960,
  r: 3 + (i % 4) * 1.9,
  spd: 150 + (i % 5) * 45,
  drift: 28 + (i % 3) * 16,
  op: 0.45 + (i % 3) * 0.18,
}));
const PETALS = Array.from({ length: 26 }, (_, i) => ({
  x: (i * 113.7) % 1100,
  y0: (i * 211.3) % 1960,
  r: 8 + (i % 3) * 3,
  spd: 190 + (i % 4) * 50,
  col: ["#ffd0d8", "#ffe2bd", "#ffc0cb", "#fff0c8"][i % 4],
}));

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
  const on = useMemo(toggles, []);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
  }), [camera, scene]);
  useEffect(() => () => fx.ink.dispose(), [fx]);
  const post = useMemo(() => (
    <EffectComposer multisampling={0}>
      {on.ink ? <primitive object={fx.ink} dispose={null} /> : null}
      {on.bloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {on.grade ? <primitive object={fx.grade} dispose={null} /> : null}
    </EffectComposer>
  ), [fx, on]);
  const cam = camera as THREE.PerspectiveCamera;
  world.update(id, f, cam, scene);
  noInkFallback(world.root);
  gradeFor(fx.grade, SHOTS[Math.max(0, Math.min(SHOTS.length - 1, id - 1))].light);
  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const ShotView: React.FC<{ id: number; kit: Kit; alpha: number }> = ({ id, kit, alpha }) => (
  <AbsoluteFill style={{ opacity: alpha }}>
    <ThreeCanvas width={1080} height={1920} shadows gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }}
      camera={{ fov: 44, near: 0.2, far: 1500 }}>
      <Inner id={id} kit={kit} />
    </ThreeCanvas>
  </AbsoluteFill>
);

// Clean 1-word (or short word) centered pop caption matching the attached emotional short
function activeWord(t: number): { w: string; age: number } | null {
  const words = TIMINGS.words || [];
  for (let i = 0; i < words.length; i++) {
    const wc = words[i];
    const nextT = i + 1 < words.length ? words[i + 1].t0 : wc.t1 + 0.35;
    if (t >= wc.t0 && t < Math.min(nextT, wc.t1 + 0.28)) {
      return { w: wc.w, age: Math.max(0, t - wc.t0) };
    }
  }
  return null;
}

export const BridgeShort: React.FC = () => {
  const f = useCurrentFrame();
  const kit = useKit();
  if (!kit) return null;

  const t = f / FPS;
  const shot = shotAt(f);
  const word = activeWord(t);
  const thunderFlash = shot.thunder && (t - shot.start > 0.18 && t - shot.start < 0.38)
    ? 0.42 * Math.max(0, 1 - (t - shot.start - 0.18) / 0.20)
    : 0;
  const shatterFlash = HAS_SHATTER_FLASH && Math.abs(t - SHATTER_T) < 0.25 && t >= SHATTER_T
    ? 0.85 * Math.max(0, 1 - (t - SHATTER_T) / 0.25)
    : 0;
  const storyboardMode = !!(getInputProps() as { storyboard?: boolean }).storyboard;
  const flash = Math.max(thunderFlash, shatterFlash);
  const popScale = word ? 1.0 + 0.10 * Math.max(0, 1 - word.age / 0.08) : 1.0;

  return (
    <AbsoluteFill style={{ background: "#23304f" }}>
      <style>{fontCss}</style>
      {layersAt(f).map((l, i) => <ShotView key={i ? "over" : "base"} id={l.id} kit={kit} alpha={l.alpha} />)}

      {/* Weather overlays locked directly to shot.weather */}
      {shot.weather === "fog" && (
        <AbsoluteFill style={{
          background: "linear-gradient(to top, rgba(218,229,240,0.52) 0%, rgba(212,226,238,0.22) 38%, rgba(212,226,238,0.06) 72%, rgba(212,226,238,0) 100%)",
          pointerEvents: "none",
        }} />
      )}
      {shot.rain && (
        <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {RAIN_DROPS.map((d, i) => {
            const y = ((d.y0 + t * d.spd) % 2100) - 120;
            const x = ((d.x - t * 220) % 1140 + 1140) % 1140 - 30;
            return (
              <line key={i} x1={x} y1={y} x2={x - 22} y2={y + d.len} stroke="#d7e6ff" strokeWidth={i % 4 === 0 ? 3.2 : 2.0} strokeOpacity={d.op} strokeLinecap="round" />
            );
          })}
        </svg>
      )}
      {shot.weather === "snow" && (
        <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {SNOW_FLAKES.map((d, i) => {
            const y = ((d.y0 + t * d.spd) % 2040) - 60;
            const x = ((d.x + Math.sin(t * 1.4 + i) * d.drift) % 1120 + 1120) % 1120 - 20;
            return <circle key={i} cx={x} cy={y} r={d.r} fill="#ffffff" fillOpacity={d.op} />;
          })}
        </svg>
      )}
      {shot.weather === "petals" && (
        <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
          {PETALS.map((d, i) => {
            const y = ((d.y0 + t * d.spd) % 2040) - 60;
            const x = ((d.x + Math.sin(t * 1.8 + i) * 44 - t * 40) % 1120 + 1120) % 1120 - 20;
            return <ellipse key={i} cx={x} cy={y} rx={d.r} ry={d.r * 0.56} fill={d.col} fillOpacity={0.82} transform={`rotate(${(t * 55 + i * 37) % 360} ${x} ${y})`} />;
          })}
        </svg>
      )}

      {/* Soft cinematic vignette for emotional depth */}
      <AbsoluteFill style={{
        background: shot.light === "storm"
          ? "radial-gradient(ellipse at center, rgba(0,0,0,0) 44%, rgba(8,12,28,0.62) 100%)"
          : "radial-gradient(ellipse at center, rgba(0,0,0,0) 58%, rgba(20,12,24,0.28) 100%)",
        pointerEvents: "none",
      }} />

      {/* Subtle caption readability scrim along the lower band */}
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 0, height: 420,
        background: "linear-gradient(to top, rgba(12,10,22,0.52) 0%, rgba(12,10,22,0.16) 55%, rgba(12,10,22,0) 100%)",
        pointerEvents: "none",
      }} />

      {/* Opening title card (top safe area, fades cleanly) */}
      {t < 2.8 && (
        <div style={{
          position: "absolute", top: 120, left: 0, right: 0, textAlign: "center",
          fontFamily: "'PlayfairDisplay', Georgia, serif", pointerEvents: "none",
          opacity: t < 2.2 ? 1 : Math.max(0, 1 - (t - 2.2) / 0.6),
        }}>
          <div style={{ fontSize: 32, letterSpacing: 7, color: "#ffd875", fontWeight: 700, WebkitTextStroke: "2px #241726", paintOrder: "stroke fill", textShadow: "0 4px 12px rgba(0,0,0,0.75)" }}>
            {TIMINGS.kicker || "IN THIS TOWN"}
          </div>
          <div style={{ fontSize: 64, color: "#ffffff", fontWeight: 900, marginTop: 4, WebkitTextStroke: "4px #241726", paintOrder: "stroke fill", textShadow: "0 6px 20px rgba(0,0,0,0.85)" }}>
            {TIMINGS.title || "The Lantern Bridge"}
          </div>
        </div>
      )}

      {/* Storyboard verification banner (ONLY during fast preview renders) or crisp single-word captions */}
      {storyboardMode ? (
        <div style={{
          position: "absolute", bottom: 36, left: 28, right: 28,
          background: "rgba(18,12,24,0.88)", border: "3px solid #ffd875", borderRadius: 16,
          padding: "16px 20px", fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif", color: "#fff",
        }}>
          <div style={{ fontSize: 22, color: "#ffd875", fontWeight: 700, marginBottom: 6 }}>
            {`${shot.slug} · ${shot.scene} · ${shot.light}/${shot.weather} · H:${shot.hero_prop || "-"} P:${shot.partner_prop || "-"} · ${shot.hero_expr || "-"}/${shot.partner_expr || "-"}`}
          </div>
          <div style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.25 }}>{shot.text}</div>
        </div>
      ) : word && word.w.trim() && (
        <div style={{
          position: "absolute",
          bottom: 245,
          left: 52, right: 52, textAlign: "center",
          fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif",
          pointerEvents: "none",
          transform: `scale(${popScale.toFixed(3)})`,
        }}>
          <span style={{
            fontSize: 80, fontWeight: 900, color: "#ffffff",
            WebkitTextStroke: "6.5px #1b1220", paintOrder: "stroke fill",
            textShadow: "0 8px 26px rgba(0,0,0,0.92)",
            letterSpacing: -1,
          }}>
            {word.w}
          </span>
        </div>
      )}

      {/* Gentle sunrise/storm fade */}
      {t > (TIMINGS.duration || 160) - 1.4 && (
        <AbsoluteFill style={{ background: "#fff0cf", opacity: Math.min(0.88, (t - ((TIMINGS.duration || 160) - 1.4)) / 1.4), pointerEvents: "none" }} />
      )}
      {flash > 0 && <AbsoluteFill style={{ background: shatterFlash > 0 ? "#fff3c8" : "#e8f2ff", opacity: flash, pointerEvents: "none" }} />}
    </AbsoluteFill>
  );
};

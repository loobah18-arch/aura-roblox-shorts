// Round 2 preview: 8 key stills verifying held lanterns, cottage window glow, tower balcony & bottom captions
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const outDir = path.resolve("../diag_lantern_out");
fs.mkdirSync(outDir, { recursive: true });
const timings = JSON.parse(fs.readFileSync(path.resolve("src/timings.json"), "utf8"));
const segs = timings.segments;
const midOf = (id) => {
  const s = segs.find((x) => x.id === id);
  return s ? Math.round((s.a + s.b) / 2) : 0;
};
const shat = segs.find((x) => x.id === "lb21_shatter");
const shatF = shat ? Math.round((shat.start + Math.min(1.1, (shat.end - shat.start) * 0.35) + 0.18) * (timings.fps || 24)) : 0;

const picks = [
  ["01_day_duo", midOf("lb04_share")],
  ["02_mom_window", midOf("lb08_mom")],
  ["03_nora_alone", midOf("lb13_embankment")],
  ["04_swing_joy", midOf("lb15_cocoa")],
  ["05_storm_run", midOf("lb19_run")],
  ["06_shatter", shatF],
  ["07_tower_balcony", midOf("lb22_balcony")],
  ["08_sunrise_wide", midOf("lb25_close")],
  ["09_nora_sunrise", midOf("lb23_sunrise")],
];

const chromiumOptions = { gl: "swangle" };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const composition = await selectComposition({ serveUrl, id: "ZelvaLanternBridge", chromiumOptions });

for (const [name, frame] of picks) {
  const logs = [];
  const onBrowserLog = (l) => {
    if (l.type === "error") logs.push(l.text.slice(0, 300));
  };
  const t0 = Date.now();
  await renderStill({
    composition, serveUrl, frame: Math.max(0, Math.min(timings.total_frames - 1, frame)),
    output: path.join(outDir, `${name}.jpg`),
    imageFormat: "jpeg", jpegQuality: 88, scale: 0.5,
    chromiumOptions, timeoutInMilliseconds: 180000, onBrowserLog,
  });
  const sz = fs.statSync(path.join(outDir, `${name}.jpg`)).size;
  console.log(`OK ${name}.jpg f=${frame} ${sz}B in ${((Date.now() - t0) / 1000).toFixed(1)}s errs=${logs.length}`);
  if (logs.length) console.log("  ERR:", logs.slice(0, 3));
}

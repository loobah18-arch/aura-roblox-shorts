// Storyboard visual-match preview: renders the mid-frame of EVERY spoken segment
// with the full line + scene/prop/weather tag printed cleanly underneath.
import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const outDir = path.resolve("../diag_lantern_out");
fs.mkdirSync(outDir, { recursive: true });
const timings = JSON.parse(fs.readFileSync(path.resolve("src/timings.json"), "utf8"));
const segs = timings.segments;
const inputProps = { storyboard: true };
const chromiumOptions = { gl: "swangle" };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });
const composition = await selectComposition({ serveUrl, id: "ZelvaLanternBridge", chromiumOptions, inputProps });

for (let i = 0; i < segs.length; i++) {
  const s = segs[i];
  const frame = Math.max(0, Math.min(timings.total_frames - 1, Math.round((s.a + s.b) / 2)));
  const fname = `${String(i + 1).padStart(2, "0")}_${s.scene}.jpg`;
  const logs = [];
  const onBrowserLog = (l) => { if (l.type === "error") logs.push(l.text.slice(0, 200)); };
  const t0 = Date.now();
  await renderStill({
    composition, serveUrl, frame, inputProps,
    output: path.join(outDir, fname),
    imageFormat: "jpeg", jpegQuality: 85, scale: 0.4,
    chromiumOptions, timeoutInMilliseconds: 180000, onBrowserLog,
  });
  const sz = fs.statSync(path.join(outDir, fname)).size;
  console.log(`OK ${fname} f=${frame} ${sz}B ${((Date.now() - t0) / 1000).toFixed(1)}s errs=${logs.length} | "${s.text.slice(0, 50)}"`);
  if (logs.length) console.log("  ERR:", logs.slice(0, 2));
}

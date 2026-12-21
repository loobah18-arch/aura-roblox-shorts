import fs from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { renderStill, selectComposition } from "@remotion/renderer";

const outDir = path.resolve("../diag_out");
fs.mkdirSync(outDir, { recursive: true });
const chromiumOptions = { gl: "swangle" };
const serveUrl = await bundle({ entryPoint: path.resolve("src/index.ts"), publicDir: path.resolve("public") });

const cases = [
  { name: "raw_f100", frame: 100, props: { post: { ink: false, lens: false, pre: false, bloom: false, grade: false } } },
  { name: "ink_f100", frame: 100, props: { post: { ink: true, lens: false, pre: false, bloom: false, grade: false } } },
  { name: "ink_bg_f100", frame: 100, props: { post: { ink: true, lens: false, pre: false, bloom: true, grade: true } } },
  { name: "full_f100", frame: 100, props: { post: { ink: true, lens: true, pre: true, bloom: true, grade: true } } },
  { name: "full_f860", frame: 860, props: { post: { ink: true, lens: true, pre: true, bloom: true, grade: true } } },
  { name: "full_f320", frame: 320, props: { post: { ink: true, lens: true, pre: true, bloom: true, grade: true } } },
  { name: "raw_f860", frame: 860, props: { post: { ink: false, lens: false, pre: false, bloom: false, grade: false } } },
];

for (const c of cases) {
  console.log(`\n=== CASE ${c.name} (frame ${c.frame}) ===`);
  const logs = [];
  const onBrowserLog = (l) => {
    const line = `[${l.type}] ${l.text.slice(0, 500)}`;
    if (l.type === "error" || l.type === "warning") {
      logs.push(line);
      if (logs.length <= 20) console.log(line);
    }
  };
  try {
    const composition = await selectComposition({ serveUrl, id: "ZelvaNeverBlink", inputProps: c.props, chromiumOptions });
    const t0 = Date.now();
    await renderStill({
      composition, serveUrl, frame: c.frame, inputProps: c.props,
      output: path.join(outDir, `${c.name}.jpg`),
      imageFormat: "jpeg", jpegQuality: 85, scale: 0.5,
      chromiumOptions, timeoutInMilliseconds: 180000, onBrowserLog,
    });
    const sz = fs.statSync(path.join(outDir, `${c.name}.jpg`)).size;
    console.log(`OK ${c.name}.jpg ${sz} bytes in ${((Date.now() - t0) / 1000).toFixed(1)}s (${logs.length} warn/err)`);
  } catch (e) {
    console.log(`FAIL ${c.name}:`, e.message || e);
  }
}

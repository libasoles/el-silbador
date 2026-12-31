// Turns the material filmed by record.mjs into the reel: titles, camera, cursor, opening and
// closing. Rerun it alone to change texts, colours or pace. See scripts/reel/README.md.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";
import sharp from "sharp";
import { VIEW } from "./view.mjs";

const MATERIAL = path.resolve(process.argv[2] ?? "dist/reel/material");
const OUT = path.dirname(MATERIAL);
const TITLES = path.join(MATERIAL, "rotulos");
const CLIPS = path.join(MATERIAL, "clips");
const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 30;
/** The title band. Its text stays below the 220px Instagram covers. */
const BAND = 400;
const PAPER = "#fbfaf7";
const TERRACOTTA = "#9c4a3c";

const CAPTIONS = {
  letra: ["1", "Escribí la letra"],
  acordes: ["2", "Poné cada acorde<br>sobre su sílaba"],
  diagrama: ["", "Mirá cómo se toca"],
  copiar: ["", "Copiá los acordes<br>a otra estrofa"],
  melodia: ["3", "Anotá la melodía,<br>nota por nota"],
  rimas: ["", "Rimas y métrica,<br>a la vista"],
  publicar: ["4", "Publicala"],
  tono: ["", "Y cada uno la canta<br>en su tono"],
};

// ── Titles, drawn by Chrome ────────────────────────────────────────────────────────────────────
for (const dir of [TITLES, CLIPS]) {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
}
const logo = (await readFile(new URL("../../public/favicon.svg", import.meta.url), "utf8"))
  .replace(/<rect[^>]*\/>/, "").replace("#000", PAPER).replace(/width="64" height="64" viewBox="0 0 64 64"/, 'viewBox="8 6 54 42"');
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const page = await browser.newPage();
await page.setViewport({ width: WIDTH, height: HEIGHT });
async function draw(name, html) {
  await page.setContent(`<style>
    * { box-sizing: border-box; margin: 0; }
    body { width: ${WIDTH}px; height: ${HEIGHT}px; color: ${PAPER}; font-family: "Iowan Old Style", Palatino, Georgia, serif; }
    .caption { position: absolute; top: 204px; left: 60px; right: 60px; height: 160px; display: flex; align-items: center; justify-content: center; gap: 32px; font-size: 64px; line-height: 1.1; }
    .caption b { flex: none; width: 96px; height: 96px; border: 4px solid; border-radius: 50%; display: grid; place-items: center; font: 600 52px/1 -apple-system, Helvetica, sans-serif; }
    .pill { position: absolute; top: ${BAND - 22}px; left: 50%; translate: -50%; padding: 14px 30px; border-radius: 99px; background: #2a2622; font: 600 32px/1.2 -apple-system, Helvetica, sans-serif; display: flex; gap: 16px; align-items: center; }
    .card { position: absolute; inset: 380px 80px 480px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 56px; text-align: center; }
    .card svg { width: 420px; }
    h1 { font-size: 104px; line-height: 1.08; font-weight: 500; }
    p { font-size: 50px; line-height: 1.3; opacity: .85; }
  </style>${html}`);
  const file = path.join(TITLES, `${name}.png`);
  await page.screenshot({ path: file, omitBackground: true });
  return sharp(file).ensureAlpha().raw().toBuffer();
}
const titles = {
  apertura: await draw("apertura", `<div class="card">${logo}<h1>Así se escribe<br>una canción</h1><p>en El Silbador</p></div>`),
  cierre: await draw("cierre", `<div class="card">${logo}<h1>El Silbador</h1><p>Letra, acordes y melodía<br>en un mismo lugar</p><h1 style="font-size:68px">elsilbador.com.ar</h1></div>`),
};
for (const [scene, [step, text]] of Object.entries(CAPTIONS)) {
  titles[scene] = await draw(scene, `<div class="caption">${step && `<b>${step}</b>`}<span style="text-align: ${step ? "left" : "center"}">${text}</span></div>`);
}
const pill = await draw("camara-rapida", `<div class="pill"><svg width="34" height="28" viewBox="0 0 34 28" fill="${PAPER}"><path d="M0 0l17 14L0 28zM17 0l17 14-17 14z"/></svg>Cámara rápida</div>`);
await browser.close();

const RAW = { raw: { width: WIDTH, height: HEIGHT, channels: 4 } };
const faded = new Map();
/** A title at some opacity, in steps of 1/8 so each is computed once. */
function withOpacity(name, buffer, opacity) {
  const step = Math.round(Math.max(0, Math.min(1, opacity)) * 8);
  const key = `${name}/${step}`;
  if (!faded.has(key)) {
    const copy = Buffer.from(buffer);
    for (let i = 3; i < copy.length; i += 4) copy[i] = (copy[i] * step) / 8;
    faded.set(key, copy);
  }
  return { input: faded.get(key), ...RAW, left: 0, top: 0 };
}

// ── Frames ─────────────────────────────────────────────────────────────────────────────────────
const ease = (t) => t * t * (3 - 2 * t);
const band = (height) => ({
  input: { create: { width: WIDTH, height: Math.round(height), channels: 4, background: TERRACOTTA } }, left: 0, top: 0,
});

function cursorLayer({ x, y, down }) {
  const size = 200;
  const left = Math.round(x) - 100;
  const top = Math.round(y) - 100;
  if (left < 0 || top < BAND - 100 || left + size > WIDTH || top + size > HEIGHT) return [];
  const ring = down ? `<circle cx="100" cy="100" r="46" fill="${TERRACOTTA}" fill-opacity=".25" stroke="${TERRACOTTA}" stroke-width="5"/>` : "";
  const scale = down ? 2.3 : 2.6;
  return [{
    input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">${ring}<path transform="translate(100 100) scale(${scale})" d="M0 0v23l5.6-5.2 3.7 8.6 4.2-1.8-3.6-8.4h7.6z" fill="#1c1917" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>`),
    left, top,
  }];
}

/** The app as the camera sees it. Past its edges there is more paper, so any framing is valid. */
async function appLayers({ image, camera, cursor }) {
  const viewHeight = HEIGHT - BAND;
  const scale = VIEW.deviceScaleFactor;
  const originX = camera.x - WIDTH / 2 / camera.z;
  const originY = camera.y - viewHeight / 2 / camera.z;
  const x0 = Math.max(0, originX), y0 = Math.max(0, originY);
  const x1 = Math.min(VIEW.width, originX + WIDTH / camera.z), y1 = Math.min(VIEW.height, originY + viewHeight / camera.z);
  const left = Math.round((x0 - originX) * camera.z), top = Math.round((y0 - originY) * camera.z);
  const crop = { left: Math.round(x0 * scale), top: Math.round(y0 * scale), width: Math.floor((x1 - x0) * scale), height: Math.floor((y1 - y0) * scale) };
  const input = await sharp(path.join(MATERIAL, "cuadros", image)).extract(crop)
    .resize(Math.min(WIDTH - left, Math.round((x1 - x0) * camera.z)), Math.min(viewHeight - top, Math.round((y1 - y0) * camera.z)), { fit: "fill" })
    .toBuffer();
  const layers = [{ input, left, top: BAND + top }];
  if (cursor.visible) layers.push(...cursorLayer({ ...cursor, x: (cursor.x - originX) * camera.z, y: BAND + (cursor.y - originY) * camera.z }));
  return layers;
}

const render = (layers) =>
  sharp({ create: { width: WIDTH, height: HEIGHT, channels: 3, background: PAPER } }).composite(layers).removeAlpha().raw().toBuffer();

const timeline = JSON.parse(await readFile(path.join(MATERIAL, "linea-de-tiempo.json"), "utf8"));
const scenes = [];
for (const frame of timeline) {
  if (scenes.at(-1)?.name !== frame.scene) scenes.push({ name: frame.scene, frames: [] });
  scenes.at(-1).frames.push(frame);
}

const jobs = [];
const first = timeline[0], last = timeline.at(-1);
jobs.push({ name: "apertura", frames: Array.from({ length: 62 }, (_, i) => async () => {
  const open = ease(Math.max(0, (i - 47) / 14));
  return render([...(open ? await appLayers(first) : []), band(HEIGHT - (HEIGHT - BAND) * open), withOpacity("apertura", titles.apertura, 1 - open * 2.5)]);
}) });
for (const { name, frames } of scenes) {
  jobs.push({ name, frames: frames.map((frame, i) => async () => {
    const opacity = Math.min(1, (i + 1) / 7, name === scenes.at(-1).name ? 1 : (frames.length - i) / 5);
    return render([
      ...(await appLayers(frame)), band(BAND), withOpacity(name, titles[name], opacity),
      ...(frame.fast ? [withOpacity("pill", pill, 1)] : []),
    ]);
  }) });
}
jobs.push({ name: "cierre", frames: Array.from({ length: 78 }, (_, i) => async () => {
  const close = ease(Math.min(1, i / 14));
  return render([
    ...(close < 1 ? await appLayers(last) : []), band(BAND + (HEIGHT - BAND) * close),
    withOpacity(last.scene, titles[last.scene], 1 - close * 3), withOpacity("cierre", titles.cierre, (i - 10) / 10),
  ]);
}) });

const run = (args) => {
  const process_ = spawn("ffmpeg", ["-v", "error", "-y", ...args], { stdio: ["pipe", "inherit", "inherit"] });
  return { stdin: process_.stdin, done: once(process_, "close").then(([code]) => { if (code) throw new Error(`ffmpeg terminó con ${code}`); }) };
};
const clips = [];
let start = 0;
for (const [index, { name, frames }] of jobs.entries()) {
  const file = path.join(CLIPS, `${String(index).padStart(2, "0")}-${name}.mp4`);
  const encoder = run(["-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${WIDTH}x${HEIGHT}`, "-r", String(FPS), "-i", "-",
    "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
    "-c:v", "libx264", "-crf", "10", "-preset", "fast", file]);
  const BATCH = 8;
  for (let i = 0; i < frames.length; i += BATCH) {
    for (const buffer of await Promise.all(frames.slice(i, i + BATCH).map((frame) => frame()))) {
      if (!encoder.stdin.write(buffer)) await once(encoder.stdin, "drain");
    }
  }
  encoder.stdin.end();
  await encoder.done;
  clips.push(file);
  console.log(`${(start / FPS).toFixed(1).padStart(5)} s  ${name} (${(frames.length / FPS).toFixed(1)} s)`);
  start += frames.length;
}

const list = path.join(CLIPS, "lista.txt");
await writeFile(list, clips.map((file) => `file '${path.basename(file)}'`).join("\n"));
const video = path.join(OUT, "el-silbador-reel.mp4");
await run(["-f", "concat", "-safe", "0", "-i", list, "-c:v", "libx264", "-profile:v", "high", "-crf", "17", "-preset", "slow", "-pix_fmt", "yuv420p", "-r", String(FPS), "-an", "-movflags", "+faststart", video]).done;
await sharp(await render([band(HEIGHT), withOpacity("apertura", titles.apertura, 1)]), { raw: { width: WIDTH, height: HEIGHT, channels: 3 } })
  .png().toFile(path.join(OUT, "portada.png"));
console.log(`${(start / FPS).toFixed(1)} s en ${video}`);

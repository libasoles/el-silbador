// Films the real editor, frame by frame, against an in-memory backend. Writes raw frames and a
// timeline (cursor, camera, scene) that scripts/reel/compose.mjs turns into the video.
// See scripts/reel/README.md.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import puppeteer from "puppeteer-core";
import { fakeSession, startFakeSupabase } from "./fake-supabase.mjs";
import { AUTHOR, CHORDS, MELODY, MERGES, SECOND_STANZA_CHORDS, TITLE, VERSES } from "./song.mjs";
import { VIEW } from "./view.mjs";

const BASE_URL = process.env.BASE_URL ?? "http://127.0.0.1:4377";
const OUT = path.resolve(process.argv[2] ?? "dist/reel/material");
const FRAMES = path.join(OUT, "cuadros");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

await rm(FRAMES, { recursive: true, force: true });
await mkdir(FRAMES, { recursive: true });
const api = await startFakeSupabase(54399);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
const page = await browser.newPage();
await page.setViewport(VIEW);

// Nothing may leave this machine: no analytics, error reports or videos.
const blocked = new Set();
await page.setRequestInterception(true);
page.on("request", (request) => {
  const url = new URL(request.url());
  if (["127.0.0.1", "localhost", ""].includes(url.hostname)) return void request.continue();
  blocked.add(url.hostname);
  void request.abort();
});
page.on("pageerror", (error) => console.error("Error en la página:", error.message));

await page.evaluateOnNewDocument((session) => {
  localStorage.setItem("sb-127-auth-token", session);
  for (const id of ["chord-drag", "chord-notes-shared", "melody-notes-join-syllables", "melody-notes-write"]) {
    localStorage.setItem(`el-silbador:tutorial-seen:${id}`, "true");
  }
  // Start with the melody row hidden, so turning it on is part of the story.
  if (!localStorage.getItem("el-silbador:melody-toggle-visible")) localStorage.setItem("el-silbador:melody-toggle-visible", "false");
  document.addEventListener("DOMContentLoaded", () => {
    const style = document.createElement("style");
    style.textContent = "nextjs-portal { display: none !important; }";
    document.head.append(style);
  });
}, JSON.stringify(fakeSession()));

// ── Filming ────────────────────────────────────────────────────────────────────────────────────
const FULL = { x: VIEW.width / 2, y: VIEW.height / 2, z: 1520 / VIEW.height };
const timeline = [];
let scene = "";
let fast = false;
let cursor = { x: 470, y: 600, down: false, visible: false };
const TYPING = { x: 283, y: 260, z: 2.5 };
let camera = { ...TYPING };
let target = { ...TYPING };

function startScene(name, { cam = target, quick = false } = {}) {
  scene = name;
  target = cam;
  fast = quick;
}

/** Films `count` frames. A still moment reuses one picture unless `live` asks for real motion. */
async function film(count = 1, { live = false } = {}) {
  let image;
  for (let i = 0; i < count; i++) {
    for (const key of ["x", "y", "z"]) camera[key] += (target[key] - camera[key]) * 0.16;
    if (!image || live) {
      image = `${String(timeline.length).padStart(5, "0")}.jpg`;
      await page.screenshot({ path: path.join(FRAMES, image), type: "jpeg", quality: 95 });
    }
    timeline.push({ image, scene, fast, cursor: { ...cursor }, camera: { ...camera } });
  }
}

async function moveTo(x, y, frames) {
  const from = { ...cursor };
  for (let i = 1; i <= frames; i++) {
    const t = i / frames;
    const eased = t * t * (3 - 2 * t);
    cursor = { x: from.x + (x - from.x) * eased, y: from.y + (y - from.y) * eased, down: false, visible: true };
    await page.mouse.move(cursor.x, cursor.y);
    await film();
  }
}

async function centerOf(handle) {
  const box = await handle.boundingBox();
  if (!box) throw new Error("El elemento no está a la vista");
  return [box.x + box.width / 2, box.y + box.height / 2];
}

async function click(handle, { frames = 10, hold = 3 } = {}) {
  const [x, y] = await centerOf(handle);
  await moveTo(x, y, frames);
  cursor.down = true;
  await page.mouse.click(x, y);
  await film(hold);
  cursor.down = false;
}

const byLabel = (label, scope = "") => page.waitForSelector(`${scope} [aria-label="${label}"]`, { visible: true });

/** The cell over (chords) or under (notes) a syllable, joined or not to the next one. */
async function cell(track, [verse, syllable, occurrence]) {
  const handle = await page.evaluateHandle((track, verse, syllable, occurrence) => {
    const rows = [...document.querySelectorAll(`[data-track="${track}"]`)].filter((row) =>
      row.querySelector('[data-slot-id^="before:"]'));
    return [...rows[verse].querySelectorAll('[data-slot-id^="before:"]')].filter((element) =>
      element.getAttribute("aria-label").split("«")[1]?.startsWith(syllable))[occurrence];
  }, track, verse > 4 ? verse - 1 : verse, syllable, occurrence);
  if (!handle.asElement()) throw new Error(`No encontré ${track} en ${verse}/${syllable}/${occurrence}`);
  return handle.asElement();
}

async function annotate(track, entry, { move, type, hold }) {
  await click(await cell(track, entry), { frames: move, hold: 1 });
  for (const letter of entry[3]) {
    await page.keyboard.type(letter);
    if (type) await film(type);
  }
  await page.keyboard.press("Enter");
  await film(hold);
}

/** What the song holds now: "verse/syllable=value" for each written cell of a track. */
const written = (track) => page.evaluate((track) =>
  [...document.querySelectorAll(`[data-track="${track}"]`)].filter((row) => row.querySelector("[data-slot-id]")).flatMap((row, index) =>
    [...row.querySelectorAll("[data-slot-id]")].filter((element) => element.textContent.trim())
      .map((element) => `${index}/${element.getAttribute("aria-label")}`)), track);

// Compile every route before filming, so no scene waits for the dev server.
for (const route of ["/", "/nueva", "/cancion/x", "/cancion/x/editar"]) {
  await page.goto(BASE_URL + route, { waitUntil: "networkidle2", timeout: 120_000 });
}
console.log("Canciones creadas solo por abrir /nueva:", api.songs.size);
api.songs.clear();

// Enter like an author does, from the library.
await page.goto(BASE_URL, { waitUntil: "networkidle2" });
await sleep(1500);
await (await byLabel("Nueva canción")).click();
await page.waitForSelector(".title-input");
await sleep(2500);

startScene("letra", { cam: TYPING, quick: true });
await film(8);
await page.click(".title-input");
const typeFast = async (text, perFrame) => {
  for (let i = 0; i < text.length; i += perFrame) {
    await page.keyboard.type(text.slice(i, i + perFrame));
    await film();
  }
};
await typeFast(TITLE, 1);
await page.click(".author-input");
await typeFast(AUTHOR, 2);
await page.click("[contenteditable=true]");
for (const [index, verse] of VERSES.entries()) {
  if (index) await page.keyboard.press("Enter");
  // The camera follows the verse being written.
  if (index > 2) target = { ...TYPING, y: 260 + (index - 2) * 62 };
  await typeFast(verse, 3);
}
await sleep(1800); // The editor re-syllabifies once typing stops.
target = FULL;
await film(20);

const firstStanza = { x: 272, y: 325, z: 2.9 };
startScene("acordes", { cam: firstStanza });
await film(8);
for (const [index, entry] of CHORDS.entries()) {
  await annotate("chords", entry, index < 3 ? { move: 9, type: 2, hold: 4 } : { move: 5, type: 1, hold: 1 });
}
await film(12);

startScene("diagrama");
await click(await cell("chords", CHORDS[1]), { frames: 12 });
await sleep(300);
await film(20);
for (let i = 0; i < 2; i++) {
  await click(await byLabel("Posición siguiente"), { frames: i ? 1 : 8 });
  await film(9);
}
await page.mouse.click(520, 700);
await sleep(200);

startScene("copiar", { cam: { x: 270, y: 380, z: 2 } });
// The toolbar copies from the stanza the caret is in.
const firstVerse = await page.$('[aria-label="Renglón 1 de la letra"] .syllable');
await click(firstVerse, { frames: 9 });
await click(await byLabel("Copiar acordes de la estrofa actual"), { frames: 10 });
await sleep(300);
await film(10);
const destinations = await page.$$(".stanza-toolbar__destinations button:not([disabled])");
await click(destinations[0], { frames: 9 });
target = { x: 270, y: 520, z: 1.9 };
await sleep(400);
await film(26);
console.log("Acordes tras copiar:", (await written("chords")).join(" | "));

if (process.env.STOP_AFTER_COPY) {
  await browser.close();
  api.close();
  process.exit();
}

// Off camera: leave the second stanza exactly as published.
const clearSecondStanza = await page.$$('[data-track="chords"] button[aria-label^="Acorde"]');
for (const handle of clearSecondStanza) {
  const verse = await handle.evaluate((element) => {
    const rows = [...document.querySelectorAll('[data-track="chords"]')];
    return rows.indexOf(element.closest('[data-track="chords"]'));
  });
  if (verse < 4) continue;
  await handle.click({ count: 2 });
  await page.evaluate(() => document.activeElement.select());
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
}
for (const entry of SECOND_STANZA_CHORDS) {
  await (await cell("chords", entry)).click();
  await page.keyboard.type(entry[3]);
  await page.keyboard.press("Enter");
}

startScene("melodia", { cam: { x: 285, y: 360, z: 2.7 } });
await click(await byLabel("Subrayado y notas de la melodía", ".track-toolbar"), { frames: 12 });
await sleep(500);
for (const [verse, from, to] of MERGES) {
  await page.evaluate((verse, from, to) => {
    const lines = document.querySelectorAll('[aria-label^="Renglón"]');
    lines[verse].querySelector(`[aria-label='Unir sílabas "${from}" y "${to}"']`).click();
  }, verse, from, to);
}
await sleep(500);
await film(8);
for (const entry of MELODY.filter(([verse]) => verse === 0)) {
  await annotate("vocalNotes", entry, { move: 6, type: 1, hold: 2 });
}
fast = true;
for (const entry of MELODY.filter(([verse]) => verse > 0)) {
  await annotate("vocalNotes", entry, { move: 1, type: 0, hold: 1 });
}
fast = false;
await film(12);

startScene("rimas", { cam: { x: 270, y: 320, z: 2 } });
await click(await byLabel("Detectar rimas"), { frames: 12 });
await sleep(700);
await film(16);
await click(await byLabel("Contar sílabas métricas"), { frames: 5 });
await sleep(400);
await film(24);

console.log("Acordes:", (await written("chords")).join(" | "));
console.log("Notas:", (await written("vocalNotes")).join(" | "));

// Off camera: put the analysis away, so the reading view is just the song.
await (await byLabel("Detectar rimas")).click();
await (await byLabel("Contar sílabas métricas")).click();
await sleep(500);

const save = await byLabel("Guardar canción");
const [saveX, saveY] = await centerOf(save);
startScene("publicar", { cam: { x: saveX - 90, y: saveY - 60, z: 2.8 } });
await click(save, { frames: 14 });
await page.waitForFunction(() => location.pathname.endsWith("/editar"));
await film(1);
const publish = await byLabel("Hacer pública");
await sleep(1200);
await film(8);
await click(publish, { frames: 9 });
await page.waitForSelector('[aria-label="Hacer privada"]');
await page.waitForFunction(() => document.body.innerText.includes("Canción publicada"));
target = { x: 320, y: 690, z: 2.3 };
await sleep(500);
await film(46);

const [{ slug, is_public: isPublic }] = [...api.songs.values()];
console.log("Guardada:", slug, "pública:", isPublic, "canciones:", api.songs.size);
await page.goto(`${BASE_URL}/cancion/${slug}`, { waitUntil: "networkidle2" });
await sleep(2500);
startScene("tono", { cam: { x: 280, y: 310, z: 2.7 } });
await film(8);
const raise = await byLabel("Subir medio tono");
await click(raise, { frames: 12 });
await film(14);
await click(raise, { frames: 1 });
await film(30);

await writeFile(path.join(OUT, "linea-de-tiempo.json"), JSON.stringify(timeline));
await writeFile(path.join(OUT, "cancion.json"), JSON.stringify([...api.songs.values()][0], null, 2));
console.log(`${timeline.length} cuadros (${(timeline.length / 30).toFixed(1)} s) en ${OUT}`);
console.log("Pedidos externos bloqueados:", [...blocked].join(", ") || "ninguno");
console.log("Pedidos sin simular:", api.unknown.join(", ") || "ninguno");
await browser.close();
api.close();

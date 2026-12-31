// Square logo on white for social network profile pictures.
// Run with: node scripts/generate-social-profile.mjs
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const SIZE = 1024;
const root = new URL("../", import.meta.url);

// Recentre the drawing (it sits high in the favicon's 64x64 box) and leave enough margin for
// networks that crop the picture to a circle.
const source = (await readFile(new URL("public/favicon.svg", root), "utf8"))
  .replace('width="64" height="64" viewBox="0 0 64 64"', `width="${SIZE}" height="${SIZE}" viewBox="0.5 -7.35 68 68"`)
  .replace('<rect width="64" height="64"', '<rect x="0.5" y="-7.35" width="68" height="68"')
  .replace('stroke-width="2.15"', 'stroke-width="1.83"')
  .replaceAll('stroke-width="1.75"', 'stroke-width="1.49"');

await sharp(Buffer.from(source))
  .flatten({ background: "#fff" })
  .png()
  .toFile(fileURLToPath(new URL("docs/brand/el-silbador-perfil.png", root)));

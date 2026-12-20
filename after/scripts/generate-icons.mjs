// Generates the PWA icon set from an SVG drawn here. Run: npm run icons
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const out = path.resolve(import.meta.dirname, "../public/icons");
await mkdir(out, { recursive: true });

// A plain bold "A" in white on black. Drawn as a path so no font is needed.
const glyph = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path fill="#ffffff" fill-rule="evenodd" d="M226 124 L286 124 L400 388 L338 388 L314 330 L198 330 L174 388 L112 388 Z M256 190 L219 280 L293 280 Z"/>
  </g>`;

const svg = (scale, radius) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" rx="${radius}" fill="#000000"/>
  ${glyph(scale)}
</svg>`;

const badge = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="96" height="96">
  <path fill="#ffffff" fill-rule="evenodd" d="M218 70 L294 70 L440 430 L362 430 L332 352 L180 352 L150 430 L72 430 Z M256 158 L207 284 L305 284 Z"/>
</svg>`;

const jobs = [
  ["icon-192.png", svg(1, 112), 192],
  ["icon-512.png", svg(1, 112), 512],
  // Maskable icons keep the glyph inside the central safe zone and fill the full square.
  ["icon-maskable-192.png", svg(0.72, 0), 192],
  ["icon-maskable-512.png", svg(0.72, 0), 512],
  ["apple-touch-icon.png", svg(0.86, 0), 180],
  ["badge-96.png", badge, 96],
];

for (const [name, source, size] of jobs) {
  await sharp(Buffer.from(source)).resize(size, size).png().toFile(path.join(out, name));
  console.log("wrote", name);
}
await sharp(Buffer.from(svg(1, 112))).resize(48, 48).png().toFile(path.resolve(out, "../favicon.png"));

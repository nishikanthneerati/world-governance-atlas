// Generates the PWA icon set from an SVG drawn here. Run: npm run icons
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const out = path.resolve(import.meta.dirname, "../public/icons");
await mkdir(out, { recursive: true });

// A Bodoni-style "A" with a full stop, in ivory on wine. Drawn as paths so no font is needed.
const glyph = (scale) => `
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <path fill="#f5efe6" d="M250 118 L372 372 L396 372 L396 384 L288 384 L288 372 L320 372 L292 312 L186 312 L160 372 L196 372 L196 384 L112 384 L112 372 L140 372 Z M239 190 L193 296 L285 296 Z"/>
    <circle cx="404" cy="368" r="17" fill="#ecdad4"/>
  </g>`;

const svg = (scale, radius) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="g" cx="78%" cy="12%" r="95%">
      <stop offset="0" stop-color="#8c3a4e"/>
      <stop offset="0.55" stop-color="#6b1d31"/>
      <stop offset="1" stop-color="#3a0f1b"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" rx="${radius}" fill="url(#g)"/>
  ${glyph(scale)}
</svg>`;

const badge = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="96" height="96">
  <path fill="#ffffff" d="M250 70 L400 400 L430 400 L430 420 L300 420 L300 400 L338 400 L304 326 L176 326 L144 400 L188 400 L188 420 L82 420 L82 400 L116 400 Z M238 160 L184 304 L294 304 Z"/>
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

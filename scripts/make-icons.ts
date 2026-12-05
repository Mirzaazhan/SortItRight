/**
 * Generates placeholder PWA icons (five-bin motif) as PNGs with no image dependencies.
 * Run once: npm run icons. Replace public/icons/*.png with final art later if wanted.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'public/icons');
mkdirSync(out, { recursive: true });

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

type RGBA = [number, number, number, number];
function png(size: number, pixel: (x: number, y: number) => RGBA): Buffer {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  const SS = 3; // supersampling for smooth edges
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++) {
          const p = pixel((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size);
          for (let i = 0; i < 4; i++) acc[i] += p[i];
        }
      const o = y * (size * 4 + 1) + 1 + x * 4;
      for (let i = 0; i < 4; i++) raw[o + i] = Math.round(acc[i] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const hex = (h: string): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const BG = hex('#1f3b2a');
const CREAM = hex('#fffaf0');
const INK = hex('#1d2b22');
const BINS = ['#3FA34D', '#1F6FD1', '#F08A1C', '#8B5A2B', '#262626'].map(hex);

function rrect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  return x >= x0 && x <= x1 && y >= y0 && y <= y1 && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

/** inset: 0 for normal icons, ~0.1 for maskable safe zone. */
function icon(inset: number) {
  const s = 1 - inset * 2;
  return (u: number, v: number): RGBA => {
    const x = (u - inset) / s;
    const y = (v - inset) / s;
    if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
      if (rrect(x, y, 0.1, 0.1, 0.9, 0.9, 0.16) && !rrect(x, y, 0.13, 0.13, 0.87, 0.87, 0.13)) return INK;
      if (rrect(x, y, 0.13, 0.13, 0.87, 0.87, 0.13)) {
        const bw = 0.12;
        for (let i = 0; i < 5; i++) {
          const x0 = 0.19 + i * 0.128;
          if (rrect(x, y, x0 - 0.012, 0.33, x0 + bw, 0.37, 0.015)) return INK; // lid
          if (rrect(x, y, x0, 0.37, x0 + bw - 0.012, 0.72, 0.02)) {
            if (rrect(x, y, x0 + 0.02, 0.6, x0 + bw - 0.032, 0.66, 0.01)) return CREAM;
            return BINS[i];
          }
        }
        if (rrect(x, y, 0.17, 0.74, 0.83, 0.77, 0.01)) return INK;
        return CREAM;
      }
    }
    return BG;
  };
}

const files: Array<[string, number, number]> = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['maskable-512.png', 512, 0.1],
  ['apple-touch-icon.png', 180, 0.04],
];
for (const [name, size, inset] of files) {
  writeFileSync(resolve(out, name), png(size, icon(inset)));
  console.log(`✓ public/icons/${name}`);
}

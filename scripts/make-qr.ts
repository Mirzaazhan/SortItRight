/**
 * Writes the QR code for the final game URL (spec section 2).
 *   npm run qr -- https://sort-it-right.pages.dev            -> qr/qr.svg, qr/qr.png, qr/qr-poster.svg
 *   npm run qr -- https://sort-it-right.pages.dev pantry     -> qr/qr-pantry.* with ?src=pantry
 * Error correction level H, dark on white, 1200 px PNG, poster SVG with the bilingual caption.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [base, tag] = process.argv.slice(2);

if (!base || !/^https:\/\//.test(base)) {
  console.error('Usage: npm run qr -- <https://final-url> [location-tag]');
  console.error('The URL must be the final, permanent HTTPS address: it must never change once posters are printed.');
  process.exit(1);
}
if (tag && !/^[a-z0-9_-]{1,32}$/i.test(tag)) {
  console.error('Location tag may only use letters, digits, - and _ (e.g. pantry, lab).');
  process.exit(1);
}

const url = new URL(base);
if (tag) url.searchParams.set('src', tag.toLowerCase());
const target = url.toString();
const name = tag ? `qr-${tag.toLowerCase()}` : 'qr';

const en = JSON.parse(readFileSync(resolve(root, 'src/i18n/en.json'), 'utf8'))['qr.caption'] as string;
const ms = JSON.parse(readFileSync(resolve(root, 'src/i18n/ms.json'), 'utf8'))['qr.caption'] as string;
const caption = `${en} / ${ms}`.replace(/&/g, '&amp;');

const outDir = resolve(root, 'qr');
mkdirSync(outDir, { recursive: true });

const opts = { errorCorrectionLevel: 'H' as const, margin: 2, color: { dark: '#000000', light: '#ffffff' } };
const svg = await QRCode.toString(target, { ...opts, type: 'svg' });
writeFileSync(resolve(outDir, `${name}.svg`), svg);
await QRCode.toFile(resolve(outDir, `${name}.png`), target, { ...opts, type: 'png', width: 1200 });

const inner = svg.replace(/<\?xml[^>]*>/, '').replace('<svg ', '<svg x="0" y="0" width="1200" height="1200" ');
const poster = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1420" viewBox="0 0 1200 1420">
  <rect width="1200" height="1420" fill="#ffffff"/>
  ${inner}
  <text x="600" y="1330" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-size="88" font-weight="700" fill="#000000">${caption}</text>
</svg>
`;
writeFileSync(resolve(outDir, `${name}-poster.svg`), poster);

console.log(`✓ QR for ${target}`);
console.log(`  qr/${name}.svg, qr/${name}.png (1200 px), qr/${name}-poster.svg (with caption)`);

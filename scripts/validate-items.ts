/**
 * Fails the build if src/data/items.json or the i18n files break the rules in spec section 4:
 * every item has en + ms text, bin matches a bin id, swCode is required for Black bin items, etc.
 * Run: npm run validate (also runs automatically in npm run build).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateItems, validateStringTables, type ItemData } from '../src/data/items.schema';
import { buildSchemaSql, SCHEMA_PATH } from './schema-sql';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel: string): unknown => JSON.parse(readFileSync(resolve(root, rel), 'utf8'));

const file = process.argv[2] ?? 'src/data/items.json';
const errors: string[] = [];

let data: unknown;
try {
  data = readJson(file);
} catch (e) {
  errors.push(`${file}: cannot read or parse JSON (${(e as Error).message})`);
}

if (data !== undefined) {
  errors.push(...validateItems(data));
  // Any final art named in the data must exist.
  if (errors.length === 0) {
    const d = data as ItemData;
    const files = [...d.items.map((i) => i.sprite), ...d.bins.map((b) => b.icon)].filter((f): f is string => !!f);
    for (const f of files) {
      if (!existsSync(resolve(root, 'public/assets/sprites', f))) errors.push(`sprite file not found: public/assets/sprites/${f}`);
    }
  }
}

// The leaderboard's maximum-score check must match the current levels.
if (errors.length === 0 && file === 'src/data/items.json') {
  const schemaFile = resolve(root, SCHEMA_PATH);
  const current = existsSync(schemaFile) ? readFileSync(schemaFile, 'utf8').replace(/\r\n/g, '\n') : '';
  if (current !== buildSchemaSql(data as ItemData)) {
    errors.push(`${SCHEMA_PATH} is out of date with items.json: run "npm run sql", then re-run it in Supabase`);
  }
}

errors.push(
  ...validateStringTables({
    en: readJson('src/i18n/en.json') as Record<string, string>,
    ms: readJson('src/i18n/ms.json') as Record<string, string>,
  }),
);

if (errors.length > 0) {
  console.error(`✗ Item / text validation failed (${errors.length} problem${errors.length > 1 ? 's' : ''}):`);
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}

const d = data as ItemData;
const perLevel = [1, 2, 3].map((lv) => `L${lv}: ${d.items.filter((i) => i.levels.includes(lv)).length}`).join(', ');
console.log(`✓ ${file}: ${d.items.length} items, ${d.bins.length} bins (${perLevel}); en/ms strings match.`);

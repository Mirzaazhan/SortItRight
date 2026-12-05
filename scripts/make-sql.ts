/**
 * Writes supabase/schema.sql from src/data/items.json.
 * Run after changing which items are in a level: npm run sql
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ItemData } from '../src/data/items.schema';
import { buildSchemaSql, levelLimits, SCHEMA_PATH } from './schema-sql';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = JSON.parse(readFileSync(resolve(root, 'src/data/items.json'), 'utf8')) as ItemData;
const out = resolve(root, SCHEMA_PATH);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, buildSchemaSql(data));
const limits = levelLimits(data).map((l) => `L${l.level} max ${l.maxScore}`).join(', ');
console.log(`✓ wrote ${SCHEMA_PATH} (${limits})`);

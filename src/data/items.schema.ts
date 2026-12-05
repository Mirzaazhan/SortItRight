/**
 * Types and validation for src/data/items.json (spec section 4).
 * Pure TypeScript with no browser or Phaser imports, so the build script and tests can use it.
 */
export type Lang = 'en' | 'ms';
export type LocalText = Record<Lang, string>;

export const BIN_ORDER = ['green', 'blue', 'orange', 'brown', 'black'] as const;
export type BinId = (typeof BIN_ORDER)[number];

export const LEVELS = [1, 2, 3] as const;

/** Items held back until SHE answers open question 1 (spec section 8). */
export const HELD_BACK_IDS = ['broken_glass', 'windshield_glass'];

export interface Bin {
  id: BinId;
  color: string;
  label: LocalText;
  /** Final art file in public/assets/sprites/, or null to use the placeholder. */
  icon: string | null;
  placeholderIcon: string;
}

export interface Item {
  id: string;
  name: LocalText;
  bin: BinId;
  swCode: string | null;
  isTrick: boolean;
  levels: number[];
  /** Final art file in public/assets/sprites/, or null to use the placeholder. */
  sprite: string | null;
  placeholder: string;
  why: LocalText;
  hint: LocalText;
}

export interface ItemData {
  version: number;
  contentStatus: string;
  bins: Bin[];
  items: Item[];
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkLocal(v: unknown, where: string, errors: string[]): void {
  if (!isObject(v)) {
    errors.push(`${where}: must be an object with "en" and "ms"`);
    return;
  }
  for (const lang of ['en', 'ms'] as const) {
    if (typeof v[lang] !== 'string' || (v[lang] as string).trim() === '') {
      errors.push(`${where}.${lang}: missing or empty`);
    }
  }
}

function checkFile(v: unknown, where: string, errors: string[]): void {
  if (v === null) return;
  if (typeof v !== 'string' || !/^[\w.-]+\.(png|svg|webp)$/.test(v)) {
    errors.push(`${where}: must be null or a file name like "paper_cup.png"`);
  }
}

/** Returns a list of human-readable problems. An empty list means the data is valid. */
export function validateItems(data: unknown): string[] {
  const errors: string[] = [];
  if (!isObject(data)) return ['items.json: root must be an object'];

  if (typeof data.version !== 'number') errors.push('version: must be a number');

  // Bins: exactly the five-bin system, in the fixed on-screen order.
  const bins = data.bins;
  if (!Array.isArray(bins)) {
    errors.push('bins: must be an array');
  } else {
    const ids = bins.map((b) => (isObject(b) ? b.id : undefined));
    if (ids.join(',') !== BIN_ORDER.join(',')) {
      errors.push(`bins: must be exactly ${BIN_ORDER.join(', ')} in that order (found ${ids.join(', ')})`);
    }
    bins.forEach((b, i) => {
      const where = `bins[${i}]`;
      if (!isObject(b)) {
        errors.push(`${where}: must be an object`);
        return;
      }
      if (typeof b.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(b.color)) {
        errors.push(`${where}.color: must be a hex colour like #3FA34D`);
      }
      checkLocal(b.label, `${where}.label`, errors);
      checkFile(b.icon, `${where}.icon`, errors);
      if (typeof b.placeholderIcon !== 'string' || b.placeholderIcon === '') {
        errors.push(`${where}.placeholderIcon: missing`);
      }
    });
  }

  const items = data.items;
  if (!Array.isArray(items) || items.length === 0) {
    errors.push('items: must be a non-empty array');
    return errors;
  }

  const seen = new Set<string>();
  const levelCounts = new Map<number, number>();
  items.forEach((item, i) => {
    if (!isObject(item)) {
      errors.push(`items[${i}]: must be an object`);
      return;
    }
    const id = typeof item.id === 'string' ? item.id : '';
    const where = `items[${i}]${id ? ` (${id})` : ''}`;

    if (!/^[a-z0-9_]+$/.test(id)) errors.push(`${where}.id: must be lowercase letters, digits and _`);
    if (seen.has(id)) errors.push(`${where}.id: duplicate id`);
    seen.add(id);
    if (HELD_BACK_IDS.includes(id)) {
      errors.push(`${where}: held back until SHE answers open question 1 (spec section 8)`);
    }

    checkLocal(item.name, `${where}.name`, errors);
    checkLocal(item.why, `${where}.why`, errors);
    checkLocal(item.hint, `${where}.hint`, errors);

    const bin = item.bin;
    if (typeof bin !== 'string' || !(BIN_ORDER as readonly string[]).includes(bin)) {
      errors.push(`${where}.bin: "${String(bin)}" does not match a bin id (${BIN_ORDER.join(', ')})`);
    }

    if (bin === 'black') {
      if (typeof item.swCode !== 'string' || !/^SW \d{3}$/.test(item.swCode)) {
        errors.push(`${where}.swCode: required for Black bin items, format "SW 410"`);
      }
    } else if (item.swCode !== null) {
      errors.push(`${where}.swCode: must be null unless the bin is black`);
    }

    if (typeof item.isTrick !== 'boolean') errors.push(`${where}.isTrick: must be true or false`);

    const levels = item.levels;
    if (!Array.isArray(levels) || levels.length === 0) {
      errors.push(`${where}.levels: must list at least one level`);
    } else {
      levels.forEach((lv) => {
        if (!(LEVELS as readonly unknown[]).includes(lv)) {
          errors.push(`${where}.levels: ${String(lv)} is not a level (${LEVELS.join(', ')})`);
        } else {
          levelCounts.set(lv as number, (levelCounts.get(lv as number) ?? 0) + 1);
        }
      });
      if (new Set(levels).size !== levels.length) errors.push(`${where}.levels: duplicate level`);
    }

    checkFile(item.sprite, `${where}.sprite`, errors);
    if (typeof item.placeholder !== 'string' || item.placeholder === '') {
      errors.push(`${where}.placeholder: missing`);
    }
  });

  for (const lv of LEVELS) {
    if (!levelCounts.get(lv)) errors.push(`level ${lv}: has no items`);
  }

  return errors;
}

/** Checks that two UI string tables have the same keys and {placeholders}. */
export function validateStringTables(tables: Record<string, Record<string, string>>): string[] {
  const errors: string[] = [];
  const names = Object.keys(tables);
  const allKeys = new Set(names.flatMap((n) => Object.keys(tables[n])));
  const params = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(',');
  for (const key of allKeys) {
    for (const n of names) {
      const v = tables[n][key];
      if (typeof v !== 'string' || v.trim() === '') errors.push(`i18n ${n}.json: "${key}" missing or empty`);
    }
    const sets = new Set(names.map((n) => params(tables[n][key] ?? '')));
    if (sets.size > 1) errors.push(`i18n: "${key}" has different {placeholders} between languages`);
  }
  return errors;
}

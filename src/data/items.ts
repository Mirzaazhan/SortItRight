import raw from './items.json';
import type { Bin, BinId, Item, ItemData } from './items.schema';

export type { Bin, BinId, Item } from './items.schema';

/** Validated at build time by scripts/validate-items.ts. */
const DATA = raw as unknown as ItemData;

export const BINS: Bin[] = DATA.bins;
export const ITEMS: Item[] = DATA.items;

export function binById(id: BinId): Bin {
  const bin = BINS.find((b) => b.id === id);
  if (!bin) throw new Error(`Unknown bin ${id}`);
  return bin;
}

export function binIndex(id: BinId): number {
  return BINS.findIndex((b) => b.id === id);
}

export function itemById(id: string): Item | undefined {
  return ITEMS.find((i) => i.id === id);
}

export function itemsForLevel(level: number): Item[] {
  return ITEMS.filter((i) => i.levels.includes(level));
}

export function colorNumber(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

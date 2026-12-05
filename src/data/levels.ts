import type { StringKey } from '../i18n/i18n';
import type { SceneryTheme } from '../view/GardenView';
import { itemsForLevel } from './items';
import { load, save } from '../storage';

/** Normal: only scheduled-waste mistakes cost a life. Hardcore: any wrong answer does (spec section 3). */
export type Mode = 'normal' | 'hardcore';

export interface LevelInfo {
  level: number;
  theme: SceneryTheme;
  /** Placeholder picture on the level select card. */
  emoji: string;
  name: StringKey;
  about: StringKey;
  complete: StringKey;
}

/** The three levels from spec section 3. Which items appear in each comes from items.json. */
export const LEVELS: readonly LevelInfo[] = [
  { level: 1, theme: 'garden', emoji: '🌳', name: 'level.name.1', about: 'level.about.1', complete: 'results.complete.1' },
  { level: 2, theme: 'office', emoji: '🏢', name: 'level.name.2', about: 'level.about.2', complete: 'results.complete.2' },
  { level: 3, theme: 'lab', emoji: '🧪', name: 'level.name.3', about: 'level.about.3', complete: 'results.complete.3' },
];

export function levelInfo(level: number): LevelInfo {
  return LEVELS.find((l) => l.level === level) ?? LEVELS[0];
}

export function itemCount(level: number): number {
  return itemsForLevel(level).length;
}

/** Best score on this phone, per level and mode. (Phase 1 saved normal scores as best.L1.) */
function bestKey(level: number, mode: Mode): string {
  return mode === 'hardcore' ? `best.L${level}.hardcore` : `best.L${level}`;
}

export function loadBest(level: number, mode: Mode): number {
  const v = load<number>(bestKey(level, mode), 0);
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function saveBest(level: number, mode: Mode, score: number): void {
  save(bestKey(level, mode), score);
}

/** Hardcore unlocks after the first finished run (any level). */
export function hardcoreUnlocked(): boolean {
  return load<boolean>('hardcoreUnlocked', false) === true;
}

export function unlockHardcore(): void {
  save('hardcoreUnlocked', true);
}

/**
 * localStorage wrapper. Every read and write is wrapped in try/catch (spec section 6):
 * private mode, blocked storage or quota errors must never break the game.
 */
const PREFIX = 'sir.';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable: keep playing without persistence */
  }
}

/**
 * QR location tag (?src=pantry). Kept for Phase 2, where it is stored with leaderboard scores.
 * Unknown or malformed values are ignored.
 */
let srcTag: string | null = null;

export function readSrcTag(search: string): string | null {
  try {
    const value = new URLSearchParams(search).get('src');
    if (value && /^[a-z0-9_-]{1,32}$/i.test(value)) return value.toLowerCase();
  } catch {
    /* ignore */
  }
  return null;
}

export function initSrcTag(): void {
  srcTag = readSrcTag(window.location.search);
}

export function getSrcTag(): string | null {
  return srcTag;
}

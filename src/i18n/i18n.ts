import en from './en.json';
import ms from './ms.json';
import { load, save } from '../storage';

export type Lang = 'en' | 'ms';
export type LocalText = Record<Lang, string>;
export type StringKey = keyof typeof en;

const TABLES: Record<Lang, Record<string, string>> = { en, ms };

let current: Lang = 'en';
const listeners = new Set<() => void>();

function format(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** Translate a UI string in the current language. */
export function t(key: StringKey, params?: Record<string, string | number>): string {
  return tIn(current, key, params);
}

/** Translate a UI string in a specific language (used by the language picker). */
export function tIn(lang: Lang, key: StringKey, params?: Record<string, string | number>): string {
  return format(TABLES[lang][key] ?? TABLES.en[key] ?? key, params);
}

/** Pick the current language from bilingual item data ({ en, ms }). */
export function loc(text: LocalText): string {
  return text[current] || text.en;
}

export function getLanguage(): Lang {
  return current;
}

export function setLanguage(lang: Lang, persist = true): void {
  const changed = lang !== current;
  current = lang;
  if (persist) save('lang', lang);
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  if (changed) listeners.forEach((fn) => fn());
}

export function savedLanguage(): Lang | null {
  const saved = load<string | null>('lang', null);
  return saved === 'en' || saved === 'ms' ? saved : null;
}

/** Spec section 2: phone language starting with "ms" gives BM, otherwise English. */
export function defaultLanguage(): Lang {
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return nav.toLowerCase().startsWith('ms') ? 'ms' : 'en';
}

/** Subscribe to language changes. Returns an unsubscribe function. */
export function onLanguageChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

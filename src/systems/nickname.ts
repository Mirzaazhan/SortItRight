/**
 * Leaderboard nickname rules (spec section 6): 3 to 16 characters, nickname only,
 * simple rude-word filter in English and Bahasa Melayu. Plain TypeScript, unit tested.
 *
 * The filter is deliberately simple. It is not a moderation system: it catches the common
 * words and obvious spellings (f*ck, sh1t, b4bi...) without blocking ordinary names.
 */

export type NicknameError = 'length' | 'chars' | 'rude';

export const NICKNAME_MIN = 3;
export const NICKNAME_MAX = 16;

/** Letters, digits, spaces, dot, underscore and hyphen. Must also match the database check. */
const ALLOWED = /^[A-Za-z0-9 ._-]+$/;

/**
 * Blocked anywhere inside the nickname (long enough that they don't appear inside normal names).
 * EN and BM. Kept lowercase, letters only.
 */
const BLOCKED_ANYWHERE = [
  // English
  'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'arsehole', 'bastard', 'slut', 'whore',
  'nigger', 'nigga', 'faggot', 'retard', 'penis', 'vagina', 'porn', 'dildo', 'wanker', 'bollock',
  'motherf', 'pussy', 'boobs', 'horny', 'rapist',
  // Bahasa Melayu
  'pukimak', 'puki', 'kimak', 'lancau', 'pantat', 'butoh', 'jubur', 'bangsat', 'keparat',
  'sundal', 'pelacur', 'lahanat', 'cibai', 'pundek', 'burit', 'haramjadah', 'bodoh', 'bangang',
  'celaka', 'anjing', 'bengap', 'kepalabapak', 'mampus',
];

/** Blocked only as a whole word, because they are short enough to sit inside harmless names. */
const BLOCKED_WORDS = ['ass', 'arse', 'dick', 'cock', 'cum', 'sex', 'tit', 'tits', 'fag', 'kote', 'konek', 'sial', 'sialan', 'babi', 'jalang', 'pkm', 'wtf', 'stfu'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i' };

function deLeet(s: string): string {
  return s
    .toLowerCase()
    .split('')
    .map((ch) => LEET[ch] ?? ch)
    .join('');
}

/** Collapse repeated letters ("fuuuck" -> "fuck"). */
function squeeze(s: string): string {
  return s.replace(/(.)\1+/g, '$1');
}

/** Tidy what the player typed: trim, single spaces. */
export function cleanNickname(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

export function isRude(nickname: string): boolean {
  const plain = deLeet(nickname);
  const joined = plain.replace(/[^a-z]/g, '');
  const squeezed = squeeze(joined);
  const hit = BLOCKED_ANYWHERE.some((w) => {
    if (joined.includes(w)) return true;
    // Stretched spellings ("fuuuck"), but only for longer words: "boobs" squeezed is "bobs".
    const sw = squeeze(w);
    return (sw === w || sw.length >= 5) && squeezed.includes(sw);
  });
  if (hit) return true;
  const words = plain.split(/[^a-z]+/).filter(Boolean);
  return words.some((w) => BLOCKED_WORDS.includes(w) || BLOCKED_WORDS.includes(squeeze(w)));
}

/** Returns null when the (already cleaned) nickname is acceptable. */
export function checkNickname(nickname: string): NicknameError | null {
  if (nickname.length < NICKNAME_MIN || nickname.length > NICKNAME_MAX) return 'length';
  if (!ALLOWED.test(nickname)) return 'chars';
  if (isRude(nickname)) return 'rude';
  return null;
}

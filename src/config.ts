/** Design size from the spec (section 5): portrait 360 x 740, scaled to fit. */
export const W = 360;
export const H = 740;

/**
 * Internal render zoom. The canvas is rendered at W*Z x H*Z and the camera is zoomed by Z,
 * so text and shapes stay crisp on high-density phone screens while game code uses 360 x 740 units.
 */
const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
export const Z = dpr >= 2.5 ? 3 : 2;

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", Arial, sans-serif';
export const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';

export const INK = 0x1d2b22;
export const INK_HEX = '#1d2b22';
export const CREAM = 0xfffaf0;
export const ACCENT = 0x2e8b57;
export const ACCENT_HEX = '#2e8b57';
export const DANGER = 0xd64545;
export const DANGER_HEX = '#c0392b';
export const WARN = 0xf2c230;

/** Gameplay rules from spec section 3. Pure numbers; logic lives in src/systems. */
export const RULES = {
  lives: 3,
  lifelines: 3,
  speedBonusMs: 3000,
} as const;

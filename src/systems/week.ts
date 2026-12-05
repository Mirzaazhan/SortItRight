/**
 * "This week" for the leaderboard: since Monday 00:00 Malaysia time (UTC+8, no daylight saving).
 * Plain TypeScript so it can be unit tested.
 */
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function weekStart(now: Date = new Date()): Date {
  const local = new Date(now.getTime() + MYT_OFFSET_MS); // read its UTC fields as Malaysia time
  const daysSinceMonday = (local.getUTCDay() + 6) % 7;
  const midnightLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnightLocal - daysSinceMonday * DAY_MS - MYT_OFFSET_MS);
}

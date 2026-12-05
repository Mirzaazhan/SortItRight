/**
 * Leaderboard (spec section 6, Phase 2): Supabase table `scores`, read and written through
 * Supabase's REST API with the public anon key. Row-level security and database checks in
 * supabase/schema.sql decide what is allowed; this client only adds friendly checks first.
 *
 * The game must stay fully playable when the leaderboard is offline: every call here
 * resolves to a result object and never throws.
 */
import type { Mode } from '../data/levels';
import { load, save } from '../storage';
import { weekStart } from '../systems/week';

export interface ScoreRow {
  nickname: string;
  level: number;
  mode: Mode;
  score: number;
  accuracy: number;
  created_at: string;
}

export interface NewScore {
  nickname: string;
  level: number;
  mode: Mode;
  score: number;
  accuracy: number;
  src: string | null;
}

export type Period = 'week' | 'all';

export type SubmitResult =
  | { ok: true }
  | { ok: false; reason: 'cooldown'; waitSeconds: number }
  | { ok: false; reason: 'rejected' | 'offline' };

export type TopResult = { ok: true; rows: ScoreRow[] } | { ok: false };

/** Spec: at most 1 submission per 30 seconds per device. Also enforced by the database. */
export const SUBMIT_COOLDOWN_MS = 30_000;
const TIMEOUT_MS = 8000;

export interface LeaderboardConfig {
  url: string;
  anonKey: string;
}

export function configFromEnv(env: Record<string, string | undefined> = import.meta.env): LeaderboardConfig | null {
  const url = (env.VITE_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
  const anonKey = (env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!/^https:\/\/\S+$/.test(url) || !anonKey) return null;
  return { url, anonKey };
}

/** A random id for this phone, so the database can rate-limit submissions. Not linked to a person. */
export function deviceId(): string {
  let id = load<string | null>('deviceId', null);
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) {
    id = randomUuid();
    save('deviceId', id);
  }
  return id;
}

/** UUID v4. crypto.randomUUID only exists on HTTPS, and phones testing over Wi-Fi use plain HTTP. */
function randomUuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type Fetch = typeof fetch;

export class LeaderboardClient {
  constructor(
    private readonly config: LeaderboardConfig | null,
    private readonly fetchFn: Fetch = (...args) => fetch(...args),
    private readonly now: () => number = () => Date.now(),
  ) {}

  get enabled(): boolean {
    return this.config !== null;
  }

  /** Seconds this device must still wait before submitting again (0 = can submit). */
  cooldownSeconds(): number {
    const last = load<number>('lastSubmitAt', 0);
    const left = (typeof last === 'number' ? last : 0) + SUBMIT_COOLDOWN_MS - this.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  async submit(entry: NewScore): Promise<SubmitResult> {
    if (!this.config) return { ok: false, reason: 'offline' };
    const wait = this.cooldownSeconds();
    if (wait > 0) return { ok: false, reason: 'cooldown', waitSeconds: wait };

    const body = { ...entry, device_id: deviceId() };
    const res = await this.request('/rest/v1/scores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(body),
    });
    if (!res) return { ok: false, reason: 'offline' };
    if (res.ok) {
      save('lastSubmitAt', this.now());
      return { ok: true };
    }
    // The database says why in its error message (see supabase/schema.sql).
    const text = await res.text().catch(() => '');
    if (text.includes('cooldown')) return { ok: false, reason: 'cooldown', waitSeconds: Math.ceil(SUBMIT_COOLDOWN_MS / 1000) };
    return { ok: false, reason: res.status >= 500 ? 'offline' : 'rejected' };
  }

  /** Top 20 for one level and mode, this week (since Monday, Malaysia time) or all time. */
  async top(level: number, mode: Mode, period: Period): Promise<TopResult> {
    if (!this.config) return { ok: false };
    const q = new URLSearchParams({
      select: 'nickname,level,mode,score,accuracy,created_at',
      level: `eq.${level}`,
      mode: `eq.${mode}`,
      order: 'score.desc,accuracy.desc,created_at.asc',
      limit: '20',
    });
    if (period === 'week') q.append('created_at', `gte.${weekStart(new Date(this.now())).toISOString()}`);
    const res = await this.request(`/rest/v1/scores?${q.toString()}`, { method: 'GET' });
    if (!res?.ok) return { ok: false };
    try {
      const rows = (await res.json()) as unknown;
      if (!Array.isArray(rows)) return { ok: false };
      return { ok: true, rows: rows.filter(isScoreRow) };
    } catch {
      return { ok: false };
    }
  }

  private async request(path: string, init: RequestInit): Promise<Response | null> {
    if (!this.config) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      return await this.fetchFn(this.config.url + path, {
        ...init,
        signal: controller.signal,
        headers: {
          ...(init.headers as Record<string, string> | undefined),
          apikey: this.config.anonKey,
          Authorization: `Bearer ${this.config.anonKey}`,
        },
      });
    } catch {
      return null; // offline, blocked or timed out
    } finally {
      clearTimeout(timer);
    }
  }
}

function isScoreRow(r: unknown): r is ScoreRow {
  if (!r || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return typeof o.nickname === 'string' && typeof o.score === 'number' && typeof o.accuracy === 'number';
}

/** The game's shared client, configured from the build environment. */
export const leaderboard = new LeaderboardClient(configFromEnv());

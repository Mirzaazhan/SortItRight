import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkNickname, cleanNickname, isRude } from '../src/systems/nickname';
import { weekStart } from '../src/systems/week';
import { configFromEnv, LeaderboardClient, type NewScore } from '../src/services/leaderboard';
import { itemsForLevel } from '../src/data/items';
import { ScoreSystem } from '../src/systems/ScoreSystem';
import { buildSchemaSql, levelLimits } from '../scripts/schema-sql';
import raw from '../src/data/items.json';
import type { ItemData } from '../src/data/items.schema';

describe('nickname rules', () => {
  it('accepts ordinary nicknames, including Malaysian names that contain short rude substrings', () => {
    for (const n of ['Din', 'Kak Ros', 'eco_warrior', 'Hassan', 'Assim', 'Classic99', 'Mat.Sabu', 'Bobs', 'Siti Nur', 'Aishah', 'Babila', 'Sialang']) {
      expect(checkNickname(n), n).toBeNull();
    }
  });

  it('enforces 3 to 16 characters', () => {
    expect(checkNickname('ab')).toBe('length');
    expect(checkNickname('a'.repeat(17))).toBe('length');
    expect(checkNickname('a'.repeat(16))).toBeNull();
  });

  it('only allows letters, digits, space, dot, - and _', () => {
    expect(checkNickname('<script>')).toBe('chars');
    expect(checkNickname('name@mail')).toBe('chars');
    expect(checkNickname('emoji😀')).toBe('chars');
  });

  it('blocks rude words in English and Malay, including leet and stretched spellings', () => {
    for (const n of ['fuck you', 'FuUuCk', 'sh1t', 'b4bi', 'Bodoh123', 'puki mak', 'p.u.k.i', 'you ass', 'kote', 'BANGSAT']) {
      expect(isRude(n), n).toBe(true);
    }
  });

  it('tidies spaces', () => {
    expect(cleanNickname('  Kak   Ros ')).toBe('Kak Ros');
  });
});

describe('weekStart (Monday 00:00 Malaysia time)', () => {
  it('Wednesday afternoon MYT -> Monday 00:00 MYT (Sunday 16:00 UTC)', () => {
    expect(weekStart(new Date('2026-12-02T06:00:00Z')).toISOString()).toBe('2026-11-29T16:00:00.000Z');
  });
  it('Monday 00:30 MYT belongs to the new week', () => {
    expect(weekStart(new Date('2026-11-29T16:30:00Z')).toISOString()).toBe('2026-11-29T16:00:00.000Z');
  });
  it('Sunday 23:30 MYT still belongs to the previous week', () => {
    expect(weekStart(new Date('2026-11-29T15:30:00Z')).toISOString()).toBe('2026-11-22T16:00:00.000Z');
  });
});

describe('leaderboard client', () => {
  const config = { url: 'https://example.supabase.co', anonKey: 'anon-key' };
  const entry: NewScore = { nickname: 'Din', level: 2, mode: 'hardcore', score: 200, accuracy: 80, src: 'pantry' };
  let store: Record<string, string>;

  beforeEach(() => {
    store = {};
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => (k in store ? store[k] : null),
        setItem: (k: string, v: string) => {
          store[k] = v;
        },
      },
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is disabled without settings, and needs an https URL', () => {
    expect(configFromEnv({})).toBeNull();
    expect(configFromEnv({ VITE_SUPABASE_URL: 'http://x.supabase.co', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
    expect(configFromEnv({ VITE_SUPABASE_URL: 'https://x.supabase.co/', VITE_SUPABASE_ANON_KEY: 'k' })).toEqual({
      url: 'https://x.supabase.co',
      anonKey: 'k',
    });
    expect(new LeaderboardClient(null).enabled).toBe(false);
  });

  it('posts the score with the src tag and a device id, then enforces the 30 s cooldown', async () => {
    let now = 1_000_000;
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(null, { status: 201 });
    });
    const client = new LeaderboardClient(config, fetchFn as unknown as typeof fetch, () => now);

    expect(await client.submit(entry)).toEqual({ ok: true });
    expect(calls[0].url).toBe('https://example.supabase.co/rest/v1/scores');
    const body = JSON.parse(String(calls[0].init.body));
    expect(body).toMatchObject({ nickname: 'Din', level: 2, mode: 'hardcore', score: 200, accuracy: 80, src: 'pantry' });
    expect(body.device_id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect((calls[0].init.headers as Record<string, string>).apikey).toBe('anon-key');

    now += 10_000;
    expect(await client.submit(entry)).toEqual({ ok: false, reason: 'cooldown', waitSeconds: 20 });
    expect(calls).toHaveLength(1);

    now += 21_000;
    expect((await client.submit(entry)).ok).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it('fails politely when offline or rejected', async () => {
    const offline = new LeaderboardClient(config, (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch);
    expect(await offline.submit(entry)).toEqual({ ok: false, reason: 'offline' });
    expect(await offline.top(1, 'normal', 'all')).toEqual({ ok: false });

    const rejecting = new LeaderboardClient(config, (async () =>
      new Response('{"message":"score above the maximum for level 2"}', { status: 400 })) as unknown as typeof fetch);
    expect(await rejecting.submit(entry)).toEqual({ ok: false, reason: 'rejected' });

    const cooling = new LeaderboardClient(config, (async () =>
      new Response('{"message":"cooldown: one score per 30 seconds per device"}', { status: 400 })) as unknown as typeof fetch);
    expect(await cooling.submit(entry)).toMatchObject({ ok: false, reason: 'cooldown' });
  });

  it('asks for the top 20 of one level and mode, this week or all time', async () => {
    const urls: string[] = [];
    const rows = [{ nickname: 'Din', level: 1, mode: 'normal', score: 150, accuracy: 90, created_at: '2026-12-01T00:00:00Z' }];
    const client = new LeaderboardClient(
      config,
      (async (url: string) => {
        urls.push(url);
        return new Response(JSON.stringify(rows), { status: 200 });
      }) as unknown as typeof fetch,
      () => Date.parse('2026-12-02T06:00:00Z'),
    );
    expect(await client.top(1, 'normal', 'week')).toEqual({ ok: true, rows });
    await client.top(3, 'hardcore', 'all');
    const week = new URL(urls[0]).searchParams;
    expect(week.get('level')).toBe('eq.1');
    expect(week.get('mode')).toBe('eq.normal');
    expect(week.get('limit')).toBe('20');
    expect(week.get('order')).toBe('score.desc,accuracy.desc,created_at.asc');
    expect(week.get('created_at')).toBe('gte.2026-11-29T16:00:00.000Z');
    expect(week.get('select')).not.toContain('device_id');
    const all = new URL(urls[1]).searchParams;
    expect(all.get('level')).toBe('eq.3');
    expect(all.get('mode')).toBe('eq.hardcore');
    expect(all.get('created_at')).toBeNull();
  });
});

describe('levels (Phase 2 checklist)', () => {
  it('trick items appear in Level 2, most Black-bin items in Level 3', () => {
    const l2 = itemsForLevel(2);
    const l3 = itemsForLevel(3);
    expect(l2.filter((i) => i.isTrick).length).toBeGreaterThanOrEqual(5);
    const black = itemsForLevel(1).concat(l2, l3).filter((i) => i.bin === 'black');
    const blackIds = new Set(black.map((i) => i.id));
    const inL3 = l3.filter((i) => i.bin === 'black').length;
    expect(inL3 / blackIds.size).toBeGreaterThan(0.5);
    expect(inL3).toBeGreaterThan(l3.length / 2);
  });

  it('every level has items, and the database limit equals the real maximum score', () => {
    const data = raw as unknown as ItemData;
    for (const lim of levelLimits(data)) {
      expect(itemsForLevel(lim.level).length).toBe(lim.items);
      expect(lim.maxScore).toBe(ScoreSystem.maxScore(lim.items));
    }
    expect(levelLimits(data).map((l) => l.level)).toEqual([1, 2, 3]);
  });

  it('a perfect run scores exactly the maximum, so honest scores are never rejected', () => {
    const items = itemsForLevel(2);
    const s = new ScoreSystem();
    for (const item of items) {
      s.beginItem(item);
      s.attempt(item.bin, 500);
    }
    expect(s.score).toBe(ScoreSystem.maxScore(items.length));
  });

  it('schema grants no update or delete, and hides device_id and src from readers', () => {
    const sql = buildSchemaSql(raw as unknown as ItemData);
    expect(sql).not.toMatch(/for (update|delete)/i);
    expect(sql).toMatch(/grant select \(nickname, level, mode, score, accuracy, created_at\)/);
    expect(sql).toMatch(/revoke all on public\.scores from anon, authenticated/);
  });
});

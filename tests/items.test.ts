import { describe, expect, it } from 'vitest';
import data from '../src/data/items.json';
import en from '../src/i18n/en.json';
import ms from '../src/i18n/ms.json';
import { validateItems, validateStringTables } from '../src/data/items.schema';

const clone = () => JSON.parse(JSON.stringify(data));

describe('items.json', () => {
  it('passes validation', () => {
    expect(validateItems(data)).toEqual([]);
  });

  it('Level 1 has about 12 items', () => {
    const l1 = data.items.filter((i) => i.levels.includes(1));
    expect(l1.length).toBe(12);
  });

  it('rejects a missing BM translation', () => {
    const d = clone();
    d.items[0].why.ms = '';
    expect(validateItems(d).join('\n')).toMatch(/why\.ms/);
  });

  it('rejects an unknown bin', () => {
    const d = clone();
    d.items[0].bin = 'purple';
    expect(validateItems(d).join('\n')).toMatch(/does not match a bin id/);
  });

  it('rejects a Black bin item without an SW code', () => {
    const d = clone();
    const black = d.items.find((i: { bin: string }) => i.bin === 'black');
    black.swCode = null;
    expect(validateItems(d).join('\n')).toMatch(/swCode: required/);
  });

  it('rejects held-back items (open question 1)', () => {
    const d = clone();
    d.items.push({ ...d.items[0], id: 'broken_glass' });
    expect(validateItems(d).join('\n')).toMatch(/held back/);
  });
});

describe('i18n', () => {
  it('en and ms have the same keys and placeholders', () => {
    expect(validateStringTables({ en, ms })).toEqual([]);
  });

  it('detects a missing key', () => {
    const broken = { ...ms } as Record<string, string>;
    delete broken['title.play'];
    expect(validateStringTables({ en, ms: broken }).length).toBeGreaterThan(0);
  });
});

import { describe, expect, it } from 'vitest';
import { GardenSystem } from '../src/systems/GardenSystem';
import { Lifeline } from '../src/systems/Lifeline';
import { shuffle } from '../src/systems/shuffle';

describe('GardenSystem', () => {
  it('crosses 25 / 50 / 75 / 100 once each and ends at 100%', () => {
    const g = new GardenSystem(12);
    const crossed: number[] = [];
    for (let i = 0; i < 12; i++) crossed.push(...g.itemSorted());
    expect(crossed).toEqual([25, 50, 75, 100]);
    expect(g.cleanliness).toBe(100);
  });

  it('can cross several stages at once with few items', () => {
    const g = new GardenSystem(2);
    expect(g.itemSorted()).toEqual([25, 50]);
    expect(g.itemSorted()).toEqual([75, 100]);
  });
});

describe('Lifeline', () => {
  it('allows exactly 3 uses', () => {
    const l = new Lifeline(3);
    expect([l.use(), l.use(), l.use(), l.use()]).toEqual([true, true, true, false]);
    expect(l.remaining).toBe(0);
    expect(l.usedCount).toBe(3);
  });
});

describe('shuffle', () => {
  it('keeps every element and does not change the input', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const out = shuffle(input);
    expect(out.slice().sort()).toEqual(input);
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
  });
});

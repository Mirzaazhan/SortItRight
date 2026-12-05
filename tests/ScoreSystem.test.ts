import { describe, expect, it } from 'vitest';
import { ScoreSystem } from '../src/systems/ScoreSystem';

const paper = { id: 'newspaper', bin: 'blue' };
const general = { id: 'tissue_paper', bin: 'green' };
const battery = { id: 'aa_battery', bin: 'black' };

function correct(s: ScoreSystem, item = paper, ms = 5000) {
  s.beginItem(item);
  return s.attempt(item.bin, ms);
}

describe('ScoreSystem: correct answers', () => {
  it('gives +10 for a correct 1st try', () => {
    const s = new ScoreSystem();
    const r = correct(s);
    expect(r.correct).toBe(true);
    expect(r.delta).toBe(10);
    expect(s.score).toBe(10);
  });

  it('adds +2 per correct answer in a row, capped at +20 per item', () => {
    const s = new ScoreSystem();
    const deltas = Array.from({ length: 8 }, () => correct(s).delta);
    expect(deltas).toEqual([10, 12, 14, 16, 18, 20, 20, 20]);
  });

  it('adds a +5 speed bonus within 3 seconds', () => {
    const s = new ScoreSystem();
    const fast = correct(s, paper, 3000);
    expect(fast.speedBonus).toBe(true);
    expect(fast.delta).toBe(15);
    const slow = correct(s, paper, 3001);
    expect(slow.speedBonus).toBe(false);
    expect(slow.delta).toBe(12);
  });
});

describe('ScoreSystem: mistakes', () => {
  it('1st wrong: -5, combo resets, try again (no auto-sort, no life lost)', () => {
    const s = new ScoreSystem();
    correct(s);
    correct(s); // score 22, streak 2
    s.beginItem(general);
    const r = s.attempt('blue', 1000);
    expect(r).toMatchObject({ correct: false, delta: -5, autoSort: false, lifeLost: false, gameOver: false });
    expect(s.score).toBe(17);
    expect(s.streak).toBe(0);
    expect(s.lives).toBe(3);
  });

  it('correct on the 2nd try earns base points with no speed bonus', () => {
    const s = new ScoreSystem();
    s.beginItem(general);
    s.attempt('blue', 500);
    const r = s.attempt('green', 900);
    expect(r).toMatchObject({ correct: true, delta: 10, speedBonus: false });
    expect(s.missed).toEqual(['tissue_paper']);
    expect(s.accuracy).toBe(0);
  });

  it('2nd wrong: another -5 and the item is auto-sorted with no points', () => {
    const s = new ScoreSystem();
    correct(s);
    correct(s); // 22
    s.beginItem(general);
    s.attempt('blue', 0);
    const r = s.attempt('orange', 0);
    expect(r).toMatchObject({ correct: false, delta: -5, autoSort: true, lifeLost: false });
    expect(s.score).toBe(12);
    expect(s.itemsCompleted).toBe(3);
    expect(s.missed).toEqual(['tissue_paper']);
  });

  it('score never goes below 0', () => {
    const s = new ScoreSystem();
    s.beginItem(general);
    const r = s.attempt('blue', 0);
    expect(s.score).toBe(0);
    expect(r.delta).toBe(0);
  });

  it('scheduled waste in a wrong bin loses a life and auto-sorts immediately', () => {
    const s = new ScoreSystem();
    s.beginItem(battery);
    const r = s.attempt('green', 0);
    expect(r).toMatchObject({ correct: false, lifeLost: true, autoSort: true, gameOver: false });
    expect(s.lives).toBe(2);
  });

  it('0 lives ends the run', () => {
    const s = new ScoreSystem({ lives: 3 });
    for (let i = 0; i < 2; i++) {
      s.beginItem(battery);
      expect(s.attempt('green', 0).gameOver).toBe(false);
    }
    s.beginItem(battery);
    const r = s.attempt('orange', 0);
    expect(r.gameOver).toBe(true);
    expect(s.isGameOver).toBe(true);
  });

  it('normal wrong answers never cost a life', () => {
    const s = new ScoreSystem();
    for (let i = 0; i < 5; i++) {
      s.beginItem(general);
      s.attempt('blue', 0);
      s.attempt('blue', 0);
    }
    expect(s.lives).toBe(3);
  });

  it('hardcore: any wrong answer costs a life', () => {
    const s = new ScoreSystem({ hardcore: true });
    s.beginItem(general);
    const r = s.attempt('blue', 0);
    expect(r.lifeLost).toBe(true);
    expect(r.autoSort).toBe(false);
    expect(s.lives).toBe(2);
  });
});

describe('ScoreSystem: Ask SHE lifeline', () => {
  it('costs no points but removes the speed bonus', () => {
    const s = new ScoreSystem();
    s.beginItem(paper);
    s.useLifeline();
    const r = s.attempt('blue', 100);
    expect(r.delta).toBe(10);
    expect(r.speedBonus).toBe(false);
    expect(s.lifelinesUsed).toBe(1);
  });

  it('keeps the combo but does not count towards accuracy', () => {
    const s = new ScoreSystem();
    correct(s); // streak 1
    s.beginItem(paper);
    s.useLifeline();
    expect(s.attempt('blue', 9999).delta).toBe(12);
    expect(s.streak).toBe(2);
    expect(s.accuracy).toBe(50);
  });
});

describe('ScoreSystem: accuracy and max score', () => {
  it('accuracy = % of items correct on the 1st try', () => {
    const s = new ScoreSystem();
    correct(s);
    correct(s);
    correct(s);
    s.beginItem(general);
    s.attempt('blue', 0);
    s.attempt('green', 0);
    expect(s.accuracy).toBe(75);
  });

  it('maxScore matches a perfect fast run', () => {
    const s = new ScoreSystem();
    for (let i = 0; i < 12; i++) correct(s, paper, 0);
    expect(s.score).toBe(ScoreSystem.maxScore(12));
  });
});

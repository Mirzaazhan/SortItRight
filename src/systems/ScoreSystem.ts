/**
 * Scoring, combo, speed bonus and lives (spec section 3). Plain TypeScript, no Phaser.
 *
 * Rules from the spec:
 *  - Correct: +10, plus +2 per correct answer in a row before it, capped at +20 per item.
 *  - Speed bonus: +5 if sorted within 3 s of the item appearing, on the 1st try, without Ask SHE.
 *  - Wrong: -5 and the combo resets. 1st wrong: try again. 2nd wrong: auto-sorted, no points.
 *  - Scheduled waste (Black bin) in any other bin: lose a life and auto-sort immediately.
 *  - Hardcore: any wrong answer costs a life.
 *  - Ask SHE: costs no points, but that item gets no speed bonus.
 *
 * Defaults chosen where the spec is silent (flagged to the product owner):
 *  - Correct on the 2nd try earns the normal formula (combo was reset, so +10), no speed bonus.
 *  - Score never goes below 0.
 *  - An item answered with Ask SHE keeps the combo but does not count as a 1st-try correct for accuracy.
 */
export interface ScoreItem {
  id: string;
  bin: string;
}

export interface AttemptResult {
  correct: boolean;
  /** Points added (positive) or removed (negative) by this attempt. */
  delta: number;
  speedBonus: boolean;
  /** The item is finished without credit: it flies to the correct bin. */
  autoSort: boolean;
  lifeLost: boolean;
  gameOver: boolean;
}

export interface ScoreOptions {
  lives?: number;
  hardcore?: boolean;
  speedBonusMs?: number;
}

export const POINTS = {
  base: 10,
  comboStep: 2,
  maxPerItem: 20,
  speedBonus: 5,
  wrongPenalty: 5,
} as const;

export class ScoreSystem {
  score = 0;
  lives: number;
  /** Correct answers in a row. */
  streak = 0;
  firstTryCorrect = 0;
  itemsCompleted = 0;
  lifelinesUsed = 0;
  /** Ids of items the player got wrong at least once, in order. */
  readonly missed: string[] = [];

  private readonly hardcore: boolean;
  private readonly speedBonusMs: number;
  private current: ScoreItem | null = null;
  private wrongAttempts = 0;
  private lifelineOnItem = false;

  constructor(opts: ScoreOptions = {}) {
    this.lives = opts.lives ?? 3;
    this.hardcore = opts.hardcore ?? false;
    this.speedBonusMs = opts.speedBonusMs ?? 3000;
  }

  /** Points the next correct answer would earn before any speed bonus. */
  get nextItemPoints(): number {
    return Math.min(POINTS.base + POINTS.comboStep * this.streak, POINTS.maxPerItem);
  }

  /** Accuracy: % of finished items that were correct on the 1st try, rounded. */
  get accuracy(): number {
    if (this.itemsCompleted === 0) return 0;
    return Math.round((this.firstTryCorrect / this.itemsCompleted) * 100);
  }

  get isGameOver(): boolean {
    return this.lives <= 0;
  }

  beginItem(item: ScoreItem): void {
    this.current = item;
    this.wrongAttempts = 0;
    this.lifelineOnItem = false;
  }

  /** Records an Ask SHE use for the current item. */
  useLifeline(): void {
    if (!this.current) throw new Error('No current item');
    if (!this.lifelineOnItem) this.lifelinesUsed++;
    this.lifelineOnItem = true;
  }

  /**
   * Player put the current item in binId.
   * @param elapsedMs time since the item appeared (paused time excluded by the caller).
   */
  attempt(binId: string, elapsedMs: number): AttemptResult {
    const item = this.current;
    if (!item) throw new Error('No current item');

    if (binId === item.bin) {
      const firstTry = this.wrongAttempts === 0;
      const speedBonus = firstTry && !this.lifelineOnItem && elapsedMs <= this.speedBonusMs;
      const delta = this.nextItemPoints + (speedBonus ? POINTS.speedBonus : 0);
      this.score += delta;
      this.streak++;
      if (firstTry && !this.lifelineOnItem) this.firstTryCorrect++;
      this.finishItem();
      return { correct: true, delta, speedBonus, autoSort: false, lifeLost: false, gameOver: false };
    }

    // Wrong bin.
    this.wrongAttempts++;
    const before = this.score;
    this.score = Math.max(0, this.score - POINTS.wrongPenalty);
    this.streak = 0;
    if (!this.missed.includes(item.id)) this.missed.push(item.id);

    const scheduledWaste = item.bin === 'black';
    const lifeLost = scheduledWaste || this.hardcore;
    if (lifeLost) this.lives = Math.max(0, this.lives - 1);
    const gameOver = this.lives <= 0;
    const autoSort = this.wrongAttempts >= 2 || scheduledWaste || gameOver;
    if (autoSort) this.finishItem();

    return { correct: false, delta: this.score - before, speedBonus: false, autoSort, lifeLost, gameOver };
  }

  private finishItem(): void {
    this.itemsCompleted++;
    this.current = null;
  }

  /** Highest possible score for a run of n items (for Phase 2 anti-cheat checks). */
  static maxScore(itemCount: number): number {
    let total = 0;
    for (let i = 0; i < itemCount; i++) {
      total += Math.min(POINTS.base + POINTS.comboStep * i, POINTS.maxPerItem) + POINTS.speedBonus;
    }
    return total;
  }
}

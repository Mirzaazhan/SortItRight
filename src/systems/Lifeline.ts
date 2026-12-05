/**
 * "Ask SHE" lifeline (STOP · CALL · WAIT), spec section 3. Counts uses only;
 * the animation lives in GameScene, and scoring effects in ScoreSystem.useLifeline().
 */
export class Lifeline {
  private used = 0;

  constructor(readonly max = 3) {}

  get remaining(): number {
    return this.max - this.used;
  }

  get usedCount(): number {
    return this.used;
  }

  get canUse(): boolean {
    return this.remaining > 0;
  }

  /** Returns false if no uses are left. */
  use(): boolean {
    if (!this.canUse) return false;
    this.used++;
    return true;
  }
}

/**
 * Garden cleanliness (spec section 5). Each item that ends up in its correct bin removes one
 * piece of litter and raises cleanliness, so finishing a level always reaches 100%.
 * Upgrades happen at 25 / 50 / 75 / 100%.
 */
export const GARDEN_STAGES = [25, 50, 75, 100] as const;
export type GardenStage = (typeof GARDEN_STAGES)[number];

export class GardenSystem {
  private sorted = 0;
  private readonly reached = new Set<GardenStage>();

  constructor(private readonly total: number) {
    if (total <= 0) throw new Error('GardenSystem needs at least one item');
  }

  /** 0 to 100, rounded. */
  get cleanliness(): number {
    return Math.round((this.sorted / this.total) * 100);
  }

  /** Call when a piece of litter is removed. Returns stages crossed by this call, in order. */
  itemSorted(): GardenStage[] {
    this.sorted = Math.min(this.total, this.sorted + 1);
    const crossed: GardenStage[] = [];
    for (const stage of GARDEN_STAGES) {
      if (!this.reached.has(stage) && this.sorted * 100 >= stage * this.total) {
        this.reached.add(stage);
        crossed.push(stage);
      }
    }
    return crossed;
  }
}

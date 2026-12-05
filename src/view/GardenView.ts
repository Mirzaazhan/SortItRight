import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import type { Item } from '../data/items';
import type { GardenStage } from '../systems/GardenSystem';
import { INK, W, Z } from '../config';
import { itemVisual, lerpColor } from '../ui/ui';

type Shape = Phaser.GameObjects.Shape;

interface Tintable {
  obj: Shape;
  dull: number;
  vivid: number;
}

interface Flower {
  petals: Phaser.GameObjects.Container;
  stage: GardenStage;
  bloomed: boolean;
}

const FLOWER_COLORS = [0xff6b8b, 0xffd166, 0xffffff, 0xc77dff, 0xff9f43, 0x4dabf7];

/** Scenery for each level (spec section 3): garden, office and pantry, lab and workshop. */
export type SceneryTheme = 'garden' | 'office' | 'lab';

/** [dull, vivid] colour pairs; the scene fades from dull to vivid as it gets cleaner. */
const THEME_COLORS: Record<SceneryTheme, Record<'sky' | 'ground' | 'path', [number, number]>> = {
  garden: { sky: [0xc3cbc8, 0x9fdcff], ground: [0x9ba68b, 0x7fcf62], path: [0xb5ac98, 0xe5cc96] },
  office: { sky: [0xb9b6ad, 0xfff1d6], ground: [0x9e978b, 0xd8b98e], path: [0x9c9c9c, 0xb9cbe4] },
  lab: { sky: [0xb0b8b8, 0xe3f4f1], ground: [0x969c99, 0xc9d3d1], path: [0x9fa3a0, 0xdde4e2] },
};

function darkenColor(c: number): number {
  return lerpColor(c, 0x000000, 0.12);
}

/**
 * Draws the side-scrolling garden: dull and littered at the start, healing as cleanliness rises.
 * Visual only. Rules live in GardenSystem / ScoreSystem.
 */
export class GardenView {
  static readonly GROUND_Y = 430;
  static readonly LITTER_Y = 506;
  static readonly CHAR_X = 80;
  static readonly FIRST_ITEM_X = 330;
  static readonly GAP = 190;
  static readonly SPEED = 130; // px per second
  static readonly ACCEL = 400; // px/s², reaches full speed in about 0.3 s
  static readonly DECEL = 320; // px/s², brakes over the last ~26 px
  static readonly MIN_SPEED = 24; // px/s, so the final approach never stalls

  readonly world: Phaser.GameObjects.Container;
  private readonly far: Phaser.GameObjects.Container;
  private readonly tintables: Tintable[] = [];
  private readonly litter: Phaser.GameObjects.Container[] = [];
  private readonly flowers: Flower[] = [];
  private readonly clouds: Phaser.GameObjects.Container[] = [];
  private readonly smog: Phaser.GameObjects.Rectangle;
  private readonly legs: Phaser.GameObjects.Rectangle[];
  private readonly charBody: Phaser.GameObjects.Container;
  private readonly flyLayer: Phaser.GameObjects.Container;
  private walking = false;
  private inPlace = false;
  private speed = 0;
  private stride = 0;
  private strideAmp = 0;
  private shown = { v: 0 };

  constructor(private readonly scene: BaseScene, items: Item[], private readonly theme: SceneryTheme = 'garden') {
    const s = scene;
    const length = GardenView.FIRST_ITEM_X + items.length * GardenView.GAP + 600;
    const farLength = length * 0.4 + W;
    const indoor = theme !== 'garden';

    // Sky (or wall), then a far layer that scrolls slower than the path (parallax).
    this.buildSky();
    this.far = s.add.container(0, 0);
    if (theme === 'garden') this.buildGardenBackdrop(farLength);
    else if (theme === 'office') this.buildOfficeBackdrop(farLength);
    else this.buildLabBackdrop(farLength);

    // Floor and path, fixed in screen space.
    const floor = THEME_COLORS[theme];
    this.tint(s.add.rectangle(W / 2, 515, W, 170, 0), floor.ground[0], floor.ground[1]);
    this.tint(s.add.rectangle(W / 2, GardenView.LITTER_Y + 4, W, 30, 0), floor.path[0], floor.path[1]);
    if (theme === 'lab') {
      // Yellow safety lines along the walkway.
      this.tint(s.add.rectangle(W / 2, GardenView.LITTER_Y - 12, W, 3, 0), 0x9c9878, 0xf2c230);
      this.tint(s.add.rectangle(W / 2, GardenView.LITTER_Y + 20, W, 3, 0), 0x9c9878, 0xf2c230);
    }

    // World layer moves 1:1 with the walk: grass tufts (or floor seams), flowers or plants, litter.
    this.world = s.add.container(0, 0);
    for (let x = 10; x < length; x += 46) {
      if (indoor) {
        const seam = s.add.rectangle(x, 515, 2, 170, 0);
        this.tint(seam, darkenColor(floor.ground[0]), darkenColor(floor.ground[1]));
        this.world.add(seam);
      } else {
        const y = Phaser.Math.Between(0, 1) ? Phaser.Math.Between(448, 486) : Phaser.Math.Between(530, 590);
        const tuft = s.add.triangle(x, y, 0, 10, 5, -4, 10, 10, 0);
        this.tint(tuft, 0x84907a, 0x3f9c3a);
        this.world.add(tuft);
      }
    }
    const stages: GardenStage[] = [25, 50, 75, 100];
    let fi = 0;
    const flowerGap = indoor ? 128 : 64;
    for (let x = 30; x < length; x += flowerGap) {
      const y = indoor ? 446 + (fi % 2) * 8 : fi % 2 ? Phaser.Math.Between(445, 482) : Phaser.Math.Between(535, 588);
      this.world.add(this.makeFlower(x + Phaser.Math.Between(-12, 12), y, stages[fi % 4], indoor));
      fi++;
    }
    items.forEach((item, i) => {
      const piece = itemVisual(s, item, 96);
      piece.setPosition(GardenView.FIRST_ITEM_X + i * GardenView.GAP, GardenView.LITTER_Y);
      piece.setScale(0.42).setAngle(Phaser.Math.Between(-25, 25));
      this.world.add(piece);
      this.litter.push(piece);
    });

    // Player character.
    const legL = s.add.rectangle(-6, -24, 8, 24, 0x2f4a6d).setOrigin(0.5, 0).setStrokeStyle(2, INK);
    const legR = s.add.rectangle(6, -24, 8, 24, 0x2f4a6d).setOrigin(0.5, 0).setStrokeStyle(2, INK);
    this.legs = [legL, legR];
    const body = s.add.graphics();
    body.fillStyle(0x2bb3a3, 1).fillRoundedRect(-15, -56, 30, 36, 9);
    body.lineStyle(2.5, INK, 1).strokeRoundedRect(-15, -56, 30, 36, 9);
    body.fillStyle(0xf1c27d, 1).fillCircle(0, -70, 13);
    body.lineStyle(2.5, INK, 1).strokeCircle(0, -70, 13);
    body.fillStyle(0x2e86de, 1).slice(0, -73, 13, Math.PI, 0, false).fillPath();
    body.fillRect(0, -76, 19, 4);
    body.fillStyle(INK, 1).fillCircle(6, -69, 2);
    body.lineStyle(2, INK, 1).beginPath().arc(5, -65, 4, 0.2, 1.4).strokePath();
    this.charBody = s.add.container(0, 0, [body]);
    s.add.container(GardenView.CHAR_X, GardenView.LITTER_Y + 6, [legL, legR, this.charBody]);

    // Butterflies and birds appear here when the garden heals.
    this.flyLayer = s.add.container(0, 0);

    // Haze over the dull garden; fades as cleanliness rises.
    this.smog = s.add.rectangle(W / 2, 300, W, 600, 0x6c7166, 0.28);

    this.recolor();
  }

  private tint<T extends Shape>(obj: T, dull: number, vivid: number): T {
    this.tintables.push({ obj, dull, vivid });
    return obj;
  }

  // ---------- scenery per level ----------

  /** Screen-space background: sky with sun and clouds outdoors, a wall with ceiling lights indoors. */
  private buildSky(): void {
    const s = this.scene;
    const c = THEME_COLORS[this.theme];
    this.tint(s.add.rectangle(W / 2, 220, W, 440, 0), c.sky[0], c.sky[1]);
    if (this.theme === 'garden') {
      this.tint(s.add.circle(296, 112, 30, 0), 0xe6e0c4, 0xffd84a);
      for (let i = 0; i < 3; i++) {
        const cloud = s.add.container(60 + i * 130, 90 + (i % 2) * 50);
        [-22, 0, 22].forEach((dx, j) => cloud.add(s.add.ellipse(dx, j === 1 ? -8 : 0, 46, 30, 0xffffff, 0.85)));
        this.clouds.push(cloud);
      }
      return;
    }
    // Ceiling strip and lights that warm up as the room gets cleaner.
    s.add.rectangle(W / 2, 74, W, 32, 0xe9e4da).setStrokeStyle(2, INK);
    for (let x = 60; x < W; x += 120) {
      this.tint(s.add.rectangle(x, 94, 64, 8, 0), 0x9a9a92, 0xfff3b0).setStrokeStyle(2, INK);
    }
    // Skirting board where the wall meets the floor.
    s.add.rectangle(W / 2, GardenView.GROUND_Y - 4, W, 10, 0x8a7a66).setStrokeStyle(2, INK);
  }

  private buildGardenBackdrop(farLength: number): void {
    const s = this.scene;
    for (let x = -60; x < farLength; x += 210) {
      const hill = s.add.ellipse(x, GardenView.GROUND_Y + 10, 300, 150, 0);
      this.tint(hill, 0x97a38e, 0x74c25e);
      this.far.add(hill);
    }
    for (let x = 40; x < farLength; x += 170) {
      const trunk = s.add.rectangle(x, GardenView.GROUND_Y - 22, 10, 40, 0x7a5a3a);
      const top = s.add.circle(x, GardenView.GROUND_Y - 52, 28, 0);
      this.tint(top, 0x7f8c76, 0x3f9d4b);
      top.setStrokeStyle(3, INK);
      this.far.add([trunk, top]);
    }
  }

  /** Office and pantry: windows, desks with monitors, a pantry counter with a kettle. */
  private buildOfficeBackdrop(farLength: number): void {
    const s = this.scene;
    const g = GardenView.GROUND_Y;
    for (let x = 40, i = 0; x < farLength; x += 150, i++) {
      if (i % 2 === 0) {
        // Window with a view outside.
        const frame = s.add.rectangle(x, 200, 96, 120, 0xffffff).setStrokeStyle(3, INK);
        const pane = this.tint(s.add.rectangle(x, 200, 84, 108, 0), 0x9aa5a8, 0x9fdcff);
        const bar = s.add.rectangle(x, 200, 3, 108, 0xffffff);
        const sill = s.add.rectangle(x, 263, 108, 8, 0xffffff).setStrokeStyle(2, INK);
        this.far.add([frame, pane, bar, sill]);
      } else {
        // Notice board.
        const board = this.tint(s.add.rectangle(x, 214, 84, 64, 0), 0xa89a82, 0xd9a066).setStrokeStyle(3, INK);
        const notes = [
          s.add.rectangle(x - 22, 204, 24, 20, 0xfff3a0),
          s.add.rectangle(x + 10, 220, 26, 22, 0xbde0fe),
          s.add.rectangle(x + 24, 198, 18, 16, 0xffc8dd),
        ];
        this.far.add([board, ...notes]);
      }
      if (i % 3 === 2) {
        // Pantry counter with a kettle.
        const counter = this.tint(s.add.rectangle(x, g - 24, 120, 48, 0), 0x9a9a92, 0xe8e0cf).setStrokeStyle(3, INK);
        const top = s.add.rectangle(x, g - 50, 128, 8, 0x6d6d6d).setStrokeStyle(2, INK);
        const kettle = this.tint(s.add.ellipse(x - 30, g - 66, 26, 24, 0), 0x8f9a9e, 0xe63946).setStrokeStyle(2, INK);
        const mug = s.add.rectangle(x + 20, g - 62, 12, 16, 0xffffff).setStrokeStyle(2, INK);
        this.far.add([counter, top, kettle, mug]);
      } else {
        // Desk with a monitor and a chair.
        const desk = s.add.rectangle(x, g - 46, 120, 8, 0x8b5a2b).setStrokeStyle(2, INK);
        const legL = s.add.rectangle(x - 52, g - 20, 6, 44, 0x6b4421);
        const legR = s.add.rectangle(x + 52, g - 20, 6, 44, 0x6b4421);
        const screen = this.tint(s.add.rectangle(x, g - 74, 52, 36, 0), 0x5c6266, 0x4dabf7).setStrokeStyle(3, INK);
        const stand = s.add.rectangle(x, g - 52, 8, 8, INK);
        const chair = this.tint(s.add.rectangle(x + 30, g - 30, 26, 30, 0), 0x6f7a80, 0x2e86de).setStrokeStyle(2, INK);
        this.far.add([legL, legR, desk, stand, screen, chair]);
      }
    }
  }

  /** Lab and workshop: benches with flasks, shelves, hazard signs and a tool board. */
  private buildLabBackdrop(farLength: number): void {
    const s = this.scene;
    const g = GardenView.GROUND_Y;
    const flaskColors = [0x4dabf7, 0x51cf66, 0xff6b6b, 0xc77dff];
    for (let x = 50, i = 0; x < farLength; x += 160, i++) {
      if (i % 2 === 0) {
        // Hazard sign.
        const sign = this.tint(s.add.triangle(x, 196, 0, 52, 30, 0, 60, 52, 0), 0xb3ad8a, 0xf2c230).setStrokeStyle(3, INK);
        const mark = s.add.text(x, 206, '!', { fontFamily: 'Arial', fontSize: '30px', fontStyle: 'bold', color: '#1d2b22' }).setOrigin(0.5).setResolution(Z);
        this.far.add([sign, mark]);
      } else {
        // Shelf with bottles.
        const shelf = s.add.rectangle(x, 230, 110, 6, 0x6d6d6d).setStrokeStyle(2, INK);
        this.far.add(shelf);
        for (let j = 0; j < 4; j++) {
          const bottle = this.tint(s.add.rectangle(x - 39 + j * 26, 214, 14, 26, 0), 0x8f9a9e, flaskColors[(i + j) % 4]);
          this.far.add(bottle.setStrokeStyle(2, INK));
        }
      }
      if (i % 3 === 1) {
        // Workshop tool board.
        const board = this.tint(s.add.rectangle(x, g - 50, 110, 80, 0), 0x8f8f86, 0xc9b28a).setStrokeStyle(3, INK);
        const spanner = s.add.rectangle(x - 26, g - 50, 8, 52, 0x6d6d6d).setAngle(20);
        const hammer = s.add.rectangle(x + 20, g - 56, 34, 10, 0x6d6d6d);
        const handle = s.add.rectangle(x + 20, g - 36, 6, 34, 0x8b5a2b);
        this.far.add([board, spanner, hammer, handle]);
      } else {
        // Lab bench with flasks.
        const bench = this.tint(s.add.rectangle(x, g - 26, 130, 52, 0), 0x9aa0a0, 0xdfe7e6).setStrokeStyle(3, INK);
        const top = s.add.rectangle(x, g - 54, 138, 8, 0x2f3e46).setStrokeStyle(2, INK);
        this.far.add([bench, top]);
        for (let j = 0; j < 3; j++) {
          const fx = x - 40 + j * 40;
          const flask = this.tint(s.add.triangle(fx, g - 72, 0, 28, 10, 0, 20, 28, 0), 0x8f9a9e, flaskColors[(i + j + 1) % 4]);
          const neck = s.add.rectangle(fx, g - 92, 8, 12, 0xffffff).setStrokeStyle(1.5, INK);
          this.far.add([flask.setStrokeStyle(2, INK), neck]);
        }
      }
    }
  }

  private makeFlower(x: number, y: number, stage: GardenStage, potted = false): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(x, y);
    if (potted) {
      // Indoor plant: the flower sits in a pot.
      c.add(s.add.rectangle(0, 22, 20, 16, 0xc4683a).setStrokeStyle(2, INK));
    }
    const stem = s.add.rectangle(0, 0, 3, 18, 0x3a7d2c).setOrigin(0.5, 0);
    const bud = s.add.circle(0, 0, 3, 0x5c8a4a);
    const color = Phaser.Utils.Array.GetRandom(FLOWER_COLORS);
    const petals = s.add.container(0, 0);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      petals.add(s.add.circle(Math.cos(a) * 6, Math.sin(a) * 6, 5, color).setStrokeStyle(1.5, INK));
    }
    petals.add(s.add.circle(0, 0, 4, 0xffd43b).setStrokeStyle(1.5, INK));
    petals.setScale(0);
    c.add([stem, bud, petals]);
    this.flowers.push({ petals, stage, bloomed: false });
    return c;
  }

  private recolor(): void {
    const v = this.shown.v;
    for (const t of this.tintables) t.obj.setFillStyle(lerpColor(t.dull, t.vivid, v));
    this.smog.setAlpha(0.28 * (1 - v));
  }

  /** Animate colours towards the new cleanliness (0..100). */
  setCleanliness(pct: number): void {
    this.scene.tweens.add({
      targets: this.shown,
      v: Phaser.Math.Clamp(pct / 100, 0, 1),
      duration: 700,
      ease: 'Sine.easeOut',
      onUpdate: () => this.recolor(),
    });
  }

  applyStage(stage: GardenStage): void {
    let delay = 0;
    for (const f of this.flowers) {
      if (!f.bloomed && f.stage <= stage) {
        f.bloomed = true;
        this.scene.tweens.add({ targets: f.petals, scale: 1, duration: 450, delay, ease: 'Back.easeOut' });
        delay += 25;
      }
    }
    if (this.theme === 'garden') {
      if (stage === 50) for (let i = 0; i < 4; i++) this.spawnButterfly(i);
      if (stage === 75) for (let i = 0; i < 3; i++) this.spawnBird(i);
      if (stage === 100) for (let i = 3; i < 5; i++) this.spawnBird(i);
    } else if (stage >= 50) {
      // Indoors: the clean floor starts to shine.
      for (let i = 0; i < (stage === 100 ? 6 : 3); i++) this.spawnShine(i);
    }
  }

  /** A twinkle that keeps reappearing somewhere on the clean floor. */
  private spawnShine(i: number): void {
    const s = this.scene;
    const star = s.add.star(0, 0, 4, 2, 8, 0xffffff).setStrokeStyle(1.5, 0xf2c230).setScale(0);
    this.flyLayer.add(star);
    const twinkle = () => {
      if (!star.scene) return;
      star.setPosition(Phaser.Math.Between(20, W - 20), Phaser.Math.Between(450, 590));
      s.tweens.add({ targets: star, scale: 1.2, angle: 90, duration: 500, yoyo: true, delay: Phaser.Math.Between(200, 1600), onComplete: twinkle });
    };
    s.time.delayedCall(i * 250, twinkle);
  }

  private spawnButterfly(i: number): void {
    const s = this.scene;
    const color = [0xffa8d5, 0xffe066, 0x9bd1ff, 0xd0a8ff][i % 4];
    const left = s.add.ellipse(-5, 0, 10, 14, color).setStrokeStyle(1.5, INK);
    const right = s.add.ellipse(5, 0, 10, 14, color).setStrokeStyle(1.5, INK);
    const b = s.add.container(Phaser.Math.Between(40, 320), Phaser.Math.Between(440, 480), [left, right]);
    b.setScale(0);
    this.flyLayer.add(b);
    s.tweens.add({ targets: b, scale: 1, duration: 400 });
    s.tweens.add({ targets: [left, right], scaleX: 0.3, duration: 120, yoyo: true, repeat: -1 });
    const wander = () => {
      if (!b.scene) return;
      s.tweens.add({
        targets: b,
        x: Phaser.Math.Between(30, 330),
        y: Phaser.Math.Between(380, 480),
        duration: Phaser.Math.Between(1800, 3000),
        ease: 'Sine.easeInOut',
        onComplete: wander,
      });
    };
    wander();
  }

  private spawnBird(i: number): void {
    const s = this.scene;
    const g = s.add.graphics();
    g.lineStyle(3, INK, 1);
    g.beginPath().moveTo(-10, -2).lineTo(0, 4).lineTo(10, -2).strokePath();
    const bird = s.add.container(W + 30 + i * 60, 150 + (i % 3) * 40, [g]);
    this.flyLayer.add(bird);
    s.tweens.add({ targets: g, scaleY: -1, duration: 220, yoyo: true, repeat: -1 });
    const fly = () => {
      if (!bird.scene) return;
      bird.setPosition(W + 30, Phaser.Math.Between(120, 280));
      s.tweens.add({ targets: bird, x: -30, duration: Phaser.Math.Between(6000, 9000), delay: i * 400, onComplete: fly });
    };
    s.tweens.add({ targets: bird, x: -30, duration: 7000 + i * 600, onComplete: fly });
  }

  celebrate(): void {
    const s = this.scene;
    const petals = s.add.particles(0, -10, 'petal', {
      x: { min: 0, max: W },
      speedY: { min: 70, max: 150 },
      speedX: { min: -40, max: 40 },
      rotate: { min: 0, max: 360 },
      scale: { min: 0.8, max: 1.5 },
      lifespan: 5000,
      quantity: 2,
      frequency: 50,
      tint: [0xff8fb1, 0xffd166, 0xffffff, 0xff6b6b, 0xc77dff],
    });
    s.time.delayedCall(1800, () => petals.stop());
  }

  /** `inPlace`: march on the spot without scrolling (end-of-level celebration). */
  setWalking(on: boolean, inPlace = false): void {
    this.walking = on;
    this.inPlace = on && inPlace;
    if (!on) this.speed = 0; // the legs still ease back to standing in update()
  }

  /**
   * Scrolls the garden. Speeds up gently from a stand-still and brakes smoothly so the
   * character comes to rest exactly `stopDist` px later. Returns true once it has arrived.
   */
  walk(dtMs: number, stopDist: number): boolean {
    const dt = dtMs / 1000;
    const remaining = Math.max(0, stopDist);
    // Fastest speed from which we can still stop in the remaining distance (v² = 2ad).
    const brakeSpeed = Math.max(GardenView.MIN_SPEED, Math.sqrt(2 * GardenView.DECEL * remaining));
    const target = Math.min(GardenView.SPEED, brakeSpeed);
    this.speed = this.speed < target ? Math.min(target, this.speed + GardenView.ACCEL * dt) : target;
    const dx = Math.min(this.speed * dt, remaining);
    this.world.x -= dx;
    this.far.x -= dx * 0.35;
    return remaining - dx <= 0.01;
  }

  update(dtMs: number): void {
    const dt = dtMs / 1000;
    for (const c of this.clouds) {
      c.x -= dt * (this.walking ? 14 : 5);
      if (c.x < -60) c.x = W + 60;
    }
    // Stride follows the actual speed, so legs slow down and settle as the character stops.
    const pace = this.inPlace ? GardenView.SPEED : this.walking ? this.speed : 0;
    this.stride += pace * 0.1 * dt;
    const targetAmp = pace / GardenView.SPEED;
    this.strideAmp += (targetAmp - this.strideAmp) * (1 - Math.exp(-dt * 10));
    const p = Math.sin(this.stride) * this.strideAmp;
    this.legs[0].setRotation(p * 0.5);
    this.legs[1].setRotation(-p * 0.5);
    this.charBody.setY(-Math.abs(Math.sin(this.stride)) * 2.5 * this.strideAmp);
  }

  litterScreenX(index: number): number {
    const piece = this.litter[index];
    return piece ? this.world.x + piece.x : Number.POSITIVE_INFINITY;
  }

  hideLitter(index: number): void {
    this.litter[index]?.setVisible(false);
  }
}

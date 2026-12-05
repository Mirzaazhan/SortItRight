import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { ACCENT, DANGER, DANGER_HEX, EMOJI_FONT, H, INK, INK_HEX, RULES, W, WARN } from '../config';
import { loc, t } from '../i18n/i18n';
import { BINS, binById, binIndex, colorNumber, itemsForLevel, type Bin, type Item } from '../data/items';
import { ScoreSystem, type AttemptResult } from '../systems/ScoreSystem';
import { GardenSystem } from '../systems/GardenSystem';
import { Lifeline } from '../systems/Lifeline';
import { shuffle } from '../systems/shuffle';
import { sfx } from '../audio/sfx';
import { BinView, Button, drawPanel, itemVisual, muteButton } from '../ui/ui';
import { GardenView } from '../view/GardenView';
import type { ResultsData } from './ResultsScene';
import { levelInfo, type Mode } from '../data/levels';

type Phase = 'walking' | 'awaiting' | 'busy' | 'ending';

const ITEM_X = W / 2;
const ITEM_Y = 236;
const BIN_Y = 678;
const BIN_PITCH = 72;
const DROP_TOP = 596;
const STOP_X = 205;
/** How closely the dragged item trails the finger (time constant in ms; lower = tighter). */
const DRAG_LAG_MS = 28;

export interface GameData {
  level?: number;
  mode?: Mode;
}

/**
 * Core loop (spec section 3): walk, item pops up, drag (or tap item, then tap bin) into one of
 * five bins, feedback, garden heals. Rules come from ScoreSystem / GardenSystem / Lifeline.
 */
export class GameScene extends BaseScene {
  private level = 1;
  private mode: Mode = 'normal';
  private items: Item[] = [];
  private index = -1;
  private phase: Phase = 'walking';
  private elapsed = 0;
  private score!: ScoreSystem;
  private gardenSys!: GardenSystem;
  private lifeline!: Lifeline;
  private garden!: GardenView;
  private bins: BinView[] = [];
  private current: Phaser.GameObjects.Container | null = null;
  private namePill: Phaser.GameObjects.Container | null = null;
  private hintText!: Phaser.GameObjects.Text;
  private askButton!: Button;
  private hearts: Phaser.GameObjects.Text[] = [];
  private comboText!: Phaser.GameObjects.Text;
  private dragging = false;
  private readonly dragTarget = { x: 0, y: 0 };
  private selected = false;
  private hoverBin = -1;
  private pulse?: Phaser.Tweens.Tween;
  private interactedOnce = false;

  constructor() {
    super('Game');
  }

  create(data: GameData): void {
    this.initBase();
    this.level = levelInfo(data?.level ?? 1).level;
    this.mode = data?.mode === 'hardcore' ? 'hardcore' : 'normal';
    this.items = shuffle(itemsForLevel(this.level));
    this.score = new ScoreSystem({
      lives: RULES.lives,
      speedBonusMs: RULES.speedBonusMs,
      hardcore: this.mode === 'hardcore',
    });
    this.gardenSys = new GardenSystem(this.items.length);
    this.lifeline = new Lifeline(RULES.lifelines);
    this.index = -1;
    this.phase = 'walking';
    this.current = null;
    this.namePill = null;
    this.dragging = false;
    this.selected = false;
    this.hoverBin = -1;
    this.interactedOnce = false;
    this.hearts = [];
    this.bins = [];

    this.garden = new GardenView(this, this.items, levelInfo(this.level).theme);
    this.buildBins();
    this.buildAskButton();
    this.buildHud();

    this.hintText = this.txt(ITEM_X, 372, '', {
      fontSize: '16px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: INK_HEX,
      strokeThickness: 5,
      align: 'center',
    })
      .setOrigin(0.5)
      .setDepth(5);
    this.bind(() => this.updateHint());

    this.input.dragDistanceThreshold = 6;

    // Quiet garden ambience: chirps get more frequent and louder as the garden heals.
    this.time.addEvent({
      delay: 1400,
      loop: true,
      callback: () => {
        const c = this.gardenSys.cleanliness / 100;
        if (Math.random() < 0.2 + 0.7 * c) sfx.chirp(c);
      },
    });

    // Pause automatically when the phone switches away from the browser.
    const onHidden = () => this.openPause();
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden));

    // Dev-only hook for automated play-testing; stripped from production builds.
    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__sir = {
        bin: () => this.items[this.index]?.bin,
        binIndex: () => (this.items[this.index] ? binIndex(this.items[this.index].bin) : -1),
        phase: () => this.phase,
        score: () => this.score.score,
      };
    }

    this.nextItem();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50);
    this.garden.update(dt);
    if (this.phase === 'walking') {
      if (this.garden.walk(dt, this.garden.litterScreenX(this.index) - STOP_X)) this.popItem();
    } else if (this.phase === 'awaiting') {
      this.elapsed += dt;
    }
    this.followDrag(dt);
  }

  /**
   * The dragged item glides after the finger instead of jumping to each touch event
   * (those arrive unevenly, which looks jittery), and leans a little into the movement.
   */
  private followDrag(dtMs: number): void {
    const c = this.current;
    if (!this.dragging || !c?.scene) return;
    const k = 1 - Math.exp(-dtMs / DRAG_LAG_MS);
    const prevX = c.x;
    c.x += (this.dragTarget.x - c.x) * k;
    c.y += (this.dragTarget.y - c.y) * k;
    const vx = (c.x - prevX) / Math.max(dtMs, 1); // px per ms
    const lean = Phaser.Math.Clamp(vx * 18, -14, 14);
    c.angle += (lean - c.angle) * (1 - Math.exp(-dtMs / 60));
  }

  // ---------- building ----------

  private buildBins(): void {
    this.add.rectangle(W / 2, (DROP_TOP + H) / 2 - 4, W, H - DROP_TOP + 8, 0xd9cfb8).setStrokeStyle(3, INK);
    BINS.forEach((bin, i) => {
      const view = new BinView(this, bin, BIN_PITCH / 2 + i * BIN_PITCH, BIN_Y);
      view.container.on('pointerup', () => this.onBinTap(i));
      this.bins.push(view);
    });
  }

  private buildAskButton(): void {
    this.askButton = new Button(this, W / 2, 560, () => `📞 ${t('game.askShe', { n: this.lifeline.remaining })}`, () => this.askShe(), {
      w: 190,
      h: 48,
      fill: WARN,
      color: INK_HEX,
      fontSize: 17,
      radius: 24,
    });
    this.askButton.setDepth(4);
  }

  private buildHud(): void {
    const bar = this.add.graphics().setDepth(10);
    bar.fillStyle(0xfffaf0, 0.92).fillRect(0, 0, W, 58);
    bar.lineStyle(3, INK, 1).lineBetween(0, 58, W, 58);

    const pause = this.add.container(30, 29).setDepth(11);
    const pg = this.add.graphics();
    pg.fillStyle(0xffffff, 1).fillCircle(0, 0, 21).lineStyle(3, INK, 1).strokeCircle(0, 0, 21);
    pg.fillStyle(INK, 1).fillRoundedRect(-8, -9, 6, 18, 2).fillRoundedRect(2, -9, 6, 18, 2);
    pause.add(pg).setSize(48, 48).setInteractive({ useHandCursor: true });
    pause.on('pointerup', () => {
      sfx.play('tap');
      this.openPause();
    });

    this.txt(62, 8, () => t('hud.score', { n: this.score.score }), { fontSize: '19px', fontStyle: 'bold' })
      .setDepth(11)
      .setName('score');
    this.comboText = this.txt(62, 32, '', { fontSize: '15px', fontStyle: 'bold', color: '#c05a00' }).setDepth(11);

    for (let i = 0; i < RULES.lives; i++) {
      this.hearts.push(
        this.txt(244 + i * 24, 18, '♥', { fontSize: '24px', color: DANGER_HEX, fontStyle: 'bold' }).setOrigin(0.5).setDepth(11),
      );
    }
    this.txt(268, 44, () => t('hud.progress', { n: Math.min(this.items.length, this.index + 1), total: this.items.length }), {
      fontSize: '14px',
      color: '#40584a',
    })
      .setOrigin(0.5)
      .setName('progress')
      .setDepth(11);

    muteButton(this, 332, 29).setDepth(11);

    // Hardcore runs are labelled clearly the whole time.
    if (this.mode === 'hardcore') {
      const pill = this.add.graphics().setDepth(11);
      const label = this.txt(W / 2, 78, () => `☠ ${t('hud.hardcore')}`, {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
      })
        .setOrigin(0.5)
        .setDepth(11);
      this.bind(() => {
        if (!pill.scene) return;
        pill.clear();
        drawPanel(pill, W / 2, 78, label.width + 24, 26, DANGER, 13, 2);
      });
    }
    this.refreshHud();
  }

  private refreshHud(): void {
    (this.children.getByName('score') as Phaser.GameObjects.Text).setText(t('hud.score', { n: this.score.score }));
    (this.children.getByName('progress') as Phaser.GameObjects.Text).setText(
      t('hud.progress', { n: Math.min(this.items.length, this.index + 1), total: this.items.length }),
    );
    this.comboText.setText(this.score.streak >= 2 ? t('hud.combo', { n: this.score.streak }) : '');
    this.hearts.forEach((h, i) => h.setColor(i < this.score.lives ? DANGER_HEX : '#b9b9b9'));
    this.askButton.label.setText(`📞 ${t('game.askShe', { n: this.lifeline.remaining })}`);
    this.askButton.setEnabled(this.lifeline.canUse && this.phase === 'awaiting');
  }

  private updateHint(): void {
    if (!this.hintText?.scene) return;
    if (this.phase !== 'awaiting') this.hintText.setText('');
    else if (this.selected) this.hintText.setText(t('game.tapBin'));
    else if (!this.interactedOnce && this.index === 0) this.hintText.setText(t('game.dragHint'));
    else this.hintText.setText('');
  }

  // ---------- flow ----------

  private setPhase(phase: Phase): void {
    this.phase = phase;
    this.refreshHud();
    this.updateHint();
  }

  private nextItem(): void {
    this.index++;
    if (this.index >= this.items.length) {
      this.finish(true);
      return;
    }
    this.garden.setWalking(true);
    this.setPhase('walking');
  }

  private popItem(): void {
    const item = this.items[this.index];
    this.garden.setWalking(false);
    this.setPhase('busy');
    this.score.beginItem(item);
    this.elapsed = 0;

    const startX = this.garden.litterScreenX(this.index);
    this.garden.hideLitter(this.index);
    const c = itemVisual(this, item, 112);
    c.setPosition(startX, GardenView.LITTER_Y).setScale(0.4).setDepth(6);
    this.current = c;
    sfx.play('pop');

    this.namePill = this.add.container(ITEM_X, ITEM_Y + 86).setDepth(6).setAlpha(0);
    const pillBg = this.add.graphics();
    const name = this.txt(0, 0, () => loc(item.name), {
      fontSize: '19px',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 280 },
    }).setOrigin(0.5);
    this.namePill.add([pillBg, name]);
    this.bind(() => {
      if (!pillBg.scene) return;
      pillBg.clear();
      drawPanel(pillBg, 0, 0, Math.min(320, name.width + 32), name.height + 14, 0xffffff, 14, 3);
    });

    this.tweens.add({
      targets: c,
      x: ITEM_X,
      y: ITEM_Y,
      scale: 1,
      duration: 320,
      ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({ targets: this.namePill, alpha: 1, duration: 150 });
        this.makeInteractive(c);
        this.setPhase('awaiting');
      },
    });
  }

  private makeInteractive(c: Phaser.GameObjects.Container): void {
    c.setInteractive({ draggable: true, useHandCursor: true });
    this.input.setDraggable(c);
    c.on('dragstart', () => {
      if (this.phase !== 'awaiting') return;
      this.dragTarget.x = c.x;
      this.dragTarget.y = c.y;
      this.dragging = true;
      this.interactedOnce = true;
      this.setSelected(false);
      this.tweens.killTweensOf(c); // e.g. a snap-back still running from the last drag
      this.tweens.add({ targets: c, scale: 0.85, duration: 80 });
    });
    c.on('drag', (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
      if (!this.dragging) return;
      this.dragTarget.x = dragX;
      this.dragTarget.y = dragY;
      this.setHoverBin(this.binAt(pointer.worldX, pointer.worldY));
    });
    c.on('dragend', (pointer: Phaser.Input.Pointer) => {
      if (!this.dragging) return;
      this.dragging = false;
      const target = this.binAt(pointer.worldX, pointer.worldY);
      this.setHoverBin(-1);
      if (target >= 0 && this.phase === 'awaiting') {
        this.drop(target);
      } else {
        this.tweens.add({ targets: c, x: ITEM_X, y: ITEM_Y, scale: 1, angle: 0, duration: 260, ease: 'Back.easeOut' });
      }
    });
    c.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.dragging || this.phase !== 'awaiting') return;
      if (pointer.getDistance() > 8 * this.cameras.main.zoom) return; // was a drag, not a tap
      this.interactedOnce = true;
      sfx.play('tap');
      this.setSelected(!this.selected);
    });
  }

  private setSelected(on: boolean): void {
    this.selected = on;
    this.pulse?.stop();
    this.pulse = undefined;
    if (this.current?.scene) {
      if (on) {
        this.current.setScale(1);
        this.pulse = this.tweens.add({ targets: this.current, scale: 1.1, duration: 380, yoyo: true, repeat: -1 });
      } else {
        this.current.setScale(1);
      }
    }
    this.bins.forEach((b) => b.setGlow(false));
    this.updateHint();
  }

  /** Bin index under a point; generous areas so the item snaps to the nearest bin. */
  private binAt(x: number, y: number): number {
    if (y < DROP_TOP) return -1;
    return Phaser.Math.Clamp(Math.floor(x / BIN_PITCH), 0, BINS.length - 1);
  }

  private setHoverBin(i: number): void {
    if (i === this.hoverBin) return;
    if (this.hoverBin >= 0) this.bins[this.hoverBin].setHover(false);
    if (i >= 0) this.bins[i].setHover(true);
    this.hoverBin = i;
  }

  private onBinTap(i: number): void {
    if (this.phase !== 'awaiting' || this.dragging || !this.selected) return;
    this.drop(i);
  }

  private drop(binIdx: number): void {
    const item = this.items[this.index];
    const bin = BINS[binIdx];
    this.setSelected(false);
    this.setPhase('busy');
    const res = this.score.attempt(bin.id, this.elapsed);
    this.refreshHud();
    if (res.correct) {
      this.swallow(binIdx, res.delta, false, res);
    } else {
      this.wrong(item, binIdx, res);
    }
  }

  /** Item goes into the bin, points, garden heals, walk resumes. */
  private swallow(binIdx: number, delta: number, auto: boolean, res: AttemptResult): void {
    const view = this.bins[binIdx];
    const c = this.current!;
    view.open();
    if (!auto) {
      sfx.play('correct');
      if (this.score.streak >= 3) sfx.play('combo');
      this.floatText(view.x, view.topY - 16, `+${delta}`, '#1f7a3a');
      if (res.speedBonus) this.sparkle(view.x, view.topY);
    }
    this.namePill?.destroy();
    this.namePill = null;
    this.tweens.chain({
      targets: c,
      tweens: [
        { x: view.x, y: view.topY - 30, scale: 0.55, angle: 0, duration: 170, ease: 'Sine.easeOut' },
        { y: view.topY + 10, scale: 0.12, alpha: 0.2, duration: 150, ease: 'Sine.easeIn' },
      ],
      onComplete: () => {
        c.destroy();
        this.current = null;
        view.close();
        view.setGlow(false);
        const stages = this.gardenSys.itemSorted();
        this.garden.setCleanliness(this.gardenSys.cleanliness);
        stages.forEach((s) => this.garden.applyStage(s));
        this.time.delayedCall(350, () => {
          if (res.gameOver) this.finish(false);
          else this.nextItem();
        });
      },
    });
  }

  private wrong(item: Item, binIdx: number, res: AttemptResult): void {
    const view = this.bins[binIdx];
    const c = this.current!;
    sfx.play('wrong');
    view.shake();
    if (res.delta < 0) this.floatText(view.x, view.topY - 16, `${res.delta}`, DANGER_HEX);
    if (res.lifeLost) {
      sfx.play('lifeLost');
      const heart = this.hearts[this.score.lives];
      if (heart) this.tweens.add({ targets: heart, scale: 1.8, duration: 150, yoyo: true });
      this.cameras.main.shake(180, 0.004);
    }
    this.tweens.chain({
      targets: c,
      tweens: [
        { x: view.x, y: view.topY - 24, scale: 0.6, angle: 0, duration: 140 },
        { x: ITEM_X, y: ITEM_Y, scale: 1, duration: 420, ease: 'Bounce.easeOut' },
      ],
      onComplete: () => this.showFeedback(item, BINS[binIdx], res),
    });
  }

  /** Feedback card: stays until OK is tapped, so slow readers are not rushed. */
  private showFeedback(item: Item, chosen: Bin, res: AttemptResult): void {
    const layer = this.add.container(0, 0).setDepth(20);
    const blocker = this.add.rectangle(W / 2, H / 2, W, H, INK, 0.45).setInteractive();
    const card = this.add.graphics();
    const correct = binById(item.bin);

    const title = this.txt(W / 2, 0, () => t('feedback.notThisBin', { bin: loc(chosen.label) }), {
      fontSize: '20px',
      fontStyle: 'bold',
      color: DANGER_HEX,
      align: 'center',
      wordWrap: { width: 280 },
    }).setOrigin(0.5, 0);
    const icon = itemVisual(this, item, 64);
    const name = this.txt(W / 2, 0, () => loc(item.name), {
      fontSize: '17px',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 280 },
    }).setOrigin(0.5, 0);
    const why = this.txt(W / 2, 0, () => loc(item.why), {
      fontSize: '17px',
      align: 'center',
      wordWrap: { width: 280 },
      lineSpacing: 2,
    }).setOrigin(0.5, 0);
    const parts: Phaser.GameObjects.GameObject[] = [blocker, card, title, icon, name, why];

    let life: Phaser.GameObjects.Text | null = null;
    if (res.lifeLost) {
      life = this.txt(W / 2, 0, () => `♥ ${t('feedback.lifeLost')}`, {
        fontSize: '15px',
        fontStyle: 'bold',
        color: DANGER_HEX,
        align: 'center',
        wordWrap: { width: 280 },
      }).setOrigin(0.5, 0);
      parts.push(life);
    }

    // After the 2nd wrong try (or any scheduled-waste mistake) show the correct bin.
    let answer: Phaser.GameObjects.Container | null = null;
    let tryAgain: Phaser.GameObjects.Text | null = null;
    let answerLabel: Phaser.GameObjects.Text | null = null;
    let answerBg: Phaser.GameObjects.Graphics | null = null;
    if (res.autoSort) {
      answer = this.add.container(W / 2, 0);
      answerBg = this.add.graphics();
      answerLabel = this.txt(0, 0, () => `${t('feedback.goesIn')} ${loc(correct.label)}`, {
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: 250 },
      }).setOrigin(0.5);
      answer.add([answerBg, answerLabel]);
      parts.push(answer);
    } else {
      tryAgain = this.txt(W / 2, 0, () => t('feedback.tryAgain'), {
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#1f7a3a',
      }).setOrigin(0.5, 0);
      parts.push(tryAgain);
    }

    const ok = new Button(this, W / 2, 0, () => t('feedback.ok'), () => close(), { w: 160, h: 52, fill: ACCENT });
    parts.push(ok);
    layer.add(parts);

    const layout = () => {
      if (!card.scene) return;
      const gap = 12;
      const blocks: Array<{ h: number; place: (y: number) => void }> = [
        { h: title.height, place: (y) => title.setY(y) },
        { h: 64, place: (y) => icon.setPosition(W / 2, y + 32) },
        { h: name.height, place: (y) => name.setY(y) },
        { h: why.height, place: (y) => why.setY(y) },
      ];
      if (life) {
        const l = life;
        blocks.push({ h: l.height, place: (y) => l.setY(y) });
      }
      if (answer && answerLabel && answerBg) {
        const a = answer;
        const al = answerLabel;
        const bg = answerBg;
        const h = al.height + 18;
        blocks.push({
          h,
          place: (y) => {
            a.setY(y + h / 2);
            bg.clear();
            drawPanel(bg, 0, 0, Math.min(290, al.width + 36), h, colorNumber(correct.color), 12, 3);
          },
        });
      }
      if (tryAgain) {
        const ta = tryAgain;
        blocks.push({ h: ta.height, place: (y) => ta.setY(y) });
      }
      blocks.push({ h: 52, place: (y) => ok.setY(y + 26) });
      const contentH = blocks.reduce((s, b) => s + b.h, 0) + gap * (blocks.length - 1);
      const cardH = contentH + 40;
      const top = Math.max(70, H / 2 - 40 - cardH / 2);
      card.clear();
      drawPanel(card, W / 2, top + cardH / 2, 324, cardH, 0xfffaf0, 20, 4);
      card.fillStyle(DANGER, 1).fillRoundedRect(W / 2 - 162, top, 324, 10, { tl: 20, tr: 20, bl: 0, br: 0 });
      let y = top + 22;
      for (const b of blocks) {
        b.place(y);
        y += b.h + gap;
      }
    };
    this.bind(layout);

    layer.setAlpha(0);
    this.tweens.add({ targets: layer, alpha: 1, duration: 150 });

    const close = () => {
      layer.destroy();
      if (res.autoSort) {
        this.autoSort(item);
      } else {
        this.setPhase('awaiting');
      }
    };
  }

  /** Correct bin glows and the item flies into it; no points for this item. */
  private autoSort(item: Item): void {
    const idx = binIndex(item.bin);
    const view = this.bins[idx];
    view.setGlow(true);
    this.time.delayedCall(450, () => {
      this.swallow(idx, 0, true, {
        correct: true,
        delta: 0,
        speedBonus: false,
        autoSort: true,
        lifeLost: false,
        gameOver: this.score.isGameOver,
      });
    });
  }

  // ---------- Ask SHE: STOP · CALL · WAIT ----------

  private askShe(): void {
    if (this.phase !== 'awaiting' || !this.lifeline.use()) return;
    const item = this.items[this.index];
    this.score.useLifeline();
    this.interactedOnce = true;
    this.setSelected(false);
    this.setPhase('busy');
    sfx.play('ring');

    const layer = this.add.container(0, 0).setDepth(20);
    const blocker = this.add.rectangle(W / 2, H / 2, W, H, INK, 0.55).setInteractive();
    layer.add(blocker);

    const signs: Array<{ emoji: string; key: 'lifeline.stop' | 'lifeline.call' | 'lifeline.wait'; color: number }> = [
      { emoji: '✋', key: 'lifeline.stop', color: DANGER },
      { emoji: '📞', key: 'lifeline.call', color: ACCENT },
      { emoji: '⏳', key: 'lifeline.wait', color: WARN },
    ];
    signs.forEach((s, i) => {
      const x = 70 + i * 110;
      const sign = this.add.container(x, 230).setScale(0);
      const g = this.add.graphics();
      if (i === 0) {
        const pts: Phaser.Math.Vector2[] = [];
        for (let k = 0; k < 8; k++) {
          const a = Math.PI / 8 + (k * Math.PI) / 4;
          pts.push(new Phaser.Math.Vector2(Math.cos(a) * 44, Math.sin(a) * 44));
        }
        g.fillStyle(s.color, 1).fillPoints(pts, true).lineStyle(4, 0xffffff, 1).strokePoints(pts, true);
      } else if (i === 1) {
        g.fillStyle(s.color, 1).fillCircle(0, 0, 42).lineStyle(4, 0xffffff, 1).strokeCircle(0, 0, 42);
      } else {
        g.fillStyle(s.color, 1).fillRoundedRect(-40, -40, 80, 80, 12).lineStyle(4, INK, 1).strokeRoundedRect(-40, -40, 80, 80, 12);
      }
      const e = this.txt(0, 0, s.emoji, { fontFamily: EMOJI_FONT, fontSize: '34px' }).setOrigin(0.5).setPadding(4);
      const label = this.txt(0, 62, () => t(s.key), {
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: INK_HEX,
        strokeThickness: 5,
      }).setOrigin(0.5);
      sign.add([g, e, label]);
      layer.add(sign);
      this.tweens.add({
        targets: sign,
        scale: 1,
        duration: 300,
        delay: i * 650,
        ease: 'Back.easeOut',
        onStart: () => (i > 0 ? sfx.play('tap') : undefined),
      });
    });

    this.time.delayedCall(3 * 650 + 250, () => {
      if (!layer.scene) return;
      const bubbleBox = this.add.graphics();
      const coordinator = this.txt(52, 430, '👷', { fontFamily: EMOJI_FONT, fontSize: '54px' }).setOrigin(0.5).setPadding(6);
      const who = this.txt(52, 480, () => t('lifeline.coordinator'), {
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: 96 },
      }).setOrigin(0.5, 0);
      const hint = this.txt(110, 0, () => loc(item.hint), {
        fontSize: '17px',
        wordWrap: { width: 214 },
        lineSpacing: 2,
      });
      const ok = new Button(this, 218, 0, () => t('lifeline.ok'), () => {
        layer.destroy();
        this.setPhase('awaiting');
      }, { w: 150, h: 50, fill: ACCENT });
      layer.add([bubbleBox, coordinator, who, hint, ok]);
      this.bind(() => {
        if (!bubbleBox.scene) return;
        const h = hint.height + 28;
        const top = 410 - h / 2;
        hint.setY(top + 14);
        bubbleBox.clear();
        drawPanel(bubbleBox, 218, 410, 236, h, 0xffffff, 16, 3);
        bubbleBox.fillStyle(0xffffff, 1).fillTriangle(102, 420, 101, 440, 86, 436);
        ok.setY(410 + h / 2 + 44);
      });
      [bubbleBox, coordinator, who, hint, ok].forEach((o) => (o as unknown as Phaser.GameObjects.Components.Alpha).setAlpha(0));
      this.tweens.add({ targets: [bubbleBox, coordinator, who, hint, ok], alpha: 1, duration: 200 });
    });
  }

  // ---------- pause and end ----------

  private openPause(): void {
    if (this.phase === 'ending' || !this.scene.isActive()) return;
    this.dragging = false;
    this.setHoverBin(-1);
    if (this.current?.scene && this.phase === 'awaiting') this.current.setPosition(ITEM_X, ITEM_Y).setAngle(0).setScale(1);
    this.scene.launch('Pause', { level: this.level, mode: this.mode } satisfies GameData);
    this.scene.pause();
  }

  private finish(completed: boolean): void {
    this.setPhase('ending');
    this.garden.setWalking(false);
    const results: ResultsData = {
      level: this.level,
      mode: this.mode,
      score: this.score.score,
      accuracy: this.score.accuracy,
      missed: this.score.missed.slice(),
      lifelinesUsed: this.lifeline.usedCount,
      lifelinesMax: this.lifeline.max,
      completed,
      total: this.items.length,
    };
    if (completed && this.gardenSys.cleanliness >= 100) {
      this.garden.setWalking(true, true);
      this.garden.celebrate();
      sfx.play('jingle');
      for (let i = 0; i < 6; i++) this.time.delayedCall(i * 160, () => sfx.chirp(1));
      const yay = this.txt(W / 2, 250, () => t('game.beautiful'), {
        fontSize: '40px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: INK_HEX,
        strokeThickness: 8,
      })
        .setOrigin(0.5)
        .setScale(0)
        .setDepth(15);
      this.tweens.add({ targets: yay, scale: 1, duration: 500, ease: 'Back.easeOut' });
      this.time.delayedCall(2600, () => this.scene.start('Results', results));
    } else {
      this.time.delayedCall(700, () => this.scene.start('Results', results));
    }
  }

  // ---------- effects ----------

  private floatText(x: number, y: number, text: string, color: string): void {
    const f = this.txt(x, y, text, {
      fontSize: '22px',
      fontStyle: 'bold',
      color,
      stroke: '#ffffff',
      strokeThickness: 5,
    })
      .setOrigin(0.5)
      .setDepth(12);
    this.tweens.add({ targets: f, y: y - 46, alpha: 0, duration: 900, ease: 'Sine.easeOut', onComplete: () => f.destroy() });
  }

  private sparkle(x: number, y: number): void {
    const p = this.add.particles(x, y, 'dot', {
      speed: { min: 80, max: 180 },
      lifespan: 500,
      scale: { start: 1, end: 0 },
      tint: [0xffe14d, 0xffffff, 0x7fe08a],
      emitting: false,
    });
    p.setDepth(12);
    p.explode(16);
    this.time.delayedCall(700, () => p.destroy());
  }
}

import Phaser from 'phaser';
import type { BaseScene } from '../scenes/BaseScene';
import { ACCENT, EMOJI_FONT, INK, INK_HEX } from '../config';
import { getLanguage, setLanguage, tIn, type Lang } from '../i18n/i18n';
import { sfx } from '../audio/sfx';
import { colorNumber, type Bin, type Item } from '../data/items';

/** Rounded box centred on (x, y) with a thick outline and a drop shadow. */
export function drawPanel(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: number,
  radius = 16,
  outline = 3,
): void {
  g.fillStyle(INK, 0.25).fillRoundedRect(x - w / 2, y - h / 2 + 4, w, h, radius);
  g.fillStyle(fill, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, radius);
  if (outline > 0) g.lineStyle(outline, INK, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, radius);
}

export function darken(color: number, amount = 0.25): number {
  const c = Phaser.Display.Color.IntegerToColor(color);
  return Phaser.Display.Color.GetColor(c.red * (1 - amount), c.green * (1 - amount), c.blue * (1 - amount));
}

export function lerpColor(a: number, b: number, t: number): number {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  return Phaser.Display.Color.GetColor(
    ca.red + (cb.red - ca.red) * t,
    ca.green + (cb.green - ca.green) * t,
    ca.blue + (cb.blue - ca.blue) * t,
  );
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  fill?: number;
  color?: string;
  fontSize?: number;
  radius?: number;
}

/** A rounded button with a live-translated label. Minimum touch target 48 x 48. */
export class Button extends Phaser.GameObjects.Container {
  readonly label: Phaser.GameObjects.Text;
  private readonly bg: Phaser.GameObjects.Graphics;
  private enabled = true;

  constructor(scene: BaseScene, x: number, y: number, label: string | (() => string), onClick: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    const w = Math.max(48, opts.w ?? 220);
    const h = Math.max(48, opts.h ?? 56);
    this.bg = scene.add.graphics();
    drawPanel(this.bg, 0, 0, w, h, opts.fill ?? ACCENT, opts.radius ?? 16);
    this.label = scene
      .txt(0, 0, label, {
        fontSize: `${opts.fontSize ?? 20}px`,
        fontStyle: 'bold',
        color: opts.color ?? '#ffffff',
        align: 'center',
        wordWrap: { width: w - 16 },
      })
      .setOrigin(0.5);
    this.add([this.bg, this.label]);
    this.setSize(w, h);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', () => this.enabled && this.setScale(0.95));
    this.on('pointerout', () => this.setScale(1));
    this.on('pointerup', () => {
      this.setScale(1);
      if (!this.enabled) return;
      sfx.play('tap');
      onClick();
    });
    scene.add.existing(this);
  }

  setEnabled(enabled: boolean): this {
    this.enabled = enabled;
    this.setAlpha(enabled ? 1 : 0.45);
    return this;
  }
}

export interface SegmentOption<K extends string | number> {
  key: K;
  label: () => string;
  /** Disabled options are drawn faded and ignore taps. */
  disabled?: () => boolean;
  /** Fill when selected (default: the accent green). */
  fill?: number;
}

/**
 * A row of joined buttons where one is selected (mode, level, period tabs).
 * Each segment is at least 48 px tall. Returns a setter to change the selection from code.
 */
export function segmented<K extends string | number>(
  scene: BaseScene,
  x: number,
  y: number,
  width: number,
  options: SegmentOption<K>[],
  selected: K,
  onChange: (key: K) => void,
  opts: { h?: number; fontSize?: number } = {},
): { set(key: K): void; refresh(): void } {
  const h = Math.max(48, opts.h ?? 48);
  const segW = width / options.length;
  const g = scene.add.graphics();
  const left = x - width / 2;
  let current = selected;
  const labels = options.map((o, i) =>
    scene
      .txt(left + segW * i + segW / 2, y, o.label, {
        fontSize: `${opts.fontSize ?? 16}px`,
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: segW - 10 },
      })
      .setOrigin(0.5),
  );
  const draw = () => {
    g.clear();
    g.fillStyle(INK, 0.25).fillRoundedRect(left, y - h / 2 + 4, width, h, 14);
    g.fillStyle(0xffffff, 1).fillRoundedRect(left, y - h / 2, width, h, 14);
    options.forEach((o, i) => {
      const active = o.key === current;
      const disabled = o.disabled?.() ?? false;
      if (active) {
        const r = { tl: i === 0 ? 14 : 0, bl: i === 0 ? 14 : 0, tr: i === options.length - 1 ? 14 : 0, br: i === options.length - 1 ? 14 : 0 };
        g.fillStyle(o.fill ?? ACCENT, 1).fillRoundedRect(left + segW * i, y - h / 2, segW, h, r);
      }
      if (i > 0) g.lineStyle(2, INK, 1).lineBetween(left + segW * i, y - h / 2, left + segW * i, y + h / 2);
      labels[i].setColor(active ? '#ffffff' : INK_HEX).setAlpha(disabled ? 0.4 : 1);
    });
    g.lineStyle(3, INK, 1).strokeRoundedRect(left, y - h / 2, width, h, 14);
  };
  options.forEach((o, i) => {
    const zone = scene.add.zone(left + segW * i + segW / 2, y, segW, h).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => {
      if (o.disabled?.() || o.key === current) return;
      sfx.play('tap');
      current = o.key;
      draw();
      onChange(o.key);
    });
  });
  scene.bind(draw);
  return {
    set(key: K) {
      current = key;
      draw();
    },
    refresh: draw,
  };
}

/** EN | BM toggle. Switching updates every bound text immediately. */
export function langToggle(scene: BaseScene, x: number, y: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const make = (lang: Lang, dx: number, left: boolean) => {
    const g = scene.add.graphics();
    const label = scene.txt(dx, 0, tIn(lang, 'lang.short'), { fontSize: '16px', fontStyle: 'bold' }).setOrigin(0.5);
    const zone = scene.add.zone(dx, 0, 52, 48).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => {
      if (getLanguage() !== lang) sfx.play('tap');
      setLanguage(lang);
    });
    c.add([g, label, zone]);
    const r = { tl: left ? 12 : 0, bl: left ? 12 : 0, tr: left ? 0 : 12, br: left ? 0 : 12 };
    scene.bind(() => {
      const active = getLanguage() === lang;
      g.clear();
      g.fillStyle(active ? ACCENT : 0xffffff, 1).fillRoundedRect(dx - 26, -22, 52, 44, r);
      g.lineStyle(3, INK, 1).strokeRoundedRect(dx - 26, -22, 52, 44, r);
      label.setColor(active ? '#ffffff' : INK_HEX);
    });
  };
  make('en', -26, true);
  make('ms', 26, false);
  return c;
}

/** Always-visible mute button (spec section 5). */
export function muteButton(scene: BaseScene, x: number, y: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0xffffff, 1).fillCircle(0, 0, 21);
  g.lineStyle(3, INK, 1).strokeCircle(0, 0, 21);
  const icon = scene.txt(0, 1, '', { fontFamily: EMOJI_FONT, fontSize: '20px' }).setOrigin(0.5);
  const refresh = (muted: boolean) => icon.scene && icon.setText(muted ? '🔇' : '🔊');
  refresh(sfx.muted);
  const unsubscribe = sfx.onMuteChange(refresh);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
  c.add([g, icon]);
  c.setSize(48, 48).setInteractive({ useHandCursor: true });
  c.on('pointerup', () => {
    sfx.toggleMuted();
    sfx.play('tap');
  });
  return c;
}

/** Item picture: final sprite if loaded, otherwise a placeholder emoji badge. */
export function itemVisual(scene: BaseScene, item: Item, size = 96): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const key = `item:${item.id}`;
  if (scene.textures.exists(key)) {
    const img = scene.add.image(0, 0, key);
    img.setScale(size / Math.max(img.width, img.height));
    c.add(img);
  } else {
    const g = scene.add.graphics();
    g.fillStyle(INK, 0.2).fillCircle(0, 4, size / 2);
    g.fillStyle(0xffffff, 1).fillCircle(0, 0, size / 2);
    g.lineStyle(Math.max(2, size / 24), INK, 1).strokeCircle(0, 0, size / 2);
    const emoji = scene
      .txt(0, size * 0.03, item.placeholder, { fontFamily: EMOJI_FONT, fontSize: `${Math.round(size * 0.55)}px` })
      .setOrigin(0.5)
      .setPadding(4);
    c.add([g, emoji]);
  }
  c.setSize(size, size);
  return c;
}

/** One of the five bins, with colour, icon and label. Never depends on language for colour or icon. */
export class BinView {
  static readonly WIDTH = 70;
  readonly container: Phaser.GameObjects.Container;
  private readonly lid: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private glowTween?: Phaser.Tweens.Tween;

  constructor(private readonly scene: BaseScene, readonly bin: Bin, readonly x: number, readonly y: number) {
    const color = colorNumber(bin.color);
    const c = scene.add.container(x, y);
    this.container = c;

    this.glow = scene.add.graphics();
    this.glow.fillStyle(0xffe14d, 1).fillRoundedRect(-38, -62, 76, 124, 14);
    this.glow.setAlpha(0);

    const body = scene.add.graphics();
    body.fillStyle(INK, 0.25).fillRoundedRect(-33, -44, 66, 104, 8);
    body.fillStyle(color, 1).fillRoundedRect(-33, -46, 66, 104, 8);
    body.lineStyle(3, INK, 1).strokeRoundedRect(-33, -46, 66, 104, 8);

    this.lid = scene.add.graphics();
    this.lid.fillStyle(darken(color, 0.3), 1).fillRoundedRect(-36, -8, 72, 12, 5);
    this.lid.lineStyle(3, INK, 1).strokeRoundedRect(-36, -8, 72, 12, 5);
    this.lid.fillStyle(INK, 1).fillRect(-8, -12, 16, 5);
    this.lid.setPosition(0, -48);

    const badge = scene.add.graphics();
    badge.fillStyle(0xffffff, 1).fillCircle(0, -20, 17);
    badge.lineStyle(2, INK, 1).strokeCircle(0, -20, 17);
    const iconKey = `bin:${bin.id}`;
    const icon = scene.textures.exists(iconKey)
      ? scene.add.image(0, -20, iconKey).setDisplaySize(24, 24)
      : scene.txt(0, -19, bin.placeholderIcon, { fontFamily: EMOJI_FONT, fontSize: '18px' }).setOrigin(0.5).setPadding(3);

    const strip = scene.add.graphics();
    strip.fillStyle(0xffffff, 1).fillRoundedRect(-31, 2, 62, 50, 6);
    const label = scene
      .txt(0, 27, () => bin.label[getLanguage()], {
        fontSize: '14px',
        align: 'center',
        wordWrap: { width: 60 },
        lineSpacing: -2,
      })
      .setOrigin(0.5);
    // Long words ("Aluminium", "Scheduled") must fit the strip at 14 px: tighten spacing just enough.
    scene.bind(() => {
      if (!label.scene) return;
      label.setLetterSpacing(0);
      for (let s = -0.25; label.width > 60 && s >= -1.5; s -= 0.25) label.setLetterSpacing(s);
      if (import.meta.env.DEV && (label.width > 62 || label.height > 50)) {
        console.warn(`Bin label overflow: ${label.text}`, label.width, label.height);
      }
    });

    c.add([this.glow, body, badge, icon, strip, label, this.lid]);
    c.setSize(72, 124);
    c.setInteractive({ useHandCursor: true });
  }

  get topY(): number {
    return this.y - 50;
  }

  setHover(on: boolean): void {
    this.scene.tweens.killTweensOf(this.container);
    this.scene.tweens.add({ targets: this.container, scale: on ? 1.08 : 1, y: on ? this.y - 6 : this.y, duration: 90 });
  }

  open(): void {
    this.scene.tweens.add({ targets: this.lid, y: -62, angle: -25, duration: 120 });
  }

  close(): void {
    this.scene.tweens.add({ targets: this.lid, y: -48, angle: 0, duration: 160, ease: 'Back.easeOut' });
    this.scene.tweens.add({ targets: this.container, scaleY: 0.92, scaleX: 1.06, duration: 90, yoyo: true });
  }

  shake(): void {
    this.scene.tweens.add({
      targets: this.container,
      x: this.x + 5,
      duration: 45,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.container.setX(this.x),
    });
  }

  setGlow(on: boolean): void {
    this.glowTween?.stop();
    this.glowTween = undefined;
    if (on) {
      this.glow.setAlpha(0.9);
      this.glowTween = this.scene.tweens.add({ targets: this.glow, alpha: 0.3, duration: 300, yoyo: true, repeat: -1 });
    } else {
      this.glow.setAlpha(0);
    }
  }
}

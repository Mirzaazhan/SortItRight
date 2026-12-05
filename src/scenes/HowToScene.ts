import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { ACCENT, DANGER, EMOJI_FONT, INK, W } from '../config';
import { t, type StringKey } from '../i18n/i18n';
import { Button, drawPanel } from '../ui/ui';

/** One screen, three pictures: drag to bin, wrong answers explain, Ask SHE when unsure. */
export class HowToScene extends BaseScene {
  constructor() {
    super('HowTo');
  }

  create(): void {
    this.initBase();
    this.cameras.main.setBackgroundColor('#eaf6e3');

    new Button(this, 44, 34, () => t('common.back'), () => this.scene.start('Title'), {
      w: 76,
      h: 48,
      fontSize: 15,
      fill: 0xffffff,
      color: '#1d2b22',
      radius: 12,
    });
    this.txt(W / 2 + 30, 34, () => t('howto.title'), { fontSize: '24px', fontStyle: 'bold' }).setOrigin(0.5);

    const rows: Array<[StringKey, (c: Phaser.GameObjects.Container) => void]> = [
      ['howto.step1', (c) => this.pictureDrag(c)],
      ['howto.step2', (c) => this.pictureWhy(c)],
      ['howto.step3', (c) => this.pictureAsk(c)],
    ];
    rows.forEach(([key, draw], i) => {
      const y = 160 + i * 160;
      const card = this.add.graphics();
      drawPanel(card, W / 2, y, 336, 144, 0xffffff, 18);
      const pic = this.add.container(72, y);
      draw(pic);
      this.txt(140, y, () => t(key), {
        fontSize: '16px',
        wordWrap: { width: 196 },
        lineSpacing: 2,
      }).setOrigin(0, 0.5);
    });

    new Button(this, W / 2, 672, () => t('howto.go'), () => this.scene.start('LevelSelect'), {
      w: 240,
      h: 60,
      fontSize: 24,
      fill: ACCENT,
    });
  }

  private pictureDrag(c: Phaser.GameObjects.Container): void {
    const g = this.add.graphics();
    g.fillStyle(0xf08a1c, 1).fillRoundedRect(8, 0, 40, 50, 6);
    g.lineStyle(3, INK, 1).strokeRoundedRect(8, 0, 40, 50, 6);
    g.lineStyle(3, INK, 1).beginPath().moveTo(-24, -14).lineTo(18, -14).strokePath();
    g.fillStyle(INK, 1).fillTriangle(16, -22, 30, -14, 16, -6);
    const item = this.txt(-34, -18, '🥫', { fontFamily: EMOJI_FONT, fontSize: '30px' }).setOrigin(0.5).setPadding(4);
    const hand = this.txt(-18, 6, '👆', { fontFamily: EMOJI_FONT, fontSize: '24px' }).setOrigin(0.5).setPadding(4);
    c.add([g, item, hand]);
    this.tweens.add({ targets: [item, hand], x: '+=34', duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private pictureWhy(c: Phaser.GameObjects.Container): void {
    const g = this.add.graphics();
    drawPanel(g, 0, 6, 92, 70, 0xfff7e0, 10, 3);
    g.fillStyle(DANGER, 1).fillCircle(0, -26, 16);
    g.lineStyle(3, INK, 1).strokeCircle(0, -26, 16);
    g.lineStyle(4, 0xffffff, 1);
    g.beginPath().moveTo(-6, -32).lineTo(6, -20).moveTo(6, -32).lineTo(-6, -20).strokePath();
    g.lineStyle(4, 0xb7a98a, 1);
    [6, 18, 30].forEach((y, i) => g.beginPath().moveTo(-34, y).lineTo(i === 2 ? 10 : 34, y).strokePath());
    c.add(g);
  }

  private pictureAsk(c: Phaser.GameObjects.Container): void {
    const g = this.add.graphics();
    drawPanel(g, 0, 22, 96, 34, 0xffe14d, 17, 3);
    const phone = this.txt(-30, 22, '📞', { fontFamily: EMOJI_FONT, fontSize: '18px' }).setOrigin(0.5).setPadding(3);
    const she = this.txt(0, -22, '👷', { fontFamily: EMOJI_FONT, fontSize: '40px' }).setOrigin(0.5).setPadding(4);
    const label = this.txt(10, 22, 'SHE', { fontSize: '16px', fontStyle: 'bold' }).setOrigin(0.5);
    c.add([g, phone, she, label]);
    this.tweens.add({ targets: phone, angle: 15, duration: 90, yoyo: true, repeat: -1, repeatDelay: 900 });
  }
}

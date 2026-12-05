import { BaseScene } from './BaseScene';
import { ACCENT, EMOJI_FONT, INK, W } from '../config';
import { t } from '../i18n/i18n';
import { BINS } from '../data/items';
import { BinView, Button, langToggle, muteButton } from '../ui/ui';
import { leaderboard } from '../services/leaderboard';

/** Title: Play, How to play, EN | BM toggle, mute. (Leaderboard arrives in Phase 2.) */
export class TitleScene extends BaseScene {
  constructor() {
    super('Title');
  }

  create(): void {
    this.initBase();
    this.cameras.main.setBackgroundColor('#bfe7ff');

    // Simple garden backdrop.
    this.add.ellipse(80, 470, 360, 200, 0x74c25e).setStrokeStyle(3, INK);
    this.add.ellipse(300, 480, 320, 180, 0x5fb54c).setStrokeStyle(3, INK);
    this.add.rectangle(W / 2, 620, W, 240, 0x7fcf62);

    muteButton(this, 30, 32);
    langToggle(this, 300, 32);

    this.txt(W / 2, 150, () => t('game.title'), {
      fontSize: '42px',
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#1d2b22',
      strokeThickness: 8,
      align: 'center',
    }).setOrigin(0.5);
    this.txt(W / 2, 205, () => t('game.tagline'), {
      fontSize: '18px',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 320 },
    }).setOrigin(0.5);

    // Decorative bins with bobbing litter.
    BINS.forEach((bin, i) => {
      const v = new BinView(this, bin, 36 + i * 72, 400);
      v.container.disableInteractive();
    });
    ['🧻', '📰', '🥫', '🍾', '🔋'].forEach((e, i) => {
      const s = this.txt(36 + i * 72, 300, e, { fontFamily: EMOJI_FONT, fontSize: '28px' }).setOrigin(0.5).setPadding(4);
      this.tweens.add({ targets: s, y: 290, duration: 700 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    });

    // The leaderboard button only appears when the build has Supabase settings (see README).
    const withBoard = leaderboard.enabled;
    const playY = withBoard ? 510 : 548;
    new Button(this, W / 2, playY, () => t('title.play'), () => this.scene.start('LevelSelect'), {
      w: 240,
      h: 64,
      fontSize: 26,
      fill: ACCENT,
    });
    new Button(this, W / 2, playY + 74, () => t('title.howto'), () => this.scene.start('HowTo'), {
      w: 240,
      h: 54,
      fontSize: 20,
      fill: 0xffffff,
      color: '#1d2b22',
    });
    if (withBoard) {
      new Button(this, W / 2, playY + 138, () => `🏆 ${t('title.leaderboard')}`, () => this.scene.start('Leaderboard', {}), {
        w: 240,
        h: 54,
        fontSize: 20,
        fill: 0xf2c230,
        color: '#1d2b22',
      });
    }

    this.txt(W / 2, 710, () => t('game.draftNote'), { fontSize: '14px', color: '#2c4a36', align: 'center' }).setOrigin(0.5);
  }
}

import { BaseScene } from './BaseScene';
import { DANGER, DANGER_HEX, EMOJI_FONT, W } from '../config';
import { t } from '../i18n/i18n';
import { sfx } from '../audio/sfx';
import { LEVELS, hardcoreUnlocked, itemCount, loadBest, type Mode } from '../data/levels';
import { load, save } from '../storage';
import { Button, drawPanel, langToggle, muteButton, segmented } from '../ui/ui';
import type { GameData } from './GameScene';

const CARD_W = 316;
const CARD_H = 104;

/** Level select (spec section 5, screen 4): three levels, Normal / Hardcore switch. */
export class LevelSelectScene extends BaseScene {
  private mode: Mode = 'normal';

  constructor() {
    super('LevelSelect');
  }

  create(): void {
    this.initBase();
    this.cameras.main.setBackgroundColor('#bfe7ff');
    const unlocked = hardcoreUnlocked();
    const saved = load<Mode>('mode', 'normal');
    this.mode = unlocked && saved === 'hardcore' ? 'hardcore' : 'normal';

    muteButton(this, 30, 32);
    langToggle(this, 300, 32);
    this.txt(W / 2, 92, () => t('levels.title'), { fontSize: '28px', fontStyle: 'bold' }).setOrigin(0.5);

    // Level cards. Best scores follow the selected mode.
    const bestTexts: Array<() => void> = [];
    LEVELS.forEach((info, i) => {
      const y = 186 + i * (CARD_H + 14);
      const card = this.add.container(W / 2, y);
      const g = this.add.graphics();
      drawPanel(g, 0, 0, CARD_W, CARD_H, 0xffffff, 18);
      const icon = this.txt(-CARD_W / 2 + 44, 0, info.emoji, { fontFamily: EMOJI_FONT, fontSize: '40px' })
        .setOrigin(0.5)
        .setPadding(4);
      const name = this.txt(-CARD_W / 2 + 84, -34, () => t(info.name), {
        fontSize: '17px',
        fontStyle: 'bold',
        wordWrap: { width: CARD_W - 100 },
      });
      const about = this.txt(-CARD_W / 2 + 84, 0, () => `${t(info.about)} · ${t('level.items', { n: itemCount(info.level) })}`, {
        fontSize: '14px',
        color: '#40584a',
        wordWrap: { width: CARD_W - 100 },
      });
      const best = this.txt(-CARD_W / 2 + 84, 0, '', { fontSize: '14px', fontStyle: 'bold', color: '#b8860b' });
      const layout = () => {
        if (!best.scene) return;
        best.setText(t('levels.best', { n: loadBest(info.level, this.mode) }));
        // Stack the lines so longer BM text pushes the rest down instead of overlapping.
        const total = name.height + about.height + best.height + 4;
        name.setY(-total / 2);
        about.setY(-total / 2 + name.height + 2);
        best.setY(-total / 2 + name.height + about.height + 4);
      };
      this.bind(layout);
      bestTexts.push(layout);
      card.add([g, icon, name, about, best]);
      card.setSize(CARD_W, CARD_H).setInteractive({ useHandCursor: true });
      card.on('pointerdown', () => card.setScale(0.97));
      card.on('pointerout', () => card.setScale(1));
      card.on('pointerup', () => {
        card.setScale(1);
        sfx.play('tap');
        this.scene.start('Game', { level: info.level, mode: this.mode } satisfies GameData);
      });
    });

    // Mode switch. Hardcore is locked until a level has been finished once.
    const modeY = 548;
    segmented<Mode>(
      this,
      W / 2,
      modeY,
      280,
      [
        { key: 'normal', label: () => t('mode.normal') },
        { key: 'hardcore', label: () => `${unlocked ? '☠' : '🔒'} ${t('mode.hardcore')}`, disabled: () => !unlocked, fill: DANGER },
      ],
      this.mode,
      (m) => {
        this.mode = m;
        save('mode', m);
        refreshMode();
      },
    );
    const rule = this.txt(W / 2, modeY + 36, '', { fontSize: '14px', align: 'center', wordWrap: { width: 300 } }).setOrigin(0.5, 0);
    const frame = this.add.graphics();
    const refreshMode = () => {
      if (!rule.scene) return;
      const hard = this.mode === 'hardcore';
      rule.setText(!unlocked ? t('mode.locked') : hard ? t('mode.hardcoreRule') : t('mode.normalRule'));
      rule.setColor(hard ? DANGER_HEX : '#40584a').setFontStyle(hard ? 'bold' : 'normal');
      // A red frame around the level cards makes Hardcore impossible to miss.
      frame.clear();
      if (hard) frame.lineStyle(4, DANGER, 1).strokeRoundedRect(14, 124, W - 28, 3 * (CARD_H + 14) + 10, 22);
      bestTexts.forEach((fn) => fn());
    };
    this.bind(refreshMode);

    new Button(this, W / 2, 680, () => t('common.back'), () => this.scene.start('Title'), {
      w: 180,
      h: 52,
      fill: 0xffffff,
      color: '#1d2b22',
    });
  }
}

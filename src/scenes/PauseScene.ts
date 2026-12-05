import { BaseScene } from './BaseScene';
import { ACCENT, H, INK, W } from '../config';
import { t } from '../i18n/i18n';
import { sfx } from '../audio/sfx';
import { Button, drawPanel, langToggle } from '../ui/ui';
import type { GameData } from './GameScene';

/** Pause menu over the paused game: resume, restart, language, sound, quit. */
export class PauseScene extends BaseScene {
  private run: GameData = {};

  constructor() {
    super('Pause');
  }

  create(data: GameData): void {
    this.initBase();
    this.run = { level: data?.level ?? 1, mode: data?.mode ?? 'normal' };

    this.add.rectangle(W / 2, H / 2, W, H, INK, 0.55).setInteractive();
    const panel = this.add.graphics();
    drawPanel(panel, W / 2, 370, 300, 520, 0xfffaf0, 22, 4);

    this.txt(W / 2, 150, () => t('pause.title'), { fontSize: '28px', fontStyle: 'bold' }).setOrigin(0.5);

    new Button(this, W / 2, 222, () => t('pause.resume'), () => this.resume(), { w: 240, h: 58, fill: ACCENT, fontSize: 22 });
    new Button(this, W / 2, 296, () => t('pause.restart'), () => this.scene.start('Game', this.run), {
      w: 240,
      h: 52,
      fill: 0xffffff,
      color: '#1d2b22',
    });

    this.txt(W / 2, 362, () => t('pause.language'), { fontSize: '16px', fontStyle: 'bold' }).setOrigin(0.5);
    langToggle(this, W / 2, 402);

    const sound = new Button(this, W / 2, 476, () => this.soundLabel(), () => sfx.toggleMuted(), {
      w: 240,
      h: 52,
      fill: 0xffffff,
      color: '#1d2b22',
    });
    const unsubscribe = sfx.onMuteChange(() => sound.label.setText(this.soundLabel()));
    this.events.once('shutdown', unsubscribe);

    new Button(this, W / 2, 560, () => t('pause.quit'), () => {
      this.scene.stop('Game');
      this.scene.start('Title');
    }, { w: 240, h: 52, fill: 0xd64545 });
  }

  private soundLabel(): string {
    return t('pause.sound', { state: sfx.muted ? t('sound.off') : t('sound.on') });
  }

  private resume(): void {
    this.scene.resume('Game');
    this.scene.stop();
  }
}

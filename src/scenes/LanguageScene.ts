import { BaseScene } from './BaseScene';
import { ACCENT, EMOJI_FONT, W } from '../config';
import { setLanguage, tIn, type Lang } from '../i18n/i18n';
import { Button } from '../ui/ui';

/** First visit only: pick English or Bahasa Melayu. The choice is saved on the phone. */
export class LanguageScene extends BaseScene {
  constructor() {
    super('Language');
  }

  create(): void {
    this.initBase();
    this.cameras.main.setBackgroundColor('#eaf6e3');

    this.txt(W / 2, 140, '♻️', { fontFamily: EMOJI_FONT, fontSize: '64px' }).setOrigin(0.5).setPadding(6);
    this.txt(W / 2, 228, tIn('en', 'game.title'), { fontSize: '30px', fontStyle: 'bold', color: '#2e8b57' }).setOrigin(0.5);
    this.txt(W / 2, 266, tIn('ms', 'game.title'), { fontSize: '22px', fontStyle: 'bold', color: '#4f6b58' }).setOrigin(0.5);

    this.txt(W / 2, 340, `${tIn('en', 'lang.pick')}\n${tIn('ms', 'lang.pick')}`, {
      fontSize: '18px',
      align: 'center',
      lineSpacing: 6,
    }).setOrigin(0.5);

    const choose = (lang: Lang) => {
      setLanguage(lang);
      this.scene.start('Title');
    };
    new Button(this, W / 2, 440, tIn('en', 'lang.name'), () => choose('en'), { w: 260, h: 64, fill: ACCENT, fontSize: 22 });
    new Button(this, W / 2, 524, tIn('ms', 'lang.name'), () => choose('ms'), { w: 260, h: 64, fill: 0x1f6fd1, fontSize: 22 });
  }
}

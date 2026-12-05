import Phaser from 'phaser';
import { BINS, ITEMS } from '../data/items';
import { defaultLanguage, savedLanguage, setLanguage } from '../i18n/i18n';

/** Loads final art named in items.json (if any), makes small textures, reads saved language. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // Final art is optional: items with "sprite": null use placeholder badges.
    for (const item of ITEMS) {
      if (item.sprite) this.load.image(`item:${item.id}`, `assets/sprites/${item.sprite}`);
    }
    for (const bin of BINS) {
      if (bin.icon) this.load.image(`bin:${bin.id}`, `assets/sprites/${bin.icon}`);
    }
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      console.warn(`Missing sprite ${file.src}; using placeholder`);
    });
  }

  create(): void {
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1).fillEllipse(6, 4, 12, 8);
    g.generateTexture('petal', 12, 8);
    g.clear();
    g.fillStyle(0xffffff, 1).fillCircle(4, 4, 4);
    g.generateTexture('dot', 8, 8);
    g.destroy();

    document.getElementById('boot')?.remove();

    const saved = savedLanguage();
    if (saved) {
      setLanguage(saved, false);
      this.scene.start('Title');
    } else {
      setLanguage(defaultLanguage(), false);
      this.scene.start('Language');
    }
  }
}

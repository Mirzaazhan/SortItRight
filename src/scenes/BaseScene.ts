import Phaser from 'phaser';
import { onLanguageChange } from '../i18n/i18n';
import { FONT, H, INK_HEX, W, Z } from '../config';

export type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

/**
 * Shared scene setup:
 *  - zooms the camera so game code works in 360 x 740 units on a high-resolution canvas;
 *  - keeps text bound to the current language, so switching EN | BM updates every
 *    visible string immediately, mid-run included.
 */
export abstract class BaseScene extends Phaser.Scene {
  private refreshers: Array<() => void> = [];

  protected initBase(): void {
    this.refreshers = [];
    this.cameras.main.setZoom(Z).centerOn(W / 2, H / 2);
    const unsubscribe = onLanguageChange(() => this.refreshers.slice().forEach((fn) => fn()));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsubscribe);
  }

  /** Runs fn now and again whenever the language changes. Returns a remover. */
  bind(fn: () => void): () => void {
    fn();
    this.refreshers.push(fn);
    return () => {
      this.refreshers = this.refreshers.filter((f) => f !== fn);
    };
  }

  /** Adds crisp text. Pass a function to keep it translated live. */
  txt(x: number, y: number, content: string | (() => string), style: TextStyle = {}): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, '', {
      fontFamily: FONT,
      fontSize: '16px',
      color: INK_HEX,
      ...style,
    });
    text.setResolution(Z);
    if (typeof content === 'function') {
      const remove = this.bind(() => {
        if (text.scene) text.setText(content());
      });
      text.once(Phaser.GameObjects.Events.DESTROY, remove);
    } else {
      text.setText(content);
    }
    return text;
  }
}

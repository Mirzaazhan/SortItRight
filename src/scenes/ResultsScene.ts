import { BaseScene } from './BaseScene';
import { ACCENT, DANGER_HEX, W } from '../config';
import { loc, t } from '../i18n/i18n';
import { binById, colorNumber, itemById } from '../data/items';
import { hardcoreUnlocked, levelInfo, loadBest, saveBest, unlockHardcore, type Mode } from '../data/levels';
import { getSrcTag } from '../storage';
import { leaderboard } from '../services/leaderboard';
import { openSubmitForm } from '../ui/submitForm';
import { Button, drawPanel, langToggle } from '../ui/ui';
import type { GameData } from './GameScene';
import type { LeaderboardData } from './LeaderboardScene';

export interface ResultsData {
  level: number;
  mode: Mode;
  score: number;
  accuracy: number;
  missed: string[];
  lifelinesUsed: number;
  lifelinesMax: number;
  completed: boolean;
  total: number;
}

/** Score, accuracy, every missed item with its correct bin, lifelines used, play again, submit score. */
export class ResultsScene extends BaseScene {
  constructor() {
    super('Results');
  }

  create(data: ResultsData): void {
    this.initBase();
    this.cameras.main.setBackgroundColor(data.completed ? '#dff3d6' : '#f3e3d6');
    const info = levelInfo(data.level);
    const hardcore = data.mode === 'hardcore';
    const withBoard = leaderboard.enabled;

    const previousBest = loadBest(data.level, data.mode);
    const newBest = data.score > previousBest;
    if (newBest) saveBest(data.level, data.mode, data.score);
    const justUnlocked = data.completed && !hardcoreUnlocked();
    if (data.completed) unlockHardcore();

    langToggle(this, 300, 32);

    this.txt(W / 2, 74, () => (data.completed ? t(info.complete) : t('results.outOfLives')), {
      fontSize: '28px',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: 240 },
    }).setOrigin(0.5);

    // Score and accuracy tiles.
    const tiles = this.add.graphics();
    drawPanel(tiles, 98, 152, 150, 88, 0xffffff, 16);
    drawPanel(tiles, 262, 152, 150, 88, 0xffffff, 16);
    this.txt(98, 126, () => t('results.score'), { fontSize: '15px', color: '#40584a' }).setOrigin(0.5);
    this.txt(98, 160, String(data.score), { fontSize: '34px', fontStyle: 'bold' }).setOrigin(0.5);
    this.txt(262, 126, () => t('results.accuracy'), { fontSize: '15px', color: '#40584a' }).setOrigin(0.5);
    this.txt(262, 160, `${data.accuracy}%`, { fontSize: '34px', fontStyle: 'bold' }).setOrigin(0.5);

    const bestLine = () => {
      const best = newBest ? `★ ${t('results.newBest')}` : t('results.best', { n: Math.max(previousBest, data.score) });
      return hardcore ? `☠ ${t('mode.hardcore')} · ${best}` : best;
    };
    this.txt(W / 2, 214, bestLine, {
      fontSize: '16px',
      fontStyle: 'bold',
      color: newBest ? '#b8860b' : hardcore ? DANGER_HEX : '#40584a',
    }).setOrigin(0.5);
    if (justUnlocked) {
      this.txt(W / 2, 238, () => `☠ ${t('results.hardcoreUnlocked')}`, { fontSize: '15px', fontStyle: 'bold', color: DANGER_HEX }).setOrigin(0.5);
    }

    // Missed items with their correct bins.
    const listTop = 254;
    const listBottom = withBoard ? 500 : 540;
    const box = this.add.graphics();
    drawPanel(box, W / 2, (listTop + listBottom) / 2, 336, listBottom - listTop, 0xffffff, 16);
    this.txt(28, listTop + 12, () => t('results.missed'), { fontSize: '17px', fontStyle: 'bold' });

    if (data.missed.length === 0) {
      this.txt(W / 2, (listTop + listBottom) / 2 + 10, () => t('results.noMisses'), { fontSize: '17px', color: '#1f7a3a' }).setOrigin(0.5);
    } else {
      const rows = data.missed
        .map((id) => itemById(id))
        .filter((i): i is NonNullable<typeof i> => !!i)
        .map((item) => {
          const bin = binById(item.bin);
          const dot = this.add.circle(36, 0, 8, colorNumber(bin.color)).setStrokeStyle(2, 0x1d2b22);
          const text = this.txt(52, 0, () => `${loc(item.name)} → ${loc(bin.label)}`, {
            fontSize: '15px',
            wordWrap: { width: 270 },
          });
          return { dot, text };
        });
      const more = this.txt(52, 0, '', { fontSize: '15px', color: '#40584a' });
      this.bind(() => {
        let y = listTop + 44;
        let hidden = 0;
        rows.forEach(({ dot, text }) => {
          const fits = hidden === 0 && y + text.height <= listBottom - 30;
          dot.setVisible(fits).setY(y + 9);
          text.setVisible(fits).setY(y);
          if (fits) y += text.height + 8;
          else hidden++;
        });
        more.setText(hidden ? t('results.more', { n: hidden }) : ' ').setY(y).setVisible(hidden > 0);
      });
    }

    const infoTop = listBottom + 12;
    this.txt(W / 2, infoTop, () => t('results.lifelines', { n: data.lifelinesUsed, max: data.lifelinesMax }), {
      fontSize: '15px',
      fontStyle: 'bold',
    }).setOrigin(0.5, 0);
    this.txt(W / 2, infoTop + 22, () => t('results.rule'), {
      fontSize: '14px',
      color: '#40584a',
      align: 'center',
      wordWrap: { width: 320 },
    }).setOrigin(0.5, 0);

    // Leaderboard: submit once per run, with a nickname.
    if (withBoard) {
      let submitted = false;
      const submit: Button = new Button(
        this,
        W / 2,
        618,
        () => (submitted ? t('results.submitted') : `🏆 ${t('results.submit')}`),
        () => {
          if (submitted) return;
          this.input.enabled = false;
          openSubmitForm({
            entry: {
              level: data.level,
              mode: data.mode,
              score: data.score,
              accuracy: data.accuracy,
              src: getSrcTag(),
            },
            summary: () =>
              t('submit.summary', {
                level: t('level.short', { n: data.level }),
                mode: t(hardcore ? 'mode.hardcore' : 'mode.normal'),
                score: data.score,
              }),
            onClose: ({ submitted: ok, viewBoard }) => {
              this.input.enabled = true;
              if (ok) {
                submitted = true;
                submit.label.setText(t('results.submitted'));
                submit.setEnabled(false);
              }
              if (viewBoard) this.scene.start('Leaderboard', { level: data.level, mode: data.mode } satisfies LeaderboardData);
            },
          });
        },
        { w: 260, h: 52, fill: 0xf2c230, color: '#1d2b22', fontSize: 19 },
      );
    }

    const run: GameData = { level: data.level, mode: data.mode };
    const rowY = withBoard ? 694 : 690;
    new Button(this, 112, rowY, () => (data.completed ? t('results.playAgain') : t('results.tryAgain')), () => this.scene.start('Game', run), {
      w: 184,
      h: 56,
      fill: ACCENT,
      fontSize: 20,
    });
    new Button(this, 276, rowY, () => t('results.levels'), () => this.scene.start('LevelSelect'), {
      w: 124,
      h: 56,
      fill: 0xffffff,
      color: '#1d2b22',
      fontSize: 18,
    });

    // Small celebration for a perfect run.
    if (data.completed && data.missed.length === 0) {
      const p = this.add.particles(0, -10, 'petal', {
        x: { min: 0, max: W },
        speedY: { min: 60, max: 120 },
        rotate: { min: 0, max: 360 },
        lifespan: 4000,
        frequency: 120,
        tint: [0xff8fb1, 0xffd166, 0xc77dff],
      });
      this.time.delayedCall(2500, () => p.stop());
    }
  }
}

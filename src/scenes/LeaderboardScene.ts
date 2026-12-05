import Phaser from 'phaser';
import { BaseScene } from './BaseScene';
import { ACCENT, DANGER, EMOJI_FONT, W } from '../config';
import { t } from '../i18n/i18n';
import { LEVELS, type Mode } from '../data/levels';
import { leaderboard, type Period, type ScoreRow } from '../services/leaderboard';
import { Button, drawPanel, langToggle, segmented } from '../ui/ui';

export interface LeaderboardData {
  level?: number;
  mode?: Mode;
}

const ROWS = 20;
const ROW_H = 18;
const LIST_TOP = 314;
const MEDALS = ['🥇', '🥈', '🥉'];

/** Top 20 this week and all time, per level and mode (spec section 6). */
export class LeaderboardScene extends BaseScene {
  private level = 1;
  private mode: Mode = 'hardcore';
  private period: Period = 'week';
  private requestId = 0;
  private rows: ScoreRow[] = [];
  private state: 'loading' | 'ready' | 'offline' = 'loading';
  private rowTexts: Array<{ rank: Phaser.GameObjects.Text; name: Phaser.GameObjects.Text; score: Phaser.GameObjects.Text; acc: Phaser.GameObjects.Text }> = [];
  private message!: Phaser.GameObjects.Text;
  private retry!: Button;

  constructor() {
    super('Leaderboard');
  }

  create(data: LeaderboardData): void {
    this.initBase();
    this.cameras.main.setBackgroundColor('#bfe7ff');
    this.level = LEVELS.some((l) => l.level === data?.level) ? data.level! : 1;
    // Spec: hardcore scores make the top table, so that view comes first.
    this.mode = data?.mode ?? 'hardcore';
    this.period = 'week';
    this.rows = [];
    this.rowTexts = [];

    langToggle(this, 300, 32);
    this.txt(14, 32, () => t('lb.title'), { fontSize: '22px', fontStyle: 'bold', wordWrap: { width: 226 } }).setOrigin(0, 0.5);

    segmented<number>(
      this,
      W / 2,
      100,
      336,
      LEVELS.map((l) => ({ key: l.level, label: () => t('level.short', { n: l.level }) })),
      this.level,
      (lv) => {
        this.level = lv;
        this.fetchBoard();
      },
      { fontSize: 15 },
    );
    segmented<Mode>(
      this,
      W / 2,
      158,
      336,
      [
        { key: 'hardcore', label: () => `☠ ${t('mode.hardcore')}`, fill: DANGER },
        { key: 'normal', label: () => t('mode.normal') },
      ],
      this.mode,
      (m) => {
        this.mode = m;
        this.fetchBoard();
      },
      { fontSize: 15 },
    );
    segmented<Period>(
      this,
      W / 2,
      216,
      336,
      [
        { key: 'week', label: () => t('lb.week') },
        { key: 'all', label: () => t('lb.all') },
      ],
      this.period,
      (p) => {
        this.period = p;
        this.fetchBoard();
      },
      { fontSize: 15 },
    );

    // Table.
    const box = this.add.graphics();
    drawPanel(box, W / 2, (264 + 680) / 2, 340, 680 - 264, 0xffffff, 16);
    const head = { fontSize: '14px', fontStyle: 'bold', color: '#40584a' };
    this.txt(28, 280, '#', head);
    this.txt(58, 280, () => t('lb.colName'), head);
    this.txt(258, 280, () => t('lb.colScore'), head).setOrigin(1, 0);
    this.txt(336, 280, () => t('lb.colAccuracy'), head).setOrigin(1, 0);
    this.add.rectangle(W / 2, 302, 320, 2, 0x1d2b22, 0.2);

    for (let i = 0; i < ROWS; i++) {
      const y = LIST_TOP + i * ROW_H;
      const style = { fontSize: '14px', fontStyle: i < 3 ? 'bold' : 'normal' };
      this.rowTexts.push({
        rank: this.txt(i < 3 ? 26 : 28, y - (i < 3 ? 2 : 0), '', i < 3 ? { fontFamily: EMOJI_FONT, fontSize: '14px' } : style),
        name: this.txt(58, y, '', style),
        score: this.txt(258, y, '', style).setOrigin(1, 0),
        acc: this.txt(336, y, '', style).setOrigin(1, 0),
      });
    }
    this.message = this.txt(W / 2, 470, '', { fontSize: '16px', align: 'center', color: '#40584a', wordWrap: { width: 280 } }).setOrigin(0.5);
    this.retry = new Button(this, W / 2, 540, () => t('lb.retry'), () => this.fetchBoard(), { w: 160, h: 48, fill: ACCENT, fontSize: 18 });
    this.bind(() => this.render());

    new Button(this, W / 2, 712, () => t('common.back'), () => this.scene.start('Title'), {
      w: 180,
      h: 48,
      fill: 0xffffff,
      color: '#1d2b22',
      fontSize: 18,
    });

    this.fetchBoard();
  }

  private async fetchBoard(): Promise<void> {
    const id = ++this.requestId;
    this.state = 'loading';
    this.render();
    const res = await leaderboard.top(this.level, this.mode, this.period);
    if (id !== this.requestId || !this.sys.isActive()) return; // a newer tab was picked, or we left
    if (res.ok) {
      this.rows = res.rows;
      this.state = 'ready';
    } else {
      this.rows = [];
      this.state = 'offline';
    }
    this.render();
  }

  private render(): void {
    if (!this.message?.scene) return;
    this.rowTexts.forEach((r, i) => {
      const row = this.state === 'ready' ? this.rows[i] : undefined;
      r.rank.setText(row ? (i < 3 ? MEDALS[i] : String(i + 1)) : '');
      r.name.setText(row ? row.nickname : '');
      r.score.setText(row ? String(row.score) : '');
      r.acc.setText(row ? `${row.accuracy}%` : '');
    });
    let msg = '';
    if (this.state === 'loading') msg = t('lb.loading');
    else if (this.state === 'offline') msg = t('lb.offline');
    else if (this.rows.length === 0) msg = this.period === 'week' ? `${t('lb.empty')}\n\n${t('lb.weekNote')}` : t('lb.empty');
    this.message.setText(msg);
    this.retry.setVisible(this.state === 'offline');
  }
}

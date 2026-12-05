import Phaser from 'phaser';
import { H, W, Z } from './config';
import { initSrcTag } from './storage';
import { BootScene } from './scenes/BootScene';
import { LanguageScene } from './scenes/LanguageScene';
import { TitleScene } from './scenes/TitleScene';
import { HowToScene } from './scenes/HowToScene';
import { GameScene } from './scenes/GameScene';
import { PauseScene } from './scenes/PauseScene';
import { ResultsScene } from './scenes/ResultsScene';
import { LevelSelectScene } from './scenes/LevelSelectScene';
import { LeaderboardScene } from './scenes/LeaderboardScene';

initSrcTag();

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  width: W * Z,
  height: H * Z,
  backgroundColor: '#1f3b2a',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  audio: { noAudio: true }, // sound effects use our own Web Audio synth (src/audio/sfx.ts)
  input: { activePointers: 2 },
  disableContextMenu: true,
  banner: false,
  scene: [BootScene, LanguageScene, TitleScene, LevelSelectScene, HowToScene, GameScene, PauseScene, ResultsScene, LeaderboardScene],
});

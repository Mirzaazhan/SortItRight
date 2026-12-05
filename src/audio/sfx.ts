import { load, save } from '../storage';

/**
 * Self-made sound effects synthesised with the Web Audio API: no third-party audio files,
 * so there are no licensing questions. Real sound files can replace these in Phase 3.
 *
 * Browsers block audio until the first tap; the AudioContext is created on the first pointerdown.
 */
export type SfxName = 'tap' | 'pop' | 'correct' | 'wrong' | 'combo' | 'ring' | 'jingle' | 'lifeLost';

interface ToneOpts {
  type?: OscillatorType;
  vol?: number;
  slideTo?: number;
  attack?: number;
  dest?: AudioNode;
}

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambient: GainNode | null = null;
  private _muted: boolean;
  private readonly listeners = new Set<(muted: boolean) => void>();

  constructor() {
    this._muted = load<boolean>('muted', false);
    if (typeof window !== 'undefined') {
      const unlock = () => this.ensure();
      window.addEventListener('pointerdown', unlock, { capture: true });
      window.addEventListener('keydown', unlock, { capture: true });
    }
  }

  get muted(): boolean {
    return this._muted;
  }

  setMuted(muted: boolean): void {
    this._muted = muted;
    save('muted', muted);
    if (this.master && this.ctx) this.master.gain.setValueAtTime(muted ? 0 : 0.55, this.ctx.currentTime);
    this.listeners.forEach((fn) => fn(muted));
  }

  toggleMuted(): void {
    this.setMuted(!this._muted);
  }

  onMuteChange(fn: (muted: boolean) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private ensure(): void {
    try {
      if (!this.ctx) {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this._muted ? 0 : 0.55;
        this.master.connect(this.ctx.destination);
        this.ambient = this.ctx.createGain();
        this.ambient.gain.value = 0.5; // background is quiet by default
        this.ambient.connect(this.master);
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    } catch {
      /* audio unavailable: play silently */
    }
  }

  private ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running' && !this._muted;
  }

  private tone(freq: number, start: number, dur: number, o: ToneOpts = {}): void {
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.slideTo) osc.frequency.exponentialRampToValueAtTime(o.slideTo, t0 + dur);
    const vol = o.vol ?? 0.2;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + (o.attack ?? 0.01));
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(o.dest ?? this.master!);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  play(name: SfxName): void {
    if (!this.ready()) return;
    switch (name) {
      case 'tap':
        this.tone(660, 0, 0.06, { type: 'triangle', vol: 0.08 });
        break;
      case 'pop':
        this.tone(320, 0, 0.12, { type: 'sine', vol: 0.25, slideTo: 760 });
        break;
      case 'correct': // "gulp" + chime
        this.tone(220, 0, 0.1, { type: 'sine', vol: 0.25, slideTo: 110 });
        this.tone(784, 0.08, 0.18, { type: 'triangle', vol: 0.18 });
        this.tone(1047, 0.16, 0.28, { type: 'triangle', vol: 0.18 });
        break;
      case 'wrong': {
        const ctx = this.ctx!;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        filter.connect(this.master!);
        this.tone(110, 0, 0.32, { type: 'sawtooth', vol: 0.18, dest: filter });
        this.tone(116, 0, 0.32, { type: 'square', vol: 0.1, dest: filter });
        this.tone(520, 0.3, 0.12, { type: 'sine', vol: 0.12, slideTo: 260 }); // bounce
        break;
      }
      case 'combo':
        [1319, 1568, 2093].forEach((f, i) => this.tone(f, 0.12 + i * 0.05, 0.12, { type: 'sine', vol: 0.08 }));
        break;
      case 'ring':
        for (let i = 0; i < 6; i++) {
          this.tone(i % 2 ? 480 : 620, i * 0.09, 0.08, { type: 'square', vol: 0.06 });
        }
        break;
      case 'lifeLost':
        this.tone(440, 0, 0.18, { type: 'triangle', vol: 0.2, slideTo: 330 });
        this.tone(330, 0.18, 0.3, { type: 'triangle', vol: 0.2, slideTo: 220 });
        break;
      case 'jingle':
        [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
          this.tone(f, i * 0.12, i === 5 ? 0.5 : 0.14, { type: 'triangle', vol: 0.16 }),
        );
        break;
    }
  }

  /** One short bird chirp; louder and more frequent as the garden heals (0..1). */
  chirp(intensity: number): void {
    if (!this.ready() || !this.ambient) return;
    const base = 2400 + Math.random() * 1400;
    const notes = 1 + Math.floor(Math.random() * 3);
    const vol = 0.015 + 0.05 * intensity;
    for (let i = 0; i < notes; i++) {
      this.tone(base, i * 0.11, 0.08, { type: 'sine', vol, slideTo: base * (1.2 + Math.random() * 0.3), dest: this.ambient });
    }
  }
}

export const sfx = new Sfx();

export type StemId = 'kick' | 'snare' | 'rhythm' | 'lead' | 'bass' | 'crowd';

export interface StemConfig {
  id: StemId;
  name: string;
  subtitle: string;
  color: string;
  muted: boolean;
  soloed: boolean;
  volume: number; // 0..1
  pattern: number[]; // 16-step pattern (0..1 velocity)
}

export interface SynthFxState {
  drive: number; // 0..1
  cutoff: number; // 400..18000 Hz
  reverb: number; // 0..1
  volume: number; // 0..1
}

export const DEFAULT_STEMS: StemConfig[] = [
  {
    id: 'kick',
    name: 'Kick & Double Bass',
    subtitle: 'Alex Shelnutt · Triggered 22"',
    color: '#ef4444',
    muted: false,
    soloed: false,
    volume: 0.92,
    pattern: [1, 0, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1],
  },
  {
    id: 'snare',
    name: 'Snare & China',
    subtitle: 'Breakdown Backbeat + Trash China',
    color: '#f97316',
    muted: false,
    soloed: false,
    volume: 0.85,
    pattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0.5],
  },
  {
    id: 'rhythm',
    name: 'Rhythm Guitar (Drop C)',
    subtitle: 'Neil Westfall · Marshall 4x12 Chugs',
    color: '#eab308',
    muted: false,
    soloed: false,
    volume: 0.82,
    pattern: [1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 0],
  },
  {
    id: 'lead',
    name: 'Lead Octave Guitar',
    subtitle: 'Kevin Skaff (#12) · Pop-Punk Octaves',
    color: '#22d3ee',
    muted: false,
    soloed: false,
    volume: 0.78,
    pattern: [1, 0, 0.8, 0, 1, 0, 0.9, 0, 1, 0, 0.8, 0, 1, 0, 0.95, 0.6],
  },
  {
    id: 'bass',
    name: 'Sub Bass & 808 Drop',
    subtitle: 'Joshua Woodard · Low-End Breakdown',
    color: '#a855f7',
    muted: false,
    soloed: false,
    volume: 0.85,
    pattern: [1, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0],
  },
  {
    id: 'crowd',
    name: 'Carioca Club Crowd',
    subtitle: 'Gang Vocals & Pit Ambience',
    color: '#ec4899',
    muted: false,
    soloed: false,
    volume: 0.65,
    pattern: [0.7, 0, 0, 0, 0.9, 0, 0, 0, 0.7, 0, 0, 0, 1, 0, 0.6, 0],
  },
];

// Drop C scale frequencies (C2, D2, Eb2, F2, G2, Ab2, Bb2, C3, ...)
const LEAD_NOTES = [261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 466.16, 392.0];
const RHYTHM_CHUGS = [65.41, 65.41, 65.41, 77.78, 65.41, 65.41, 87.31, 73.42];

export class WebAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private shaperNode: WaveShaperNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private timerId: number | null = null;
  private step = 0;
  private bpm = 172;
  private isBreakdown = false;
  private stems: StemConfig[] = DEFAULT_STEMS.map((s) => ({ ...s }));
  private fx: SynthFxState = { drive: 0.65, cutoff: 14500, reverb: 0.28, volume: 0.75 };
  private onStepCallback: ((step: number) => void) | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();

      this.shaperNode = this.ctx.createWaveShaper();
      this.shaperNode.curve = this.makeDistortionCurve(this.fx.drive * 120);

      this.filterNode = this.ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.value = this.fx.cutoff;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.fx.volume * 0.45;

      this.shaperNode.connect(this.filterNode);
      this.filterNode.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared white-noise buffer for snare/china/crowd
      const len = this.ctx.sampleRate * 1.5;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
    const k = Math.max(2, amount);
    const n = 2048;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    const deg = Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  public setOnStep(cb: ((step: number) => void) | null): void {
    this.onStepCallback = cb;
  }

  public setBpm(bpm: number): void {
    this.bpm = Math.max(85, Math.min(220, bpm));
    if (this.timerId !== null) {
      this.stop();
      this.start();
    }
  }

  public setBreakdownMode(enabled: boolean): void {
    this.isBreakdown = enabled;
  }

  public updateStems(stems: StemConfig[]): void {
    this.stems = stems;
  }

  public updateFx(fx: SynthFxState): void {
    this.fx = fx;
    if (this.filterNode && this.ctx) {
      this.filterNode.frequency.setTargetAtTime(fx.cutoff, this.ctx.currentTime, 0.03);
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(fx.volume * 0.48, this.ctx.currentTime, 0.03);
    }
    if (this.shaperNode) {
      this.shaperNode.curve = this.makeDistortionCurve(fx.drive * 125);
    }
  }

  public start(): void {
    this.ensureContext();
    if (this.timerId !== null) return;
    const stepMs = (60 / this.bpm / 4) * 1000;
    this.timerId = window.setInterval(() => {
      this.playStep(this.step);
      this.onStepCallback?.(this.step);
      this.step = (this.step + 1) % 16;
    }, stepMs);
  }

  public stop(): void {
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  private getStemGain(id: StemId): number {
    const anySolo = this.stems.some((s) => s.soloed);
    const stem = this.stems.find((s) => s.id === id);
    if (!stem) return 0;
    if (anySolo) return stem.soloed ? stem.volume : 0;
    return stem.muted ? 0 : stem.volume;
  }

  private playStep(s: number): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    const kickV = this.getStemGain('kick') * (this.stems[0]?.pattern[s] ?? 0);
    if (kickV > 0.05) this.triggerKick(ctx, now, kickV);

    const snareV = this.getStemGain('snare') * (this.stems[1]?.pattern[s] ?? 0);
    if (snareV > 0.05) {
      this.triggerSnare(ctx, now, snareV);
      if (this.isBreakdown || s % 4 === 0) this.triggerChina(ctx, now, snareV * 0.42);
    }

    const rhythmV = this.getStemGain('rhythm') * (this.stems[2]?.pattern[s] ?? 0);
    if (rhythmV > 0.05) {
      const freq = this.isBreakdown ? 65.41 : RHYTHM_CHUGS[s % RHYTHM_CHUGS.length];
      this.triggerRhythmGuitar(ctx, now, freq, rhythmV);
    }

    const leadV = this.getStemGain('lead') * (this.stems[3]?.pattern[s] ?? 0);
    if (leadV > 0.05 && !this.isBreakdown) {
      const freq = LEAD_NOTES[Math.floor(s / 2) % LEAD_NOTES.length];
      this.triggerLeadGuitar(ctx, now, freq, leadV);
    }

    const bassV = this.getStemGain('bass') * (this.stems[4]?.pattern[s] ?? 0);
    if (bassV > 0.05) {
      this.triggerSubBass(ctx, now, this.isBreakdown ? 48.99 : 65.41, bassV);
    }

    const crowdV = this.getStemGain('crowd') * (this.stems[5]?.pattern[s] ?? 0);
    if (crowdV > 0.05) {
      this.triggerCrowdChant(ctx, now, crowdV * 0.55);
    }
  }

  private triggerKick(ctx: AudioContext, now: number, vol: number): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    g.gain.setValueAtTime(vol * 0.9, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private triggerSnare(ctx: AudioContext, now: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 1850;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.14);

    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(210, now);
    body.frequency.exponentialRampToValueAtTime(115, now + 0.07);
    bg.gain.setValueAtTime(vol * 0.45, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    body.connect(bg);
    bg.connect(this.masterGain!);
    body.start(now);
    body.stop(now + 0.1);
  }

  private triggerChina(ctx: AudioContext, now: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 4600;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.3);
  }

  private triggerRhythmGuitar(ctx: AudioContext, now: number, freq: number, vol: number): void {
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.498, now); // Power chord 5th!

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.26, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc1.connect(g);
    osc2.connect(g);
    g.connect(this.shaperNode!);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.16);
    osc2.stop(now + 0.16);
  }

  private triggerLeadGuitar(ctx: AudioContext, now: number, freq: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(g);
    g.connect(this.shaperNode!);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private triggerSubBass(ctx: AudioContext, now: number, freq: number, vol: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(this.masterGain!);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  private triggerCrowdChant(ctx: AudioContext, now: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 920;
    bp.Q.value = 2.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol * 0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain!);
    src.start(now);
    src.stop(now + 0.28);
  }

  /** Interactive Live Soundboard Pads (just like Pedro's Vocoder / Synth Audition pads!) */
  public triggerPad(padId: string): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (padId === 'bass-drop') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 1.15);
      g.gain.setValueAtTime(0.95, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now);
      osc.stop(now + 1.3);
    } else if (padId === 'china-hit') {
      this.triggerChina(ctx, now, 1.0);
      this.triggerKick(ctx, now, 1.0);
    } else if (padId === 'feedback') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.linearRampToValueAtTime(1520, now + 0.65);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.22, now + 0.14);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(g);
      g.connect(this.shaperNode!);
      osc.start(now);
      osc.stop(now + 0.95);
    } else if (padId === 'crowd-roar') {
      this.triggerCrowdChant(ctx, now, 1.35);
      this.triggerCrowdChant(ctx, now + 0.15, 1.15);
    } else if (padId === 'chug-triplet') {
      this.triggerRhythmGuitar(ctx, now, 65.41, 1.0);
      this.triggerRhythmGuitar(ctx, now + 0.09, 65.41, 1.0);
      this.triggerRhythmGuitar(ctx, now + 0.18, 61.74, 1.1);
      this.triggerKick(ctx, now, 1.0);
      this.triggerKick(ctx, now + 0.09, 1.0);
      this.triggerKick(ctx, now + 0.18, 1.0);
    } else if (padId === 'snare-roll') {
      for (let i = 0; i < 6; i++) {
        this.triggerSnare(ctx, now + i * 0.075, 0.45 + i * 0.1);
      }
    } else if (padId === 'acoustic-chord') {
      const freqs = [196.0, 246.94, 293.66, 392.0];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.03);
        g.gain.setValueAtTime(0.24, now + idx * 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
        osc.connect(g);
        g.connect(this.masterGain!);
        osc.start(now + idx * 0.03);
        osc.stop(now + 1.15);
      });
    } else if (padId === 'pick-scrape') {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(920, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.42);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(g);
      g.connect(this.shaperNode!);
      osc.start(now);
      osc.stop(now + 0.48);
    }
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

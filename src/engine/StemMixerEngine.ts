import { LiveAudioLevels } from './LiveAudioEngine';

export type RealStemId = 'vocals' | 'guitar' | 'bass' | 'drums' | 'keys' | 'other';

export interface RealStemTrack {
  id: RealStemId;
  name: string;
  subtitle: string;
  filename: string;
  color: string;
  muted: boolean;
  soloed: boolean;
  volume: number; // 0..1.25
}

export const DEFAULT_REAL_STEMS: RealStemTrack[] = [
  {
    id: 'vocals',
    name: 'Vocais',
    subtitle: 'Jeremy McKinnon + Backing Vocals',
    filename: 'Vocais.mp3',
    color: '#ef4444',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
  {
    id: 'guitar',
    name: 'Guitarra',
    subtitle: 'Neil Westfall & Kevin Skaff (#12)',
    filename: 'Guitarra.mp3',
    color: '#f59e0b',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
  {
    id: 'bass',
    name: 'Baixo',
    subtitle: 'Joshua Woodard · Drop C / B',
    filename: 'Baixo.mp3',
    color: '#a855f7',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
  {
    id: 'drums',
    name: 'Bateria',
    subtitle: 'Alex Shelnutt · Kick, Snare & China',
    filename: 'Bateria.mp3',
    color: '#22d3ee',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
  {
    id: 'keys',
    name: 'Piano e Teclados',
    subtitle: 'Camadas melódicas & harmonia',
    filename: 'Piano e Teclados.mp3',
    color: '#3b82f6',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
  {
    id: 'other',
    name: 'Outros (Synths & FX)',
    subtitle: '808 Drops, ambiência e efeitos',
    filename: 'Outros (synths, efeitos).mp3',
    color: '#ec4899',
    muted: false,
    soloed: false,
    volume: 1.0,
  },
];

interface StemChannelNodes {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  analyser: AnalyserNode;
  freqData: Uint8Array<ArrayBuffer>;
}

/**
 * Sample-locked 6-track real studio stem player & mixer powered by Web Audio API.
 * Plays all 6 isolated MP3 stems simultaneously with individual Mute/Solo/Volume,
 * per-stem real-time VU meters, drift lock, and master FFT spectrum for 3D stage reactivity!
 */
export class StemMixerEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterFreqData: Uint8Array<ArrayBuffer> | null = null;
  private channels = new Map<RealStemId, StemChannelNodes>();

  private currentFolder: string | null = null;
  private stemsState: RealStemTrack[] = DEFAULT_REAL_STEMS.map((s) => ({ ...s }));
  private masterVolume = 0.88;
  private masterMuted = false;
  private playbackRate = 1.0;
  private isPlaying = false;
  private syncInterval: number | null = null;

  private onTimeUpdate: ((cur: number, dur: number) => void) | null = null;
  private onEnded: (() => void) | null = null;
  private onStatusChange: ((status: 'idle' | 'loading' | 'ready' | 'error') => void) | null = null;

  public setCallbacks(opts: {
    onTimeUpdate?: (cur: number, dur: number) => void;
    onEnded?: () => void;
    onStatusChange?: (status: 'idle' | 'loading' | 'ready' | 'error') => void;
  }): void {
    this.onTimeUpdate = opts.onTimeUpdate ?? null;
    this.onEnded = opts.onEnded ?? null;
    this.onStatusChange = opts.onStatusChange ?? null;
  }

  private ensureGraph(): AudioContext {
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.channels.clear();
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.masterAnalyser.smoothingTimeConstant = 0.75;
      this.masterFreqData = new Uint8Array(new ArrayBuffer(this.masterAnalyser.frequencyBinCount));

      this.masterGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.ctx.destination);

      for (const def of DEFAULT_REAL_STEMS) {
        const audio = new Audio();
        audio.preload = 'metadata';
        audio.crossOrigin = 'anonymous';
        const source = this.ctx.createMediaElementSource(audio);
        const gain = this.ctx.createGain();
        const analyser = this.ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.72;
        const freqData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));

        source.connect(gain);
        gain.connect(analyser);
        analyser.connect(this.masterGain);

        this.channels.set(def.id, { audio, source, gain, analyser, freqData });
      }

      // Attach timeupdate & ended listeners to the master drum channel
      const masterCh = this.channels.get('drums')!;
      masterCh.audio.addEventListener('timeupdate', () => {
        if (!this.isPlaying) return;
        const cur = masterCh.audio.currentTime;
        const dur = masterCh.audio.duration;
        if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
          this.onTimeUpdate?.(cur, dur);
        }
      });
      masterCh.audio.addEventListener('loadedmetadata', () => {
        const dur = masterCh.audio.duration;
        if (Number.isFinite(dur) && dur > 0) {
          this.onTimeUpdate?.(masterCh.audio.currentTime, dur);
          this.onStatusChange?.('ready');
        }
      });
      masterCh.audio.addEventListener('ended', () => {
        this.isPlaying = false;
        this.stopDriftGuard();
        this.onEnded?.();
      });
      masterCh.audio.addEventListener('error', () => {
        this.onStatusChange?.('error');
      });

      this.applyMix();
      this.applyMasterVolume();
    }
    return this.ctx;
  }

  public loadTrack(stemsFolder: string | undefined, autoPlay: boolean): void {
    if (!stemsFolder) {
      this.pause();
      this.currentFolder = null;
      this.onStatusChange?.('idle');
      return;
    }

    this.ensureGraph();
    if (this.currentFolder === stemsFolder) {
      if (autoPlay) void this.play();
      return;
    }

    this.pause();
    this.currentFolder = stemsFolder;
    this.onStatusChange?.('loading');

    const encodedFolder = encodeURIComponent(stemsFolder);
    for (const def of DEFAULT_REAL_STEMS) {
      const ch = this.channels.get(def.id);
      if (!ch) continue;
      ch.audio.src = `/stems/${encodedFolder}/Isolado/${encodeURIComponent(def.filename)}`;
      ch.audio.currentTime = 0;
      ch.audio.playbackRate = this.playbackRate;
      ch.audio.load();
    }

    if (autoPlay) {
      void this.play();
    }
  }

  public async play(): Promise<void> {
    if (!this.currentFolder) return;
    const ctx = this.ensureGraph();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    this.isPlaying = true;

    const masterCh = this.channels.get('drums');
    const targetTime = masterCh ? masterCh.audio.currentTime : 0;

    const promises: Promise<void>[] = [];
    for (const ch of this.channels.values()) {
      if (Math.abs(ch.audio.currentTime - targetTime) > 0.04) {
        ch.audio.currentTime = targetTime;
      }
      ch.audio.playbackRate = this.playbackRate;
      promises.push(ch.audio.play().catch(() => {}));
    }
    await Promise.all(promises);
    this.startDriftGuard();
  }

  public pause(): void {
    this.isPlaying = false;
    this.stopDriftGuard();
    for (const ch of this.channels.values()) {
      ch.audio.pause();
    }
  }

  public seek(targetSec: number): void {
    const t = Math.max(0, targetSec);
    for (const ch of this.channels.values()) {
      if (ch.audio.readyState >= 1) {
        ch.audio.currentTime = t;
      }
    }
    const masterCh = this.channels.get('drums');
    const dur = masterCh && Number.isFinite(masterCh.audio.duration) ? masterCh.audio.duration : 0;
    if (dur > 0) this.onTimeUpdate?.(t, dur);
  }

  public setPlaybackRate(rate: number): void {
    this.playbackRate = rate;
    for (const ch of this.channels.values()) {
      ch.audio.playbackRate = rate;
    }
  }

  public updateStems(stems: RealStemTrack[]): void {
    this.stemsState = stems;
    this.applyMix();
  }

  public setMasterVolume(volume: number, muted: boolean): void {
    this.masterVolume = volume;
    this.masterMuted = muted;
    this.applyMasterVolume();
  }

  private applyMix(): void {
    if (!this.ctx) return;
    const anySolo = this.stemsState.some((s) => s.soloed);
    const now = this.ctx.currentTime;
    for (const stem of this.stemsState) {
      const ch = this.channels.get(stem.id);
      if (!ch) continue;
      const audible = anySolo ? stem.soloed : !stem.muted;
      ch.gain.gain.setTargetAtTime(audible ? stem.volume : 0, now, 0.025);
    }
  }

  private applyMasterVolume(): void {
    if (!this.masterGain || !this.ctx) return;
    this.masterGain.gain.setTargetAtTime(this.masterMuted ? 0 : this.masterVolume, this.ctx.currentTime, 0.025);
  }

  private startDriftGuard(): void {
    this.stopDriftGuard();
    this.syncInterval = window.setInterval(() => {
      if (!this.isPlaying) return;
      const masterCh = this.channels.get('drums');
      if (!masterCh || masterCh.audio.paused) return;
      const refTime = masterCh.audio.currentTime;
      for (const [id, ch] of this.channels.entries()) {
        if (id === 'drums' || ch.audio.readyState < 2) continue;
        if (Math.abs(ch.audio.currentTime - refTime) > 0.055) {
          ch.audio.currentTime = refTime;
        }
      }
    }, 400);
  }

  private stopDriftGuard(): void {
    if (this.syncInterval !== null) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /** Real-time VU meter levels (0..1) per individual separated studio stem! */
  public sampleStemMeters(): Record<RealStemId, number> {
    const out: Record<RealStemId, number> = {
      vocals: 0,
      guitar: 0,
      bass: 0,
      drums: 0,
      keys: 0,
      other: 0,
    };
    if (!this.isPlaying) return out;
    for (const [id, ch] of this.channels.entries()) {
      ch.analyser.getByteFrequencyData(ch.freqData);
      let sum = 0;
      for (let i = 0; i < ch.freqData.length; i++) sum += ch.freqData[i];
      out[id] = Math.min(1, (sum / (ch.freqData.length * 255)) * 1.9);
    }
    return out;
  }

  /** Real-time 3D stage lighting levels driven directly by isolated Drums, Guitar, Bass, and Vocals! */
  public sampleLevels(): LiveAudioLevels {
    if (!this.isPlaying || !this.masterAnalyser || !this.masterFreqData) {
      return { bass: 0, mid: 0, high: 0, overall: 0 };
    }
    const meters = this.sampleStemMeters();
    const bass = Math.min(1, meters.drums * 0.72 + meters.bass * 0.55);
    const mid = Math.min(1, meters.guitar * 0.65 + meters.vocals * 0.55);
    const high = Math.min(1, meters.other * 0.6 + meters.keys * 0.5 + meters.drums * 0.3);
    const overall = Math.min(1, bass * 0.45 + mid * 0.35 + high * 0.2);
    return { bass, mid, high, overall };
  }

  public getSpectrum(targetBins = 48): number[] {
    if (!this.isPlaying || !this.masterAnalyser || !this.masterFreqData) {
      return new Array(targetBins).fill(0);
    }
    this.masterAnalyser.getByteFrequencyData(this.masterFreqData);
    const out: number[] = [];
    const usable = Math.min(96, this.masterFreqData.length);
    for (let i = 0; i < targetBins; i++) {
      const idx = Math.floor((i / targetBins) * usable);
      out.push(this.masterFreqData[idx] / 255);
    }
    return out;
  }
}

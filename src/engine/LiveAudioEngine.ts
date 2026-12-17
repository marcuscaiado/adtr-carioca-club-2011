export type BandId = 'sub' | 'guitars' | 'vocals' | 'crowd';

export interface FrequencyBandConfig {
  id: BandId;
  name: string;
  subtitle: string;
  rangeLabel: string;
  color: string;
  muted: boolean;
  soloed: boolean;
  gain: number; // 0..1.5
}

export interface LiveAudioLevels {
  bass: number; // 0..1
  mid: number; // 0..1
  high: number; // 0..1
  overall: number; // 0..1
}

export const DEFAULT_BANDS: FrequencyBandConfig[] = [
  {
    id: 'sub',
    name: 'Kick & Sub Bass',
    subtitle: 'Alex Shelnutt (Bumbo) + Graves de Breakdown',
    rangeLabel: '20 – 150 Hz',
    color: '#ef4444',
    muted: false,
    soloed: false,
    gain: 1.0,
  },
  {
    id: 'guitars',
    name: 'Guitarras Drop-C & Baixo',
    subtitle: 'Neil, Kevin (#12) e Josh nos Marshalls 4x12',
    rangeLabel: '150 – 950 Hz',
    color: '#f59e0b',
    muted: false,
    soloed: false,
    gain: 1.0,
  },
  {
    id: 'vocals',
    name: 'Vocais Jeremy & Caixa',
    subtitle: 'Presença vocal, gritos e ataque de caixa',
    rangeLabel: '950 Hz – 3.8 kHz',
    color: '#22d3ee',
    muted: false,
    soloed: false,
    gain: 1.0,
  },
  {
    id: 'crowd',
    name: 'Pratos China & Plateia',
    subtitle: 'Brilho de pratos + coro do Carioca Club',
    rangeLabel: '3.8 – 16 kHz',
    color: '#ec4899',
    muted: false,
    soloed: false,
    gain: 1.0,
  },
];

/**
 * Connects a real HTML5 <video> element playing the June 9, 2011 Carioca Club MP4s
 * to a real-time 4-band Web Audio API crossover isolator + FFT AnalyserNode.
 */
export class LiveAudioEngine {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private attachedEl: HTMLVideoElement | null = null;
  private bandGains: Record<BandId, GainNode> | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private freqData: Uint8Array<ArrayBuffer> | null = null;
  private bands: FrequencyBandConfig[] = DEFAULT_BANDS.map((b) => ({ ...b }));
  private masterVolume = 0.85;
  private muted = false;

  public attachVideoElement(videoEl: HTMLVideoElement): void {
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
      this.sourceNode = null;
      this.attachedEl = null;
    }
    if (this.attachedEl === videoEl && this.ctx) return;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.ctx) {
        this.ctx = new AudioCtx();
      }
      const ctx = this.ctx;
      this.sourceNode = ctx.createMediaElementSource(videoEl);
      this.attachedEl = videoEl;

      const subFilter = ctx.createBiquadFilter();
      subFilter.type = 'lowpass';
      subFilter.frequency.value = 150;
      subFilter.Q.value = 0.7;

      const guitarFilter = ctx.createBiquadFilter();
      guitarFilter.type = 'bandpass';
      guitarFilter.frequency.value = 460;
      guitarFilter.Q.value = 0.75;

      const vocalFilter = ctx.createBiquadFilter();
      vocalFilter.type = 'bandpass';
      vocalFilter.frequency.value = 2100;
      vocalFilter.Q.value = 0.85;

      const crowdFilter = ctx.createBiquadFilter();
      crowdFilter.type = 'highpass';
      crowdFilter.frequency.value = 3800;
      crowdFilter.Q.value = 0.7;

      const gSub = ctx.createGain();
      const gGuitars = ctx.createGain();
      const gVocals = ctx.createGain();
      const gCrowd = ctx.createGain();

      this.bandGains = { sub: gSub, guitars: gGuitars, vocals: gVocals, crowd: gCrowd };
      this.masterGain = ctx.createGain();
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.76;
      this.freqData = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.sourceNode.connect(subFilter);
      subFilter.connect(gSub);
      gSub.connect(this.masterGain);

      this.sourceNode.connect(guitarFilter);
      guitarFilter.connect(gGuitars);
      gGuitars.connect(this.masterGain);

      this.sourceNode.connect(vocalFilter);
      vocalFilter.connect(gVocals);
      gVocals.connect(this.masterGain);

      this.sourceNode.connect(crowdFilter);
      crowdFilter.connect(gCrowd);
      gCrowd.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(ctx.destination);

      this.applyBands();
      this.applyMasterVolume();
    } catch {
      // If element was already bound or browser blocks Web Audio, allow native HTML5 video audio to play normally
    }
  }

  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public updateBands(bands: FrequencyBandConfig[]): void {
    this.bands = bands;
    this.applyBands();
  }

  public setVolume(vol: number, muted: boolean): void {
    this.masterVolume = vol;
    this.muted = muted;
    this.applyMasterVolume();
  }

  private applyBands(): void {
    if (!this.bandGains || !this.ctx) return;
    const anySolo = this.bands.some((b) => b.soloed);
    const now = this.ctx.currentTime;
    for (const b of this.bands) {
      const node = this.bandGains[b.id];
      const active = anySolo ? b.soloed : !b.muted;
      node.gain.setTargetAtTime(active ? b.gain : 0, now, 0.03);
    }
  }

  private applyMasterVolume(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.03);
  }

  public sampleLevels(): LiveAudioLevels {
    if (!this.analyser || !this.freqData) {
      return { bass: 0, mid: 0, high: 0, overall: 0 };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const len = this.freqData.length; // 128 bins
    let bass = 0;
    let mid = 0;
    let high = 0;
    for (let i = 0; i < 8; i++) bass += this.freqData[i];
    for (let i = 8; i < 36; i++) mid += this.freqData[i];
    for (let i = 36; i < Math.min(96, len); i++) high += this.freqData[i];

    bass /= 8 * 255;
    mid /= 28 * 255;
    high /= 60 * 255;
    const overall = bass * 0.45 + mid * 0.35 + high * 0.2;
    return { bass, mid, high, overall };
  }

  public getSpectrum(targetBins = 48): number[] {
    if (!this.analyser || !this.freqData) return new Array(targetBins).fill(0);
    this.analyser.getByteFrequencyData(this.freqData);
    const out: number[] = [];
    const usable = Math.min(96, this.freqData.length);
    for (let i = 0; i < targetBins; i++) {
      const idx = Math.floor((i / targetBins) * usable);
      out.push(this.freqData[idx] / 255);
    }
    return out;
  }

  public dispose(): void {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Disc3, Pause, Play, Radio, RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { formatTime, generateWaveformBars, TrackItem } from '../data/setlist';
import {
  DEFAULT_REAL_STEMS,
  RealStemId,
  RealStemTrack,
  StemMixerEngine,
} from '../engine/StemMixerEngine';

interface StageRigStudioProps {
  track: TrackItem;
  stemEngine: StemMixerEngine;
  stems: RealStemTrack[];
  onChangeStems: React.Dispatch<React.SetStateAction<RealStemTrack[]>>;
  audioSource: 'live' | 'stems';
  onChangeAudioSource: (src: 'live' | 'stems') => void;
  stemStatus: 'idle' | 'loading' | 'ready' | 'error';
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
  onTogglePlay: () => void;
  onSeek: (targetSec: number) => void;
  onVolumeChange: (v: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onBackToShow: () => void;
}

export const StageRigStudio: React.FC<StageRigStudioProps> = ({
  track,
  stemEngine,
  stems,
  onChangeStems,
  audioSource,
  onChangeAudioSource,
  stemStatus,
  isPlaying,
  currentTime,
  duration,
  volume,
  playbackRate,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onPlaybackRateChange,
  onBackToShow,
}) => {
  const [meters, setMeters] = useState<Record<RealStemId, number>>({
    vocals: 0,
    guitar: 0,
    bass: 0,
    drums: 0,
    keys: 0,
    other: 0,
  });
  const [activePreset, setActivePreset] = useState<'full' | 'instrumental' | 'vocals' | 'drums' | 'guitar' | 'rhythm' | null>('full');
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // 60fps real-time per-stem VU meters + master 48-bar FFT spectrum!
  useEffect(() => {
    let raf = 0;
    let tick = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      tick++;
      if (tick % 2 === 0) {
        setMeters(stemEngine.sampleStemMeters());
      }

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bins = stemEngine.getSpectrum(48);
      const barW = w / bins.length;
      for (let i = 0; i < bins.length; i++) {
        const val = bins[i];
        const barH = Math.max(4, val * (h - 14));
        const ratio = i / bins.length;
        const color =
          ratio < 0.18 ? '#22d3ee' : ratio < 0.45 ? '#a855f7' : ratio < 0.72 ? '#f59e0b' : '#ef4444';
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.32 + val * 0.68;
        ctx.fillRect(i * barW + 2, h - barH, barW - 4, barH);
      }
      ctx.globalAlpha = 1;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [stemEngine]);

  const toggleMute = (id: RealStemId) => {
    setActivePreset(null);
    onChangeStems((prev) => prev.map((s) => (s.id === id ? { ...s, muted: !s.muted } : s)));
  };

  const toggleSolo = (id: RealStemId) => {
    setActivePreset(null);
    onChangeStems((prev) => prev.map((s) => (s.id === id ? { ...s, soloed: !s.soloed } : s)));
  };

  const setStemVolume = (id: RealStemId, vol: number) => {
    onChangeStems((prev) => prev.map((s) => (s.id === id ? { ...s, volume: vol } : s)));
  };

  const applyPreset = (preset: 'full' | 'instrumental' | 'vocals' | 'drums' | 'guitar' | 'rhythm') => {
    setActivePreset(preset);
    onChangeAudioSource('stems');
    onChangeStems(
      DEFAULT_REAL_STEMS.map((s) => {
        if (preset === 'full') return { ...s };
        if (preset === 'instrumental') return { ...s, muted: s.id === 'vocals' };
        if (preset === 'vocals') return { ...s, soloed: s.id === 'vocals' };
        if (preset === 'drums') return { ...s, soloed: s.id === 'drums' };
        if (preset === 'guitar') return { ...s, soloed: s.id === 'guitar' };
        return { ...s, soloed: s.id === 'drums' || s.id === 'bass' };
      }),
    );
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const hasStems = Boolean(track.stemsFolder);

  return (
    <div className="studio-shell">
      <div className="studio-hero">
        <div>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 11,
              letterSpacing: '0.2em',
              color: '#f87171',
              textTransform: 'uppercase',
            }}
          >
            6 Stems Originais de Estúdio Sincronizados · {track.tuning} · {track.bpm} BPM
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 700, marginTop: 4 }}>
            Inside the Pit — Real Stem Studio
          </h1>
          <p style={{ fontSize: 13.5, color: '#cbd5e1', marginTop: 4 }}>
            {track.title} · Isole ou silencie Vocais, Guitarra, Baixo, Bateria, Piano e Synths reais — e volte ao palco 3D mantendo seu mix ativo.
          </p>
        </div>

        <button type="button" className="pill-btn" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={onBackToShow}>
          <ArrowLeft size={15} /> Voltar ao Palco 3D
        </button>
      </div>

      {/* Transport & Source Switcher */}
      <div className="studio-transport">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            type="button"
            className="play-btn"
            style={{ background: '#ef4444', color: '#fff', boxShadow: '0 0 24px rgba(239,68,68,0.45)' }}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar faixa' : 'Tocar faixa'}
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>

          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600 }}>
              {formatTime(currentTime)} / {formatTime(duration)} · {track.bpm} BPM
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
              {hasStems ? (
                <>
                  Pasta de Stems:{' '}
                  <strong style={{ color: stemStatus === 'error' ? '#f87171' : '#6ee7b7' }}>
                    {track.stemsFolder}
                  </strong>
                  {stemStatus === 'loading' && ' · Carregando 6 faixas...'}
                </>
              ) : (
                <span style={{ color: '#fbbf24' }}>
                  Esta faixa de abertura (Intro) é exclusiva da gravação ao vivo de 09/06/2011. Escolha qualquer música 01–17 para abrir os 6 stems!
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className="audio-source-toggle">
            <button
              type="button"
              className={`source-btn ${audioSource === 'stems' ? 'synth-active' : ''}`}
              disabled={!hasStems}
              onClick={() => onChangeAudioSource('stems')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Disc3 size={12} /> Estúdio (6 Stems)
            </button>
            <button
              type="button"
              className={`source-btn ${audioSource === 'live' ? 'active' : ''}`}
              onClick={() => onChangeAudioSource('live')}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Radio size={12} /> Ao Vivo 2011
            </button>
          </div>

          <div className="audio-source-toggle">
            {[0.75, 1.0, 1.15].map((r) => (
              <button
                key={r}
                type="button"
                className={`source-btn ${playbackRate === r ? 'active' : ''}`}
                onClick={() => onPlaybackRateChange(r)}
              >
                {r}x
              </button>
            ))}
          </div>

          <button
            type="button"
            className="pill-btn"
            onClick={() => {
              onChangeStems(DEFAULT_REAL_STEMS.map((s) => ({ ...s })));
              onPlaybackRateChange(1.0);
            }}
          >
            <RotateCcw size={14} /> Reset Mix
          </button>
        </div>
      </div>

      {/* 6 Real Isolated Studio Stems DAW */}
      <div className="studio-daw">
        <div className="daw-header-row">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0 14px',
              fontFamily: 'var(--font-display)',
              fontSize: 11,
              letterSpacing: '0.16em',
              color: '#94a3b8',
              textTransform: 'uppercase',
            }}
          >
            <span>Stems Reais (6)</span>
            <span>M · S · Level</span>
          </div>

          <div className="daw-sections-bar">
            {track.cues.map((cue, idx) => {
              const nextAt = track.cues[idx + 1]?.at ?? 1.01;
              const active = progress >= cue.at && progress < nextAt;
              return (
                <button
                  key={`${cue.label}-${idx}`}
                  type="button"
                  className={`daw-section-cell ${active ? 'active' : ''}`}
                  onClick={() => onSeek(cue.at * duration)}
                  title={`Pular para ${cue.label}`}
                >
                  {cue.label}
                </button>
              );
            })}
          </div>
        </div>

        {stems.map((stem, sIdx) => {
          const anySolo = stems.some((s) => s.soloed);
          const audible = anySolo ? stem.soloed : !stem.muted;
          const level = meters[stem.id] ?? 0;
          const bars = generateWaveformBars(track.waveformSeed + sIdx * 37, 56);

          return (
            <div
              key={stem.id}
              className="daw-track-row"
              style={{ opacity: !hasStems || audioSource === 'live' ? 0.52 : audible ? 1 : 0.36 }}
            >
              <div className="daw-track-controls">
                <div className="stem-color-bar" style={{ background: stem.color }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="stem-label">{stem.name}</div>
                  <div style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stem.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  className={`ms-btn ${stem.muted ? 'muted' : ''}`}
                  onClick={() => {
                    if (hasStems && audioSource !== 'stems') onChangeAudioSource('stems');
                    toggleMute(stem.id);
                  }}
                  title="Mute"
                >
                  M
                </button>
                <button
                  type="button"
                  className={`ms-btn ${stem.soloed ? 'soloed' : ''}`}
                  onClick={() => {
                    if (hasStems && audioSource !== 'stems') onChangeAudioSource('stems');
                    toggleSolo(stem.id);
                  }}
                  title="Solo"
                >
                  S
                </button>
                <input
                  type="range"
                  min={0}
                  max={1.25}
                  step={0.05}
                  value={stem.volume}
                  onChange={(e) => setStemVolume(stem.id, Number(e.target.value))}
                  style={{ width: 52, accentColor: stem.color }}
                />
                {/* Real-time live VU meter bar */}
                <div
                  style={{
                    width: 6,
                    height: 28,
                    borderRadius: 4,
                    background: 'rgba(255,255,255,0.08)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'flex-end',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: `${Math.round((audible ? level : 0) * 100)}%`,
                      background: stem.color,
                      transition: 'height 0.06s linear',
                    }}
                  />
                </div>
              </div>

              <div
                className="daw-lane"
                style={{ cursor: 'pointer', padding: '6px 14px', gap: 2 }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const r = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                  onSeek(r * duration);
                }}
              >
                {bars.map((amp, bIdx) => {
                  const barRatio = bIdx / bars.length;
                  const played = barRatio <= progress;
                  return (
                    <span
                      key={bIdx}
                      style={{
                        flex: '1 1 0',
                        height: `${Math.round(amp * 86)}%`,
                        borderRadius: 999,
                        background: played ? stem.color : 'rgba(255,255,255,0.14)',
                        opacity: played ? (audible ? 0.92 : 0.25) : 0.45,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Master FFT Spectrum + Quick Mix Presets */}
      <div className="studio-bottom-grid">
        <div className="studio-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 12,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#94a3b8',
              }}
            >
              Analisador de Espectro Ao Vivo (6 Stems Combinados)
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#64748b' }}>
              Drums · Bass · Guitar · Vocals
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={680}
            height={120}
            style={{
              width: '100%',
              height: 120,
              borderRadius: 10,
              background: '#08090e',
              border: '1px solid rgba(255,255,255,0.06)',
            }}
          />
        </div>

        <div className="studio-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
            <Sliders size={14} color="#94a3b8" />
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 12,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#94a3b8',
              }}
            >
              Presets Rápidos de Stems & Master
            </span>
          </div>

          <div style={{ display: 'flex', gap: 7, marginTop: 12, flexWrap: 'wrap' }}>
            <button type="button" className={`cam-chip ${activePreset === 'full' ? 'active' : ''}`} onClick={() => applyPreset('full')}>
              Mix Completa
            </button>
            <button type="button" className={`cam-chip ${activePreset === 'instrumental' ? 'active' : ''}`} onClick={() => applyPreset('instrumental')}>
              Instrumental (Sem Vocais)
            </button>
            <button type="button" className={`cam-chip ${activePreset === 'vocals' ? 'active' : ''}`} onClick={() => applyPreset('vocals')}>
              Só Vocais (Jeremy)
            </button>
            <button type="button" className={`cam-chip ${activePreset === 'drums' ? 'active' : ''}`} onClick={() => applyPreset('drums')}>
              Só Bateria (Alex)
            </button>
            <button type="button" className={`cam-chip ${activePreset === 'guitar' ? 'active' : ''}`} onClick={() => applyPreset('guitar')}>
              Só Guitarras
            </button>
            <button type="button" className={`cam-chip ${activePreset === 'rhythm' ? 'active' : ''}`} onClick={() => applyPreset('rhythm')}>
              Cozinha (Baixo + Bateria)
            </button>
          </div>

          <div className="fx-slider-card" style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#cbd5e1' }}>
                <Volume2 size={13} /> Master Volume
              </span>
              <span style={{ fontFamily: 'var(--font-mono)', color: '#e2e8f0' }}>{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

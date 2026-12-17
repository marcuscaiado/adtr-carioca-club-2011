import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { formatTime, TrackItem } from '../data/setlist';
import { BandId, DEFAULT_BANDS, FrequencyBandConfig, LiveAudioEngine } from '../engine/LiveAudioEngine';

interface StageRigStudioProps {
  track: TrackItem;
  audioEngine: LiveAudioEngine;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  playbackRate: number;
  sourceMode: 'local-mp4' | 'youtube';
  onTogglePlay: () => void;
  onSeek: (targetSec: number) => void;
  onVolumeChange: (v: number) => void;
  onPlaybackRateChange: (rate: number) => void;
  onBackToShow: () => void;
}

export const StageRigStudio: React.FC<StageRigStudioProps> = ({
  track,
  audioEngine,
  isPlaying,
  currentTime,
  duration,
  volume,
  playbackRate,
  sourceMode,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onPlaybackRateChange,
  onBackToShow,
}) => {
  const [bands, setBands] = useState<FrequencyBandConfig[]>(() => DEFAULT_BANDS.map((b) => ({ ...b })));
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    audioEngine.updateBands(bands);
  }, [bands, audioEngine]);

  // 60fps real-time FFT spectrum visualizer driven by the actual June 9, 2011 recording!
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const bins = audioEngine.getSpectrum(48);
      const barW = w / bins.length;

      for (let i = 0; i < bins.length; i++) {
        const val = bins[i];
        const barH = Math.max(4, val * (h - 14));
        const ratio = i / bins.length;
        const color =
          ratio < 0.18 ? '#ef4444' : ratio < 0.48 ? '#f59e0b' : ratio < 0.78 ? '#22d3ee' : '#ec4899';
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.3 + val * 0.7;
        ctx.fillRect(i * barW + 2, h - barH, barW - 4, barH);
      }
      ctx.globalAlpha = 1;
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [audioEngine]);

  const toggleMute = (id: BandId) => {
    setBands((prev) => prev.map((b) => (b.id === id ? { ...b, muted: !b.muted } : b)));
  };

  const toggleSolo = (id: BandId) => {
    setBands((prev) => prev.map((b) => (b.id === id ? { ...b, soloed: !b.soloed } : b)));
  };

  const setBandGain = (id: BandId, gain: number) => {
    setBands((prev) => prev.map((b) => (b.id === id ? { ...b, gain } : b)));
  };

  const resetMixer = () => {
    setBands(DEFAULT_BANDS.map((b) => ({ ...b })));
    onPlaybackRateChange(1.0);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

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
            Mesa de Som Ao Vivo · Gravação Real 09/06/2011 · {track.tuning}
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 32, fontWeight: 700, marginTop: 4 }}>
            Inside the Pit — Live Audio Console
          </h1>
          <p style={{ fontSize: 13.5, color: '#cbd5e1', marginTop: 4 }}>
            {track.title} · Isole bandas de frequência em tempo real diretamente do áudio original gravado no Carioca Club.
          </p>
        </div>

        <button type="button" className="pill-btn" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={onBackToShow}>
          <ArrowLeft size={15} /> Voltar ao Palco 3D
        </button>
      </div>

      {/* Transport & Real-Time Spectrum */}
      <div className="studio-transport">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            type="button"
            className="play-btn"
            style={{ background: '#ef4444', color: '#fff', boxShadow: '0 0 24px rgba(239,68,68,0.45)' }}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar show ao vivo' : 'Tocar show ao vivo'}
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>

          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600 }}>
              {formatTime(currentTime)} / {formatTime(duration)} · {track.bpm} BPM
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
              Fonte ativa:{' '}
              <strong style={{ color: sourceMode === 'local-mp4' ? '#6ee7b7' : '#f87171' }}>
                {sourceMode === 'local-mp4'
                  ? 'MP4 Preservado Local (EQ & FFT Ao Vivo Ativos)'
                  : 'Câmera YouTube Alternativa (troque para Cam 1 MP4 para EQ em tempo real)'}
              </strong>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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
          <button type="button" className="pill-btn" onClick={resetMixer}>
            <RotateCcw size={14} /> Reset EQ
          </button>
        </div>
      </div>

      {/* Real-Time Frequency Band Isolator on the Real Concert Track */}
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
            <span>Bandas Ao Vivo (4)</span>
            <span>M · S · Gain</span>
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

        {bands.map((band) => {
          const anySolo = bands.some((b) => b.soloed);
          const audible = anySolo ? band.soloed : !band.muted;
          return (
            <div key={band.id} className="daw-track-row" style={{ opacity: audible ? 1 : 0.42 }}>
              <div className="daw-track-controls">
                <div className="stem-color-bar" style={{ background: band.color }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="stem-label">{band.name}</div>
                  <div style={{ fontSize: 10.5, color: '#64748b' }}>
                    {band.rangeLabel} · {band.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  className={`ms-btn ${band.muted ? 'muted' : ''}`}
                  onClick={() => toggleMute(band.id)}
                  title="Mute"
                >
                  M
                </button>
                <button
                  type="button"
                  className={`ms-btn ${band.soloed ? 'soloed' : ''}`}
                  onClick={() => toggleSolo(band.id)}
                  title="Solo"
                >
                  S
                </button>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.05}
                  value={band.gain}
                  onChange={(e) => setBandGain(band.id, Number(e.target.value))}
                  style={{ width: 56, accentColor: band.color }}
                />
              </div>

              <div className="daw-lane" style={{ padding: '8px 16px' }}>
                <div
                  style={{
                    position: 'relative',
                    width: '100%',
                    height: 22,
                    borderRadius: 6,
                    background: 'rgba(255,255,255,0.04)',
                    overflow: 'hidden',
                    cursor: 'pointer',
                  }}
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const r = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    onSeek(r * duration);
                  }}
                >
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: `${Math.round(progress * 100)}%`,
                      background: band.color,
                      opacity: audible ? 0.52 : 0.15,
                      transition: 'width 0.2s linear',
                    }}
                  />
                  <div
                    style={{
                      position: 'relative',
                      zIndex: 2,
                      height: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '0 10px',
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11,
                      color: '#e2e8f0',
                    }}
                  >
                    <span>{band.rangeLabel}</span>
                    <span>{Math.round(band.gain * 100)}%</span>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Live Real-Time FFT Spectrum + Master Output */}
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
              Analisador de Espectro Ao Vivo (FFT · Áudio Real 09/06/2011)
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#64748b' }}>
              Sub · Guitars · Vocals · Crowd
            </span>
          </div>
          <canvas
            ref={canvasRef}
            width={680}
            height={130}
            style={{
              width: '100%',
              height: 130,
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
              Saída Master & Presets Rápidos
            </span>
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

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="cam-chip"
              onClick={() =>
                setBands(
                  DEFAULT_BANDS.map((b) => ({
                    ...b,
                    gain: b.id === 'sub' ? 1.45 : b.id === 'guitars' ? 1.25 : 0.9,
                  })),
                )
              }
            >
              Breakdown Boost
            </button>
            <button
              type="button"
              className="cam-chip"
              onClick={() =>
                setBands(
                  DEFAULT_BANDS.map((b) => ({
                    ...b,
                    soloed: b.id === 'vocals',
                  })),
                )
              }
            >
              Foco Vocais
            </button>
            <button
              type="button"
              className="cam-chip"
              onClick={() =>
                setBands(
                  DEFAULT_BANDS.map((b) => ({
                    ...b,
                    soloed: b.id === 'sub' || b.id === 'guitars',
                  })),
                )
              }
            >
              Só Peso (Guitarras + Bumbo)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

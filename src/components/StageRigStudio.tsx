import React, { useEffect, useState } from 'react';
import { ArrowLeft, Flame, Pause, Play, RotateCcw, Sliders, Volume2 } from 'lucide-react';
import { TrackItem } from '../data/setlist';
import { DEFAULT_STEMS, StemConfig, StemId, SynthFxState, WebAudioSynth } from '../engine/WebAudioSynth';

interface StageRigStudioProps {
  track: TrackItem;
  synth: WebAudioSynth;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onBackToShow: () => void;
  onTriggerStrobe: () => void;
}

const LIVE_PADS = [
  { id: 'bass-drop', key: 'Q', label: '808 Bass Drop', sub: 'Sub Boom' },
  { id: 'china-hit', key: 'W', label: 'China + Kick', sub: 'Breakdown Hit' },
  { id: 'chug-triplet', key: 'E', label: 'Drop-C Chug', sub: '0-0-0 Triplet' },
  { id: 'snare-roll', key: 'R', label: 'Snare Build', sub: 'Pre-Drop Roll' },
  { id: 'feedback', key: 'A', label: 'Marshall Feedback', sub: 'High Gain' },
  { id: 'pick-scrape', key: 'S', label: 'Pick Scrape', sub: 'Slide Into Pit' },
  { id: 'crowd-roar', key: 'D', label: 'Carioca Roar', sub: 'Pista Lotada' },
  { id: 'acoustic-chord', key: 'F', label: 'Acoustic Strum', sub: 'Bis / Encore' },
];

export const StageRigStudio: React.FC<StageRigStudioProps> = ({
  track,
  synth,
  isPlaying,
  onTogglePlay,
  onBackToShow,
  onTriggerStrobe,
}) => {
  const [stems, setStems] = useState<StemConfig[]>(() => DEFAULT_STEMS.map((s) => ({ ...s })));
  const [fx, setFx] = useState<SynthFxState>({
    drive: 0.68,
    cutoff: 14500,
    reverb: 0.3,
    volume: 0.78,
  });
  const [bpm, setBpm] = useState<number>(track.bpm);
  const [activeSectionIdx, setActiveSectionIdx] = useState<number>(0);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [firedPad, setFiredPad] = useState<string | null>(null);

  useEffect(() => {
    setBpm(track.bpm);
    synth.setBpm(track.bpm);
  }, [track.bpm, synth]);

  useEffect(() => {
    synth.updateStems(stems);
  }, [stems, synth]);

  useEffect(() => {
    synth.updateFx(fx);
  }, [fx, synth]);

  useEffect(() => {
    const sec = track.sections[activeSectionIdx];
    synth.setBreakdownMode(Boolean(sec?.breakdown));
  }, [activeSectionIdx, track.sections, synth]);

  useEffect(() => {
    synth.setOnStep((step) => setCurrentStep(step));
    return () => synth.setOnStep(null);
  }, [synth]);

  // Keyboard hotkeys for pads (Q, W, E, R, A, S, D, F)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toUpperCase();
      const pad = LIVE_PADS.find((p) => p.key === k);
      if (pad) {
        synth.triggerPad(pad.id);
        setFiredPad(pad.id);
        if (pad.id === 'bass-drop' || pad.id === 'china-hit') onTriggerStrobe();
        window.setTimeout(() => setFiredPad((prev) => (prev === pad.id ? null : prev)), 180);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [synth, onTriggerStrobe]);

  const toggleMute = (id: StemId) => {
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, muted: !s.muted } : s)));
  };

  const toggleSolo = (id: StemId) => {
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, soloed: !s.soloed } : s)));
  };

  const setStemVolume = (id: StemId, volume: number) => {
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, volume } : s)));
  };

  const toggleStep = (id: StemId, stepIdx: number) => {
    setStems((prev) =>
      prev.map((s) => {
        if (s.id !== id) return s;
        const nextPat = [...s.pattern];
        nextPat[stepIdx] = nextPat[stepIdx] > 0 ? 0 : 1;
        return { ...s, pattern: nextPat };
      }),
    );
  };

  const resetMixer = () => {
    setStems(DEFAULT_STEMS.map((s) => ({ ...s })));
    setBpm(track.bpm);
    synth.setBpm(track.bpm);
  };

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
            Web Audio Multi-Track Breakdown Engine · {track.tuning}
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 700, marginTop: 4 }}>
            Inside the Pit — Stage Rig
          </h1>
          <p style={{ fontSize: 13.5, color: '#cbd5e1', marginTop: 4 }}>
            {track.title} · Isole instrumentos, edite o groove de 16 passos ou dispare drops ao vivo (teclas Q–F).
          </p>
        </div>

        <button type="button" className="pill-btn" style={{ whiteSpace: 'nowrap', flexShrink: 0 }} onClick={onBackToShow}>
          <ArrowLeft size={15} /> Voltar ao Palco 3D
        </button>
      </div>

      {/* Transport Bar */}
      <div className="studio-transport">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <button
            type="button"
            className="play-btn"
            style={{ background: '#ef4444', color: '#fff', boxShadow: '0 0 24px rgba(239,68,68,0.45)' }}
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'Pausar sequenciador' : 'Tocar sequenciador'}
          >
            {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>

          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 600 }}>
              {bpm} BPM · Step {String(currentStep + 1).padStart(2, '0')} / 16
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
              Seção ativa: <strong style={{ color: '#fff' }}>{track.sections[activeSectionIdx]?.name ?? 'Main'}</strong>
              {track.sections[activeSectionIdx]?.breakdown && (
                <span style={{ color: '#fb923c', marginLeft: 8 }}>
                  <Flame size={12} style={{ display: 'inline', verticalAlign: '-2px' }} /> BREAKDOWN MODE
                </span>
              )}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#94a3b8' }}>
            BPM
            <input
              type="range"
              min={95}
              max={205}
              value={bpm}
              onChange={(e) => {
                const v = Number(e.target.value);
                setBpm(v);
                synth.setBpm(v);
              }}
              style={{ width: 110, accentColor: '#ef4444' }}
            />
          </label>
          <button type="button" className="pill-btn" onClick={resetMixer}>
            <RotateCcw size={14} /> Reset
          </button>
        </div>
      </div>

      {/* Multi-Track DAW Grid */}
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
            <span>Tracks ({stems.length})</span>
            <span>M · S · Level</span>
          </div>

          <div className="daw-sections-bar">
            {track.sections.map((sec, idx) => (
              <button
                key={`${sec.name}-${idx}`}
                type="button"
                className={`daw-section-cell ${idx === activeSectionIdx ? 'active' : ''}`}
                onClick={() => setActiveSectionIdx(idx)}
              >
                {sec.name}
              </button>
            ))}
          </div>
        </div>

        {stems.map((stem) => {
          const anySolo = stems.some((s) => s.soloed);
          const audible = anySolo ? stem.soloed : !stem.muted;
          return (
            <div key={stem.id} className="daw-track-row" style={{ opacity: audible ? 1 : 0.42 }}>
              <div className="daw-track-controls">
                <div className="stem-color-bar" style={{ background: stem.color }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="stem-label" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stem.name}
                  </div>
                  <div style={{ fontSize: 10, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {stem.subtitle}
                  </div>
                </div>
                <button
                  type="button"
                  className={`ms-btn ${stem.muted ? 'muted' : ''}`}
                  onClick={() => toggleMute(stem.id)}
                  title="Mute"
                >
                  M
                </button>
                <button
                  type="button"
                  className={`ms-btn ${stem.soloed ? 'soloed' : ''}`}
                  onClick={() => toggleSolo(stem.id)}
                  title="Solo"
                >
                  S
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={stem.volume}
                  onChange={(e) => setStemVolume(stem.id, Number(e.target.value))}
                  style={{ width: 48, accentColor: stem.color }}
                />
              </div>

              <div className="daw-lane">
                {stem.pattern.map((val, stepIdx) => {
                  const isCurrent = isPlaying && currentStep === stepIdx;
                  return (
                    <button
                      key={stepIdx}
                      type="button"
                      className={`daw-step-block ${val > 0 ? 'has-hit' : ''} ${isCurrent ? 'current' : ''}`}
                      style={{
                        background: val > 0 ? stem.color : 'rgba(255,255,255,0.08)',
                        marginLeft: stepIdx % 4 === 0 && stepIdx > 0 ? 6 : 0,
                      }}
                      onClick={() => toggleStep(stem.id, stepIdx)}
                      title={`${stem.name} · Passo ${stepIdx + 1}`}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Bottom Interactive Breakdown Pads + Amp / Master FX */}
      <div className="studio-bottom-grid">
        <div className="studio-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 12,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#94a3b8',
              }}
            >
              Breakdown Soundboard · Clique ou use o teclado
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: '#64748b' }}>Q W E R · A S D F</span>
          </div>

          <div className="pad-grid">
            {LIVE_PADS.map((pad) => (
              <button
                key={pad.id}
                type="button"
                className={`sfx-pad ${firedPad === pad.id ? 'fired' : ''}`}
                onClick={() => {
                  synth.triggerPad(pad.id);
                  setFiredPad(pad.id);
                  if (pad.id === 'bass-drop' || pad.id === 'china-hit') onTriggerStrobe();
                  window.setTimeout(() => setFiredPad((prev) => (prev === pad.id ? null : prev)), 180);
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    color: '#f87171',
                    padding: '2px 6px',
                    borderRadius: 5,
                    background: 'rgba(239,68,68,0.14)',
                  }}
                >
                  {pad.key}
                </span>
                <div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: '#fff' }}>{pad.label}</div>
                  <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>{pad.sub}</div>
                </div>
              </button>
            ))}
          </div>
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
              Marshall Rig & Master FX
            </span>
          </div>

          <div className="fx-grid">
            <div className="fx-slider-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#cbd5e1' }}>Amp Drive</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#f87171' }}>{Math.round(fx.drive * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={fx.drive}
                onChange={(e) => setFx((p) => ({ ...p, drive: Number(e.target.value) }))}
              />
            </div>

            <div className="fx-slider-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#cbd5e1' }}>Cab Cutoff</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#22d3ee' }}>{Math.round(fx.cutoff)} Hz</span>
              </div>
              <input
                type="range"
                min={600}
                max={18000}
                step={100}
                value={fx.cutoff}
                onChange={(e) => setFx((p) => ({ ...p, cutoff: Number(e.target.value) }))}
              />
            </div>

            <div className="fx-slider-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ color: '#cbd5e1' }}>Club Space</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#a855f7' }}>{Math.round(fx.reverb * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={fx.reverb}
                onChange={(e) => setFx((p) => ({ ...p, reverb: Number(e.target.value) }))}
              />
            </div>

            <div className="fx-slider-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#cbd5e1' }}>
                  <Volume2 size={12} /> Master
                </span>
                <span style={{ fontFamily: 'var(--font-mono)', color: '#e2e8f0' }}>{Math.round(fx.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={fx.volume}
                onChange={(e) => setFx((p) => ({ ...p, volume: Number(e.target.value) }))}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

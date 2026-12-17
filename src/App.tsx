import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Columns2,
  Flame,
  HardDrive,
  Info,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatTime,
  generateWaveformBars,
  getCueAtProgress,
  getRealLifeFanView,
  inferFanStagePreset,
  SETLIST,
  SHOW_META,
  TrackItem,
} from './data/setlist';
import { CAMERA_PRESETS, CameraPresetId, CariocaStageScene } from './engine/CariocaStageScene';
import { LiveAudioEngine } from './engine/LiveAudioEngine';
import { YouTubeStagePlayer } from './components/YouTubeStagePlayer';
import { SetlistDrawer } from './components/SetlistDrawer';
import { InfoModal } from './components/InfoModal';
import { StageRigStudio } from './components/StageRigStudio';

function getInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const trackParam = params.get('track');
  const camParam = params.get('cam') as CameraPresetId | null;
  const compareParam = params.get('compare');
  const viewParam = params.get('view');

  const initialTrack =
    SETLIST.find((t) => t.id === trackParam || String(t.index) === trackParam) ??
    SETLIST[1]; // Start on "Sticks & Bricks" (epic opening song!)

  const validCam = CAMERA_PRESETS.some((c) => c.id === camParam) ? camParam! : 'mezanino';

  return {
    track: initialTrack,
    cameraPreset: validCam,
    compareMode: compareParam === '1' || compareParam === 'true',
    viewMode: (viewParam === 'rig' ? 'rig' : 'stage') as 'stage' | 'rig',
  };
}

export function App() {
  const initial = useMemo(() => getInitialUrlState(), []);

  const [currentTrack, setCurrentTrack] = useState<TrackItem>(initial.track);
  const [selectedCameraIdx, setSelectedCameraIdx] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>(initial.cameraPreset);
  const [compareMode, setCompareMode] = useState<boolean>(initial.compareMode);
  const [viewMode, setViewMode] = useState<'stage' | 'rig'>(initial.viewMode);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [sourceMode, setSourceMode] = useState<'local-mp4' | 'youtube'>('local-mp4');

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(initial.track.durationSec);
  const [seekRequest, setSeekRequest] = useState<{ time: number; seq: number } | null>(null);

  const [crowdAnimated, setCrowdAnimated] = useState<boolean>(true);
  const [syncFanPov, setSyncFanPov] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(0.88);
  const [muted, setMuted] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const [setlistOpen, setSetlistOpen] = useState<boolean>(false);
  const [infoOpen, setInfoOpen] = useState<boolean>(false);
  const [camMenuOpen, setCamMenuOpen] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<CariocaStageScene | null>(null);
  const audioEngineRef = useRef<LiveAudioEngine | null>(null);

  if (!audioEngineRef.current) {
    audioEngineRef.current = new LiveAudioEngine();
  }

  const activeFanCam = currentTrack.cameras[selectedCameraIdx] ?? currentTrack.cameras[0];
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const activeCue = useMemo(() => getCueAtProgress(currentTrack, progress), [currentTrack, progress]);
  const waveformBars = useMemo(() => generateWaveformBars(currentTrack.waveformSeed, 48), [currentTrack.waveformSeed]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Mount Three.js 3D Carioca Club scene once
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const stageScene = new CariocaStageScene(el);
    sceneRef.current = stageScene;
    return () => {
      stageScene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Cleanup audio engine on unmount
  useEffect(() => {
    const engine = audioEngineRef.current;
    return () => {
      engine?.dispose();
    };
  }, []);

  // Automatically fly 3D camera into the active fan's perspective whenever Compare + Sync POV is on
  useEffect(() => {
    if (compareMode && syncFanPov) {
      setCameraPreset(inferFanStagePreset(activeFanCam));
    }
  }, [compareMode, syncFanPov, activeFanCam]);

  // Push live state + real-time Web Audio FFT sampler to Three.js scene
  useEffect(() => {
    const useFanExactView = compareMode && syncFanPov && cameraPreset !== 'orbit';
    const engine = audioEngineRef.current;
    sceneRef.current?.updateState({
      isPlaying: isPlaying || !hasInteracted,
      bpm: currentTrack.bpm,
      cue: activeCue,
      crowdAnimated,
      cameraPreset,
      customCameraView: useFanExactView ? getRealLifeFanView(activeFanCam) : null,
      audioSampler: engine ? () => engine.sampleLevels() : null,
    });
  }, [
    isPlaying,
    hasInteracted,
    currentTrack.bpm,
    activeCue,
    crowdAnimated,
    cameraPreset,
    compareMode,
    syncFanPov,
    activeFanCam,
  ]);

  // Sync URL query params silently for instant sharing
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set('track', currentTrack.id);
    url.searchParams.set('cam', cameraPreset);
    if (compareMode) url.searchParams.set('compare', '1');
    else url.searchParams.delete('compare');
    if (viewMode === 'rig') url.searchParams.set('view', 'rig');
    else url.searchParams.delete('view');
    window.history.replaceState({}, '', url.toString());
  }, [currentTrack.id, cameraPreset, compareMode, viewMode]);

  const handleSelectTrack = useCallback((track: TrackItem, autoPlay = true) => {
    setCurrentTrack(track);
    setSelectedCameraIdx(0);
    setCurrentTime(0);
    setDuration(track.durationSec);
    setHasInteracted(true);
    if (autoPlay) setIsPlaying(true);
    sceneRef.current?.triggerStrobeBurst();
  }, []);

  const handlePrevTrack = useCallback(() => {
    const idx = SETLIST.findIndex((t) => t.id === currentTrack.id);
    const prev = SETLIST[(idx - 1 + SETLIST.length) % SETLIST.length];
    handleSelectTrack(prev, true);
  }, [currentTrack.id, handleSelectTrack]);

  const handleNextTrack = useCallback(() => {
    const idx = SETLIST.findIndex((t) => t.id === currentTrack.id);
    const next = SETLIST[(idx + 1) % SETLIST.length];
    handleSelectTrack(next, true);
  }, [currentTrack.id, handleSelectTrack]);

  const handleTogglePlay = useCallback(() => {
    audioEngineRef.current?.resume();
    setHasInteracted(true);
    setIsPlaying((p) => !p);
  }, []);

  const handleTimeUpdate = useCallback((cur: number, dur: number) => {
    setCurrentTime(cur);
    if (dur > 0) setDuration(dur);
  }, []);

  const handleSeek = useCallback((targetSec: number) => {
    setCurrentTime(targetSec);
    setSeekRequest({ time: targetSec, seq: Date.now() });
    setHasInteracted(true);
  }, []);

  const handleWaveformSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    handleSeek(ratio * duration);
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareTitle = `ADTR — Carioca Club 2011 (${currentTrack.title})`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: shareTitle,
          text: 'Recriação 3D interativa do show lendário do A Day to Remember no Carioca Club (09/06/2011)!',
          url: shareUrl,
        });
        return;
      }
    } catch {
      // User canceled share sheet, fall through to clipboard
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link direto da música e câmera copiado!');
    } catch {
      showToast('URL atualizada na barra do navegador.');
    }
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.();
      setIsFullscreen(true);
    } else {
      void document.exitFullscreen?.();
      setIsFullscreen(false);
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (viewMode === 'stage' && e.key.toLowerCase() === 'c') {
        setCompareMode((v) => !v);
      } else if (viewMode === 'stage' && e.key.toLowerCase() === 'm') {
        setCrowdAnimated((v) => !v);
      } else if (e.key === 'ArrowRight') {
        handleNextTrack();
      } else if (e.key === 'ArrowLeft') {
        handlePrevTrack();
      } else if (viewMode === 'stage' && e.key >= '1' && e.key <= '6') {
        const preset = CAMERA_PRESETS[Number(e.key) - 1];
        if (preset) setCameraPreset(preset.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, handleTogglePlay, handleNextTrack, handlePrevTrack]);

  const currentCamMeta = CAMERA_PRESETS.find((c) => c.id === cameraPreset) ?? CAMERA_PRESETS[0];

  return (
    <div className="app-shell">
      {/* Top Floating HUD */}
      <header className="top-hud">
        <div className="brand-lockup">
          <div className="brand-emblem" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2L21 7V17L12 22L3 17V7L12 2Z"
                stroke="#ef4444"
                strokeWidth="1.8"
                fill="rgba(239,68,68,0.16)"
              />
              <path d="M12 6.5L16.5 16.5H7.5L12 6.5Z" stroke="#fff" strokeWidth="1.6" />
            </svg>
          </div>
          <div className="brand-text">
            <span className="brand-kicker">{SHOW_META.band}</span>
            <span className="brand-title">CARIOCA CLUB 2011</span>
          </div>
          <span className="brand-date-badge">QUI · 09/06/2011 · SP</span>
        </div>

        <div className="hud-actions">
          <button
            type="button"
            className={`pill-btn ${setlistOpen ? 'active' : ''}`}
            onClick={() => setSetlistOpen(true)}
          >
            <ListMusic size={15} /> Setlist
          </button>

          {viewMode === 'stage' && (
            <button
              type="button"
              className={`pill-btn ${compareMode ? 'active' : ''}`}
              onClick={() => setCompareMode((v) => !v)}
              title="Comparar palco 3D lado a lado com filmagens reais de 09/06/2011 (Tecla C)"
            >
              <Columns2 size={15} /> Compare
            </button>
          )}

          <button
            type="button"
            className={`pill-btn ${viewMode === 'rig' ? 'accent-active' : ''}`}
            onClick={() => setViewMode((v) => (v === 'rig' ? 'stage' : 'rig'))}
            title="Abrir mesa de som & EQ ao vivo sobre a gravação real de 09/06/2011"
          >
            <Sliders size={15} /> Inside the Pit
          </button>

          {viewMode === 'stage' && (
            <div className="camera-menu-wrap">
              <button
                type="button"
                className="pill-btn"
                onClick={() => setCamMenuOpen((v) => !v)}
              >
                <Camera size={15} /> {currentCamMeta.label} <ChevronDown size={14} />
              </button>

              {camMenuOpen && (
                <div className="camera-dropdown">
                  {CAMERA_PRESETS.map((preset, idx) => (
                    <button
                      key={preset.id}
                      type="button"
                      className={`camera-option ${preset.id === cameraPreset ? 'selected' : ''}`}
                      onClick={() => {
                        setCameraPreset(preset.id);
                        setSyncFanPov(false);
                        setCamMenuOpen(false);
                      }}
                    >
                      <span className="camera-option-title">
                        {idx + 1}. {preset.label}
                      </span>
                      <span className="camera-option-sub">{preset.subtitle}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="pill-btn"
            onClick={() => void handleShare()}
            title="Copiar link desta música e ângulo para compartilhar"
          >
            <Share2 size={14} /> Compartilhar
          </button>

          <button
            type="button"
            className="pill-btn pill-icon-btn"
            onClick={() => setInfoOpen(true)}
            aria-label="Sobre o show histórico"
            title="Sobre o show de 09/06/2011 e créditos"
          >
            <Info size={16} />
          </button>
        </div>
      </header>

      {toast && <div className="toast-banner">{toast}</div>}

      {/* Main Viewport: Stage 3D + Persistent Real MP4 / YouTube Compare Player */}
      <main
        className="stage-viewport"
        style={{ display: viewMode === 'stage' ? 'flex' : 'none' }}
        onClick={() => {
          if (camMenuOpen) setCamMenuOpen(false);
        }}
      >
        <YouTubeStagePlayer
          track={currentTrack}
          camera={activeFanCam}
          compareMode={compareMode}
          isPlaying={isPlaying}
          volume={volume}
          muted={muted}
          playbackRate={playbackRate}
          seekRequest={seekRequest}
          audioEngine={audioEngineRef.current}
          selectedCameraIndex={selectedCameraIdx}
          onSelectCamera={(idx) => {
            setSelectedCameraIdx(idx);
            if (syncFanPov) {
              const targetCam = currentTrack.cameras[idx] ?? currentTrack.cameras[0];
              setCameraPreset(inferFanStagePreset(targetCam));
            }
          }}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleNextTrack}
          onPlayStateSync={(playing) => {
            setIsPlaying(playing);
            if (playing) setHasInteracted(true);
          }}
          onSourceModeChange={setSourceMode}
        />

        <div className="stage-3d-pane">
          <div ref={stageContainerRef} style={{ width: '100%', height: '100%' }} />

          {/* First-visit quick start CTA pill right over the live 3D stage */}
          {!hasInteracted && !isPlaying && (
            <div
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 28,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 12,
                textAlign: 'center',
                padding: '22px 28px',
                borderRadius: 20,
                background: 'rgba(8, 9, 13, 0.76)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(255,255,255,0.16)',
                boxShadow: '0 24px 80px rgba(0,0,0,0.75)',
                maxWidth: 430,
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 11,
                  letterSpacing: '0.22em',
                  color: '#f87171',
                  textTransform: 'uppercase',
                }}
              >
                Estreia em São Paulo · 09 de Junho de 2011
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, lineHeight: 1.15 }}>
                A Day to Remember ao vivo no Carioca Club
              </div>
              <p style={{ fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
                17 faixas reais preservadas de 09/06/2011 com palco 3D calibrado à perspectiva real dos fãs e
                iluminação reativa ao áudio original.
              </p>
              <div style={{ display: 'flex', gap: 10, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="pill-btn accent-active"
                  style={{ height: 42, padding: '0 22px', fontSize: 14, fontWeight: 600 }}
                  onClick={() => {
                    audioEngineRef.current?.resume();
                    setHasInteracted(true);
                    setIsPlaying(true);
                    sceneRef.current?.triggerStrobeBurst();
                  }}
                >
                  <Play size={16} fill="currentColor" /> Iniciar Show (Ao Vivo 2011)
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ height: 42 }}
                  onClick={() => {
                    audioEngineRef.current?.resume();
                    setCompareMode(true);
                    setHasInteracted(true);
                    setIsPlaying(true);
                  }}
                >
                  <Columns2 size={15} /> Abrir com Compare
                </button>
              </div>
            </div>
          )}

          {/* Live Synced Fan POV Indicator when Compare split-screen is open */}
          {compareMode && (
            <div
              style={{
                position: 'absolute',
                top: 74,
                right: 20,
                zIndex: 26,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(10, 11, 16, 0.78)',
                backdropFilter: 'blur(12px)',
                border: '1px solid rgba(239, 68, 68, 0.45)',
                fontSize: 11.5,
                color: '#f8fafc',
              }}
            >
              <span className="live-dot" />
              <span>
                POV 3D · <strong>{activeFanCam.uploader}</strong> ({currentCamMeta.label})
              </span>
              <button
                type="button"
                className={`cam-chip ${syncFanPov ? 'active' : ''}`}
                style={{ padding: '2px 8px', fontSize: 10 }}
                onClick={() => setSyncFanPov((v) => !v)}
                title="Sincronizar automaticamente o ângulo 3D com a perspectiva real de cada fã"
              >
                {syncFanPov ? 'Auto POV: ON' : 'Auto POV: OFF'}
              </button>
            </div>
          )}

          {/* Live Cue & Historical Moment Pill */}
          <div className="live-cue-badge">
            <span className="live-dot" />
            <div>
              <div className="cue-title">
                {activeCue.label} · {currentTrack.bpm} BPM · {currentTrack.tuning}
              </div>
              <div className="cue-sub">{currentTrack.signatureMoment}</div>
            </div>
          </div>
        </div>
      </main>

      {/* Inside the Pit — Real Live Audio Console & Frequency Isolator */}
      {viewMode === 'rig' && audioEngineRef.current && (
        <StageRigStudio
          track={currentTrack}
          audioEngine={audioEngineRef.current}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          playbackRate={playbackRate}
          sourceMode={sourceMode}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onVolumeChange={setVolume}
          onPlaybackRateChange={setPlaybackRate}
          onBackToShow={() => setViewMode('stage')}
        />
      )}

      {/* Bottom Concert Transport Bar (Stage View) */}
      {viewMode === 'stage' && (
        <footer className="transport-bar">
          <div className="transport-controls">
            <button type="button" className="skip-btn" onClick={handlePrevTrack} aria-label="Música anterior">
              <SkipBack size={18} />
            </button>
            <button
              type="button"
              className="play-btn"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? 'Pausar show' : 'Tocar show'}
            >
              {isPlaying ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" style={{ marginLeft: 2 }} />}
            </button>
            <button type="button" className="skip-btn" onClick={handleNextTrack} aria-label="Próxima música">
              <SkipForward size={18} />
            </button>
          </div>

          <div className="track-meta">
            <div className="track-name" title={currentTrack.title}>
              {currentTrack.title}
            </div>
            <div className="track-sub">
              <span className="track-num">
                {String(currentTrack.index).padStart(2, '0')} / {SETLIST.length}
              </span>
              <span>Carioca Club · 09/06/2011</span>
            </div>
          </div>

          <div className="waveform-wrap">
            <span className="time-code">{formatTime(currentTime)}</span>
            <div
              className="waveform-track"
              onClick={handleWaveformSeek}
              role="slider"
              aria-label="Linha do tempo da música"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration)}
              aria-valuenow={Math.round(currentTime)}
              tabIndex={0}
            >
              {waveformBars.map((amp, idx) => {
                const barProg = idx / waveformBars.length;
                const played = barProg <= progress;
                return (
                  <span
                    key={idx}
                    className={`waveform-bar ${played ? 'played' : ''}`}
                    style={{ height: `${Math.round(amp * 100)}%` }}
                  />
                );
              })}
            </div>
            <span className="time-code">{formatTime(duration)}</span>
          </div>

          <div className="transport-right">
            <span
              className="cam-chip active"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontFamily: 'var(--font-mono)',
                fontSize: 10.5,
                cursor: 'default',
                background: sourceMode === 'local-mp4' ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.18)',
                borderColor: sourceMode === 'local-mp4' ? 'rgba(52,211,153,0.45)' : 'rgba(239,68,68,0.5)',
                color: sourceMode === 'local-mp4' ? '#6ee7b7' : '#fca5a5',
              }}
              title={
                sourceMode === 'local-mp4'
                  ? 'Tocando arquivo MP4 preservado localmente com iluminação reativa ao áudio original'
                  : 'Tocando câmera alternativa direto do YouTube'
              }
            >
              <HardDrive size={11} /> {sourceMode === 'local-mp4' ? 'MP4 2011' : 'YouTube'}
            </span>

            <button
              type="button"
              className={`pill-btn pill-icon-btn ${crowdAnimated ? 'accent-active' : ''}`}
              onClick={() => setCrowdAnimated((v) => !v)}
              title={crowdAnimated ? 'Mosh Pit / Animação da Plateia: ATIVO (Tecla M)' : 'Animação da Plateia: PAUSADA'}
              aria-label="Alternar animação da plateia"
            >
              <Flame size={15} />
            </button>

            <button
              type="button"
              className="pill-btn pill-icon-btn"
              onClick={() => setMuted((m) => !m)}
              title={muted ? 'Ativar som' : 'Silenciar'}
              aria-label="Mutar ou desmutar"
            >
              {muted || volume === 0 ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>

            <button
              type="button"
              className="pill-btn pill-icon-btn"
              onClick={toggleFullscreen}
              title="Tela cheia"
              aria-label="Alternar tela cheia"
            >
              {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
          </div>
        </footer>
      )}

      <SetlistDrawer
        open={setlistOpen}
        currentTrackId={currentTrack.id}
        onSelectTrack={(t) => handleSelectTrack(t, true)}
        onClose={() => setSetlistOpen(false)}
      />

      <InfoModal open={infoOpen} onClose={() => setInfoOpen(false)} />
    </div>
  );
}

export default App;

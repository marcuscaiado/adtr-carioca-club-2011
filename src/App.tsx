import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  Columns2,
  Disc3,
  Flame,
  Info,
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Radio,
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
import { DEFAULT_REAL_STEMS, RealStemTrack, StemMixerEngine } from './engine/StemMixerEngine';
import { YouTubeStagePlayer } from './components/YouTubeStagePlayer';
import { StudioAudioPlayer } from './components/StudioAudioPlayer';
import { SetlistDrawer } from './components/SetlistDrawer';
import { InfoModal } from './components/InfoModal';
import { StageRigStudio } from './components/StageRigStudio';

function getInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const trackParam = params.get('track');
  const camParam = params.get('cam') as CameraPresetId | null;
  const compareParam = params.get('compare');
  const viewParam = params.get('view');
  const audioParam = params.get('audio');

  const initialTrack =
    SETLIST.find((t) => t.id === trackParam || String(t.index) === trackParam) ??
    SETLIST[1]; // Start on "01 · Sticks & Bricks"

  const validCam = CAMERA_PRESETS.some((c) => c.id === camParam) ? camParam! : 'mezanino';

  return {
    track: initialTrack,
    cameraPreset: validCam,
    compareMode: compareParam === '1' || compareParam === 'true',
    viewMode: (viewParam === 'rig' ? 'rig' : 'stage') as 'stage' | 'rig',
    audioSource: (audioParam === 'stems' ? 'stems' : 'live') as 'live' | 'stems',
  };
}

export function App() {
  const initial = useMemo(() => getInitialUrlState(), []);

  const [currentTrack, setCurrentTrack] = useState<TrackItem>(initial.track);
  const [selectedCameraIdx, setSelectedCameraIdx] = useState<number>(0);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>(initial.cameraPreset);
  const [compareMode, setCompareMode] = useState<boolean>(initial.compareMode);
  const [viewMode, setViewMode] = useState<'stage' | 'rig'>(initial.viewMode);
  const [audioSource, setAudioSource] = useState<'live' | 'stems'>(initial.audioSource);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);
  const [stemStatus, setStemStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [stems, setStems] = useState<RealStemTrack[]>(() => DEFAULT_REAL_STEMS.map((s) => ({ ...s })));

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(initial.track.durationSec);
  const [seekRequest, setSeekRequest] = useState<{ time: number; seq: number } | null>(null);

  const [crowdAnimated, setCrowdAnimated] = useState<boolean>(true);
  const [syncFanPov, setSyncFanPov] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('adtr_auto_pov');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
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
  const liveAudioRef = useRef<LiveAudioEngine | null>(null);
  const stemEngineRef = useRef<StemMixerEngine | null>(null);

  if (!liveAudioRef.current) liveAudioRef.current = new LiveAudioEngine();
  if (!stemEngineRef.current) stemEngineRef.current = new StemMixerEngine();

  const activeFanCam = currentTrack.cameras[selectedCameraIdx] ?? currentTrack.cameras[0];
  const progress = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const activeCue = useMemo(() => getCueAtProgress(currentTrack, progress), [currentTrack, progress]);
  const waveformBars = useMemo(() => generateWaveformBars(currentTrack.waveformSeed, 48), [currentTrack.waveformSeed]);
  const isLocalHost = useMemo(
    () =>
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.hostname === '::1',
    [],
  );
  const supportsFullscreen = useMemo(
    () => typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen),
    [],
  );
  const hasLocalStems = isLocalHost && Boolean(currentTrack.stemsFolder);
  const hasStudioOption = hasLocalStems || Boolean(currentTrack.studioYoutubeId);
  const effectiveAudioSource: 'live' | 'stems' = audioSource === 'stems' && hasStudioOption ? 'stems' : 'live';
  const useLocalStemsEngine = effectiveAudioSource === 'stems' && hasLocalStems;
  const useRemoteStudioPlayer = effectiveAudioSource === 'stems' && !hasLocalStems && Boolean(currentTrack.studioYoutubeId);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Persist Auto POV preference in localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem('adtr_auto_pov', syncFanPov ? '1' : '0');
    } catch {
      // ignore storage restrictions
    }
  }, [syncFanPov]);

  // Mount Three.js 3D Carioca Club scene once (dragging/zooming with mouse automatically disables Auto POV!)
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const stageScene = new CariocaStageScene(el, {
      onUserCameraOverride: () => {
        setSyncFanPov(false);
        setCameraPreset('orbit');
      },
    });
    sceneRef.current = stageScene;
    return () => {
      stageScene.dispose();
      sceneRef.current = null;
    };
  }, []);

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

  // Wire StemMixerEngine callbacks (only active when running local 6-stem engine)
  useEffect(() => {
    const engine = stemEngineRef.current;
    if (!engine) return;
    engine.setCallbacks({
      onTimeUpdate: (cur, dur) => {
        if (useLocalStemsEngine) {
          setCurrentTime(cur);
          if (dur > 0) setDuration(dur);
        }
      },
      onEnded: () => {
        if (useLocalStemsEngine) {
          handleNextTrack();
        }
      },
      onStatusChange: (st) => setStemStatus(st),
    });
  }, [useLocalStemsEngine, handleNextTrack]);

  // Sync StemMixerEngine track loading, play/pause, mix, volume, speed
  useEffect(() => {
    const engine = stemEngineRef.current;
    if (!engine) return;
    engine.updateStems(stems);
  }, [stems]);

  useEffect(() => {
    const engine = stemEngineRef.current;
    if (!engine) return;
    engine.setMasterVolume(volume, muted);
    engine.setPlaybackRate(playbackRate);
  }, [volume, muted, playbackRate]);

  useEffect(() => {
    const engine = stemEngineRef.current;
    if (!engine) return;
    if (useLocalStemsEngine && currentTrack.stemsFolder) {
      engine.loadTrack(currentTrack.stemsFolder, isPlaying);
      if (isPlaying) void engine.play();
      else engine.pause();
    } else {
      engine.pause();
    }
  }, [useLocalStemsEngine, currentTrack.stemsFolder, isPlaying]);

  // Automatically fly 3D camera into the active fan's perspective whenever Compare + Sync POV is on
  useEffect(() => {
    if (compareMode && syncFanPov) {
      setCameraPreset(inferFanStagePreset(activeFanCam));
    }
  }, [compareMode, syncFanPov, activeFanCam]);

  // Push live state + real-time FFT sampler (from either real MP4 live recording OR real 6-stem studio mix!) to 3D scene
  useEffect(() => {
    const useFanExactView = compareMode && syncFanPov && cameraPreset !== 'orbit';
    const liveEngine = liveAudioRef.current;
    const stemEngine = stemEngineRef.current;
    sceneRef.current?.updateState({
      isPlaying: isPlaying || !hasInteracted,
      bpm: currentTrack.bpm,
      cue: activeCue,
      crowdAnimated,
      cameraPreset,
      customCameraView: useFanExactView ? getRealLifeFanView(activeFanCam) : null,
      audioSampler: () =>
        useLocalStemsEngine
          ? (stemEngine?.sampleLevels() ?? { bass: 0, mid: 0, high: 0, overall: 0 })
          : (liveEngine?.sampleLevels() ?? { bass: 0, mid: 0, high: 0, overall: 0 }),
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
    useLocalStemsEngine,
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
    if (effectiveAudioSource === 'stems') url.searchParams.set('audio', 'stems');
    else url.searchParams.delete('audio');
    window.history.replaceState({}, '', url.toString());
  }, [currentTrack.id, cameraPreset, compareMode, viewMode, effectiveAudioSource]);

  const handleTogglePlay = useCallback(() => {
    liveAudioRef.current?.resume();
    setHasInteracted(true);
    setIsPlaying((p) => !p);
  }, []);

  const handleTimeUpdate = useCallback((cur: number, dur: number) => {
    setCurrentTime(cur);
    if (dur > 0) setDuration(dur);
  }, []);

  const handleSeek = useCallback(
    (targetSec: number) => {
      setCurrentTime(targetSec);
      setHasInteracted(true);
      if (useLocalStemsEngine) {
        stemEngineRef.current?.seek(targetSec);
      }
      setSeekRequest({ time: targetSec, seq: Date.now() });
    },
    [useLocalStemsEngine],
  );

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
      // Fall through to clipboard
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
        if (preset) {
          setCameraPreset(preset.id);
          setSyncFanPov(false);
        }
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
            onClick={() => {
              const next = viewMode === 'rig' ? 'stage' : 'rig';
              setViewMode(next);
              if (next === 'rig' && hasStudioOption) {
                setAudioSource('stems');
              }
            }}
            title="Abrir estúdio de 6 stems (Vocais, Guitarra, Baixo, Bateria, Piano, Synths)"
          >
            <Sliders size={15} /> <span className="hide-xs">Stems</span>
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
            <Share2 size={14} /> <span className="hide-sm">Compartilhar</span>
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
          audioSource={effectiveAudioSource}
          volume={volume}
          muted={muted}
          playbackRate={playbackRate}
          seekRequest={seekRequest}
          audioEngine={liveAudioRef.current}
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
            if (effectiveAudioSource === 'live') {
              setIsPlaying(playing);
              if (playing) setHasInteracted(true);
            }
          }}
        />

        <StudioAudioPlayer
          studioYoutubeId={currentTrack.studioYoutubeId}
          active={useRemoteStudioPlayer}
          isPlaying={isPlaying}
          volume={volume}
          muted={muted}
          seekRequest={seekRequest}
          onTimeUpdate={handleTimeUpdate}
          onEnded={handleNextTrack}
          onPlayStateSync={(playing) => {
            if (useRemoteStudioPlayer) {
              setIsPlaying(playing);
              if (playing) setHasInteracted(true);
            }
          }}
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
                background: 'rgba(8, 9, 13, 0.78)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(255,255,255,0.16)',
                boxShadow: '0 24px 80px rgba(0,0,0,0.75)',
                maxWidth: 460,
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
                Alterne em tempo real entre a <strong>gravação original de 09/06/2011</strong> e o{' '}
                <strong>{hasLocalStems ? 'áudio de estúdio em 6 stems reais' : 'áudio oficial de estúdio'}</strong> sobre o
                palco 3D do Carioca Club.
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="pill-btn accent-active"
                  style={{ height: 40, padding: '0 18px', fontSize: 13, fontWeight: 600 }}
                  onClick={() => {
                    liveAudioRef.current?.resume();
                    setAudioSource('live');
                    setCompareMode(true);
                    setHasInteracted(true);
                    setIsPlaying(true);
                    sceneRef.current?.triggerStrobeBurst();
                  }}
                >
                  <Columns2 size={15} /> Ao Vivo 2011 + Compare
                </button>
                {hasStudioOption && (
                  <button
                    type="button"
                    className="pill-btn"
                    style={{ height: 40, padding: '0 16px', fontSize: 13 }}
                    onClick={() => {
                      setAudioSource('stems');
                      setHasInteracted(true);
                      setIsPlaying(true);
                      sceneRef.current?.triggerStrobeBurst();
                    }}
                  >
                    <Disc3 size={15} /> {hasLocalStems ? 'Ouvir em Estúdio (6 Stems)' : 'Ouvir em Estúdio'}
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Live Synced Fan POV Indicator when Compare split-screen is open */}
          {compareMode && (
            <div className="fan-pov-pill">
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

      {/* Inside the Pit — Real 6-Stem Studio DAW */}
      {viewMode === 'rig' && stemEngineRef.current && (
        <StageRigStudio
          track={currentTrack}
          stemEngine={stemEngineRef.current}
          stems={stems}
          onChangeStems={setStems}
          audioSource={effectiveAudioSource}
          onChangeAudioSource={(src) => {
            setAudioSource(src);
            setHasInteracted(true);
          }}
          stemStatus={stemStatus}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          volume={volume}
          playbackRate={playbackRate}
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
          {/* Slim mobile scrub bar pinned to the top edge of footer */}
          <div
            className="mobile-progress-rail"
            onClick={handleWaveformSeek}
            role="slider"
            aria-label="Progresso da música"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            tabIndex={0}
          >
            <div className="mobile-progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>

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
                {String(currentTrack.index).padStart(2, '0')} / {SETLIST.length - 1}
              </span>
              <span>
                {effectiveAudioSource === 'stems'
                  ? hasLocalStems
                    ? 'Estúdio · 6 Stems'
                    : 'Áudio Oficial de Estúdio'
                  : 'Carioca Club · 09/06/2011'}
              </span>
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
            {hasStudioOption && (
              <div
                className="audio-source-toggle"
                title={
                  hasLocalStems
                    ? 'Alternar entre a gravação real ao vivo (2011) e os 6 stems reais de estúdio'
                    : 'Alternar entre a gravação ao vivo do Carioca Club (2011) e o áudio oficial de estúdio'
                }
              >
                <button
                  type="button"
                  className={`source-btn ${effectiveAudioSource === 'live' ? 'active' : ''}`}
                  onClick={() => setAudioSource('live')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Radio size={11} /> Ao Vivo
                </button>
                <button
                  type="button"
                  className={`source-btn ${effectiveAudioSource === 'stems' ? 'synth-active' : ''}`}
                  onClick={() => {
                    setAudioSource('stems');
                    setHasInteracted(true);
                  }}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                >
                  <Disc3 size={11} /> Estúdio
                </button>
              </div>
            )}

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

            {supportsFullscreen && (
              <button
                type="button"
                className="pill-btn pill-icon-btn hide-sm"
                onClick={toggleFullscreen}
                title="Tela cheia"
                aria-label="Alternar tela cheia"
              >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            )}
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

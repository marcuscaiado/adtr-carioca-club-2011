import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, HardDrive, Video } from 'lucide-react';
import { FanCamera, TrackItem } from '../data/setlist';
import { LiveAudioEngine } from '../engine/LiveAudioEngine';

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
            onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
            onError?: () => void;
          };
        },
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YTPlayerInstance {
  loadVideoById: (videoId: string, startSeconds?: number) => void;
  cueVideoById: (videoId: string, startSeconds?: number) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YouTubeStagePlayerProps {
  track: TrackItem;
  camera: FanCamera;
  compareMode: boolean;
  isPlaying: boolean;
  /** When 'stems', live video stays muted (still plays visually if Compare is open!) so studio stems own the audio */
  audioSource: 'live' | 'stems';
  volume: number;
  muted: boolean;
  playbackRate: number;
  seekRequest: { time: number; seq: number } | null;
  audioEngine: LiveAudioEngine;
  onSelectCamera: (camIndex: number) => void;
  selectedCameraIndex: number;
  onTimeUpdate: (currentSec: number, durationSec: number) => void;
  onEnded: () => void;
  onPlayStateSync: (playing: boolean) => void;
  onSourceModeChange?: (mode: 'local-mp4' | 'youtube') => void;
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (!ytApiPromise) {
    ytApiPromise = new Promise((resolve) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    });
  }
  return ytApiPromise;
}

export const YouTubeStagePlayer: React.FC<YouTubeStagePlayerProps> = ({
  track,
  camera,
  compareMode,
  isPlaying,
  audioSource,
  volume,
  muted,
  playbackRate,
  seekRequest,
  audioEngine,
  onSelectCamera,
  selectedCameraIndex,
  onTimeUpdate,
  onEnded,
  onPlayStateSync,
  onSourceModeChange,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytHostRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const activeYtIdRef = useRef<string>(camera.youtubeId);
  const isPlayingRef = useRef(isPlaying);

  const [localFailed, setLocalFailed] = useState<boolean>(false);
  const [ytReady, setYtReady] = useState<boolean>(false);

  const isLocalHost =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.hostname === '::1';

  // Only attempt local MP4 streaming when running locally (avoids 404 probes on GitHub Pages / mobile!)
  const useLocal = isLocalHost && Boolean(camera.localMp4) && !localFailed;
  isPlayingRef.current = isPlaying;

  // Reset local fallback flag whenever camera changes
  useEffect(() => {
    setLocalFailed(false);
  }, [camera.id, camera.localMp4]);

  useEffect(() => {
    onSourceModeChange?.(useLocal ? 'local-mp4' : 'youtube');
  }, [useLocal, onSourceModeChange]);

  // Lazily attach Web Audio API crossover ONLY when playback actually starts (avoids React StrictMode AudioContext lock)
  const ensureAudioBound = () => {
    const vid = videoRef.current;
    if (!vid) return;
    audioEngine.attachVideoElement(vid);
    audioEngine.resume();
  };

  // Local MP4 play / pause / volume / speed sync
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    const effectiveMuted = muted || audioSource === 'stems';
    vid.playbackRate = playbackRate;
    vid.volume = effectiveMuted ? 0 : volume;
    vid.muted = effectiveMuted;
    audioEngine.setVolume(volume, effectiveMuted);

    const shouldPlayVideo = useLocal && isPlaying && (audioSource === 'live' || compareMode);
    if (shouldPlayVideo) {
      if (audioSource === 'live') ensureAudioBound();
      const p = vid.play();
      if (p) {
        p.catch(() => {});
      }
    } else {
      vid.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useLocal, isPlaying, audioSource, compareMode, volume, muted, playbackRate, camera.localMp4, audioEngine]);

  // Local MP4 seek sync
  useEffect(() => {
    if (!seekRequest || !useLocal || !videoRef.current) return;
    videoRef.current.currentTime = seekRequest.time;
  }, [seekRequest, useLocal]);

  // Mount fallback YouTube IFrame API player ONLY when needed (secondary angles or hosted build without local MP4)
  useEffect(() => {
    if (useLocal) {
      if (ytReadyRef.current && ytPlayerRef.current) {
        ytPlayerRef.current.pauseVideo();
      }
      return;
    }

    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !ytHostRef.current || !window.YT?.Player) return;
      if (ytPlayerRef.current) {
        if (activeYtIdRef.current !== camera.youtubeId) {
          activeYtIdRef.current = camera.youtubeId;
          if (isPlayingRef.current) ytPlayerRef.current.loadVideoById(camera.youtubeId, camera.startOffsetSec ?? 0);
          else ytPlayerRef.current.cueVideoById(camera.youtubeId, camera.startOffsetSec ?? 0);
        }
        return;
      }

      activeYtIdRef.current = camera.youtubeId;
      const player = new window.YT.Player(ytHostRef.current, {
        videoId: camera.youtubeId,
        playerVars: {
          autoplay: 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            ytReadyRef.current = true;
            setYtReady(true);
            e.target.setVolume(Math.round(volume * 100));
            if (muted) e.target.mute();
            else e.target.unMute();
            if (isPlayingRef.current) e.target.playVideo();
          },
          onStateChange: (e) => {
            if (!window.YT?.PlayerState) return;
            if (e.data === window.YT.PlayerState.ENDED) onEnded();
            else if (e.data === window.YT.PlayerState.PLAYING) onPlayStateSync(true);
            else if (e.data === window.YT.PlayerState.PAUSED) onPlayStateSync(false);
          },
        },
      });
      ytPlayerRef.current = player;
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [useLocal, camera.youtubeId]);

  // YouTube play/pause/volume/seek sync when in fallback mode
  useEffect(() => {
    if (useLocal || !ytReadyRef.current || !ytPlayerRef.current) return;
    const effectiveMuted = muted || audioSource === 'stems';
    ytPlayerRef.current.setVolume(Math.round(volume * 100));
    if (effectiveMuted) ytPlayerRef.current.mute();
    else ytPlayerRef.current.unMute();
    if (isPlaying && (audioSource === 'live' || compareMode)) ytPlayerRef.current.playVideo();
    else ytPlayerRef.current.pauseVideo();
  }, [useLocal, isPlaying, audioSource, compareMode, volume, muted]);

  useEffect(() => {
    if (!seekRequest || useLocal || !ytReadyRef.current || !ytPlayerRef.current) return;
    ytPlayerRef.current.seekTo(seekRequest.time, true);
  }, [seekRequest, useLocal]);

  // Poll YouTube timestamp when in YouTube fallback mode
  useEffect(() => {
    if (useLocal) return;
    const id = window.setInterval(() => {
      if (!ytReadyRef.current || !ytPlayerRef.current) return;
      const cur = ytPlayerRef.current.getCurrentTime?.() ?? 0;
      const dur = ytPlayerRef.current.getDuration?.() || track.durationSec;
      if (Number.isFinite(cur) && dur > 0) onTimeUpdate(cur, dur);
    }, 250);
    return () => clearInterval(id);
  }, [useLocal, onTimeUpdate, track.durationSec]);

  return (
    <div className={compareMode ? 'compare-pane' : 'yt-audio-hidden'}>
      {compareMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Video size={15} color="#f87171" />
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 13,
                letterSpacing: '0.12em',
                textTransform: 'uppercase',
                color: '#f8fafc',
                fontWeight: 600,
              }}
            >
              Carioca Club Cameras · 09/06/2011
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, whiteSpace: 'nowrap' }}>
            {useLocal && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  padding: '3px 8px',
                  borderRadius: 999,
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(52, 211, 153, 0.45)',
                  color: '#6ee7b7',
                  fontSize: 10.5,
                  fontFamily: 'var(--font-mono)',
                  whiteSpace: 'nowrap',
                }}
              >
                <HardDrive size={11} /> MP4 Local
              </span>
            )}
            <a
              href={`https://youtu.be/${camera.youtubeId}`}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                color: '#94a3b8',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
              }}
            >
              YouTube <ExternalLink size={12} />
            </a>
          </div>
        </div>
      )}

      <div className={compareMode ? 'compare-video-frame' : 'yt-hidden-frame'}>
        {/* Primary Native HTML5 Video Player (Real Preserved June 9, 2011 MP4 + Web Audio FFT on local dev) */}
        <video
          ref={videoRef}
          src={useLocal && camera.localMp4 ? encodeURI(camera.localMp4) : undefined}
          playsInline
          preload="metadata"
          controls={compareMode}
          style={{
            display: useLocal ? 'block' : 'none',
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            background: '#000',
          }}
          onTimeUpdate={(e) => {
            if (!useLocal || audioSource !== 'live') return;
            const v = e.currentTarget;
            onTimeUpdate(v.currentTime, Number.isFinite(v.duration) && v.duration > 0 ? v.duration : track.durationSec);
          }}
          onLoadedMetadata={(e) => {
            if (!useLocal) return;
            const v = e.currentTarget;
            if (camera.startOffsetSec && v.currentTime < camera.startOffsetSec) {
              v.currentTime = camera.startOffsetSec;
            }
            if (audioSource === 'live' && Number.isFinite(v.duration) && v.duration > 0) {
              onTimeUpdate(v.currentTime, v.duration);
            }
            if (isPlayingRef.current && (audioSource === 'live' || compareMode)) {
              if (audioSource === 'live') ensureAudioBound();
              void v.play().catch(() => {});
            }
          }}
          onPlay={() => {
            if (useLocal && audioSource === 'live') {
              ensureAudioBound();
              onPlayStateSync(true);
            }
          }}
          onPause={() => {
            if (useLocal && audioSource === 'live' && !videoRef.current?.ended) {
              onPlayStateSync(false);
            }
          }}
          onEnded={() => {
            if (useLocal && audioSource === 'live') onEnded();
          }}
          onError={() => {
            if (camera.localMp4) setLocalFailed(true);
          }}
        />

        {/* Automatic YouTube IFrame Fallback (for extra camera angles or remote hosting without local MP4s) */}
        <div
          style={{
            display: useLocal ? 'none' : 'block',
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
          }}
        >
          <div ref={ytHostRef} className="yt-host-inner" />
          {compareMode && !ytReady && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'grid',
                placeItems: 'center',
                background: '#050508',
                color: '#94a3b8',
                fontSize: 13,
              }}
            >
              Carregando câmera alternativa do YouTube (09/06/2011)...
            </div>
          )}
        </div>
      </div>

      {compareMode && (
        <div className="compare-meta-bar">
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
              Filmado por {camera.uploader}
            </div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{camera.angleNote}</div>
          </div>

          <div className="compare-cam-pills">
            {track.cameras.map((cam, idx) => (
              <button
                key={cam.id}
                type="button"
                className={`cam-chip ${idx === selectedCameraIndex ? 'active' : ''}`}
                onClick={() => onSelectCamera(idx)}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Video } from 'lucide-react';
import { FanCamera, TrackItem } from '../data/setlist';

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
  audioMode: 'recording' | 'synth';
  volume: number;
  muted: boolean;
  seekRequest: { time: number; seq: number } | null;
  onSelectCamera: (camIndex: number) => void;
  selectedCameraIndex: number;
  onTimeUpdate: (currentSec: number, durationSec: number) => void;
  onEnded: () => void;
  onPlayStateSync: (playing: boolean) => void;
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
  audioMode,
  volume,
  muted,
  seekRequest,
  onSelectCamera,
  selectedCameraIndex,
  onTimeUpdate,
  onEnded,
  onPlayStateSync,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const activeVideoIdRef = useRef<string>(camera.youtubeId);
  const isPlayingRef = useRef(isPlaying);
  const audioModeRef = useRef(audioMode);
  const [ytReady, setYtReady] = useState(false);

  isPlayingRef.current = isPlaying;
  audioModeRef.current = audioMode;

  useEffect(() => {
    let cancelled = false;
    void loadYouTubeApi().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;
      const player = new window.YT.Player(hostRef.current, {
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
            readyRef.current = true;
            setYtReady(true);
            e.target.setVolume(Math.round(volume * 100));
            if (muted || audioModeRef.current === 'synth') e.target.mute();
            else e.target.unMute();
            if (isPlayingRef.current) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            if (!window.YT?.PlayerState) return;
            if (e.data === window.YT.PlayerState.ENDED) {
              onEnded();
            } else if (e.data === window.YT.PlayerState.PLAYING) {
              onPlayStateSync(true);
            } else if (e.data === window.YT.PlayerState.PAUSED) {
              onPlayStateSync(false);
            }
          },
        },
      });
      playerRef.current = player;
    });

    return () => {
      cancelled = true;
      readyRef.current = false;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
    // Mount once so Compare toggle never interrupts playback
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch YouTube video when track or fan camera changes
  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    if (activeVideoIdRef.current !== camera.youtubeId) {
      activeVideoIdRef.current = camera.youtubeId;
      if (isPlaying) {
        playerRef.current.loadVideoById(camera.youtubeId, camera.startOffsetSec ?? 0);
      } else {
        playerRef.current.cueVideoById(camera.youtubeId, camera.startOffsetSec ?? 0);
      }
    }
  }, [camera.youtubeId, camera.startOffsetSec, isPlaying]);

  // Play / Pause sync
  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    if (audioMode === 'recording') {
      if (isPlaying) playerRef.current.playVideo();
      else playerRef.current.pauseVideo();
    } else {
      // In synth mode keep video playing muted if compareMode is open, else pause
      if (isPlaying && compareMode) playerRef.current.playVideo();
      else playerRef.current.pauseVideo();
    }
  }, [isPlaying, audioMode, compareMode]);

  // Volume & Mute sync
  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setVolume(Math.round(volume * 100));
    if (muted || audioMode === 'synth') {
      playerRef.current.mute();
    } else {
      playerRef.current.unMute();
    }
  }, [volume, muted, audioMode]);

  // Seek requests from waveform scrubber
  useEffect(() => {
    if (!seekRequest || !readyRef.current || !playerRef.current) return;
    playerRef.current.seekTo(seekRequest.time, true);
  }, [seekRequest]);

  // Poll timestamp at 4 Hz to synchronize 3D lighting cues & waveform smoothly
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!readyRef.current || !playerRef.current) return;
      if (audioModeRef.current !== 'recording') return;
      const cur = playerRef.current.getCurrentTime?.() ?? 0;
      const dur = playerRef.current.getDuration?.() || track.durationSec;
      if (Number.isFinite(cur) && dur > 0) {
        onTimeUpdate(cur, dur);
      }
    }, 250);
    return () => clearInterval(id);
  }, [onTimeUpdate, track.durationSec]);

  return (
    <div className={compareMode ? 'compare-pane' : 'yt-audio-hidden'}>
      {compareMode && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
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
            }}
          >
            YouTube original <ExternalLink size={12} />
          </a>
        </div>
      )}

      <div className={compareMode ? 'compare-video-frame' : undefined}>
        <div
          ref={hostRef}
          style={{
            width: compareMode ? '100%' : '2px',
            height: compareMode ? '100%' : '2px',
          }}
        />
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
            Carregando gravação original de 09/06/2011...
          </div>
        )}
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

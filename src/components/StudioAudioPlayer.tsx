import React, { useEffect, useRef } from 'react';
import { YTPlayerInstance } from './YouTubeStagePlayer';

interface StudioAudioPlayerProps {
  /** Official YouTube studio audio ID for remote hosting (GitHub Pages / mobile) when local stems aren't present */
  studioYoutubeId?: string;
  active: boolean;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  seekRequest: { time: number; seq: number } | null;
  onTimeUpdate: (cur: number, dur: number) => void;
  onEnded: () => void;
  onPlayStateSync: (playing: boolean) => void;
}

let ytApiPromise: Promise<void> | null = null;
function loadYtApi(): Promise<void> {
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

export const StudioAudioPlayer: React.FC<StudioAudioPlayerProps> = ({
  studioYoutubeId,
  active,
  isPlaying,
  volume,
  muted,
  seekRequest,
  onTimeUpdate,
  onEnded,
  onPlayStateSync,
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const loadedIdRef = useRef<string | undefined>(undefined);
  const activeRef = useRef(active);
  const playingRef = useRef(isPlaying);

  activeRef.current = active;
  playingRef.current = isPlaying;

  useEffect(() => {
    if (!active || !studioYoutubeId) {
      if (readyRef.current && playerRef.current) {
        playerRef.current.pauseVideo();
      }
      return;
    }

    let cancelled = false;
    void loadYtApi().then(() => {
      if (cancelled || !hostRef.current || !window.YT?.Player) return;

      if (playerRef.current && readyRef.current) {
        if (loadedIdRef.current !== studioYoutubeId) {
          loadedIdRef.current = studioYoutubeId;
          if (playingRef.current) playerRef.current.loadVideoById(studioYoutubeId, 0);
          else playerRef.current.cueVideoById(studioYoutubeId, 0);
        }
        return;
      }

      loadedIdRef.current = studioYoutubeId;
      const p = new window.YT.Player(hostRef.current, {
        videoId: studioYoutubeId,
        playerVars: {
          autoplay: playingRef.current ? 1 : 0,
          controls: 0,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (cancelled) return;
            readyRef.current = true;
            e.target.setVolume(Math.round(volume * 100));
            if (muted) e.target.mute();
            else e.target.unMute();
            if (activeRef.current && playingRef.current) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            if (!activeRef.current || !window.YT?.PlayerState) return;
            if (e.data === window.YT.PlayerState.ENDED) onEnded();
            else if (e.data === window.YT.PlayerState.PLAYING) onPlayStateSync(true);
            else if (e.data === window.YT.PlayerState.PAUSED) onPlayStateSync(false);
          },
        },
      });
      playerRef.current = p;
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, studioYoutubeId]);

  useEffect(() => {
    if (!readyRef.current || !playerRef.current) return;
    playerRef.current.setVolume(Math.round(volume * 100));
    if (muted) playerRef.current.mute();
    else playerRef.current.unMute();

    if (active && isPlaying) playerRef.current.playVideo();
    else playerRef.current.pauseVideo();
  }, [active, isPlaying, volume, muted]);

  useEffect(() => {
    if (!seekRequest || !active || !readyRef.current || !playerRef.current) return;
    playerRef.current.seekTo(seekRequest.time, true);
  }, [seekRequest, active]);

  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => {
      if (!readyRef.current || !playerRef.current) return;
      const cur = playerRef.current.getCurrentTime?.() ?? 0;
      const dur = playerRef.current.getDuration?.() ?? 0;
      if (Number.isFinite(cur) && dur > 0) onTimeUpdate(cur, dur);
    }, 250);
    return () => clearInterval(id);
  }, [active, onTimeUpdate]);

  return (
    <div className="yt-audio-hidden" aria-hidden="true">
      <div className="yt-hidden-frame">
        <div ref={hostRef} className="yt-host-inner" />
      </div>
    </div>
  );
};

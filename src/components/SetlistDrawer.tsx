import React from 'react';
import { Camera, Flame, Music2, X } from 'lucide-react';
import { formatTime, SETLIST, SHOW_META, TOTAL_SHOW_SECONDS, TrackItem } from '../data/setlist';

interface SetlistDrawerProps {
  open: boolean;
  currentTrackId: string;
  onSelectTrack: (track: TrackItem) => void;
  onClose: () => void;
}

export const SetlistDrawer: React.FC<SetlistDrawerProps> = ({
  open,
  currentTrackId,
  onSelectTrack,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="setlist-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <div
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 11,
                letterSpacing: '0.18em',
                color: '#f87171',
                textTransform: 'uppercase',
              }}
            >
              Setlist Reconstruído · {SHOW_META.dateDisplay}
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, marginTop: 3 }}>
              {SETLIST.length} Faixas · {formatTime(TOTAL_SHOW_SECONDS)}
            </h2>
          </div>
          <button type="button" className="pill-btn pill-icon-btn" onClick={onClose} aria-label="Fechar setlist">
            <X size={16} />
          </button>
        </div>

        <div className="drawer-list">
          {SETLIST.map((track) => {
            const active = track.id === currentTrackId;
            const hasBreakdown = track.sections.some((s) => s.breakdown);
            return (
              <button
                key={track.id}
                type="button"
                className={`setlist-row ${active ? 'active' : ''}`}
                onClick={() => {
                  onSelectTrack(track);
                  onClose();
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: active ? '#ef4444' : '#64748b',
                    fontWeight: 600,
                  }}
                >
                  {String(track.index).padStart(2, '0')}
                </span>

                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      fontSize: 13.5,
                      fontWeight: active ? 600 : 500,
                      color: active ? '#fff' : '#e2e8f0',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {track.title}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      marginTop: 3,
                      fontSize: 11,
                      color: '#94a3b8',
                    }}
                  >
                    <span>{track.album}</span>
                    <span>·</span>
                    <span style={{ fontFamily: 'var(--font-mono)' }}>{track.bpm} BPM</span>
                    {track.cameras.length > 1 && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 3,
                          color: '#38bdf8',
                        }}
                      >
                        <Camera size={11} /> {track.cameras.length} cams
                      </span>
                    )}
                    {hasBreakdown && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 2,
                          color: '#fb923c',
                        }}
                      >
                        <Flame size={11} />
                      </span>
                    )}
                  </div>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    color: active ? '#f87171' : '#64748b',
                  }}
                >
                  {active && <Music2 size={13} />}
                  {formatTime(track.durationSec)}
                </div>
              </button>
            );
          })}
        </div>
      </aside>
    </div>
  );
};

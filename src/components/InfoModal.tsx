import React from 'react';
import { Calendar, ExternalLink, MapPin, Users, Video, X } from 'lucide-react';
import { SETLIST, SHOW_META } from '../data/setlist';

interface InfoModalProps {
  open: boolean;
  onClose: () => void;
}

export const InfoModal: React.FC<InfoModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  const uniqueUploaders = Array.from(
    new Map(
      SETLIST.flatMap((t) => t.cameras).map((c) => [c.uploader, c]),
    ).values(),
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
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
              Arquivo Histórico Interativo
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 24, marginTop: 4 }}>
              A Day to Remember — Carioca Club 2011
            </h2>
          </div>
          <button type="button" className="pill-btn pill-icon-btn" onClick={onClose} aria-label="Fechar informações">
            <X size={16} />
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            marginTop: 14,
            fontSize: 12,
            color: '#cbd5e1',
          }}
        >
          <span className="cam-chip active" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Calendar size={12} /> {SHOW_META.dateDisplay}
          </span>
          <span className="cam-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MapPin size={12} /> {SHOW_META.venue} · {SHOW_META.neighborhood}
          </span>
          <span className="cam-chip" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Video size={12} /> {SETLIST.reduce((acc, t) => acc + t.cameras.length, 0)} registros reais de fãs (09/06/2011)
          </span>
        </div>

        <p style={{ marginTop: 16, fontSize: 13.5, lineHeight: 1.65, color: '#cbd5e1' }}>
          {SHOW_META.historicalNote}
        </p>

        <div style={{ marginTop: 20 }}>
          <h3
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              fontFamily: 'var(--font-display)',
              fontSize: 13,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#94a3b8',
            }}
          >
            <Users size={14} /> Formação & Detalhes Reconstruídos em 3D
          </h3>
          <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
            {SHOW_META.lineup.map((m) => (
              <div
                key={m.name}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <div>
                  <strong style={{ fontSize: 13, color: '#fff' }}>{m.name}</strong>
                  <span style={{ fontSize: 12, color: '#f87171', marginLeft: 8 }}>{m.role}</span>
                </div>
                <span style={{ fontSize: 12, color: '#94a3b8' }}>{m.detail}</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 22 }}>
          <h3
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 13,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#94a3b8',
            }}
          >
            Créditos das Câmeras de Fãs (09/06/2011 · YouTube)
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
            {uniqueUploaders.map((cam) => (
              <a
                key={cam.id}
                href={`https://youtu.be/${cam.youtubeId}`}
                target="_blank"
                rel="noreferrer"
                className="cam-chip"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  textDecoration: 'none',
                }}
              >
                {cam.uploader} <ExternalLink size={10} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

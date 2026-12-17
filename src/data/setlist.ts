export interface CustomCameraView {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface FanCamera {
  id: string;
  youtubeId: string;
  /** Local preserved MP4 path served at /media/mp4/... (falls back cleanly to YouTube if absent) */
  localMp4?: string;
  uploader: string;
  label: string;
  angleNote: string;
  durationSec: number;
  startOffsetSec?: number;
  /** Matching 3D Carioca Club perspective so Compare mode puts you in this fan's shoes */
  stagePreset?: 'front' | 'pit' | 'mezanino' | 'stageLeft' | 'drums' | 'orbit';
}

export function inferFanStagePreset(cam: FanCamera): 'front' | 'pit' | 'mezanino' | 'stageLeft' {
  if (cam.stagePreset && cam.stagePreset !== 'drums' && cam.stagePreset !== 'orbit') return cam.stagePreset;
  const uploader = cam.uploader.toLowerCase();
  if (uploader.includes('mike william')) return 'mezanino';
  const txt = `${cam.label} ${cam.angleNote}`.toLowerCase();
  if (txt.includes('mezanino') || txt.includes('fundo')) return 'mezanino';
  if (txt.includes('lateral') || txt.includes('esquerda')) return 'stageLeft';
  if (txt.includes('grade') || txt.includes('close')) return 'front';
  return 'pit';
}

/**
 * Returns real-life calibrated 3D camera coordinates + optical lens FOV matching the exact
 * physical vantage point of each June 9, 2011 Carioca Club fan recording!
 */
export function getRealLifeFanView(cam: FanCamera): CustomCameraView {
  const uploader = cam.uploader.toLowerCase();
  if (uploader.includes('mike william')) {
    // Verified 1:1 from zvcrTtc1Wgc & 8howVJMdTkw: wide elevated right mezanino showing full stage, right truss & Carioca Club apron
    return { position: [7.6, 4.15, 7.6], target: [-0.25, 2.55, -2.0], fov: 50 };
  }
  if (uploader.includes('carolina gomes')) {
    // Verified from TBhVMFAnr_A & 5B5mf9r4YTc: floor front-center slightly left, handheld above heads looking slightly up
    return { position: [-0.65, 2.22, 5.5], target: [0.1, 2.85, -2.4], fov: 44 };
  }
  if (uploader.includes('juan ricardo')) {
    // Verified from Y0l0j35o8i0: close to front barrier looking up at Jeremy, Josh, drums, and Kevin (#12) on right
    return { position: [0.55, 1.92, 4.05], target: [0.35, 2.8, -1.8], fov: 38 };
  }
  if (uploader.includes('denis soares')) {
    // Verified from 7Ck5A4tqL6g: center floor zoomed tightly onto Jeremy & Kevin
    return { position: [0.2, 2.28, 6.8], target: [0.3, 2.8, -2.0], fov: 32 };
  }
  if (uploader.includes('daniel leite')) {
    // Verified from m9VfOFn8pok: tight front-right close-up on Jeremy & Kevin (#12)
    return { position: [1.5, 1.95, 3.9], target: [1.45, 2.75, -1.2], fov: 33 };
  }
  if (uploader.includes('renato lima')) {
    // Verified from AAehlPfZ-Qg: mid-left diagonal wide angle showing entire Carioca Club proscenium & overhead truss
    return { position: [-3.9, 3.05, 7.6], target: [0.45, 2.9, -2.6], fov: 46 };
  }
  // Default handheld floor shot above crowd heads (Jean21Palmeira, marinateixeirars, Lucio Manoel, etc.)
  return { position: [1.25, 2.2, 5.7], target: [-0.15, 2.85, -2.4], fov: 44 };
}

export interface LightingCue {
  /** Normalized progress 0..1 within the song */
  at: number;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  intensity: number; // 0.2..1.6
  strobe: number; // 0..1
  mosh: number; // 0..1 (0 = sway/lighters, 0.5 = jump, 1.0 = full breakdown circle pit)
  blinders: boolean;
  fogDensity: number; // 0.015..0.05
}

export interface SongSection {
  name: string;
  bars: number;
  intensity: number;
  breakdown?: boolean;
  acoustic?: boolean;
}

export interface TrackItem {
  index: number;
  id: string;
  title: string;
  album: string;
  year: number;
  bpm: number;
  durationSec: number;
  tuning: string;
  signatureMoment: string;
  /** Folder name inside the configured ADTR_STEMS_DIR (e.g. "01 - Sticks & Bricks") */
  stemsFolder?: string;
  /** Official YouTube Studio Audio ID so Estúdio mode works everywhere on GitHub Pages too */
  studioYoutubeId?: string;
  cameras: FanCamera[];
  cues: LightingCue[];
  sections: SongSection[];
  waveformSeed: number;
}

export const SHOW_META = {
  band: 'A DAY TO REMEMBER',
  subtitle: 'CARIOCA CLUB · 09/06/2011',
  venue: 'Carioca Club',
  neighborhood: 'Pinheiros, São Paulo — SP',
  dateISO: '2011-06-09',
  dateDisplay: 'Quinta-feira, 09 de junho de 2011',
  tour: 'What Separates Me from You — South America Tour',
  promoter: 'X Live Music',
  historicalNote:
    'Primeira passagem do A Day to Remember por São Paulo. O show original de sábado (11/06/2011) esgotou semanas antes, fazendo a produtora abrir esta data extra na quinta-feira (09/06) — que na prática se tornou a estreia histórica da banda na capital paulista. No dia seguinte (10/06), o show de Curitiba seria cancelado pelas cinzas do vulcão Puyehue, no Chile.',
  lineup: [
    { name: 'Jeremy McKinnon', role: 'Vocais', detail: 'Camiseta preta gráfica · Frente do palco e caixa de retorno' },
    { name: 'Kevin Skaff', role: 'Guitarra Solo / Backing Vocals', detail: 'Regata Orlando #12 (Dwight Howard) · Bermudão cáqui' },
    { name: 'Neil Westfall', role: 'Guitarra Base', detail: 'Camiseta escura · Les Paul branca · Lado esquerdo do público' },
    { name: 'Joshua Woodard', role: 'Baixo', detail: 'Camiseta branca · Centro-esquerda do palco' },
    { name: 'Alex Shelnutt', role: 'Bateria', detail: 'Praticável central diante do backdrop águia/bandeira ADTR' },
  ],
};

export const SETLIST: TrackItem[] = [
  {
    index: 0,
    id: 'intro-abertura',
    title: 'Intro / Entrada no Palco',
    album: 'What Separates Me from You Tour',
    year: 2011,
    bpm: 138,
    durationSec: 64,
    tuning: 'Drop C',
    signatureMoment: 'Luzes apagam no Carioca Club, fumaça sobe e os blinders brancos explodem quando a banda entra.',
    waveformSeed: 101,
    cameras: [
      {
        id: 'renato-intro',
        youtubeId: 'AAehlPfZ-Qg',
        localMp4: '/media/mp4/01 - Intro - Abertura.mp4',
        uploader: 'Renato Lima',
        label: 'Cam 1 · Pista Centro',
        angleNote: 'Visão aberta do palco e iluminação branca na entrada',
        durationSec: 64,
      },
    ],
    cues: [
      { at: 0.0, label: 'Apagão & Fumaça', primary: '#1e3a8a', secondary: '#312e81', accent: '#60a5fa', intensity: 0.35, strobe: 0.0, mosh: 0.15, blinders: false, fogDensity: 0.044 },
      { at: 0.45, label: 'Entrada da Banda', primary: '#f8fafc', secondary: '#fbbf24', accent: '#ef4444', intensity: 1.35, strobe: 0.3, mosh: 0.55, blinders: true, fogDensity: 0.036 },
      { at: 0.78, label: 'Explosão Inicial', primary: '#ffffff', secondary: '#f97316', accent: '#dc2626', intensity: 1.5, strobe: 0.55, mosh: 0.85, blinders: true, fogDensity: 0.03 },
    ],
    sections: [
      { name: 'Blackout', bars: 4, intensity: 0.25 },
      { name: 'Walk On', bars: 4, intensity: 0.65 },
      { name: 'First Hit', bars: 4, intensity: 0.95, breakdown: true },
    ],
  },
  {
    index: 1,
    id: 'sticks-and-bricks',
    title: 'Sticks & Bricks',
    album: 'What Separates Me from You',
    year: 2010,
    bpm: 186,
    durationSec: 259,
    tuning: 'Drop C',
    stemsFolder: '01 - Sticks & Bricks',
    studioYoutubeId: 'gvKqESevuck',
    signatureMoment: 'Abertura explosiva! O Carioca Club inteiro sai do chão no primeiro breakdown.',
    waveformSeed: 202,
    cameras: [
      {
        id: 'mike-sticks',
        youtubeId: 'zvcrTtc1Wgc',
        localMp4: '/media/mp4/02 - Sticks and Bricks.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Vista elevada do mezanino direito pegando todo o palco e a pista (09/06/2011)',
        durationSec: 259,
      },
      {
        id: 'marina-sticks',
        youtubeId: 'YfWS9g38zIM',
        uploader: 'marinateixeirars',
        label: 'Cam 2 · Pista Lateral',
        angleNote: 'Ângulo alternativo da abertura (09/06/2011)',
        durationSec: 207,
      },
    ],
    cues: [
      { at: 0.0, label: 'Intro Riff', primary: '#fef08a', secondary: '#ffffff', accent: '#ef4444', intensity: 1.25, strobe: 0.25, mosh: 0.7, blinders: true, fogDensity: 0.032 },
      { at: 0.25, label: 'Verse Drive', primary: '#38bdf8', secondary: '#f43f5e', accent: '#ffffff', intensity: 1.1, strobe: 0.1, mosh: 0.75, blinders: false, fogDensity: 0.028 },
      { at: 0.55, label: 'Breakdown Mosh', primary: '#ef4444', secondary: '#ffffff', accent: '#f97316', intensity: 1.55, strobe: 0.85, mosh: 1.0, blinders: true, fogDensity: 0.038 },
      { at: 0.78, label: 'Final Chorus', primary: '#06b6d4', secondary: '#ec4899', accent: '#fde047', intensity: 1.35, strobe: 0.35, mosh: 0.9, blinders: true, fogDensity: 0.028 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.8 },
      { name: 'Verse 1', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Outro', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 2,
    id: 'danger-in-starting-a-fire',
    title: 'The Danger in Starting a Fire',
    album: 'For Those Who Have Heart',
    year: 2007,
    bpm: 174,
    durationSec: 173,
    tuning: 'Drop C',
    stemsFolder: '02 - The Danger in Starting a Fire',
    studioYoutubeId: '4RtpvN42zM8',
    signatureMoment: 'Feixes verde-ácido e amarelo dourado cortam a fumaça enquanto Kevin detona na regata #12.',
    waveformSeed: 303,
    cameras: [
      {
        id: 'jean-danger',
        youtubeId: 'SfyQJVlW-IY',
        localMp4: '/media/mp4/03 - The Danger in Starting a Fire.mp4',
        uploader: 'Jean21Palmeira',
        label: 'Cam 1 · Pista Centro',
        angleNote: 'Iluminação verde e amarela clássica sobre o backdrop (09/06/2011)',
        durationSec: 173,
      },
      {
        id: 'mike-danger',
        youtubeId: 'iLAZjc-FjC0',
        uploader: 'Mike William',
        label: 'Cam 2 · Mezanino Dir.',
        angleNote: 'Mezanino direito olhando em diagonal pro palco (09/06/2011)',
        durationSec: 157,
      },
    ],
    cues: [
      { at: 0.0, label: 'Acid Green Riff', primary: '#22c55e', secondary: '#facc15', accent: '#ffffff', intensity: 1.25, strobe: 0.2, mosh: 0.8, blinders: false, fogDensity: 0.032 },
      { at: 0.38, label: 'Chorus Singalong', primary: '#facc15', secondary: '#fb923c', accent: '#22c55e', intensity: 1.35, strobe: 0.15, mosh: 0.75, blinders: true, fogDensity: 0.026 },
      { at: 0.68, label: 'Fire Breakdown', primary: '#f97316', secondary: '#ef4444', accent: '#fef08a', intensity: 1.55, strobe: 0.75, mosh: 1.0, blinders: true, fogDensity: 0.036 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse', bars: 8, intensity: 0.8 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 3,
    id: 'a-shot-in-the-dark',
    title: 'A Shot in the Dark',
    album: 'For Those Who Have Heart',
    year: 2007,
    bpm: 178,
    durationSec: 204,
    tuning: 'Drop C',
    stemsFolder: '03 - A Shot in the Dark',
    studioYoutubeId: 'QBfdMJ6dJwI',
    signatureMoment: 'Emendada sem respiro! Guitarras rápidas e estrobo frio no meio da pista.',
    waveformSeed: 404,
    cameras: [
      {
        id: 'mike-shot',
        youtubeId: 'oTGUamjHj0s',
        localMp4: '/media/mp4/04 - A Shot in the Dark.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Performance completa do mezanino direito (09/06/2011)',
        durationSec: 204,
      },
    ],
    cues: [
      { at: 0.0, label: 'Dark Intro', primary: '#3b82f6', secondary: '#a855f7', accent: '#ffffff', intensity: 1.15, strobe: 0.3, mosh: 0.8, blinders: false, fogDensity: 0.035 },
      { at: 0.45, label: 'Pit Chaos', primary: '#06b6d4', secondary: '#f43f5e', accent: '#ffffff', intensity: 1.4, strobe: 0.6, mosh: 0.95, blinders: true, fogDensity: 0.032 },
      { at: 0.75, label: 'Heavy Outro', primary: '#ef4444', secondary: '#7c3aed', accent: '#ffffff', intensity: 1.5, strobe: 0.8, mosh: 1.0, blinders: true, fogDensity: 0.038 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Heavy Outro', bars: 8, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 4,
    id: 'my-life-for-hire',
    title: 'My Life for Hire',
    album: 'Homesick',
    year: 2009,
    bpm: 162,
    durationSec: 223,
    tuning: 'Drop C',
    stemsFolder: '04 - My Life for Hire',
    studioYoutubeId: 'gU-SYyXBsy4',
    signatureMoment: 'Refrão gritado em uníssono pelo Carioca Club lotado + breakdown pesadíssimo no meio.',
    waveformSeed: 505,
    cameras: [
      {
        id: 'carol-mylife',
        youtubeId: 'c3ZFDuzC6Qs',
        localMp4: '/media/mp4/05 - My Life for Hire.mp4',
        uploader: 'Carolina Gomes',
        label: 'Cam 1 · Pista Esquerda',
        angleNote: 'Registro completo da pista (09/06/2011)',
        durationSec: 223,
      },
    ],
    cues: [
      { at: 0.0, label: 'Homesick Pulse', primary: '#0ea5e9', secondary: '#ec4899', accent: '#ffffff', intensity: 1.2, strobe: 0.15, mosh: 0.75, blinders: false, fogDensity: 0.03 },
      { at: 0.42, label: 'Anthem Chorus', primary: '#f43f5e', secondary: '#38bdf8', accent: '#fde047', intensity: 1.4, strobe: 0.25, mosh: 0.85, blinders: true, fogDensity: 0.026 },
      { at: 0.66, label: 'Drop C Breakdown', primary: '#dc2626', secondary: '#ffffff', accent: '#a855f7', intensity: 1.6, strobe: 0.9, mosh: 1.0, blinders: true, fogDensity: 0.04 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.75 },
      { name: 'Verse', bars: 8, intensity: 0.8 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Final Chorus', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 5,
    id: 'im-made-of-wax-larry',
    title: "I'm Made of Wax, Larry, What Are You Made Of?",
    album: 'Homesick',
    year: 2009,
    bpm: 170,
    durationSec: 178,
    tuning: 'Drop C',
    stemsFolder: "05 - I'm Made of Wax, Larry, What Are You Made Of",
    studioYoutubeId: 'Uo6vXFrHttw',
    signatureMoment: '"EVERYBODY\'S OUT TO GET ME!" — Pista inteira pulando sincronizada.',
    waveformSeed: 606,
    cameras: [
      {
        id: 'carol-wax',
        youtubeId: 'rB0vUzpuOvM',
        localMp4: '/media/mp4/06 - Im Made of Wax Larry What Are You Made Of.mp4',
        uploader: 'Carolina Gomes',
        label: 'Cam 1 · Pista',
        angleNote: 'Clássico do Homesick no Carioca Club (09/06/2011)',
        durationSec: 178,
      },
    ],
    cues: [
      { at: 0.0, label: 'Opening Chug', primary: '#a855f7', secondary: '#22d3ee', accent: '#f43f5e', intensity: 1.3, strobe: 0.3, mosh: 0.85, blinders: true, fogDensity: 0.03 },
      { at: 0.45, label: 'Chorus Jump', primary: '#22d3ee', secondary: '#f43f5e', accent: '#fde047', intensity: 1.35, strobe: 0.2, mosh: 0.85, blinders: false, fogDensity: 0.026 },
      { at: 0.7, label: 'Mike Hranica Breakdown', primary: '#ef4444', secondary: '#f8fafc', accent: '#ec4899', intensity: 1.6, strobe: 0.92, mosh: 1.0, blinders: true, fogDensity: 0.04 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.9 },
      { name: 'Verse', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 6,
    id: 'all-signs-point-to-lauderdale',
    title: 'All Signs Point to Lauderdale',
    album: 'What Separates Me from You',
    year: 2010,
    bpm: 176,
    durationSec: 182,
    tuning: 'Drop C',
    stemsFolder: '06 - All Signs Point to Lauderdale',
    studioYoutubeId: 'AcRcLE4PjLk',
    signatureMoment: 'Energia pop-punk pura! "I hate this town, it\'s so washed up!" com o público inteiro de braços pro alto.',
    waveformSeed: 707,
    cameras: [
      {
        id: 'mike-lauderdale',
        youtubeId: 'hX9n3IEaF4o',
        localMp4: '/media/mp4/07 - All Signs Point to Lauderdale.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Áudio limpo e visão diagonal do mezanino direito (09/06/2011)',
        durationSec: 182,
      },
    ],
    cues: [
      { at: 0.0, label: 'Pop-Punk Lead', primary: '#fbbf24', secondary: '#38bdf8', accent: '#f43f5e', intensity: 1.25, strobe: 0.15, mosh: 0.7, blinders: true, fogDensity: 0.024 },
      { at: 0.35, label: 'Singalong Chorus', primary: '#38bdf8', secondary: '#fbbf24', accent: '#ffffff', intensity: 1.4, strobe: 0.15, mosh: 0.8, blinders: true, fogDensity: 0.024 },
      { at: 0.72, label: 'Bridge & Finale', primary: '#f43f5e', secondary: '#fde047', accent: '#38bdf8', intensity: 1.45, strobe: 0.35, mosh: 0.85, blinders: true, fogDensity: 0.028 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse', bars: 8, intensity: 0.8 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Bridge', bars: 4, intensity: 0.75 },
      { name: 'Final Chorus', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 7,
    id: 'all-i-want',
    title: 'All I Want',
    album: 'What Separates Me from You',
    year: 2010,
    bpm: 164,
    durationSec: 194,
    tuning: 'Drop C',
    stemsFolder: '07 - All I Want',
    studioYoutubeId: '_f2dyHGwlfs',
    signatureMoment: 'Single principal da turnê! Crowdsurfing sem parar em direção à grade.',
    waveformSeed: 808,
    cameras: [
      {
        id: 'carol-alliwant',
        youtubeId: '5B5mf9r4YTc',
        localMp4: '/media/mp4/08 - All I Want.mp4',
        uploader: 'Carolina Gomes',
        label: 'Cam 1 · Pista',
        angleNote: 'Registro ao vivo no Carioca Club (09/06/2011)',
        durationSec: 194,
      },
    ],
    cues: [
      { at: 0.0, label: 'Riff Intro', primary: '#22d3ee', secondary: '#ffffff', accent: '#f43f5e', intensity: 1.3, strobe: 0.25, mosh: 0.8, blinders: true, fogDensity: 0.026 },
      { at: 0.38, label: 'All I Want Chorus', primary: '#ec4899', secondary: '#38bdf8', accent: '#fde047', intensity: 1.45, strobe: 0.25, mosh: 0.85, blinders: true, fogDensity: 0.026 },
      { at: 0.7, label: 'Bridge Drop', primary: '#f97316', secondary: '#ef4444', accent: '#ffffff', intensity: 1.5, strobe: 0.65, mosh: 0.95, blinders: true, fogDensity: 0.032 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse', bars: 8, intensity: 0.8 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Bridge', bars: 6, intensity: 0.9, breakdown: true },
      { name: 'Outro Chorus', bars: 8, intensity: 1.0 },
    ],
  },
  {
    index: 8,
    id: 'mr-highways-thinking-about-the-end',
    title: "Mr. Highway's Thinking About the End",
    album: 'Homesick',
    year: 2009,
    bpm: 168,
    durationSec: 213,
    tuning: 'Drop C',
    stemsFolder: "08 - Mr. Highway's Thinking About the End",
    studioYoutubeId: 'HYYO2adk9fw',
    signatureMoment: '"DISRESPECT YOUR SURROUNDINGS!" — O momento mais caótico da noite no Carioca Club.',
    waveformSeed: 909,
    cameras: [
      {
        id: 'carol-highway',
        youtubeId: 'vbU2pYYReVY',
        localMp4: '/media/mp4/09 - Mr Highways Thinking About the End.mp4',
        uploader: 'Carolina Gomes',
        label: 'Cam 1 · Pista',
        angleNote: 'Filmagem direta do breakdown lendário (09/06/2011)',
        durationSec: 213,
      },
    ],
    cues: [
      { at: 0.0, label: 'Dark Tension', primary: '#dc2626', secondary: '#3b82f6', accent: '#ffffff', intensity: 1.2, strobe: 0.3, mosh: 0.8, blinders: false, fogDensity: 0.036 },
      { at: 0.35, label: 'Chorus Surge', primary: '#6366f1', secondary: '#ec4899', accent: '#38bdf8', intensity: 1.3, strobe: 0.2, mosh: 0.8, blinders: false, fogDensity: 0.03 },
      { at: 0.62, label: 'DISRESPECT YOUR SURROUNDINGS', primary: '#ef4444', secondary: '#ffffff', accent: '#facc15', intensity: 1.65, strobe: 1.0, mosh: 1.0, blinders: true, fogDensity: 0.044 },
      { at: 0.82, label: 'Aftermath Finale', primary: '#f43f5e', secondary: '#7c3aed', accent: '#ffffff', intensity: 1.45, strobe: 0.55, mosh: 0.95, blinders: true, fogDensity: 0.034 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse 1', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'DISRESPECT!', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Outro', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 9,
    id: '2nd-sucks',
    title: '2nd Sucks',
    album: 'What Separates Me from You',
    year: 2010,
    bpm: 184,
    durationSec: 137,
    tuning: 'Drop B',
    stemsFolder: '09 - 2nd Sucks',
    studioYoutubeId: '0-P_sa1Lw3s',
    signatureMoment: '"FIGHT!" — Peso extremo em Drop B com circle pit gigante abrindo no meio do Carioca Club.',
    waveformSeed: 1010,
    cameras: [
      {
        id: 'mike-2nd',
        youtubeId: 'mPVnfq54ISA',
        localMp4: '/media/mp4/10 - 2nd Sucks.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Mezanino direito no Carioca Club — 09/06/2011',
        durationSec: 137,
      },
      {
        id: 'denis-2nd',
        youtubeId: 'yjYV6Bh2_aE',
        uploader: 'Denis Soares',
        label: 'Cam 2 · Pista',
        angleNote: 'Segundo ângulo do mosh (09/06/2011)',
        durationSec: 157,
      },
    ],
    cues: [
      { at: 0.0, label: 'FIGHT! Intro', primary: '#ef4444', secondary: '#ffffff', accent: '#f97316', intensity: 1.55, strobe: 0.9, mosh: 1.0, blinders: true, fogDensity: 0.04 },
      { at: 0.45, label: 'Drop B Assault', primary: '#f97316', secondary: '#dc2626', accent: '#fef08a', intensity: 1.5, strobe: 0.75, mosh: 1.0, blinders: true, fogDensity: 0.038 },
      { at: 0.72, label: 'Final Slam', primary: '#ffffff', secondary: '#ef4444', accent: '#ec4899', intensity: 1.65, strobe: 1.0, mosh: 1.0, blinders: true, fogDensity: 0.045 },
    ],
    sections: [
      { name: 'FIGHT!', bars: 4, intensity: 1.0, breakdown: true },
      { name: 'Assault', bars: 8, intensity: 0.95 },
      { name: 'Circle Pit', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Final Slam', bars: 6, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 10,
    id: 'fast-forward-to-2012',
    title: 'Fast Forward to 2012',
    album: 'For Those Who Have Heart',
    year: 2007,
    bpm: 192,
    durationSec: 94,
    tuning: 'Drop C',
    stemsFolder: '10 - Fast Forward to 2012',
    studioYoutubeId: 'pjaOaK-hask',
    signatureMoment: 'Abertura relâmpago hardcore/pop-punk sem respiro em 192 BPM!',
    waveformSeed: 1111,
    cameras: [
      {
        id: 'mike-ff2012',
        youtubeId: '-4qoEG0oHR8',
        localMp4: '/media/mp4/11 - Fast Forward to 2012 - You Shouldve Killed Me.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Sequência dupla completa do mezanino direito em 09/06/2011',
        durationSec: 313,
        startOffsetSec: 0,
      },
    ],
    cues: [
      { at: 0.0, label: 'Fast Forward Sprint', primary: '#facc15', secondary: '#ef4444', accent: '#ffffff', intensity: 1.45, strobe: 0.6, mosh: 0.95, blinders: true, fogDensity: 0.032 },
      { at: 0.55, label: 'Pit Slam', primary: '#ef4444', secondary: '#ffffff', accent: '#facc15', intensity: 1.55, strobe: 0.85, mosh: 1.0, blinders: true, fogDensity: 0.036 },
    ],
    sections: [
      { name: 'Fast Forward', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Outro Pit', bars: 6, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 11,
    id: 'you-shouldve-killed-me',
    title: "You Should've Killed Me When You Had the Chance",
    album: 'For Those Who Have Heart',
    year: 2007,
    bpm: 168,
    durationSec: 214,
    tuning: 'Drop C',
    stemsFolder: "11 - You Should've Killed Me When You Had the Chance",
    studioYoutubeId: 'tkJQzFNT8II',
    signatureMoment: 'Emendada direto de Fast Forward to 2012 — clássico absoluto dos fãs das antigas!',
    waveformSeed: 1118,
    cameras: [
      {
        id: 'mike-killedme',
        youtubeId: '-4qoEG0oHR8',
        localMp4: '/media/mp4/11 - Fast Forward to 2012 - You Shouldve Killed Me.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Segunda parte da sequência dupla (início em 01:36 no vídeo ao vivo)',
        durationSec: 313,
        startOffsetSec: 96,
      },
    ],
    cues: [
      { at: 0.0, label: 'Anthem Intro', primary: '#38bdf8', secondary: '#a855f7', accent: '#ffffff', intensity: 1.2, strobe: 0.2, mosh: 0.75, blinders: false, fogDensity: 0.03 },
      { at: 0.45, label: 'Chorus Singalong', primary: '#ec4899', secondary: '#22d3ee', accent: '#fde047', intensity: 1.4, strobe: 0.35, mosh: 0.9, blinders: true, fogDensity: 0.03 },
      { at: 0.72, label: 'Heavy Breakdown', primary: '#ef4444', secondary: '#ffffff', accent: '#ec4899', intensity: 1.6, strobe: 0.85, mosh: 1.0, blinders: true, fogDensity: 0.038 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.8 },
      { name: 'Verse', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 12,
    id: 'monument',
    title: 'Monument',
    album: 'For Those Who Have Heart',
    year: 2007,
    bpm: 158,
    durationSec: 224,
    tuning: 'Drop C',
    stemsFolder: '12 - Monument',
    studioYoutubeId: 'x9cpkTIJEpE',
    signatureMoment: 'Iluminação roxa, ciano e magenta inundando o palco enquanto Jeremy aponta pro teto.',
    waveformSeed: 1212,
    cameras: [
      {
        id: 'daniel-monument',
        youtubeId: 'm9VfOFn8pok',
        localMp4: '/media/mp4/12 - Monument.mp4',
        uploader: 'Daniel Leite',
        label: 'Cam 1 · Close Palco HQ',
        angleNote: 'Alta qualidade próximo ao Kevin (#12) e Jeremy (09/06/2011)',
        durationSec: 224,
      },
    ],
    cues: [
      { at: 0.0, label: 'Violet Glow', primary: '#9333ea', secondary: '#22d3ee', accent: '#f43f5e', intensity: 1.25, strobe: 0.15, mosh: 0.65, blinders: false, fogDensity: 0.032 },
      { at: 0.4, label: 'Monument Chorus', primary: '#22d3ee', secondary: '#d946ef', accent: '#ffffff', intensity: 1.4, strobe: 0.2, mosh: 0.8, blinders: true, fogDensity: 0.028 },
      { at: 0.72, label: 'Anthemic Climax', primary: '#ec4899', secondary: '#6366f1', accent: '#38bdf8', intensity: 1.45, strobe: 0.35, mosh: 0.85, blinders: true, fogDensity: 0.03 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.75 },
      { name: 'Verse', bars: 8, intensity: 0.75 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Bridge', bars: 6, intensity: 0.8 },
      { name: 'Final Chorus', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 13,
    id: 'since-u-been-gone',
    title: 'Since U Been Gone',
    album: 'For Those Who Have Heart (Reissue)',
    year: 2008,
    bpm: 146,
    durationSec: 175,
    tuning: 'Drop C',
    stemsFolder: '13 - Since U Been Gone',
    studioYoutubeId: 'Gy4Uq86QbaE',
    signatureMoment: 'O cover mais icônico do pop-punk/metalcore — o Carioca Club vira festa absoluta!',
    waveformSeed: 1313,
    cameras: [
      {
        id: 'mike-subg',
        youtubeId: 'BC-wAzgbG7E',
        localMp4: '/media/mp4/13 - Since U Been Gone.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Cover ao vivo do mezanino direito — 09/06/2011',
        durationSec: 175,
      },
    ],
    cues: [
      { at: 0.0, label: 'Pop Riff', primary: '#ec4899', secondary: '#38bdf8', accent: '#fde047', intensity: 1.25, strobe: 0.15, mosh: 0.7, blinders: false, fogDensity: 0.025 },
      { at: 0.4, label: 'Massive Singalong', primary: '#fde047', secondary: '#ec4899', accent: '#22d3ee', intensity: 1.45, strobe: 0.25, mosh: 0.85, blinders: true, fogDensity: 0.024 },
      { at: 0.72, label: 'Heavy Breakdown Cover', primary: '#f43f5e', secondary: '#ffffff', accent: '#a855f7', intensity: 1.55, strobe: 0.75, mosh: 0.95, blinders: true, fogDensity: 0.032 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.8 },
      { name: 'Verse', bars: 8, intensity: 0.75 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Breakdown', bars: 6, intensity: 1.0, breakdown: true },
      { name: 'Final Chorus', bars: 8, intensity: 0.95 },
    ],
  },
  {
    index: 14,
    id: 'you-be-tails-ill-be-sonic',
    title: "You Be Tails, I'll Be Sonic",
    album: 'What Separates Me from You',
    year: 2010,
    bpm: 154,
    durationSec: 237,
    tuning: 'Drop C',
    stemsFolder: "14 - You Be Tails, I'll Be Sonic",
    studioYoutubeId: '7HAaPtJfHJ8',
    signatureMoment: 'Peso cadenciado, feixes ciano e rosa cruzando o teto do Carioca Club.',
    waveformSeed: 1414,
    cameras: [
      {
        id: 'mike-tails',
        youtubeId: 'asW0NGn9Ct8',
        localMp4: '/media/mp4/14 - You Be Tails Ill Be Sonic.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Performance completa do mezanino direito (09/06/2011)',
        durationSec: 237,
      },
      {
        id: 'lucio-medley',
        youtubeId: 'Wb_fhffgKeI',
        uploader: 'Lucio Manoel',
        label: 'Cam 2 · Pista HD (8:53)',
        angleNote: 'Filmagem HD de múltiplos trechos da noite (09/06/2011)',
        durationSec: 533,
      },
    ],
    cues: [
      { at: 0.0, label: 'Heavy Groove', primary: '#3b82f6', secondary: '#ec4899', accent: '#22d3ee', intensity: 1.3, strobe: 0.25, mosh: 0.8, blinders: false, fogDensity: 0.032 },
      { at: 0.45, label: 'Soaring Chorus', primary: '#22d3ee', secondary: '#f43f5e', accent: '#ffffff', intensity: 1.4, strobe: 0.2, mosh: 0.8, blinders: true, fogDensity: 0.028 },
      { at: 0.72, label: 'Crushing Outro', primary: '#ef4444', secondary: '#6366f1', accent: '#ffffff', intensity: 1.55, strobe: 0.7, mosh: 0.95, blinders: true, fogDensity: 0.036 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.85 },
      { name: 'Verse', bars: 8, intensity: 0.8 },
      { name: 'Chorus', bars: 8, intensity: 0.9 },
      { name: 'Heavy Outro', bars: 8, intensity: 1.0, breakdown: true },
    ],
  },
  {
    index: 15,
    id: 'have-faith-in-me',
    title: 'Have Faith in Me',
    album: 'Homesick',
    year: 2009,
    bpm: 132,
    durationSec: 191,
    tuning: 'Drop D',
    stemsFolder: '15 - Have Faith in Me',
    studioYoutubeId: 'NxDPh-dm20E',
    signatureMoment: 'Clima arrepiante antes do bis — 3 câmeras diferentes da pista registrando o coro do público.',
    waveformSeed: 1515,
    cameras: [
      {
        id: 'mike-faith',
        youtubeId: '0FFaoMyS2VM',
        localMp4: '/media/mp4/15 - Have Faith in Me.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Registro principal do mezanino direito (09/06/2011)',
        durationSec: 191,
      },
      {
        id: 'carol-faith',
        youtubeId: 'n19ZO3MBqaE',
        uploader: 'Carolina Gomes',
        label: 'Cam 2 · Pista Esquerda',
        angleNote: 'Segundo ângulo (09/06/2011)',
        durationSec: 174,
      },
      {
        id: 'teeka-faith',
        youtubeId: 'b1dTFpC3jd0',
        uploader: 'teeka31',
        label: 'Cam 3 · Pista Fundo',
        angleNote: 'Visão ampla da plateia (09/06/2011)',
        durationSec: 190,
      },
    ],
    cues: [
      { at: 0.0, label: 'Warm Indigo', primary: '#6366f1', secondary: '#38bdf8', accent: '#fde047', intensity: 1.0, strobe: 0.0, mosh: 0.45, blinders: false, fogDensity: 0.03 },
      { at: 0.4, label: 'Chorus Glow', primary: '#f59e0b', secondary: '#38bdf8', accent: '#ffffff', intensity: 1.3, strobe: 0.05, mosh: 0.65, blinders: true, fogDensity: 0.025 },
      { at: 0.78, label: 'Final Chorus', primary: '#fbbf24', secondary: '#ec4899', accent: '#ffffff', intensity: 1.4, strobe: 0.1, mosh: 0.75, blinders: true, fogDensity: 0.025 },
    ],
    sections: [
      { name: 'Intro', bars: 4, intensity: 0.55 },
      { name: 'Verse', bars: 8, intensity: 0.65 },
      { name: 'Chorus', bars: 8, intensity: 0.85 },
      { name: 'Bridge', bars: 6, intensity: 0.7 },
      { name: 'Final Chorus', bars: 8, intensity: 0.9 },
    ],
  },
  {
    index: 16,
    id: 'if-it-means-a-lot-to-you',
    title: 'If It Means a Lot to You (Bis)',
    album: 'Homesick',
    year: 2009,
    bpm: 112,
    durationSec: 271,
    tuning: 'Eb Standard',
    stemsFolder: '16 - If It Means a Lot to You',
    studioYoutubeId: 'MrY-XZ45Rfk',
    signatureMoment: 'Violão acústico, celulares e isqueiros iluminando o Carioca Club até a explosão do "LA LA LA" no final!',
    waveformSeed: 1616,
    cameras: [
      {
        id: 'carol-means',
        youtubeId: 'C0i2rpozKT8',
        localMp4: '/media/mp4/16 - If It Means a Lot to You.mp4',
        uploader: 'Carolina Gomes',
        label: 'Cam 1 · Pista Centro',
        angleNote: 'Áudio emocionante do coro do público (09/06/2011)',
        durationSec: 271,
      },
      {
        id: 'juan-means',
        youtubeId: 'TYDqfBVCqeI',
        uploader: 'Juan Ricardo',
        label: 'Cam 2 · Pista Lateral',
        angleNote: 'Filmagem completa com final explosivo (09/06/2011)',
        durationSec: 289,
      },
      {
        id: 'denis-means',
        youtubeId: '7Ck5A4tqL6g',
        uploader: 'Denis Soares',
        label: 'Cam 3 · Mezanino / Fundo',
        angleNote: 'Visão aberta do mar de braços no Carioca Club (09/06/2011)',
        durationSec: 238,
      },
      {
        id: 'leoo-means',
        youtubeId: '4tNVkr1BqL4',
        uploader: 'leoosays',
        label: 'Cam 4 · Extended Encore',
        angleNote: 'Inclui fala do Jeremy antes da música (09/06/2011)',
        durationSec: 322,
      },
    ],
    cues: [
      { at: 0.0, label: 'Acoustic Spotlight', primary: '#f59e0b', secondary: '#1e3a8a', accent: '#fef3c7', intensity: 0.72, strobe: 0.0, mosh: 0.12, blinders: false, fogDensity: 0.036 },
      { at: 0.55, label: 'Lights Up Singalong', primary: '#fbbf24', secondary: '#60a5fa', accent: '#ffffff', intensity: 0.95, strobe: 0.0, mosh: 0.25, blinders: false, fogDensity: 0.03 },
      { at: 0.76, label: 'Full Band Explosion (LA LA LA!)', primary: '#ffffff', secondary: '#f59e0b', accent: '#f43f5e', intensity: 1.6, strobe: 0.35, mosh: 0.9, blinders: true, fogDensity: 0.028 },
    ],
    sections: [
      { name: 'Acoustic', bars: 8, intensity: 0.3, acoustic: true },
      { name: 'Verse 2', bars: 8, intensity: 0.4, acoustic: true },
      { name: 'Build', bars: 6, intensity: 0.65 },
      { name: 'LA LA LA Explosion', bars: 10, intensity: 1.0 },
    ],
  },
  {
    index: 17,
    id: 'the-downfall-of-us-all',
    title: 'The Downfall of Us All (Encerramento)',
    album: 'Homesick',
    year: 2009,
    bpm: 176,
    durationSec: 303,
    tuning: 'Drop C',
    stemsFolder: '17 - The Downfall of Us All',
    studioYoutubeId: '40fyNrMtvx4',
    signatureMoment: '"DA-DA-DA-DA-DA-DA-DA-DA-DA-DA-DA... LET\'S GO!" — Encerramento histórico da estreia em São Paulo!',
    waveformSeed: 1717,
    cameras: [
      {
        id: 'mike-downfall',
        youtubeId: '8howVJMdTkw',
        localMp4: '/media/mp4/17 - The Downfall of Us All.mp4',
        uploader: 'Mike William',
        label: 'Cam 1 · Mezanino Dir.',
        angleNote: 'Encerramento completo do mezanino direito com despedida (09/06/2011)',
        durationSec: 303,
      },
      {
        id: 'carol-downfall',
        youtubeId: 'TBhVMFAnr_A',
        uploader: 'Carolina Gomes',
        label: 'Cam 2 · Pista Centro',
        angleNote: 'Visão frontal da banda e pista pulando (09/06/2011)',
        durationSec: 228,
      },
      {
        id: 'juan-downfall',
        youtubeId: 'Y0l0j35o8i0',
        uploader: 'Juan Ricardo',
        label: 'Cam 3 · Pista Direita',
        angleNote: 'Ângulo alternativo do encerramento (09/06/2011)',
        durationSec: 229,
      },
    ],
    cues: [
      { at: 0.0, label: 'DA-DA-DA Acapella', primary: '#38bdf8', secondary: '#ffffff', accent: '#f43f5e', intensity: 1.15, strobe: 0.15, mosh: 0.55, blinders: true, fogDensity: 0.03 },
      { at: 0.12, label: "LET'S GO! Drop", primary: '#ffffff', secondary: '#ef4444', accent: '#fde047', intensity: 1.65, strobe: 0.85, mosh: 1.0, blinders: true, fogDensity: 0.032 },
      { at: 0.45, label: 'Chorus Anthem', primary: '#22d3ee', secondary: '#ec4899', accent: '#fde047', intensity: 1.45, strobe: 0.25, mosh: 0.9, blinders: true, fogDensity: 0.026 },
      { at: 0.74, label: 'Final Breakdown & Farewell', primary: '#f43f5e', secondary: '#ffffff', accent: '#38bdf8', intensity: 1.65, strobe: 0.75, mosh: 1.0, blinders: true, fogDensity: 0.038 },
    ],
    sections: [
      { name: 'DA-DA-DA!', bars: 4, intensity: 0.7 },
      { name: "LET'S GO!", bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Verse', bars: 8, intensity: 0.85 },
      { name: 'Chorus', bars: 8, intensity: 0.95 },
      { name: 'Breakdown', bars: 8, intensity: 1.0, breakdown: true },
      { name: 'Finale', bars: 8, intensity: 1.0 },
    ],
  },
];

export const TOTAL_SHOW_SECONDS = SETLIST.reduce((acc, t) => acc + t.durationSec, 0);

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function getCueAtProgress(track: TrackItem, progress: number): LightingCue {
  const p = Math.max(0, Math.min(1, progress));
  let active = track.cues[0];
  for (const cue of track.cues) {
    if (p >= cue.at) active = cue;
  }
  return active;
}

export function generateWaveformBars(seed: number, count: number): number[] {
  const bars: number[] = [];
  let s = seed * 9301 + 49297;
  for (let i = 0; i < count; i++) {
    s = (s * 9301 + 49297) % 233280;
    const r = s / 233280;
    const envelope = Math.sin((i / count) * Math.PI) * 0.45 + 0.55;
    const burst = i % 11 === 0 || i % 17 === 0 ? 1.25 : 1.0;
    bars.push(Math.min(1, Math.max(0.16, (0.28 + r * 0.65) * envelope * burst)));
  }
  return bars;
}

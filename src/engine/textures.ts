import * as THREE from 'three';

/**
 * Generates the authentic June 9, 2011 ADTR Carioca Club stage backdrop:
 * Vintage distressed American stars-and-stripes arch + giant stylized white eagle wing + ADTR crest
 * directly inspired by the real 09/06/2011 Carioca Club fan footage.
 */
export function createBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Base aged fabric background
  const bgGrad = ctx.createLinearGradient(0, 0, 1024, 512);
  bgGrad.addColorStop(0, '#12151f');
  bgGrad.addColorStop(0.5, '#1d1c24');
  bgGrad.addColorStop(1, '#101218');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle horizontal distressed red & off-white stripes
  for (let i = 0; i < 11; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 32, 32, 0.34)' : 'rgba(218, 212, 198, 0.16)';
    ctx.fillRect(0, i * 48, 1024, 28);
  }

  // Dark navy canton on upper-left with stars (matching AAehlPfZ-Qg.jpg & SfyQJVlW-IY.jpg)
  ctx.fillStyle = 'rgba(16, 26, 52, 0.72)';
  ctx.fillRect(0, 0, 420, 230);

  // Giant arched banner with stars across center
  ctx.save();
  ctx.strokeStyle = 'rgba(232, 228, 216, 0.78)';
  ctx.lineWidth = 52;
  ctx.beginPath();
  ctx.arc(470, 440, 355, Math.PI * 1.07, Math.PI * 1.93);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(24, 24, 30, 0.82)';
  ctx.lineWidth = 42;
  ctx.beginPath();
  ctx.arc(470, 440, 355, Math.PI * 1.07, Math.PI * 1.93);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(235, 232, 220, 0.65)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(470, 440, 381, Math.PI * 1.07, Math.PI * 1.93);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(470, 440, 329, Math.PI * 1.07, Math.PI * 1.93);
  ctx.stroke();

  // Stars along the arch
  const drawStar = (cx: number, cy: number, r: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (Math.PI / 5) * i - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.44;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  };

  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const ang = Math.PI * (1.13 + t * 0.74);
    const sx = 470 + Math.cos(ang) * 355;
    const sy = 440 + Math.sin(ang) * 355;
    drawStar(sx, sy, 14, 'rgba(238, 235, 224, 0.88)');
  }

  // Scattered canton stars
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      drawStar(48 + col * 68 + (row % 2) * 30, 42 + row * 56, 11, 'rgba(230, 226, 215, 0.55)');
    }
  }
  ctx.restore();

  // Giant stylized sweeping eagle wings on center-right (matching the real 2011 backdrop)
  ctx.save();
  ctx.translate(585, 290);
  for (let f = 0; f < 13; f++) {
    const angle = -1.15 + f * 0.17;
    const len = 185 + Math.sin(f * 0.45) * 85;
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = f % 2 === 0 ? 'rgba(238, 234, 224, 0.78)' : 'rgba(180, 178, 172, 0.52)';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.quadraticCurveTo(len * 0.6, -22, len, 0);
    ctx.quadraticCurveTo(len * 0.6, 18, 0, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Center distressed ADTR shield emblem
  ctx.save();
  ctx.translate(470, 275);
  ctx.fillStyle = 'rgba(15, 16, 22, 0.78)';
  ctx.beginPath();
  ctx.arc(0, 0, 112, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(238, 234, 224, 0.72)';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = 'rgba(244, 240, 230, 0.9)';
  ctx.font = '700 66px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ADTR', 0, -6);

  ctx.fillStyle = 'rgba(220, 38, 38, 0.85)';
  ctx.font = '700 18px "Chakra Petch", sans-serif';
  ctx.fillText('OCALA · FL · EST. 2003', 0, 48);
  ctx.restore();

  // Fabric fold vertical shadows & grime
  for (let x = 0; x < 1024; x += 44) {
    const fold = ctx.createLinearGradient(x, 0, x + 44, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0.22)');
    fold.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    fold.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 44, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates Marshall 4x12 guitar cabinet texture with woven grillcloth & iconic white script logo.
 */
export function createMarshallCabTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#141416';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle woven grillcloth grid
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  for (let i = 14; i < 242; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 14);
    ctx.lineTo(i, 242);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(14, i);
    ctx.lineTo(242, i);
    ctx.stroke();
  }

  // White piping border
  ctx.strokeStyle = 'rgba(235,235,235,0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(14, 14, 228, 228);

  // 4 subtle speaker cones behind grill
  const centers = [
    [76, 82],
    [180, 82],
    [76, 178],
    [180, 178],
  ];
  for (const [cx, cy] of centers) {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 42);
    g.addColorStop(0, 'rgba(0,0,0,0.55)');
    g.addColorStop(0.7, 'rgba(35,35,40,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Classic white script badge
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'italic 700 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Marshall', 128, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates Kevin Skaff's iconic June 9, 2011 black Orlando #12 basketball jersey texture!
 */
export function createOrlandoJerseyTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e1118';
  ctx.fillRect(0, 0, 256, 256);

  // Classic Orlando pinstripes
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
  ctx.lineWidth = 2;
  for (let x = 16; x < 256; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Blue trim side panels
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 18, 256);
  ctx.fillRect(238, 0, 18, 256);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 32px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ORLANDO', 128, 92);

  ctx.font = '700 84px "Chakra Petch", sans-serif';
  ctx.fillText('12', 128, 182);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.offset.x = 0.25;
  return tex;
}

/**
 * Generates Alex Shelnutt's resonant bass drum front head with ADTR phoenix logo.
 */
export function createKickDrumHeadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0f1014';
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(128, 128, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ADTR', 128, 118);

  ctx.fillStyle = '#ef4444';
  ctx.font = '600 14px "Chakra Petch", sans-serif';
  ctx.fillText('SÃO PAULO · 2011', 128, 158);

  // Port hole
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(178, 182, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.center.set(0.5, 0.5);
  tex.rotation = Math.PI / 2;
  return tex;
}

/**
 * Generates the iconic Carioca Club front stage apron banner ("Carioca Club · www.cariocaclub.com.br")
 * clearly visible along the stage edge in Mike William's June 9, 2011 footage!
 */
export function createCariocaApronTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e0f13';
  ctx.fillRect(0, 0, 1024, 128);

  // Subtle top & bottom trim
  ctx.fillStyle = '#27272f';
  ctx.fillRect(0, 0, 1024, 6);
  ctx.fillRect(0, 122, 1024, 6);

  // Repeating Carioca Club badge + website URL
  for (let i = 0; i < 4; i++) {
    const x = i * 256 + 128;

    // Warm oval emblem
    ctx.fillStyle = '#d97706';
    ctx.beginPath();
    ctx.ellipse(x - 54, 44, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'italic 700 11px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Carioca', x - 54, 44);

    // Classic red cursive Carioca Club accent
    ctx.fillStyle = '#dc2626';
    ctx.font = 'italic 700 22px Georgia, serif';
    ctx.fillText('Carioca', x + 46, 52);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px "Chakra Petch", sans-serif';
    ctx.fillText('CLUB', x + 84, 62);

    // Website strip
    ctx.fillStyle = '#d97706';
    ctx.font = '600 14px "JetBrains Mono", monospace';
    ctx.fillText('www.cariocaclub.com.br', x - 18, 92);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Soft radial glow sprite for stage lights, blinders, and camera screens.
 */
export function createGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

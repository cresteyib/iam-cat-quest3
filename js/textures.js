import * as THREE from 'three';

function finalizeTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createWoodPlankTexture(repeatX = 3, repeatY = 4) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#c48f5a';
  ctx.fillRect(0, 0, 512, 512);

  const plankH = 64;
  for (let row = 0; row < 8; row++) {
    const y = row * plankH;
    const tone = 180 + Math.floor(Math.sin(row * 2.1) * 18);
    ctx.fillStyle = `rgb(${tone}, ${Math.floor(tone * 0.72)}, ${Math.floor(tone * 0.44)})`;
    ctx.fillRect(0, y, 512, plankH);

    // Veinage du bois
    ctx.strokeStyle = 'rgba(92, 54, 24, 0.18)';
    ctx.lineWidth = 2;
    for (let g = 0; g < 6; g++) {
      ctx.beginPath();
      const gy = y + 8 + g * 9;
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 64) {
        ctx.lineTo(x, gy + Math.sin(x * 0.02 + row + g) * 2.2);
      }
      ctx.stroke();
    }

    // Joints horizontaux & décalés
    ctx.fillStyle = 'rgba(72, 42, 18, 0.55)';
    ctx.fillRect(0, y, 512, 3);
    const splitX = ((row * 173) % 420) + 46;
    ctx.fillRect(splitX, y, 3, plankH);
  }

  return finalizeTexture(c, repeatX, repeatY);
}

export function createKitchenTileTexture(repeatX = 3, repeatY = 5) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const size = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const even = (x + y) % 2 === 0;
      ctx.fillStyle = even ? '#f4ede0' : '#7ba089';
      ctx.fillRect(x * size, y * size, size, size);
      ctx.strokeStyle = 'rgba(90, 82, 72, 0.25)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x * size + 1.5, y * size + 1.5, size - 3, size - 3);
    }
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createWallpaperTexture(repeatX = 4, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f5ead6';
  ctx.fillRect(0, 0, 256, 256);

  // Rayures vintage douces
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? 'rgba(167, 196, 160, 0.32)' : 'rgba(232, 198, 160, 0.16)';
    ctx.fillRect(x, 0, 14, 256);
  }

  // Petits losanges fleuris de Mamie
  ctx.fillStyle = 'rgba(209, 130, 114, 0.34)';
  for (let y = 32; y < 256; y += 64) {
    for (let x = 16; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 7, y);
      ctx.lineTo(x, y + 7);
      ctx.lineTo(x - 7, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createRugTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#8d3b32';
  ctx.fillRect(0, 0, 512, 384);

  ctx.strokeStyle = '#e7c171';
  ctx.lineWidth = 18;
  ctx.strokeRect(22, 22, 468, 340);

  ctx.strokeStyle = '#f5ead6';
  ctx.lineWidth = 8;
  ctx.strokeRect(48, 48, 416, 288);

  // Motif central géométrique
  ctx.fillStyle = '#b45243';
  ctx.fillRect(70, 70, 372, 244);

  ctx.fillStyle = '#e7c171';
  ctx.beginPath();
  ctx.moveTo(256, 98);
  ctx.lineTo(380, 192);
  ctx.lineTo(256, 286);
  ctx.lineTo(132, 192);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#3d636e';
  ctx.beginPath();
  ctx.moveTo(256, 134);
  ctx.lineTo(324, 192);
  ctx.lineTo(256, 250);
  ctx.lineTo(188, 192);
  ctx.closePath();
  ctx.fill();

  return finalizeTexture(c);
}

export function createSofaFabricTexture(repeatX = 3, repeatY = 2) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#35747b';
  ctx.fillRect(0, 0, 256, 256);

  // Trame tissée douce
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, 256, 3);
  }
  for (let x = 0; x < 256; x += 8) {
    ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(x, 0, 3, 256);
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createCountertopTexture(repeatX = 2, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#e7e2d9';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 420; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const r = 1 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(120,115,108,0.28)' : 'rgba(255,255,255,0.45)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c, repeatX, repeatY);
}

export function createVaseTexture(paletteIndex = 0) {
  const palettes = [
    { bg: '#f2e8dc', s1: '#2e6f95', s2: '#e07a5f' },
    { bg: '#fdf0d5', s1: '#c1121f', s2: '#669bbc' },
    { bg: '#e9f5db', s1: '#588157', s2: '#dda15e' },
    { bg: '#f6e4f6', s1: '#7b2cbf', s2: '#f4a261' },
    { bg: '#e0f2fe', s1: '#0284c7', s2: '#eab308' },
  ];
  const p = palettes[paletteIndex % palettes.length];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = p.s1;
  ctx.fillRect(0, 44, 256, 28);
  ctx.fillRect(0, 186, 256, 24);

  ctx.fillStyle = p.s2;
  ctx.fillRect(0, 108, 256, 36);

  // Pois décoratifs
  ctx.fillStyle = p.bg;
  for (let x = 20; x < 256; x += 44) {
    ctx.beginPath();
    ctx.arc(x, 126, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  return finalizeTexture(c);
}

export function createPaintingTexture(variant = 0) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d');

  if (variant === 0) {
    // Portrait de chat endormi sur coussin
    ctx.fillStyle = '#fcecd2';
    ctx.fillRect(0, 0, 256, 192);
    ctx.fillStyle = '#a44a3f';
    ctx.beginPath();
    ctx.ellipse(128, 134, 90, 38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f39c12';
    ctx.beginPath();
    ctx.ellipse(128, 114, 58, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(82, 102, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(64, 88);
    ctx.lineTo(68, 66);
    ctx.lineTo(82, 82);
    ctx.moveTo(86, 82);
    ctx.lineTo(98, 66);
    ctx.lineTo(100, 90);
    ctx.fill();
    ctx.strokeStyle = '#3b2416';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(76, 103, 5, 0, Math.PI);
    ctx.stroke();
    ctx.fillStyle = '#7b5d44';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('Z z z...', 146, 56);
  } else {
    // Paysage de campagne ensoleillé
    ctx.fillStyle = '#8ecae6';
    ctx.fillRect(0, 0, 256, 112);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(204, 42, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#73a942';
    ctx.fillRect(0, 110, 256, 82);
    ctx.fillStyle = '#538d22';
    ctx.beginPath();
    ctx.ellipse(70, 118, 95, 36, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    // Petite maison
    ctx.fillStyle = '#f8edeb';
    ctx.fillRect(102, 96, 52, 38);
    ctx.fillStyle = '#bc4749';
    ctx.beginPath();
    ctx.moveTo(94, 98);
    ctx.lineTo(128, 70);
    ctx.lineTo(162, 98);
    ctx.closePath();
    ctx.fill();
  }
  return finalizeTexture(c);
}

export function createSignTexture(text, bg = '#2d1e14', fg = '#fff3d6') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#f39c12';
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, c.width - 16, c.height - 16);

  ctx.fillStyle = fg;
  ctx.font = 'bold 38px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lines = text.split('\n');
  lines.forEach((line, idx) => {
    const y = c.height / 2 + (idx - (lines.length - 1) / 2) * 46;
    ctx.fillText(line, c.width / 2, y);
  });

  return finalizeTexture(c);
}

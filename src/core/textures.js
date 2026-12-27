import * as THREE from 'three';

const textureCache = new Map();

function makeTex(key, w, h, drawFn, repeatX = 1, repeatY = 1) {
  const fullKey = `${key}:${repeatX}x${repeatY}`;
  if (textureCache.has(fullKey)) return textureCache.get(fullKey);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  textureCache.set(fullKey, tex);
  return tex;
}

export function createWoodPlankTexture(rx = 3, ry = 4) {
  return makeTex('wood', 512, 512, (ctx) => {
    ctx.fillStyle = '#c48f5a';
    ctx.fillRect(0, 0, 512, 512);
    for (let r = 0; r < 8; r++) {
      const y = r * 64;
      const t = 182 + Math.floor(Math.sin(r * 2.1) * 18);
      ctx.fillStyle = `rgb(${t},${Math.floor(t * 0.72)},${Math.floor(t * 0.44)})`;
      ctx.fillRect(0, y, 512, 64);
      // Reflet chaud subtil en haut de planche
      ctx.fillStyle = 'rgba(255,236,204,0.12)';
      ctx.fillRect(0, y + 3, 512, 6);
      ctx.strokeStyle = 'rgba(92,54,24,0.22)';
      ctx.lineWidth = 2;
      for (let g = 0; g < 5; g++) {
        ctx.beginPath();
        const gy = y + 10 + g * 10;
        ctx.moveTo(0, gy);
        for (let x = 0; x <= 512; x += 64) ctx.lineTo(x, gy + Math.sin(x * 0.02 + r + g) * 2.4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(65,38,16,0.56)';
      ctx.fillRect(0, y, 512, 3);
      ctx.fillRect(((r * 173) % 420) + 46, y, 3, 64);
    }
  }, rx, ry);
}

export function createKitchenTileTexture(rx = 3, ry = 5) {
  return makeTex('ktile', 256, 256, (ctx) => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const even = (x + y) % 2 === 0;
        ctx.fillStyle = even ? '#f4ede0' : '#7ba089';
        ctx.fillRect(x * 64, y * 64, 64, 64);
        ctx.fillStyle = even ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x * 64 + 3, y * 64 + 3, 58, 7);
        ctx.strokeStyle = 'rgba(80,74,64,0.28)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61);
      }
    }
  }, rx, ry);
}

export function createButcherTileTexture(rx = 4, ry = 4) {
  return makeTex('btile', 256, 256, (ctx) => {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        const even = (x + y) % 2 === 0;
        ctx.fillStyle = even ? '#fafaf8' : '#e6d3d0';
        ctx.fillRect(x * 64, y * 64, 64, 64);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fillRect(x * 64 + 3, y * 64 + 3, 58, 6);
        ctx.strokeStyle = 'rgba(130,90,90,0.28)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61);
      }
    }
  }, rx, ry);
}

export function createConcreteTexture(rx = 3, ry = 3) {
  return makeTex('concrete', 256, 256, (ctx) => {
    ctx.fillStyle = '#8b9094';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = (i * 73) % 256;
      const y = (i * 151) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(30,34,38,0.12)';
      ctx.fillRect(x, y, 2 + (i % 4), 2 + (i % 3));
    }
    ctx.strokeStyle = 'rgba(50,55,60,0.25)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
  }, rx, ry);
}

export function createBrickTexture(rx = 4, ry = 2) {
  return makeTex('brick', 256, 256, (ctx) => {
    ctx.fillStyle = '#cfc5b6';
    ctx.fillRect(0, 0, 256, 256);
    const bh = 32;
    const bw = 64;
    for (let row = 0; row < 8; row++) {
      const off = (row % 2) * 32;
      for (let col = -1; col < 5; col++) {
        const shade = 152 + ((row * 19 + col * 31) % 34);
        ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.49)}, ${Math.floor(shade * 0.36)})`;
        ctx.fillRect(col * bw + off + 3, row * bh + 3, bw - 6, bh - 6);
      }
    }
  }, rx, ry);
}

export function createGrassTexture(rx = 6, ry = 6) {
  return makeTex('grass', 256, 256, (ctx) => {
    ctx.fillStyle = '#6ba34e';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 650; i++) {
      const x = (i * 67) % 256;
      const y = (i * 113) % 256;
      ctx.fillStyle = i % 3 === 0 ? '#558c3c' : i % 3 === 1 ? '#80bc5a' : '#73ae52';
      ctx.fillRect(x, y, 3, 7);
    }
  }, rx, ry);
}

export function createAsphaltTexture(rx = 5, ry = 2) {
  return makeTex('asphalt', 256, 256, (ctx) => {
    ctx.fillStyle = '#474c52';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const x = (i * 89) % 256;
      const y = (i * 127) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(15,18,22,0.16)';
      ctx.fillRect(x, y, 2, 2);
    }
  }, rx, ry);
}

export function createWallpaperTexture(rx = 4, ry = 1) {
  return makeTex('wallpaper', 256, 256, (ctx) => {
    ctx.fillStyle = '#f5ead6';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? 'rgba(167,196,160,0.32)' : 'rgba(232,198,160,0.18)';
      ctx.fillRect(x, 0, 14, 256);
    }
    ctx.fillStyle = 'rgba(209,130,114,0.32)';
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
  }, rx, ry);
}

export function createRugTexture() {
  return makeTex('rug', 512, 384, (ctx) => {
    ctx.fillStyle = '#8d3b32';
    ctx.fillRect(0, 0, 512, 384);
    ctx.strokeStyle = '#e7c171';
    ctx.lineWidth = 18;
    ctx.strokeRect(22, 22, 468, 340);
    ctx.strokeStyle = '#f5ead6';
    ctx.lineWidth = 8;
    ctx.strokeRect(48, 48, 416, 288);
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
  });
}

export function createSofaFabricTexture(rx = 2.5, ry = 1.5) {
  return makeTex('sofa', 256, 256, (ctx) => {
    ctx.fillStyle = '#35747b';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, y, 256, 3);
    }
    for (let x = 0; x < 256; x += 8) {
      ctx.fillStyle = x % 16 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(x, 0, 3, 256);
    }
  }, rx, ry);
}

export function createCountertopTexture(rx = 2, ry = 1) {
  return makeTex('counter', 256, 256, (ctx) => {
    ctx.fillStyle = '#e7e2d9';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(130,126,118,0.22)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 53) % 256, 0);
      ctx.bezierCurveTo(60, 80, 180, 160, (i * 97 + 120) % 256, 256);
      ctx.stroke();
    }
    for (let i = 0; i < 380; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(110,105,98,0.24)' : 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc((i * 73) % 256, (i * 137) % 256, 1 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }, rx, ry);
}

export function createMarbledMeatTexture(variant = 0) {
  return makeTex(`meat-${variant}`, 256, 256, (ctx) => {
    ctx.fillStyle = variant === 0 ? '#d16b6f' : '#b83232';
    ctx.fillRect(0, 0, 256, 256);
    // Persillage / gras marbré
    ctx.strokeStyle = 'rgba(255,235,230,0.68)';
    for (let i = 0; i < 18; i++) {
      ctx.lineWidth = 2 + (i % 4);
      ctx.beginPath();
      const y0 = (i * 17) % 256;
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(85, y0 + ((i % 2) * 28 - 14), 170, y0 - ((i % 2) * 22 - 11), 256, (y0 + 18) % 256);
      ctx.stroke();
    }
    if (variant === 0) {
      // Bord couenne jambon
      ctx.strokeStyle = '#f2cfa0';
      ctx.lineWidth = 18;
      ctx.strokeRect(4, 4, 248, 248);
    }
  });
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
  return makeTex(`vase-${paletteIndex}`, 256, 256, (ctx) => {
    ctx.fillStyle = p.bg;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = p.s1;
    ctx.fillRect(0, 44, 256, 28);
    ctx.fillRect(0, 186, 256, 24);
    ctx.fillStyle = p.s2;
    ctx.fillRect(0, 108, 256, 36);
    ctx.fillStyle = p.bg;
    for (let x = 20; x < 256; x += 44) {
      ctx.beginPath();
      ctx.arc(x, 126, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createPaintingTexture(variant = 0) {
  return makeTex(`painting-${variant}`, 256, 192, (ctx) => {
    if (variant === 0) {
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
      ctx.moveTo(64, 88); ctx.lineTo(68, 66); ctx.lineTo(82, 82);
      ctx.moveTo(86, 82); ctx.lineTo(98, 66); ctx.lineTo(100, 90);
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
      ctx.fillStyle = '#f8edeb';
      ctx.fillRect(102, 96, 52, 38);
      ctx.fillStyle = '#bc4749';
      ctx.beginPath();
      ctx.moveTo(94, 98); ctx.lineTo(128, 70); ctx.lineTo(162, 98);
      ctx.closePath();
      ctx.fill();
    }
  });
}

export function createSignTexture(text, bg = '#2d1e14', fg = '#fff3d6', border = '#f39c12') {
  return makeTex(`sign-${text}-${bg}`, 512, 160, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = fg;
    ctx.font = 'bold 36px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, h / 2 + (idx - (lines.length - 1) / 2) * 44);
    });
  });
}

export function createAwningTexture() {
  return makeTex('awning', 256, 64, (ctx) => {
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = (x / 32) % 2 === 0 ? '#c1121f' : '#fdfbf7';
      ctx.fillRect(x, 0, 32, 64);
    }
  }, 3, 1);
}

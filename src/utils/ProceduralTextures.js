import * as THREE from 'three';

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function createPaddyTexture() {
  const c = makeCanvas(512, 512);
  const ctx = c.getContext('2d');

  // Wet lush emerald base
  ctx.fillStyle = '#3B7A28';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle flooded paddy water sheen strips
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? 'rgba(130, 195, 110, 0.28)' : 'rgba(32, 74, 24, 0.25)';
    ctx.fillRect(0, y, 512, 8);
  }

  // Dense vibrant rice stalks
  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const h = 8 + Math.random() * 14;
    const hue = 84 + Math.random() * 28;
    const light = 32 + Math.random() * 24;
    ctx.strokeStyle = `hsl(${hue}, 62%, ${light}%)`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 6, y - h);
    ctx.stroke();
  }

  // Subtle bund / water glimmer lines
  ctx.strokeStyle = 'rgba(205, 238, 175, 0.16)';
  ctx.lineWidth = 2;
  for (let y = 12; y < 512; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(512, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createMudTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4B3221';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 650; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 3 + Math.random() * 14;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(42, 26, 15, 0.45)' : 'rgba(98, 66, 44, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDirtFallbackTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#9C5C38';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const r = 1 + Math.random() * 4;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 72, 42, 0.4)' : 'rgba(182, 128, 86, 0.35)';
    ctx.fillRect(x, y, r, r);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGrassFallbackTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4A7C32';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = i % 2 === 0 ? 'rgba(60, 110, 38, 0.4)' : 'rgba(105, 148, 56, 0.35)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createRoofFallbackTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#A84426';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 24) {
    ctx.fillStyle = 'rgba(72, 24, 12, 0.32)';
    ctx.fillRect(0, y, 256, 4);
    for (let x = 0; x < 256; x += 20) {
      ctx.fillStyle = (x + y) % 40 === 0 ? 'rgba(210, 102, 54, 0.25)' : 'rgba(130, 48, 24, 0.25)';
      ctx.fillRect(x, y + 4, 18, 20);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBannerTexture(topText, bottomText, bgColor = '#5A0F1E', borderColor = '#E8B923') {
  const c = makeCanvas(1024, 256);
  const ctx = c.getContext('2d');

  // Deep maroon ceremonial cloth gradient
  const grad = ctx.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, '#3D0A14');
  grad.addColorStop(0.5, bgColor);
  grad.addColorStop(1, '#3D0A14');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 256);

  // Ornate gold double borders
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 12;
  ctx.strokeRect(14, 14, 996, 228);
  ctx.lineWidth = 3;
  ctx.strokeRect(28, 28, 968, 200);

  // Decorative Avurudu diamond corners
  ctx.fillStyle = borderColor;
  const corners = [[46, 46], [978, 46], [46, 210], [978, 210]];
  for (const [cx, cy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx + 12, cy);
    ctx.lineTo(cx, cy + 12);
    ctx.lineTo(cx - 12, cy);
    ctx.closePath();
    ctx.fill();
  }

  // Sun medallions on left and right
  for (const sx of [110, 914]) {
    ctx.beginPath();
    ctx.arc(sx, 128, 30, 0, Math.PI * 2);
    ctx.fillStyle = '#F5C518';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx, 128, 18, 0, Math.PI * 2);
    ctx.fillStyle = bgColor;
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Top Sinhala/English title
  ctx.fillStyle = '#FFF5D6';
  ctx.font = 'bold 54px "Noto Sans Sinhala", "Outfit", sans-serif';
  ctx.fillText(topText, 512, 95);

  // Bottom text
  ctx.fillStyle = '#F5C518';
  ctx.font = 'bold 38px "Outfit", "Noto Sans Sinhala", sans-serif';
  ctx.fillText(bottomText, 512, 168);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCheckeredFinishTexture() {
  const c = makeCanvas(512, 128);
  const ctx = c.getContext('2d');
  const sq = 32;
  for (let y = 0; y < 128; y += sq) {
    for (let x = 0; x < 512; x += sq) {
      const dark = ((x / sq) + (y / sq)) % 2 === 0;
      ctx.fillStyle = dark ? '#3D0A14' : '#FFF7E0';
      ctx.fillRect(x, y, sq, sq);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBibTexture(bibNumber, bgHex = '#FFFDF5') {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#6B0F1A';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 116, 116);

  ctx.fillStyle = '#6B0F1A';
  ctx.font = 'bold 20px "Outfit", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AVURUDU', 64, 32);

  ctx.fillStyle = '#1A120E';
  ctx.font = '900 62px "Outfit", sans-serif';
  ctx.fillText(String(bibNumber), 64, 96);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

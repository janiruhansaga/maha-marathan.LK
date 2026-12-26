import * as THREE from 'three';

const faceCache = new Map();
const clothCache = new Map();

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Generates a realistic stylized Sri Lankan human face wrap texture for a SphereGeometry head.
 * UV center (x = 0.5, y = 0.5) maps to the front of the face (+Z after rotation).
 */
export function getFaceTexture(skinHex = '#986745', variant = 'man') {
  const key = `${skinHex}_${variant}`;
  if (faceCache.has(key)) return faceCache.get(key);

  const c = makeCanvas(256, 128);
  const ctx = c.getContext('2d');

  // Base warm South Asian skin tone
  ctx.fillStyle = skinHex;
  ctx.fillRect(0, 0, 256, 128);

  // Subtle cheek/forehead shading for natural 3D depth
  const grad = ctx.createRadialGradient(128, 66, 8, 128, 66, 56);
  grad.addColorStop(0, 'rgba(255, 224, 195, 0.14)');
  grad.addColorStop(1, 'rgba(40, 18, 8, 0.14)');
  ctx.fillStyle = grad;
  ctx.fillRect(64, 24, 128, 84);

  // Hairline back & top coverage
  ctx.fillStyle = variant === 'elderly' ? '#C8C8CC' : '#181311';
  ctx.fillRect(0, 0, 256, 36);
  ctx.fillRect(0, 28, 72, 62);
  ctx.fillRect(184, 28, 72, 62);

  // Eyebrows
  ctx.strokeStyle = variant === 'elderly' ? '#9B9BA0' : '#1A120E';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(104, 52);
  ctx.quadraticCurveTo(112, 48, 120, 52);
  ctx.moveTo(136, 52);
  ctx.quadraticCurveTo(144, 48, 152, 52);
  ctx.stroke();

  // Eyes (white sclera + rich dark brown iris + tiny catchlight)
  for (const ex of [112, 144]) {
    ctx.fillStyle = '#F7F4EF';
    ctx.beginPath();
    ctx.ellipse(ex, 61, 6.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#24140B';
    ctx.beginPath();
    ctx.arc(ex, 61, 3.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(ex + 1.1, 59.7, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional bindi / pottu for Sri Lankan women
  if (variant === 'woman') {
    ctx.fillStyle = '#C81D25';
    ctx.beginPath();
    ctx.arc(128, 49, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Optional spectacles for elderly villagers
  if (variant === 'elderly') {
    ctx.strokeStyle = '#33302E';
    ctx.lineWidth = 2;
    ctx.strokeRect(102, 54, 20, 14);
    ctx.strokeRect(134, 54, 20, 14);
    ctx.beginPath();
    ctx.moveTo(122, 60);
    ctx.lineTo(134, 60);
    ctx.stroke();
  }

  // Subtle nose bridge & shadow
  ctx.strokeStyle = 'rgba(58, 30, 14, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(128, 58);
  ctx.lineTo(126, 73);
  ctx.lineTo(131, 74);
  ctx.stroke();

  // Mustache for men / elderly men
  if (variant === 'man' || variant === 'elderly') {
    ctx.fillStyle = variant === 'elderly' ? '#B8B8BE' : '#1A120E';
    ctx.beginPath();
    ctx.ellipse(128, 79, 11, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm joyful Avurudu smile (or determined runner expression)
  if (variant === 'runner') {
    ctx.strokeStyle = '#5E2B22';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(118, 86);
    ctx.quadraticCurveTo(128, 90, 138, 86);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#8B3A32';
    ctx.beginPath();
    ctx.arc(128, 84, 9.5, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fill();
    ctx.fillStyle = '#FFF7EB';
    ctx.fillRect(121, 84, 14, 3.2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  faceCache.set(key, tex);
  return tex;
}

/**
 * Generates traditional Sri Lankan Sarong plaid or Osariya/Saree gold-bordered silk fabric textures.
 */
export function getTraditionalClothTexture(baseColor, accentColor, pattern = 'sarong') {
  const key = `${baseColor}_${accentColor}_${pattern}`;
  if (clothCache.has(key)) return clothCache.get(key);

  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 128, 128);

  if (pattern === 'sarong') {
    // Classic Sri Lankan batik / woven plaid sarong checks
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.45;
    for (let x = 0; x < 128; x += 24) {
      ctx.fillRect(x, 0, 6, 128);
      ctx.fillRect(x + 9, 0, 2, 128);
    }
    for (let y = 0; y < 128; y += 24) {
      ctx.fillRect(0, y, 128, 6);
      ctx.fillRect(0, y + 9, 128, 2);
    }
    ctx.globalAlpha = 1;
  } else if (pattern === 'osariya') {
    // Festive Kandyan Osariya / Saree with golden zari hem border & floral dots
    ctx.fillStyle = '#F5C518';
    ctx.fillRect(0, 108, 128, 12);
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 100, 128, 6);
    ctx.fillStyle = 'rgba(255, 232, 130, 0.55)';
    for (let y = 16; y < 96; y += 24) {
      for (let x = 16; x < 128; x += 24) {
        ctx.beginPath();
        ctx.arc(x + ((y / 24) % 2) * 10, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Festive striped / floral Avurudu cotton shirt
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.25;
    for (let x = 0; x < 128; x += 16) {
      ctx.fillRect(x, 0, 4, 128);
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  clothCache.set(key, tex);
  return tex;
}

/**
 * Generates crisp marathon bib texture supporting ANY custom number (01, 99, 2026, etc.).
 */
export function createCustomBibTexture(bibNumber = '01') {
  const c = makeCanvas(256, 200);
  const ctx = c.getContext('2d');

  // Crisp white marathon race bib card
  ctx.fillStyle = '#FFFDF7';
  ctx.fillRect(0, 0, 256, 200);

  // Sri Lankan Avurudu maroon & gold header band
  ctx.fillStyle = '#5B0F20';
  ctx.fillRect(8, 8, 240, 42);
  ctx.strokeStyle = '#F5C518';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 188);

  // Corner safety-pin dots
  ctx.fillStyle = '#888';
  for (const [px, py] of [[18, 18], [238, 18], [18, 182], [238, 182]]) {
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F5C518';
  ctx.font = 'bold 20px "Outfit", sans-serif';
  ctx.fillText('AVURUDU MARATHON', 128, 30);

  // Auto-fit font size for 1-6 characters (e.g. "01", "99", "2026", "LK2026")
  const text = String(bibNumber || '01');
  const fontSize = text.length <= 2 ? 104 : (text.length <= 4 ? 76 : 56);
  ctx.fillStyle = '#1E110C';
  ctx.font = `900 ${fontSize}px "Outfit", sans-serif`;
  ctx.fillText(text, 128, 122);

  ctx.fillStyle = '#6B0F1A';
  ctx.font = 'bold 14px "Outfit", sans-serif';
  ctx.fillText('SRI LANKA', 128, 178);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

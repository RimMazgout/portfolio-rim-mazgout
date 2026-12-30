// Procedural canvas textures for the world (no external image files needed).
import * as THREE from 'three';

const TAU = Math.PI * 2;
export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function canvasTex(w, h, draw, { srgb = true, repeat = false, aniso = 8 } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}

function speckle(ctx, w, h, n, R, alpha, light = true) {
  for (let i = 0; i < n; i++) {
    const v = light ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * R()})`;
    ctx.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2);
  }
}

export function stucco(base) {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    const R = rng(base.length * 97 + base.charCodeAt(2));
    for (let i = 0; i < 60; i++) {
      const x = R() * w, y = R() * h, r = 10 + R() * 40;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const d = R() < 0.5 ? '0,0,0' : '255,255,255';
      g.addColorStop(0, `rgba(${d},0.05)`); g.addColorStop(1, `rgba(${d},0)`);
      ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    speckle(ctx, w, h, 2500, R, 0.07, false); speckle(ctx, w, h, 1500, R, 0.08, true);
  }, { repeat: true });
}

export function roofTiles() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c4a33'; ctx.fillRect(0, 0, w, h);
    const R = rng(12);
    const rowH = 21, tileW = 26;
    for (let y = -rowH; y < h + rowH; y += rowH) {
      for (let x = ((y / rowH) % 2) * (tileW / 2) - tileW; x < w + tileW; x += tileW) {
        const l = 44 + R() * 12;
        const g = ctx.createLinearGradient(x, 0, x + tileW, 0);
        g.addColorStop(0, `hsl(${12 + R() * 8},58%,${l - 10}%)`);
        g.addColorStop(0.5, `hsl(${14 + R() * 8},62%,${l + 6}%)`);
        g.addColorStop(1, `hsl(${12 + R() * 8},58%,${l - 12}%)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x + 1, y); ctx.lineTo(x + tileW - 1, y);
        ctx.quadraticCurveTo(x + tileW, y + rowH + 4, x + tileW / 2, y + rowH + 5);
        ctx.quadraticCurveTo(x, y + rowH + 4, x + 1, y);
        ctx.fill();
        ctx.fillStyle = 'rgba(40,10,0,0.25)'; ctx.fillRect(x, y + rowH + 3, tileW, 2);
      }
    }
  }, { repeat: true });
}

export function pavers() {
  return canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7a6a5a'; ctx.fillRect(0, 0, w, h);
    const R = rng(77);
    let y = 0;
    while (y < h) {
      const rh = 40 + Math.floor(R() * 3) * 14;
      let x = -R() * 60;
      while (x < w) {
        const rw = 50 + R() * 70;
        const l = 60 + R() * 13, s = 12 + R() * 16, hue = 28 + R() * 14;
        const g = ctx.createLinearGradient(x, y, x + rw, y + rh);
        g.addColorStop(0, `hsl(${hue},${s}%,${l + 3}%)`); g.addColorStop(1, `hsl(${hue},${s}%,${l - 5}%)`);
        ctx.fillStyle = g;
        const r = 6;
        ctx.beginPath();
        ctx.moveTo(x + r + 2, y + 2); ctx.arcTo(x + rw - 2, y + 2, x + rw - 2, y + rh - 2, r);
        ctx.arcTo(x + rw - 2, y + rh - 2, x + 2, y + rh - 2, r); ctx.arcTo(x + 2, y + rh - 2, x + 2, y + 2, r);
        ctx.arcTo(x + 2, y + 2, x + rw - 2, y + 2, r); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 5, y + 4, rw - 10, 3);
        for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(0,0,0,${0.06 * R()})`; ctx.fillRect(x + R() * rw, y + R() * rh, 2, 2); }
        x += rw;
      }
      y += rh;
    }
  }, { repeat: true });
}

export function grass() {
  return canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#7ea458'; ctx.fillRect(0, 0, w, h);
    const R = rng(5);
    for (let i = 0; i < 5000; i++) {
      const l = 30 + R() * 25;
      ctx.strokeStyle = `hsla(${85 + R() * 20},${40 + R() * 20}%,${l}%,0.5)`;
      const x = R() * w, y = R() * h;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (R() - 0.5) * 3, y - 3 - R() * 4); ctx.stroke();
    }
  }, { repeat: true });
}

export function travertine() {
  return canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#e7d8c1'; ctx.fillRect(0, 0, w, h);
    const R = rng(31);
    for (let i = 0; i < 160; i++) {
      const y = R() * h, th = 1 + R() * 3;
      ctx.fillStyle = `rgba(${150 + R() * 40},${120 + R() * 30},${90 + R() * 20},${0.08 + R() * 0.12})`;
      ctx.fillRect(0, y, w, th);
    }
    ctx.strokeStyle = 'rgba(120,95,70,0.25)'; ctx.lineWidth = 2;
    for (let y = 0; y <= h; y += 128) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    for (let y = 0; y < h; y += 128) for (let x = (y / 128) % 2 ? 128 : 0; x <= w; x += 256) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 128); ctx.stroke(); }
    speckle(ctx, w, h, 3000, R, 0.08, false);
  }, { repeat: true });
}

export function woodSlats() {
  return canvasTex(64, 256, (ctx, w, h) => {
    const R = rng(8);
    for (let y = 0; y < h; y += 16) {
      const l = 42 + R() * 10;
      ctx.fillStyle = `hsl(${28 + R() * 6},48%,${l}%)`; ctx.fillRect(0, y, w, 12);
      ctx.fillStyle = 'rgba(255,220,170,0.18)'; ctx.fillRect(0, y, w, 2);
      ctx.fillStyle = '#2b1a10'; ctx.fillRect(0, y + 12, w, 4);
    }
  }, { repeat: true });
}

export function floorTiles() {
  return canvasTex(512, 512, (ctx, w, h) => {
    const R = rng(4);
    for (let y = 0; y < h; y += 256) for (let x = 0; x < w; x += 256) {
      const l = 84 + R() * 4;
      ctx.fillStyle = `hsl(35,30%,${l}%)`; ctx.fillRect(x, y, 256, 256);
      for (let i = 0; i < 20; i++) { ctx.fillStyle = `rgba(170,140,100,${0.05 * R()})`; ctx.fillRect(x, y + R() * 256, 256, 1 + R() * 3); }
    }
    ctx.strokeStyle = 'rgba(120,95,70,0.3)'; ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 256) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
  }, { repeat: true });
}

export function dapple() {
  return canvasTex(512, 512, (ctx, w, h) => {
    const R = rng(19);
    for (let i = 0; i < 90; i++) {
      const x = R() * w, y = R() * h, r = 8 + R() * 28;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,225,170,0.55)'); g.addColorStop(1, 'rgba(255,225,170,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r, R() * 3, 0, TAU); ctx.fill();
    }
    const fade = ctx.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w / 2);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = fade; ctx.fillRect(0, 0, w, h);
  });
}

export function glowTexture(color = '255,255,255') {
  return canvasTex(128, 128, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.2, `rgba(${color},0.55)`); g.addColorStop(0.55, `rgba(${color},0.12)`); g.addColorStop(1, `rgba(${color},0)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, w);
  });
}

export function cloudTexture(seed) {
  return canvasTex(256, 192, (ctx, w, h) => {
    const R = rng(seed);
    for (let i = 0; i < 26; i++) {
      const x = w * (0.18 + R() * 0.64), y = h * (0.42 + R() * 0.3), r = w * (0.09 + R() * 0.17);
      const g = ctx.createRadialGradient(x, y - r * 0.35, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.75)'); g.addColorStop(0.6, 'rgba(236,240,250,0.45)'); g.addColorStop(1, 'rgba(210,220,240,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  });
}

// ------------------------------------------------------------ foliage cards
function leaves(ctx, R, cx, cy, rx, ry, n, hue = 100, light = 32) {
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = Math.sqrt(R());
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    const l = light + R() * 14 + (cy - y) / ry * 8;
    ctx.fillStyle = `hsl(${hue + R() * 20},${38 + R() * 15}%,${l}%)`;
    ctx.beginPath(); ctx.ellipse(x, y, 5 + R() * 6, 3 + R() * 3, R() * 3, 0, TAU); ctx.fill();
  }
}

export function flowerCards() {
  const S = 256;
  const make = (seed, draw) => canvasTex(S, S, (ctx) => draw(ctx, rng(seed)), { aniso: 4 });
  return {
    lavender: make(1, (ctx, R) => {
      for (let i = 0; i < 26; i++) {
        const bx = S / 2 + (R() - 0.5) * 120, tx = bx + (R() - 0.5) * 70, ty = 30 + R() * 70;
        ctx.strokeStyle = `hsl(${95 + R() * 20},30%,${35 + R() * 10}%)`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bx, S); ctx.quadraticCurveTo(bx, (S + ty) / 2, tx, ty); ctx.stroke();
        for (let k = 0; k < 11; k++) {
          const t = k / 11, x = tx + (bx - tx) * t * 0.35, y = ty + t * 60;
          ctx.fillStyle = `hsl(${262 + R() * 18},${45 + R() * 20}%,${48 + R() * 16 - t * 10}%)`;
          ctx.beginPath(); ctx.ellipse(x + (R() - 0.5) * 4, y, 3.4, 4.6, 0, 0, TAU); ctx.fill();
        }
      }
      leaves(ctx, R, S / 2, S - 20, 100, 22, 60, 95, 28);
    }),
    roses: make(2, (ctx, R) => {
      leaves(ctx, R, S / 2, S * 0.62, 110, 90, 500, 100, 22);
      const cols = [[340, 70, 72], [350, 65, 62], [8, 70, 66], [330, 60, 82]];
      for (let i = 0; i < 14; i++) {
        const [hh, ss, ll] = cols[Math.floor(R() * cols.length)];
        const x = S / 2 + (R() - 0.5) * 180, y = S * 0.32 + R() * S * 0.4, r = 9 + R() * 8;
        const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
        g.addColorStop(0, `hsl(${hh},${ss}%,${ll + 12}%)`); g.addColorStop(1, `hsl(${hh},${ss}%,${ll - 14}%)`);
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = `hsla(${hh},${ss}%,${ll - 25}%,0.6)`; ctx.lineWidth = 1.4;
        ctx.beginPath(); for (let a = 0; a < 10; a += 0.3) ctx.lineTo(x + Math.cos(a) * a * r / 11, y + Math.sin(a) * a * r / 11); ctx.stroke();
      }
    }),
    daisies: make(3, (ctx, R) => {
      leaves(ctx, R, S / 2, S * 0.75, 110, 60, 300, 95, 26);
      for (let i = 0; i < 22; i++) {
        const x = S / 2 + (R() - 0.5) * 200, y = S * 0.35 + R() * S * 0.45, r = 6 + R() * 5;
        ctx.fillStyle = '#fbfaf5';
        for (let p = 0; p < 10; p++) { const a = p / 10 * TAU; ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8, r * 0.75, r * 0.3, a, 0, TAU); ctx.fill(); }
        ctx.fillStyle = '#f0b93a'; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill();
      }
    }),
    hydrangea: make(4, (ctx, R) => {
      leaves(ctx, R, S / 2, S * 0.62, 110, 85, 380, 105, 24);
      for (let i = 0; i < 7; i++) {
        const x = S / 2 + (R() - 0.5) * 160, y = S * 0.35 + R() * S * 0.3, r = 18 + R() * 12;
        const hue = R() < 0.5 ? 220 + R() * 30 : 300 + R() * 30;
        for (let k = 0; k < 70; k++) {
          const a = R() * TAU, d = Math.sqrt(R()) * r;
          ctx.fillStyle = `hsl(${hue + R() * 15},${50 + R() * 20}%,${62 + R() * 18}%)`;
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 3, 0, TAU); ctx.fill();
        }
      }
    }),
    boxwood: make(5, (ctx, R) => { leaves(ctx, R, S / 2, S * 0.6, 115, 95, 900, 100, 24); }),
    wisteria: make(6, (ctx, R) => {
      leaves(ctx, R, S / 2, 26, 120, 22, 160, 95, 30);
      for (let i = 0; i < 16; i++) {
        const x = 16 + R() * (S - 32), len = 90 + R() * 130;
        for (let k = 0; k < 26; k++) {
          const t = k / 26, y = 24 + t * len, wv = (1 - t) * 13 + 3;
          ctx.fillStyle = `hsl(${268 + R() * 18},${42 + R() * 18}%,${56 + R() * 18 + t * 8}%)`;
          ctx.beginPath(); ctx.ellipse(x + (R() - 0.5) * wv * 2, y, 4, 5, 0, 0, TAU); ctx.fill();
        }
      }
    }),
    blossom: make(7, (ctx, R) => {
      for (let i = 0; i < 900; i++) {
        const a = R() * TAU, d = Math.sqrt(R());
        const x = S / 2 + Math.cos(a) * 118 * d, y = S / 2 + Math.sin(a) * 110 * d;
        ctx.fillStyle = `hsl(${330 + R() * 20},${55 + R() * 25}%,${72 + R() * 16 - (y / S) * 12}%)`;
        ctx.beginPath(); ctx.arc(x, y, 3 + R() * 3, 0, TAU); ctx.fill();
      }
    }),
  };
}

export function textTexture(lines, { w = 1024, h = 256, font = '600 120px "Playfair Display", Georgia, serif', color = '#2b1f2e', bg = null, align = 'center', shadow = null, lineH = 1.05, letter = 0 } = {}) {
  return canvasTex(w, h, (ctx) => {
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle';
    if (letter) ctx.letterSpacing = `${letter}px`;
    if (shadow) { ctx.shadowColor = shadow; ctx.shadowBlur = 24; }
    const size = parseFloat(font.match(/(\d+)px/)[1]);
    const total = lines.length * size * lineH;
    lines.forEach((l, i) => ctx.fillText(l, align === 'center' ? w / 2 : 30, h / 2 - total / 2 + size * lineH * (i + 0.5), w - 40));
  });
}

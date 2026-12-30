// Procedural, original artwork for each project. Used for the HTML cards,
// the project dialog and the screens inside the 3D museum.

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (hex, a) => { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawProjectArt(ctx, w, h, project, { withTitle = false } = {}) {
  const a = project.accent;
  const R = rng(project.id.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7));
  // Background: deep warm gradient tinted with the accent
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#1b1a2b');
  g.addColorStop(0.55, rgba(a, 0.55));
  g.addColorStop(1, '#f3d9b8');
  ctx.fillStyle = '#16151f';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // soft light bloom
  const rg = ctx.createRadialGradient(w * 0.72, h * 0.3, 0, w * 0.72, h * 0.3, w * 0.6);
  rg.addColorStop(0, 'rgba(255,240,220,0.45)');
  rg.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, w, h);
  // fine grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  const step = Math.max(16, w / 32);
  for (let x = 0; x < w; x += step) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 0; y < h; y += step) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

  const u = Math.min(w, h) / 100;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const cx = w * 0.5, cy = h * (withTitle ? 0.42 : 0.5);
  const white = 'rgba(255,250,244,0.92)';
  const soft = 'rgba(255,250,244,0.35)';

  switch (project.motif) {
    case 'cloud': {
      // cloud outline over 4 containers with pipeline arrows
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.strokeStyle = white; ctx.lineWidth = 2.2 * u;
      ctx.beginPath();
      ctx.arc(cx - 16 * u, cy - 10 * u, 12 * u, Math.PI * 0.9, Math.PI * 1.9);
      ctx.arc(cx + 2 * u, cy - 18 * u, 16 * u, Math.PI * 1.1, Math.PI * 1.95);
      ctx.arc(cx + 20 * u, cy - 6 * u, 11 * u, Math.PI * 1.4, Math.PI * 0.4);
      ctx.lineTo(cx - 22 * u, cy + 5 * u);
      ctx.arc(cx - 22 * u, cy - 3 * u, 8 * u, Math.PI * 0.5, Math.PI * 1.3);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      const cols = ['#2f6fb5', '#5aa1e8', '#e98a4f', '#f2c14e'];
      for (let i = 0; i < 4; i++) {
        const x = cx - 30 * u + i * 16 * u, y = cy + 14 * u;
        ctx.fillStyle = cols[i];
        roundRect(ctx, x, y, 12 * u, 10 * u, 1.6 * u); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.8 * u;
        for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(x + 2 * u, y + k * 3.3 * u); ctx.lineTo(x + 10 * u, y + k * 3.3 * u); ctx.stroke(); }
        ctx.strokeStyle = soft; ctx.lineWidth = 1 * u;
        ctx.beginPath(); ctx.moveTo(x + 6 * u, y); ctx.lineTo(x + 6 * u, cy + 2 * u); ctx.stroke();
      }
      // metric sparkline
      ctx.strokeStyle = '#ffd59a'; ctx.lineWidth = 1.3 * u; ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const x = cx - 40 * u + i * 2 * u;
        const y = cy + 34 * u - Math.sin(i * 0.5) * 2.5 * u - (i === 28 ? 7 * u : 0);
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      ctx.fillStyle = '#ff6b5a'; ctx.beginPath(); ctx.arc(cx + 16 * u, cy + 27 * u, 1.6 * u, 0, 7); ctx.fill();
      break;
    }
    case 'restaurant': {
      // floor plan with tables, occupancy dots and a rush-hour curve
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
        const x = cx - 33 * u + c * 22 * u, y = cy - 26 * u + r * 17 * u;
        const occ = R() > 0.45;
        ctx.strokeStyle = occ ? '#ffb48a' : soft; ctx.lineWidth = 1.4 * u;
        ctx.fillStyle = occ ? 'rgba(255,140,100,0.3)' : 'rgba(255,255,255,0.08)';
        ctx.beginPath(); ctx.arc(x, y, 5 * u, 0, 7); ctx.fill(); ctx.stroke();
        for (let k = 0; k < 4; k++) {
          const an = k * Math.PI / 2 + Math.PI / 4;
          ctx.fillStyle = occ ? '#ffe2cc' : 'rgba(255,255,255,0.25)';
          ctx.beginPath(); ctx.arc(x + Math.cos(an) * 8 * u, y + Math.sin(an) * 8 * u, 1.6 * u, 0, 7); ctx.fill();
        }
        if (occ) { ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 0.7 * u; ctx.strokeRect(x - 9 * u, y - 9 * u, 18 * u, 18 * u); }
      }
      ctx.strokeStyle = '#ffd59a'; ctx.lineWidth = 1.6 * u; ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const x = cx - 40 * u + i * (80 / 60) * u;
        const t = i / 60;
        const y = cy + 36 * u - (Math.exp(-((t - 0.3) ** 2) / 0.006) * 9 + Math.exp(-((t - 0.75) ** 2) / 0.008) * 12) * u;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.stroke();
      break;
    }
    case 'chat': {
      const bubble = (x, y, bw, bh, left, fill) => {
        ctx.fillStyle = fill; roundRect(ctx, x, y, bw, bh, 4 * u); ctx.fill();
        ctx.beginPath();
        if (left) { ctx.moveTo(x + 5 * u, y + bh); ctx.lineTo(x + 2 * u, y + bh + 5 * u); ctx.lineTo(x + 11 * u, y + bh); }
        else { ctx.moveTo(x + bw - 5 * u, y + bh); ctx.lineTo(x + bw - 2 * u, y + bh + 5 * u); ctx.lineTo(x + bw - 11 * u, y + bh); }
        ctx.fill();
      };
      bubble(cx - 38 * u, cy - 30 * u, 46 * u, 15 * u, true, 'rgba(255,255,255,0.88)');
      bubble(cx - 6 * u, cy - 8 * u, 44 * u, 20 * u, false, rgba('#b9a2ff', 0.9));
      bubble(cx - 38 * u, cy + 20 * u, 34 * u, 12 * u, true, 'rgba(255,255,255,0.88)');
      ctx.fillStyle = 'rgba(40,30,70,0.6)';
      for (let i = 0; i < 3; i++) ctx.fillRect(cx - 33 * u, cy - 26 * u + i * 3.5 * u, (34 - i * 8) * u, 1.6 * u);
      ctx.font = `${7 * u}px ui-monospace, Consolas, monospace`;
      ctx.fillStyle = '#2a1f4a';
      ctx.fillText('{ }  =>', cx, cy + 4 * u);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(40,30,70,0.6)'; ctx.beginPath(); ctx.arc(cx - 29 * u + i * 6 * u, cy + 26 * u, 1.6 * u, 0, 7); ctx.fill(); }
      break;
    }
    case 'face': {
      // abstract face landmarks mesh inside a scan frame
      const pts = [];
      for (let i = 0; i < 26; i++) {
        const an = (i / 26) * Math.PI * 2;
        pts.push([cx + Math.cos(an) * 20 * u, cy + Math.sin(an) * 26 * u]);
      }
      const inner = [[-8, -6], [8, -6], [0, 4], [-6, 13], [6, 13], [0, 15], [-12, -10], [12, -10], [-4, -6], [4, -6]].map(([x, y]) => [cx + x * u, cy + y * u]);
      ctx.strokeStyle = 'rgba(160,255,235,0.45)'; ctx.lineWidth = 0.6 * u;
      const all = pts.concat(inner);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i][0] - all[j][0], all[i][1] - all[j][1]);
        if (d < 15 * u) { ctx.beginPath(); ctx.moveTo(...all[i]); ctx.lineTo(...all[j]); ctx.stroke(); }
      }
      ctx.fillStyle = '#c8fff2';
      all.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 1.1 * u, 0, 7); ctx.fill(); });
      ctx.strokeStyle = white; ctx.lineWidth = 1.8 * u;
      const s = 34 * u, l = 8 * u;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
        const x = cx + dx * s, y = cy + dy * s;
        ctx.beginPath(); ctx.moveTo(x - dx * l, y); ctx.lineTo(x, y); ctx.lineTo(x, y - dy * l); ctx.stroke();
      });
      ctx.fillStyle = '#7dffb0'; roundRect(ctx, cx + 18 * u, cy + 26 * u, 18 * u, 7 * u, 3 * u); ctx.fill();
      ctx.fillStyle = '#0d3b2b'; ctx.font = `bold ${4.5 * u}px Inter, sans-serif`; ctx.fillText('✓ 08:30', cx + 19.5 * u, cy + 31 * u);
      break;
    }
    case 'water': {
      // tank gauge with wave and alert threshold
      ctx.strokeStyle = white; ctx.lineWidth = 2 * u;
      roundRect(ctx, cx - 20 * u, cy - 32 * u, 40 * u, 62 * u, 6 * u); ctx.stroke();
      ctx.save(); roundRect(ctx, cx - 20 * u, cy - 32 * u, 40 * u, 62 * u, 6 * u); ctx.clip();
      const lvl = cy - 2 * u;
      const wg = ctx.createLinearGradient(0, lvl, 0, cy + 30 * u);
      wg.addColorStop(0, '#7fd3ff'); wg.addColorStop(1, '#1d6fa8');
      ctx.fillStyle = wg; ctx.beginPath(); ctx.moveTo(cx - 22 * u, cy + 32 * u);
      for (let i = 0; i <= 44; i++) ctx.lineTo(cx - 22 * u + i * u, lvl + Math.sin(i * 0.35) * 1.8 * u);
      ctx.lineTo(cx + 22 * u, cy + 32 * u); ctx.fill(); ctx.restore();
      ctx.setLineDash([2 * u, 2 * u]); ctx.strokeStyle = '#ff8a7a'; ctx.lineWidth = 1 * u;
      ctx.beginPath(); ctx.moveTo(cx - 30 * u, cy - 18 * u); ctx.lineTo(cx + 30 * u, cy - 18 * u); ctx.stroke(); ctx.setLineDash([]);
      for (let i = 0; i < 6; i++) { ctx.strokeStyle = soft; ctx.beginPath(); ctx.moveTo(cx + 20 * u, cy - 26 * u + i * 10 * u); ctx.lineTo(cx + 25 * u, cy - 26 * u + i * 10 * u); ctx.stroke(); }
      // signal arcs
      ctx.strokeStyle = white; ctx.lineWidth = 1.4 * u;
      for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx + 34 * u, cy - 30 * u, i * 4 * u, Math.PI * 0.9, Math.PI * 1.6); ctx.stroke(); }
      break;
    }
    case 'jobs': {
      // skill graph + bars
      const nodes = [];
      for (let i = 0; i < 11; i++) nodes.push([cx - 38 * u + R() * 50 * u, cy - 30 * u + R() * 40 * u, 1.5 + R() * 2.5]);
      ctx.strokeStyle = 'rgba(255,230,190,0.45)'; ctx.lineWidth = 0.7 * u;
      nodes.forEach((n, i) => nodes.forEach((m, j) => { if (j > i && Math.hypot(n[0] - m[0], n[1] - m[1]) < 24 * u) { ctx.beginPath(); ctx.moveTo(n[0], n[1]); ctx.lineTo(m[0], m[1]); ctx.stroke(); } }));
      nodes.forEach(([x, y, r], i) => { ctx.fillStyle = i % 3 ? '#ffe3b5' : '#ffb347'; ctx.beginPath(); ctx.arc(x, y, r * u, 0, 7); ctx.fill(); });
      const bars = [0.9, 0.7, 0.55, 0.4, 0.3];
      bars.forEach((b, i) => {
        ctx.fillStyle = i ? 'rgba(255,255,255,0.75)' : '#ffd166';
        roundRect(ctx, cx + 18 * u, cy - 26 * u + i * 9 * u, 24 * b * u, 5 * u, 2 * u); ctx.fill();
      });
      ctx.fillStyle = 'rgba(255,255,255,0.2)'; roundRect(ctx, cx - 40 * u, cy + 18 * u, 82 * u, 14 * u, 3 * u); ctx.fill();
      for (let i = 0; i < 12; i++) { ctx.fillStyle = '#ffd59a'; const bh = (3 + R() * 9) * u; ctx.fillRect(cx - 36 * u + i * 6.5 * u, cy + 30 * u - bh, 3.5 * u, bh); }
      break;
    }
    case 'calendar': {
      // schedule grid with allocated slots and PDF/XLS chips
      const gx = cx - 36 * u, gy = cy - 28 * u, cw = 14 * u, ch = 9 * u;
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; roundRect(ctx, gx - 2 * u, gy - 8 * u, 5 * cw + 4 * u, 6 * ch + 10 * u, 3 * u); ctx.fill();
      ctx.fillStyle = '#8c2f45'; ctx.fillRect(gx - 2 * u, gy - 8 * u, 5 * cw + 4 * u, 6 * u);
      ctx.strokeStyle = 'rgba(60,30,40,0.18)'; ctx.lineWidth = 0.5 * u;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 5; c++) {
        ctx.strokeRect(gx + c * cw, gy + r * ch, cw, ch);
        if (R() > 0.55) { ctx.fillStyle = ['#e9a0a8', '#f3c27a', '#9cc9e6', '#b5d9a8'][(r + c) % 4]; roundRect(ctx, gx + c * cw + 1 * u, gy + r * ch + 1 * u, cw - 2 * u, ch - 2 * u, 1.5 * u); ctx.fill(); }
      }
      const chip = (x, y, t, col) => { ctx.fillStyle = col; roundRect(ctx, x, y, 16 * u, 9 * u, 2 * u); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = `bold ${4.6 * u}px Inter, sans-serif`; ctx.fillText(t, x + 3 * u, y + 6.3 * u); };
      chip(cx + 30 * u, cy - 6 * u, 'XLS', '#1f7a4a');
      chip(cx + 30 * u, cy + 6 * u, 'PDF', '#c0392b');
      break;
    }
  }
  ctx.restore();

  if (withTitle) {
    ctx.fillStyle = 'rgba(20,16,26,0.55)';
    ctx.fillRect(0, h * 0.8, w, h * 0.2);
    ctx.fillStyle = '#fff8ef';
    ctx.font = `600 ${h * 0.065}px "Playfair Display", Georgia, serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(project.title, w * 0.05, h * 0.87, w * 0.9);
    ctx.font = `500 ${h * 0.035}px Inter, sans-serif`;
    ctx.fillStyle = 'rgba(255,240,225,0.8)';
    ctx.fillText(project.category.toUpperCase(), w * 0.05, h * 0.94, w * 0.9);
  }
}

export function projectArtURL(project, w = 640, h = 400) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  drawProjectArt(c.getContext('2d'), w, h, project);
  return c.toDataURL('image/webp', 0.85);
}

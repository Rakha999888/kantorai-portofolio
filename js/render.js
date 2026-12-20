// Menggambar kantor (lapisan statis) dan karakter (lapisan dinamis).
import { W, H, PAL, walls, furn, lightStrips } from './world.js';
import { ROOMS } from './data.js';

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function shadow(ctx, fn, dx = 3, dy = 4, a = 0.22) {
  ctx.save();
  ctx.translate(dx, dy);
  ctx.fillStyle = `rgba(20,22,26,${a})`;
  fn();
  ctx.fill();
  ctx.restore();
}

// ---------- Lantai ----------
function floorRoom(ctx, id, r) {
  const { x, y, w, h } = r;
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (id === 'ketua') {
    ctx.fillStyle = '#c8b497'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(120,90,60,0.18)'; ctx.lineWidth = 1;
    for (let yy = y; yy < y + h; yy += 12) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
    for (let yy = y, k = 0; yy < y + h; yy += 12, k++) for (let xx = x + (k % 3) * 30; xx < x + w; xx += 90) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + 12); ctx.stroke(); }
  } else if (id === 'server') {
    ctx.fillStyle = '#5b616a'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    for (let xx = x; xx < x + w; xx += 24) { ctx.beginPath(); ctx.moveTo(xx, y); ctx.lineTo(xx, y + h); ctx.stroke(); }
    for (let yy = y; yy < y + h; yy += 24) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke(); }
  } else if (id === 'pantry') {
    for (let yy = y; yy < y + h; yy += 20) for (let xx = x; xx < x + w; xx += 20) {
      ctx.fillStyle = ((xx - x) / 20 + (yy - y) / 20) % 2 ? '#e9e6e0' : '#d9d5cd';
      ctx.fillRect(xx, yy, 20, 20);
    }
  } else if (id === 'lounge') {
    ctx.fillStyle = '#9b958e'; ctx.fillRect(x, y, w, h);
  } else if (id === 'lobby') {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#e9e8e5'); g.addColorStop(1, '#d6d4d0');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(0,0,0,0.05)';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(x + i * 60, y); ctx.bezierCurveTo(x + i * 60 + 40, y + 100, x + i * 60 - 30, y + 200, x + i * 60 + 20, y + h); ctx.stroke(); }
  } else if (id === 'training') {
    ctx.fillStyle = '#8f8a83'; ctx.fillRect(x, y, w, h);
  } else if (id === 'rapat' || id === 'fokus') {
    ctx.fillStyle = '#9097a0'; ctx.fillRect(x, y, w, h);
  } else {
    // Lantai epoxy abu gelap yang mengkilap
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#8b9199'); g.addColorStop(0.5, PAL.floor); g.addColorStop(1, '#6f757d');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

function drawLightPools(ctx) {
  for (const s of lightStrips) {
    ctx.save();
    const g = ctx.createLinearGradient(0, s.y - 50, 0, s.y + 50);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.13)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s.x1, s.y - 50, s.x2 - s.x1, 100);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, s.x1 + 10, s.y - 1.5, s.x2 - s.x1 - 20, 3, 1.5); ctx.fill();
    ctx.restore();
  }
}

function drawWindowLight(ctx) {
  ctx.save();
  for (let i = 0; i < 9; i++) {
    const y0 = 20 + i * 100;
    const g = ctx.createLinearGradient(16, 0, 460, 0);
    g.addColorStop(0, 'rgba(255,246,220,0.30)');
    g.addColorStop(1, 'rgba(255,246,220,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(16, y0); ctx.lineTo(16, y0 + 62); ctx.lineTo(460, y0 + 190); ctx.lineTo(460, y0 + 110);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- Furnitur ----------
function monitor(ctx, x, y, dir) {
  // dir = arah layar menghadap (posisi pengguna)
  const up = dir === 'n';
  ctx.fillStyle = '#1b1d21';
  rr(ctx, x - 14, y - 3, 28, 6, 1.5); ctx.fill();
  ctx.fillStyle = 'rgba(120,180,255,0.55)';
  ctx.fillRect(x - 12, up ? y - 3 : y + 2, 24, 1.2);
  ctx.fillStyle = '#c9cbce';
  rr(ctx, x - 10, up ? y - 16 : y + 9, 20, 6, 1.5); ctx.fill(); // keyboard
  ctx.fillStyle = '#9fa3a8';
  ctx.beginPath(); ctx.ellipse(x + 16, up ? y - 13 : y + 12, 2.2, 3, 0, 0, Math.PI * 2); ctx.fill(); // mouse
}

function plant(ctx, x, y, r) {
  shadow(ctx, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }, 3, 4, 0.25);
  ctx.fillStyle = '#e9e9e6'; ctx.beginPath(); ctx.arc(x, y, r * 0.6, 0, Math.PI * 2); ctx.fill();
  const greens = ['#2f7a3c', '#3f8f4a', '#56a85c', '#6dbb6c'];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39, d = r * (0.35 + (i % 3) * 0.2);
    ctx.fillStyle = greens[i % 4];
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.42, r * 0.25, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#7cc979'; ctx.beginPath(); ctx.arc(x, y, r * 0.18, 0, Math.PI * 2); ctx.fill();
}

function drawFurn(ctx, f) {
  switch (f.kind) {
    case 'desk': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 3));
      ctx.fillStyle = f.exec ? '#3b3a38' : PAL.desk;
      rr(ctx, f.x, f.y, f.w, f.h, 3); ctx.fill();
      ctx.strokeStyle = f.exec ? '#222' : PAL.deskEdge; ctx.lineWidth = 1; ctx.stroke();
      if (f.exec) { ctx.fillStyle = PAL.orange; ctx.fillRect(f.x, f.y + f.h - 4, f.w, 4); }
      for (const [mx, my, d] of f.monitors || []) monitor(ctx, mx, my, d);
      break;
    }
    case 'partition': {
      ctx.fillStyle = '#eef0f2'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      ctx.fillStyle = PAL.orange; ctx.fillRect(f.x + f.w / 2 - 30, f.y + 1, 60, f.h - 2);
      ctx.strokeStyle = '#b8bcc2'; ctx.lineWidth = 0.8; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.stroke();
      break;
    }
    case 'pot': plant(ctx, f.x, f.y, 6); break;
    case 'chair': {
      const { x, y, back } = f, r = f.exec ? 11 : 9;
      shadow(ctx, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }, 2, 3, 0.25);
      ctx.fillStyle = '#4a4d52';
      for (let i = 0; i < 5; i++) { const a = i * 1.2566 + 0.3; ctx.fillRect(x + Math.cos(a) * r - 1, y + Math.sin(a) * r - 1, 2, 2); }
      ctx.fillStyle = f.exec ? '#1f2024' : PAL.orange;
      ctx.beginPath(); ctx.arc(x, y, r - 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.charcoal;
      const bw = r * 2, bh = 4;
      if (back === 'n') rr(ctx, x - r, y - r - 1, bw, bh, 2);
      else if (back === 's') rr(ctx, x - r, y + r - 3, bw, bh, 2);
      else if (back === 'w') rr(ctx, x - r - 1, y - r, bh, bw, 2);
      else rr(ctx, x + r - 3, y - r, bh, bw, 2);
      ctx.fill();
      break;
    }
    case 'shelf': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      ctx.fillStyle = '#6b4b32'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      const cols = ['#e8832a', '#f4f4f2', '#2f3b52', '#c0392b', '#3f8f4a', '#d6b370', '#7f8c8d'];
      if (f.vertical) for (let yy = f.y + 3, i = 0; yy < f.y + f.h - 4; yy += 5, i++) { ctx.fillStyle = cols[i % 7]; ctx.fillRect(f.x + 3, yy, f.w - 6 - (i % 3) * 3, 4); }
      else for (let xx = f.x + 3, i = 0; xx < f.x + f.w - 4; xx += 5, i++) { ctx.fillStyle = cols[i % 7]; ctx.fillRect(xx, f.y + 3, 4, f.h - 6 - (i % 3) * 2); }
      break;
    }
    case 'award': {
      ctx.fillStyle = '#efefec'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      for (let i = 0; i < 5; i++) { ctx.fillStyle = i % 2 ? '#f2c14e' : '#c9ccd1'; ctx.beginPath(); ctx.arc(f.x + 12 + i * 19, f.y + 8, 4.5, 0, Math.PI * 2); ctx.fill(); }
      break;
    }
    case 'sofa': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 6));
      ctx.fillStyle = PAL.orangeDark; rr(ctx, f.x, f.y, f.w, f.h, 6); ctx.fill();
      ctx.fillStyle = PAL.orange;
      const inset = 7;
      if (f.dir === 'e') rr(ctx, f.x + inset, f.y + 3, f.w - inset - 3, f.h - 6, 4);
      else if (f.dir === 'w') rr(ctx, f.x + 3, f.y + 3, f.w - inset - 3, f.h - 6, 4);
      else rr(ctx, f.x + 3, f.y + inset, f.w - 6, f.h - inset - 3, 4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.15)';
      const n = Math.max(f.w, f.h) > 90 ? 3 : 2;
      for (let i = 1; i < n; i++) {
        ctx.beginPath();
        if (f.w > f.h) { ctx.moveTo(f.x + f.w * i / n, f.y + 4); ctx.lineTo(f.x + f.w * i / n, f.y + f.h - 4); }
        else { ctx.moveTo(f.x + 4, f.y + f.h * i / n); ctx.lineTo(f.x + f.w - 4, f.y + f.h * i / n); }
        ctx.stroke();
      }
      break;
    }
    case 'rtable': case 'table': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, f.h > 30 ? 14 : 3));
      ctx.fillStyle = f.kind === 'rtable' ? '#f1efe9' : '#f7f7f4';
      rr(ctx, f.x, f.y, f.w, f.h, f.h > 30 ? 14 : 3); ctx.fill();
      ctx.strokeStyle = '#cfcfca'; ctx.lineWidth = 1; ctx.stroke();
      if (f.h > 60) {
        ctx.fillStyle = '#2a2d33';
        for (let i = 0; i < 4; i++) { rr(ctx, f.x + 25 + i * 50, f.y + 10, 14, 10, 1.5); ctx.fill(); rr(ctx, f.x + 25 + i * 50, f.y + f.h - 20, 14, 10, 1.5); ctx.fill(); }
        ctx.fillStyle = '#3f8f4a'; ctx.beginPath(); ctx.arc(f.x + f.w / 2, f.y + f.h / 2, 7, 0, Math.PI * 2); ctx.fill();
      }
      break;
    }
    case 'roundtable': {
      shadow(ctx, () => { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); });
      ctx.fillStyle = '#f7f6f2'; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#cfcfca'; ctx.stroke();
      ctx.fillStyle = '#e8832a'; ctx.beginPath(); ctx.arc(f.x + 5, f.y - 3, 3.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'stool': {
      ctx.fillStyle = '#2a2d33'; ctx.beginPath(); ctx.arc(f.x, f.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PAL.orange; ctx.beginPath(); ctx.arc(f.x, f.y, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'plant': plant(ctx, f.x, f.y, f.r); break;
    case 'screen': {
      ctx.fillStyle = '#111317'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      break;
    }
    case 'rack': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      ctx.fillStyle = '#23262b'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      ctx.strokeStyle = '#3a3e45';
      for (let xx = f.x + 28; xx < f.x + f.w; xx += 28) { ctx.beginPath(); ctx.moveTo(xx, f.y); ctx.lineTo(xx, f.y + f.h); ctx.stroke(); }
      break;
    }
    case 'ac': {
      ctx.fillStyle = '#d7dadf'; rr(ctx, f.x, f.y, f.w, f.h, 3); ctx.fill();
      ctx.strokeStyle = '#a3a8af';
      for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(f.x + 5, f.y + i * f.h / 6); ctx.lineTo(f.x + f.w - 5, f.y + i * f.h / 6); ctx.stroke(); }
      break;
    }
    case 'counter': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      ctx.fillStyle = '#f4f3ef'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      ctx.fillStyle = PAL.orange; ctx.fillRect(f.x, f.y, 4, f.h);
      break;
    }
    case 'fridge': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 3));
      ctx.fillStyle = '#cfd3d8'; rr(ctx, f.x, f.y, f.w, f.h, 3); ctx.fill();
      ctx.fillStyle = '#8f949b'; ctx.fillRect(f.x + 4, f.y + f.h - 6, f.w - 8, 2);
      break;
    }
    case 'coffee': {
      ctx.fillStyle = '#1d1f23'; rr(ctx, f.x - 12, f.y - 14, 24, 28, 3); ctx.fill();
      ctx.fillStyle = '#c0c4c9'; ctx.fillRect(f.x - 8, f.y - 4, 16, 6);
      ctx.fillStyle = '#e8832a'; ctx.beginPath(); ctx.arc(f.x, f.y - 9, 2.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'sink': {
      ctx.fillStyle = '#b9bec5'; rr(ctx, f.x - 12, f.y - 16, 24, 32, 5); ctx.fill();
      ctx.fillStyle = '#e3e6ea'; rr(ctx, f.x - 9, f.y - 13, 18, 26, 4); ctx.fill();
      break;
    }
    case 'rug': {
      ctx.fillStyle = f.color; rr(ctx, f.x, f.y, f.w, f.h, 10); ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.setLineDash([4, 4]); rr(ctx, f.x + 6, f.y + 6, f.w - 12, f.h - 12, 8); ctx.stroke(); ctx.setLineDash([]);
      break;
    }
    case 'beanbag': {
      shadow(ctx, () => { ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); });
      ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(f.x - 4, f.y - 4, f.r * 0.5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'pingpong': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      ctx.fillStyle = '#1f6f8b'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; rr(ctx, f.x + 2, f.y + 2, f.w - 4, f.h - 4, 1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(f.x + 4, f.y + f.h / 2); ctx.lineTo(f.x + f.w - 4, f.y + f.h / 2); ctx.lineWidth = 0.8; ctx.stroke();
      ctx.fillStyle = '#e5e7eb'; ctx.fillRect(f.x + f.w / 2 - 1.5, f.y - 3, 3, f.h + 6);
      ctx.lineWidth = 1;
      break;
    }
    case 'reception': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 16));
      ctx.fillStyle = '#fbfbf9'; rr(ctx, f.x, f.y, f.w, f.h, 16); ctx.fill();
      ctx.fillStyle = PAL.orange; rr(ctx, f.x + 6, f.y + f.h - 8, f.w - 12, 6, 3); ctx.fill();
      monitor(ctx, f.x + f.w / 2, f.y + 10, 'n');
      ctx.fillStyle = '#3f8f4a'; ctx.beginPath(); ctx.arc(f.x + 20, f.y + 14, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'logo': {
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = PAL.orange; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(f.x, f.y, 38, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = PAL.orange;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(a);
        rr(ctx, -2, -28, 4, 16, 2); ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = '#3a3d43'; ctx.font = '700 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('KANTOR AI', f.x, f.y + 56);
      ctx.restore();
      break;
    }
    case 'kanban': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      ctx.fillStyle = '#fafafa'; rr(ctx, f.x, f.y, f.w, f.h, 2); ctx.fill();
      ctx.strokeStyle = '#9aa0a6'; ctx.stroke();
      const notes = ['#fde68a', '#fdba74', '#bbf7d0', '#bfdbfe', '#fbcfe8'];
      for (let i = 0; i < 14; i++) { ctx.fillStyle = notes[i % 5]; ctx.fillRect(f.x + 4 + (i % 2) * 14, f.y + 6 + Math.floor(i / 2) * 17, 11, 11); }
      break;
    }
    case 'printer': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 3));
      ctx.fillStyle = '#e2e4e7'; rr(ctx, f.x, f.y, f.w, f.h, 3); ctx.fill();
      ctx.fillStyle = '#2a2d33'; ctx.fillRect(f.x + 6, f.y + 6, f.w - 12, 6);
      ctx.fillStyle = '#fff'; ctx.fillRect(f.x + 10, f.y + f.h - 9, f.w - 20, 6);
      break;
    }
    case 'locker': {
      shadow(ctx, () => rr(ctx, f.x, f.y, f.w, f.h, 2));
      const n = 8, cw = f.w / n;
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i % 4 === 3 ? '#e9e9e6' : PAL.orange;
        ctx.fillRect(f.x + i * cw + 0.5, f.y, cw - 1, f.h);
        ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(f.x + i * cw + cw / 2 - 3, f.y + 4, 6, 2);
      }
      break;
    }
    case 'lamp': {
      ctx.fillStyle = 'rgba(255,230,170,0.25)'; ctx.beginPath(); ctx.arc(f.x, f.y, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2a2d33'; ctx.beginPath(); ctx.arc(f.x, f.y, 5, 0, Math.PI * 2); ctx.fill();
      break;
    }
  }
}

function drawWalls(ctx) {
  for (const w of walls) {
    if (w.type === 'glass') {
      ctx.fillStyle = PAL.glass; ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      if (w.w > w.h) { ctx.fillRect(w.x, w.y + w.h / 2 - 0.75, w.w, 1.5); }
      else { ctx.fillRect(w.x + w.w / 2 - 0.75, w.y, 1.5, w.h); }
      ctx.strokeStyle = '#c9ced4'; ctx.lineWidth = 1; ctx.strokeRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1);
    } else if (w.type === 'window') {
      ctx.fillStyle = '#bfe3f5'; ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = '#e9f6fd';
      for (let yy = w.y; yy < w.y + w.h; yy += 60) ctx.fillRect(w.x, yy, w.w, 3);
      ctx.fillStyle = '#9aa3ad'; ctx.fillRect(w.x + w.w - 2, w.y, 2, w.h);
    } else {
      ctx.fillStyle = PAL.wallEdge; ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = PAL.wall; ctx.fillRect(w.x + 1, w.y + 1, w.w - 2, w.h - 2);
      ctx.fillStyle = PAL.wallTop; ctx.fillRect(w.x + 1, w.y + 1, w.w - 2, Math.min(3, w.h - 2));
    }
  }
  // Pintu kaca utama
  ctx.fillStyle = 'rgba(190,225,240,0.6)'; ctx.fillRect(110, 886, 100, 6);
  ctx.fillStyle = '#fff'; ctx.fillRect(159, 885, 2, 8);
  // Lukisan di dinding atas area kerja tidak terlihat top-down, jadi tampilkan sebagai bingkai di dinding
  const art = [[350, 270, '#e8832a'], [380, 270, '#2f3b52'], [930, 270, '#f2c14e']];
  for (const [x, y, c] of art) { ctx.fillStyle = '#fff'; ctx.fillRect(x, y, 22, 4); ctx.fillStyle = c; ctx.fillRect(x + 3, y + 1, 16, 2); }
}

function drawLabels(ctx) {
  ctx.save();
  ctx.font = '600 10px Inter, system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (const r of ROOMS) {
    const label = r.name.toUpperCase();
    let lx = r.x + 10, ly = r.y + r.h - 12;
    if (r.id === 'kerja') { lx = r.x + 40; ly = r.y + 22; }
    if (r.id === 'lobby') { ly = r.y + r.h - 14; lx = r.x + 55; }
    if (r.id === 'training') { ly = r.y + 26; }
    if (r.id === 'lounge') { ly = r.y + r.h - 40; lx = r.x + 50; }
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(30,32,36,0.55)';
    rr(ctx, lx - 6, ly - 11, tw + 12, 16, 8); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(label, lx, ly + 1);
  }
  ctx.restore();
}

export function renderStatic(scale = 2) {
  const c = document.createElement('canvas');
  c.width = W * scale; c.height = H * scale;
  const ctx = c.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#5b6068'; ctx.fillRect(0, 0, W, H);
  for (const r of ROOMS) floorRoom(ctx, r.id, r);
  drawLightPools(ctx);
  drawWindowLight(ctx);
  // Furnitur: lantai dulu (rug, logo), lalu sisanya
  for (const f of furn) if (f.kind === 'rug' || f.kind === 'logo') drawFurn(ctx, f);
  for (const f of furn) if (f.kind !== 'rug' && f.kind !== 'logo') drawFurn(ctx, f);
  drawWalls(ctx);
  drawLabels(ctx);
  return c;
}

// ---------- Elemen hidup (LED, layar) ----------
export function drawLive(ctx, t, meeting) {
  // LED server berkedip
  for (const f of furn) {
    if (f.kind === 'rack') {
      for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) {
        const on = Math.sin(t * (2 + i * 0.7 + j) + i * 3 + j * 5 + f.y) > 0.2;
        ctx.fillStyle = on ? (j === 2 && i % 3 === 0 ? '#f59e0b' : '#34d399') : '#14532d';
        ctx.fillRect(f.x + 8 + i * 28, f.y + 5 + j * 7, 3, 3);
      }
    }
    if (f.kind === 'screen') {
      const active = f.id !== 'rapat' || meeting;
      ctx.fillStyle = active ? '#1e3a5f' : '#111317';
      ctx.fillRect(f.x + 2, f.y + 1.5, f.w - 4, f.h - 3);
      if (active) {
        ctx.fillStyle = '#e8832a';
        const n = 10;
        for (let i = 0; i < n; i++) {
          const hgt = 1 + ((Math.sin(t * 1.5 + i) + 1) / 2) * (f.h - 4);
          ctx.fillRect(f.x + 6 + i * ((f.w - 12) / n), f.y + f.h - 2 - hgt, 4, hgt);
        }
        // pancaran cahaya
        const g = ctx.createRadialGradient(f.x + f.w / 2, f.y + f.h, 2, f.x + f.w / 2, f.y + f.h, 60);
        g.addColorStop(0, 'rgba(120,170,255,0.20)'); g.addColorStop(1, 'rgba(120,170,255,0)');
        ctx.fillStyle = g; ctx.fillRect(f.x - 20, f.y, f.w + 40, 70);
      }
    }
    if (f.kind === 'coffee') {
      ctx.fillStyle = Math.sin(t * 3) > 0 ? '#22c55e' : '#166534';
      ctx.fillRect(f.x + 6, f.y + 7, 3, 3);
    }
  }
}

// ---------- Karakter ----------
function hair(ctx, L, hx, hy, face) {
  ctx.fillStyle = L.hair;
  const s = L.style;
  if (s === 'long' || s === 'pony') {
    if (s === 'long') { rr(ctx, hx - 8, hy - 2, 16, 13, 4); ctx.fill(); }
  }
  ctx.beginPath(); ctx.arc(hx, hy - 1, s === 'buzz' ? 7 : 7.8, 0, Math.PI * 2); ctx.fill();
  if (s === 'bun') { ctx.beginPath(); ctx.arc(hx, hy - 8.5, 3.6, 0, Math.PI * 2); ctx.fill(); }
  if (s === 'pony') { ctx.beginPath(); ctx.ellipse(hx + (face === 'up' ? 0 : 0), hy - 8, 2.6, 4.5, 0, 0, Math.PI * 2); ctx.fill(); }
  if (s === 'curly') for (let i = 0; i < 8; i++) { const a = i * 0.785; ctx.beginPath(); ctx.arc(hx + Math.cos(a) * 6.5, hy - 1 + Math.sin(a) * 6.5 - 1, 3, 0, Math.PI * 2); ctx.fill(); }
  if (s === 'bob') { rr(ctx, hx - 8.5, hy - 3, 17, 10, 4); ctx.fill(); }
  if (s === 'slick') { ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(hx, hy - 1, 5, Math.PI * 1.15, Math.PI * 1.7); ctx.stroke(); }
}

export const CHAR_SCALE = 1.3;

export function drawCharacter(ctx, a, t, selected, hovered) {
  const L = a.look;
  const x = a.x, y = a.y;
  const walking = a.moving;
  const seated = a.seated && !walking;
  const step = walking ? Math.sin(a.walkT * 12) : 0;
  const bob = walking ? Math.abs(step) * 1.2 : seated ? 0 : Math.sin(t * 2 + a.phase) * 0.4;
  const face = a.face;
  ctx.save();
  ctx.translate(x, y); ctx.scale(CHAR_SCALE, CHAR_SCALE); ctx.translate(-x, -y);
  if (selected || hovered) {
    ctx.strokeStyle = selected ? a.color : 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(x, y + 1, 14, 6, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // bayangan
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(x, y + 1, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
  const by = y - bob - (seated ? 3 : 0);
  // kaki
  if (!seated) {
    ctx.fillStyle = '#2b2f36';
    rr(ctx, x - 5, by - 9 + step * 2, 4, 9, 1.5); ctx.fill();
    rr(ctx, x + 1, by - 9 - step * 2, 4, 9, 1.5); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.fillRect(x - 5, by - 1 + step * 2, 4, 2); ctx.fillRect(x + 1, by - 1 - step * 2, 4, 2);
  }
  // rambut panjang di belakang badan (hadap atas)
  if (face === 'up' && (L.style === 'long' || L.style === 'pony')) {
    ctx.fillStyle = L.hair; rr(ctx, x - 6, by - 26, 12, L.style === 'long' ? 14 : 10, 4); ctx.fill();
  }
  // lengan
  const arm = walking ? step * 2 : 0;
  ctx.fillStyle = L.body;
  rr(ctx, x - 10, by - 20 - arm, 4, 11, 2); ctx.fill();
  rr(ctx, x + 6, by - 20 + arm, 4, 11, 2); ctx.fill();
  ctx.fillStyle = L.skin;
  ctx.beginPath(); ctx.arc(x - 8, by - 9 - arm, 1.8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 8, by - 9 + arm, 1.8, 0, Math.PI * 2); ctx.fill();
  // badan
  ctx.fillStyle = L.body;
  rr(ctx, x - 7, by - 21, 14, 14, 4); ctx.fill();
  if (face !== 'up') {
    ctx.fillStyle = L.shirt;
    ctx.beginPath(); ctx.moveTo(x - 3, by - 21); ctx.lineTo(x + 3, by - 21); ctx.lineTo(x, by - 13); ctx.closePath(); ctx.fill();
    if (L.acc.includes('lanyard')) {
      ctx.strokeStyle = '#e8832a'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 4, by - 21); ctx.lineTo(x, by - 13); ctx.lineTo(x + 4, by - 21); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.fillRect(x - 2, by - 13, 4, 4);
    }
  }
  if (L.acc.includes('scarf')) { ctx.fillStyle = '#e8832a'; rr(ctx, x - 6, by - 23, 12, 4, 2); ctx.fill(); if (face !== 'up') ctx.fillRect(x + 1, by - 21, 3, 7); }
  // kepala
  const hx = x, hy = by - 29;
  if (face === 'up') {
    ctx.fillStyle = L.skin; ctx.beginPath(); ctx.arc(hx, hy, 7, 0, Math.PI * 2); ctx.fill();
    hair(ctx, L, hx, hy + 1, face);
  } else {
    if (L.style === 'long') { ctx.fillStyle = L.hair; rr(ctx, hx - 8, hy - 2, 16, 13, 4); ctx.fill(); }
    hair(ctx, { ...L, style: L.style === 'long' ? 'plain' : L.style }, hx, hy, face);
    ctx.fillStyle = L.skin;
    const fx = face === 'left' ? -1.5 : face === 'right' ? 1.5 : 0;
    ctx.beginPath(); ctx.ellipse(hx + fx, hy + 2, 6, 5, 0, 0, Math.PI * 2); ctx.fill();
    // mata
    ctx.fillStyle = '#1b1b1b';
    const blink = Math.sin(t * 0.9 + a.phase * 7) > 0.97;
    if (face === 'down') {
      if (blink) { ctx.fillRect(hx - 3.2, hy + 1.5, 2, 0.8); ctx.fillRect(hx + 1.2, hy + 1.5, 2, 0.8); }
      else { ctx.fillRect(hx - 3, hy + 1, 1.6, 2); ctx.fillRect(hx + 1.4, hy + 1, 1.6, 2); }
      ctx.fillStyle = 'rgba(232,120,100,0.35)'; ctx.fillRect(hx - 5, hy + 3.5, 2, 1.2); ctx.fillRect(hx + 3, hy + 3.5, 2, 1.2);
    } else {
      ctx.fillRect(hx + fx * 2 - 0.8, hy + 1, 1.6, 2);
    }
    if (L.acc.includes('glasses')) {
      ctx.strokeStyle = '#111'; ctx.lineWidth = 0.8;
      if (face === 'down') { ctx.strokeRect(hx - 4, hy + 0.2, 3.4, 3); ctx.strokeRect(hx + 0.6, hy + 0.2, 3.4, 3); }
      else { ctx.strokeRect(hx + fx * 2 - 2, hy + 0.2, 3.4, 3); }
    }
  }
  if (L.style === 'cap') {
    ctx.fillStyle = '#e8832a'; ctx.beginPath(); ctx.arc(hx, hy - 2, 7.6, Math.PI, 0); ctx.fill();
    if (face !== 'up') { ctx.fillRect(hx - 6, hy - 3, 12, 2.5); }
  }
  if (L.acc.includes('beret')) { ctx.fillStyle = '#2a2d33'; ctx.beginPath(); ctx.ellipse(hx + 1, hy - 7, 7, 3.2, -0.2, 0, Math.PI * 2); ctx.fill(); }
  if (L.acc.includes('headset')) {
    ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(hx, hy, 8.2, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#1b1b1b'; ctx.fillRect(hx - 9, hy - 1, 2.5, 4); ctx.fillRect(hx + 6.5, hy - 1, 2.5, 4);
    if (face === 'down') { ctx.strokeStyle = '#555'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(hx - 7.5, hy + 3); ctx.quadraticCurveTo(hx - 6, hy + 7, hx - 2, hy + 6.5); ctx.stroke(); }
  }
  if (a.id === 'fable') {
    // mahkota kecil penanda ketua
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath(); ctx.moveTo(hx - 5, hy - 8); ctx.lineTo(hx - 5, hy - 12); ctx.lineTo(hx - 2.5, hy - 10); ctx.lineTo(hx, hy - 13.5); ctx.lineTo(hx + 2.5, hy - 10); ctx.lineTo(hx + 5, hy - 12); ctx.lineTo(hx + 5, hy - 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawOverhead(ctx, a, t, showName) {
  const x = a.x;
  let top = Math.max(26, a.y - 52 - (a.seated && !a.moving ? 3 : 0));
  ctx.save();
  ctx.font = '600 8.5px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (showName) {
    const tw = ctx.measureText(a.name).width + 10;
    ctx.fillStyle = 'rgba(25,27,31,0.82)'; rr(ctx, x - tw / 2, top, tw, 12, 6); ctx.fill();
    ctx.fillStyle = a.color; ctx.beginPath(); ctx.arc(x - tw / 2 + 5, top + 6, 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(a.name, x + 2, top + 9);
    top -= 4;
  }
  if (a.task && a.working) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)'; rr(ctx, x - 16, top - 5, 32, 4, 2); ctx.fill();
    ctx.fillStyle = a.color; rr(ctx, x - 16, top - 5, 32 * Math.min(1, a.task.progress), 4, 2); ctx.fill();
    top -= 8;
  }
  if (a.bubble) {
    ctx.font = '500 9px Inter, system-ui, sans-serif';
    const text = a.bubble.text;
    const tw = Math.min(170, ctx.measureText(text).width) + 14;
    const bx = x - tw / 2, bh = 17, byy = top - bh - 4;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; rr(ctx, bx + 1, byy + 2, tw, bh, 8); ctx.fill();
    ctx.fillStyle = '#ffffff'; rr(ctx, bx, byy, tw, bh, 8); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 4, byy + bh - 0.5); ctx.lineTo(x, byy + bh + 5); ctx.lineTo(x + 4, byy + bh - 0.5); ctx.fill();
    ctx.fillStyle = '#1f2328';
    ctx.save(); ctx.beginPath(); ctx.rect(bx + 4, byy, tw - 8, bh); ctx.clip();
    ctx.fillText(text, x, byy + 12); ctx.restore();
  } else if (a.working && !a.moving) {
    // titik-titik mengetik
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * ((Math.sin(t * 6 - i) + 1) / 2)})`;
      ctx.beginPath(); ctx.arc(x - 5 + i * 5, top - 4, 1.6, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

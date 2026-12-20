// Gedung Kantor AI: ilustrasi vektor potongan melintang (Canvas 2D murni).
// Semua koordinat mengikuti layout.js (dunia 1600x1060, y ke bawah).
import { W, H, BUILDING, SLAB, INTERIOR_H, FLOORS, ceilingY, CORE, ROOMS, DESKS, SPOTS } from './layout.js';

const FONT = 'Inter, system-ui, sans-serif';
const ORANGE = '#e8832a', ORANGE_D = '#c96a16', ORANGE_L = '#f5a257';
const CHAR = '#2f343c', CHAR_L = '#4a515b';
const BX1 = BUILDING.x1, BX2 = BUILDING.x2, WALL_T = 8;
const GROUND_Y = FLOORS[0].floorY + SLAB; // 1012
const fy = (l) => FLOORS[l].floorY;
const cy = (l) => ceilingY(l);

// ---------------------------------------------------------------- helpers
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function hex(c) {
  if (c[0] === '#') {
    const h = c.length === 4 ? c.slice(1).split('').map((x) => x + x).join('') : c.slice(1);
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  return [0, 0, 0];
}
function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return `rgb(${Math.round(lerp(A[0], B[0], t))},${Math.round(lerp(A[1], B[1], t))},${Math.round(lerp(A[2], B[2], t))})`;
}
function mixRGB(a, b, t) { // a,b : [r,g,b]
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
const rgb = (c) => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;

function rrPath(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.lineTo(x + w, y + h - r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
function rr(ctx, x, y, w, h, r, fill, stroke, lw) {
  rrPath(ctx, x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function rect(ctx, x, y, w, h, fill) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
function line(ctx, x1, y1, x2, y2, col, lw) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
  ctx.strokeStyle = col; ctx.lineWidth = lw || 1; ctx.stroke();
}
function circle(ctx, x, y, r, fill, stroke, lw) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 1; ctx.stroke(); }
}
function ellipse(ctx, x, y, rx, ry, fill, rot) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
  ctx.fillStyle = fill; ctx.fill();
}
function vgrad(ctx, y0, y1, stops) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function hgrad(ctx, x0, x1, stops) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
}
function txt(ctx, s, x, y, size, col, weight, align, base) {
  ctx.font = `${weight || 600} ${size}px ${FONT}`;
  ctx.fillStyle = col;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = base || 'alphabetic';
  ctx.fillText(s, x, y);
}
function softShadow(ctx, blur, col, oy) {
  ctx.shadowColor = col || 'rgba(20,30,50,0.25)';
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = oy || 0;
  ctx.shadowOffsetX = 0;
}
function noShadow(ctx) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0; }
function contactShadow(ctx, x, y, w, a) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, w);
  g.addColorStop(0, `rgba(30,35,50,${a || 0.28})`);
  g.addColorStop(1, 'rgba(30,35,50,0)');
  ctx.save(); ctx.translate(0, y); ctx.scale(1, 0.14); ctx.translate(0, -y);
  ctx.fillStyle = g; ctx.fillRect(x - w, y - w, w * 2, w * 2); ctx.restore();
}
const roomById = (id) => ROOMS.find((r) => r.id === id);
const deskById = (id) => DESKS.find((d) => d.id === id);

// ---------------------------------------------------------------- sky / city
const SKY_KEYS = [
  [0, '#040a1c', '#0a1535', '#16254a'],
  [300, '#070e26', '#101c40', '#24305a'],
  [345, '#2a3a72', '#a85a7e', '#f29a5a'],
  [390, '#5f95d6', '#f4b98a', '#ffd9a0'],
  [450, '#3f8fe3', '#86c0f0', '#d6ecfb'],
  [720, '#2b82de', '#6cb6f2', '#cde8fb'],
  [960, '#3787df', '#7bbaf0', '#dcecfa'],
  [1020, '#4a82c4', '#e6b878', '#ffdca2'],
  [1080, '#3a4488', '#e5704c', '#ffa94d'],
  [1115, '#222c64', '#8a4a7c', '#ee8a5c'],
  [1170, '#0d1639', '#17234c', '#2b3662'],
  [1260, '#060c20', '#0c1738', '#18274c'],
  [1440, '#040a1c', '#0a1535', '#16254a'],
];
function skyColors(clock) {
  let i = 0;
  while (i < SKY_KEYS.length - 2 && clock >= SKY_KEYS[i + 1][0]) i++;
  const a = SKY_KEYS[i], b = SKY_KEYS[i + 1];
  const t = clamp((clock - a[0]) / (b[0] - a[0]), 0, 1);
  return [1, 2, 3].map((k) => rgb(mixRGB(hex(a[k]), hex(b[k]), t)));
}
function nightness(clock) {
  if (clock < 300 || clock >= 1170) return 1;
  if (clock < 360) return 1 - (clock - 300) / 60;
  if (clock < 1110) return 0;
  return (clock - 1110) / 60;
}
function glowTime(clock) { // seberapa "sunset/sunrise"
  const d = (a, b, c) => clamp(1 - Math.abs(a - b) / c, 0, 1);
  return Math.max(d(clock, 365, 60), d(clock, 1085, 70));
}

const skyline = (() => {
  const r = rng(7);
  const layers = [];
  const mk = (n, wmin, wmax, hmin, hmax) => {
    const arr = []; let x = -30;
    while (x < W + 40) {
      const w = wmin + r() * (wmax - wmin);
      arr.push({ x, w, h: hmin + r() * (hmax - hmin), kind: r(), ant: r() < 0.3, wl: r() });
      x += w + (r() < 0.3 ? 4 + r() * 10 : 0);
    }
    return arr;
  };
  layers.push(mk(0, 40, 80, 300, 680));
  layers.push(mk(0, 50, 100, 180, 420));
  layers.push(mk(0, 60, 120, 90, 210));
  return layers;
})();
const STARS = (() => {
  const r = rng(99); const a = [];
  for (let i = 0; i < 170; i++) a.push({ x: r() * W, y: r() * 560, s: 0.5 + r() * 1.3, a: 0.35 + r() * 0.65 });
  return a;
})();
const CLOUDS = [
  { x: 120, y: 30, s: 1.1 }, { x: 520, y: 70, s: 0.8 }, { x: 900, y: 18, s: 1.3 }, { x: 1340, y: 60, s: 0.9 },
  { x: 300, y: 180, s: 1.0 }, { x: 760, y: 230, s: 1.2 }, { x: 1150, y: 150, s: 0.9 }, { x: 1500, y: 260, s: 1.1 },
  { x: 60, y: 330, s: 0.8 }, { x: 640, y: 420, s: 0.9 }, { x: 1020, y: 380, s: 1.0 },
];

function drawCloud(g, x, y, s, col, a) {
  g.save(); g.globalAlpha = a; g.fillStyle = col;
  const blobs = [[0, 0, 26], [28, -10, 32], [64, -2, 28], [92, 4, 20], [-22, 6, 18]];
  blobs.forEach(([bx, by, br]) => { g.beginPath(); g.arc(x + bx * s, y + by * s, br * s, 0, Math.PI * 2); g.fill(); });
  g.fillRect(x - 30 * s, y + 6 * s, 140 * s, 18 * s);
  g.restore();
}

function renderSky(g, clock) {
  const [c0, c1, c2] = skyColors(clock);
  const night = nightness(clock), day = 1 - night, glow = glowTime(clock);
  const gr = g.createLinearGradient(0, 0, 0, GROUND_Y);
  gr.addColorStop(0, c0); gr.addColorStop(0.5, c1); gr.addColorStop(1, c2);
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // bintang
  if (night > 0.02) {
    STARS.forEach((s) => {
      g.globalAlpha = s.a * night; g.fillStyle = '#fff';
      g.beginPath(); g.arc(s.x, s.y, s.s, 0, 6.3); g.fill();
    });
    g.globalAlpha = 1;
  }
  // matahari / bulan
  const sp = (clock - 345) / 750;
  if (sp > -0.04 && sp < 1.04) {
    const x = 90 + sp * 1420, y = 640 - Math.sin(clamp(sp, 0, 1) * Math.PI) * 560;
    const warm = glow > 0.3 ? mix('#fff2c4', '#ff9a3a', glow) : '#fff2c4';
    let rg = g.createRadialGradient(x, y, 6, x, y, 190);
    rg.addColorStop(0, 'rgba(255,226,150,0.55)'); rg.addColorStop(1, 'rgba(255,226,150,0)');
    g.fillStyle = rg; g.fillRect(x - 200, y - 200, 400, 400);
    circle(g, x, y, 30, warm);
    circle(g, x, y, 24, 'rgba(255,255,255,0.35)');
  }
  const mp = (((clock - 1080) % 1440) + 1440) % 1440 / 705;
  if (mp > -0.02 && mp < 1.02 && night > 0.05) {
    const x = 1500 - mp * 1400, y = 620 - Math.sin(clamp(mp, 0, 1) * Math.PI) * 540;
    g.globalAlpha = night;
    const rg = g.createRadialGradient(x, y, 8, x, y, 150);
    rg.addColorStop(0, 'rgba(200,220,255,0.38)'); rg.addColorStop(1, 'rgba(200,220,255,0)');
    g.fillStyle = rg; g.fillRect(x - 160, y - 160, 320, 320);
    circle(g, x, y, 24, '#eef2fb');
    circle(g, x - 7, y - 6, 5, 'rgba(160,170,200,0.45)');
    circle(g, x + 8, y + 7, 7, 'rgba(160,170,200,0.35)');
    circle(g, x + 5, y - 11, 3, 'rgba(160,170,200,0.4)');
    g.globalAlpha = 1;
  }
  // awan
  const cloudCol = glow > 0.2 ? mix('#ffffff', '#ffc89a', glow) : mix('#ffffff', '#6a7aa6', night);
  const drift = (clock * 0.7) % (W + 300);
  CLOUDS.forEach((c, i) => {
    const x = ((c.x + drift * (0.4 + (i % 3) * 0.25)) % (W + 300)) - 150;
    drawCloud(g, x, c.y, c.s, cloudCol, 0.88 * day + 0.14 * night);
  });
  // skyline 3 lapis
  const bottom = hex(c2);
  const dayCols = [[196, 213, 233], [178, 199, 224], [156, 180, 211]];
  const nightCols = [[22, 32, 66], [14, 22, 50], [9, 14, 36]];
  const tint = glow * 0.35;
  skyline.forEach((layer, li) => {
    let col = mixRGB(nightCols[li], dayCols[li], day);
    col = mixRGB(col, bottom, 0.34 - li * 0.07 + tint * 0.5);
    layer.forEach((b) => {
      const top = GROUND_Y - b.h;
      g.fillStyle = rgb(col);
      g.fillRect(b.x, top, b.w, b.h);
      if (b.kind > 0.55) { g.fillRect(b.x + b.w * 0.2, top - 10, b.w * 0.6, 10); }
      if (b.ant) { g.fillRect(b.x + b.w * 0.5 - 1, top - 34, 2, 34); }
      // jendela
      const wa = night > 0.1 ? 0.8 * night : 0.12;
      const wc = night > 0.1 ? '#ffd98a' : 'rgba(255,255,255,0.7)';
      const lr = rng(Math.floor(b.x * 13 + li));
      g.fillStyle = wc;
      for (let yy = top + 10; yy < GROUND_Y - 6; yy += 14) {
        for (let xx = b.x + 6; xx < b.x + b.w - 8; xx += 11) {
          if (lr() < (night > 0.1 ? 0.28 : 0.22)) { g.globalAlpha = wa * (0.5 + lr() * 0.5); g.fillRect(xx, yy, 5, 7); }
        }
      }
      g.globalAlpha = 1;
    });
    const hz = g.createLinearGradient(0, GROUND_Y - 700, 0, GROUND_Y);
    hz.addColorStop(0, 'rgba(255,255,255,0)'); hz.addColorStop(1, rgb(bottom).replace('rgb', 'rgba').replace(')', ',' + (0.35 * day + 0.1) + ')'));
    g.fillStyle = hz; g.fillRect(0, GROUND_Y - 700, W, 700);
  });
  // obelisk generik (mirip tugu) di tepi kanan
  {
    const col = rgb(mixRGB(nightCols[0], [196, 204, 214], day));
    g.fillStyle = col;
    g.fillRect(1560, GROUND_Y - 40, 40, 40);
    g.beginPath(); g.moveTo(1572, GROUND_Y - 40); g.lineTo(1588, GROUND_Y - 40); g.lineTo(1583, GROUND_Y - 560); g.lineTo(1577, GROUND_Y - 560); g.closePath(); g.fill();
    g.fillRect(1570, GROUND_Y - 480, 20, 6);
    const fl = g.createRadialGradient(1580, GROUND_Y - 580, 1, 1580, GROUND_Y - 580, 28);
    fl.addColorStop(0, 'rgba(255,214,90,0.9)'); fl.addColorStop(1, 'rgba(255,214,90,0)');
    g.fillStyle = fl; g.fillRect(1550, GROUND_Y - 610, 60, 60);
    g.fillStyle = '#ffc93c';
    g.beginPath(); g.ellipse(1580, GROUND_Y - 570, 5, 10, 0, 0, 6.3); g.fill();
  }
  // trotoar + jalan
  const sw = g.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 14);
  sw.addColorStop(0, mix('#c9ced6', '#3a4256', night * 0.7)); sw.addColorStop(1, mix('#aeb4be', '#2a3144', night * 0.7));
  g.fillStyle = sw; g.fillRect(0, GROUND_Y, W, 14);
  g.fillStyle = mix('#4a4f59', '#161a26', night * 0.8); g.fillRect(0, GROUND_Y + 14, W, H - GROUND_Y - 14);
  g.fillStyle = mix('#e6e8ec', '#8a90a6', night * 0.6);
  for (let x = 20; x < W; x += 110) g.fillRect(x, GROUND_Y + 36, 54, 3);
  g.fillStyle = mix('#9aa0aa', '#3a4054', night * 0.6); g.fillRect(0, GROUND_Y + 13, W, 2);
  // pohon tepi
  [[22, 1], [1582, 1.05]].forEach(([x, s]) => tree(g, x, GROUND_Y + 2, s, night));
  // mobil siluet
  car(g, 330, GROUND_Y + 22, '#d9534f', night);
  car(g, 1010, GROUND_Y + 22, '#4a7fc4', night);
  car(g, 1330, GROUND_Y + 22, '#e9e9ee', night);
  motor(g, 640, GROUND_Y + 30, night);
}
function tree(g, x, y, s, night) {
  g.fillStyle = mix('#6b4a32', '#2a2024', night * 0.7);
  g.fillRect(x - 4 * s, y - 80 * s, 8 * s, 80 * s);
  const cols = [mix('#2f7d43', '#12301d', night * 0.8), mix('#3c9455', '#1a4026', night * 0.8), mix('#4cae66', '#235233', night * 0.8)];
  [[0, -120, 44], [-26, -96, 30], [26, -100, 32], [0, -150, 30]].forEach(([dx, dy, r], i) => {
    circle(g, x + dx * s, y + dy * s + 20, r * s, cols[i % 3]);
  });
}
function car(g, x, y, col, night) {
  const c = mix(col, '#10131e', night * 0.65);
  rr(g, x, y - 16, 84, 14, 5, c);
  g.beginPath(); g.moveTo(x + 16, y - 16); g.lineTo(x + 26, y - 28); g.lineTo(x + 58, y - 28); g.lineTo(x + 68, y - 16); g.closePath();
  g.fillStyle = c; g.fill();
  g.fillStyle = mix('#cfe6f7', '#2a3350', night * 0.7);
  g.beginPath(); g.moveTo(x + 24, y - 17); g.lineTo(x + 30, y - 26); g.lineTo(x + 41, y - 26); g.lineTo(x + 41, y - 17); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(x + 44, y - 17); g.lineTo(x + 44, y - 26); g.lineTo(x + 56, y - 26); g.lineTo(x + 63, y - 17); g.closePath(); g.fill();
  circle(g, x + 18, y - 2, 6, '#1b1e26'); circle(g, x + 66, y - 2, 6, '#1b1e26');
  circle(g, x + 18, y - 2, 2.5, '#8c919c'); circle(g, x + 66, y - 2, 2.5, '#8c919c');
  if (night > 0.2) { g.globalAlpha = night; circle(g, x + 82, y - 11, 3, '#ffe9a8'); circle(g, x + 2, y - 11, 3, '#ff5a4a'); g.globalAlpha = 1; }
}
function motor(g, x, y, night) {
  g.strokeStyle = mix('#222831', '#0a0d16', night); g.lineWidth = 3;
  circle(g, x, y - 8, 8, null, g.strokeStyle, 3); circle(g, x + 34, y - 8, 8, null, g.strokeStyle, 3);
  g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 14, y - 18); g.lineTo(x + 30, y - 18); g.lineTo(x + 34, y - 8); g.stroke();
  rr(g, x + 8, y - 24, 16, 6, 3, mix('#e8832a', '#3a2a20', night * 0.7));
  circle(g, x + 16, y - 36, 5, mix('#f2c9a0', '#3a3030', night * 0.7));
  rect(g, x + 12, y - 32, 8, 12, mix('#2a8f5a', '#102a1e', night * 0.7));
}

// ---------------------------------------------------------------- cache latar
const BG_SCALE = 2;
let bgCache = null; let bgKey = -1;
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
function ensureBg(clock) {
  const key = Math.floor(clock / 5);
  if (bgCache && key === bgKey) return bgCache;
  if (!bgCache) bgCache = makeCanvas(W * BG_SCALE, H * BG_SCALE);
  const g = bgCache.getContext('2d');
  g.setTransform(BG_SCALE, 0, 0, BG_SCALE, 0, 0);
  renderSky(g, key * 5 + 2.5);
  bgKey = key;
  return bgCache;
}

// ---------------------------------------------------------------- registri (diisi saat drawStatic)
const reg = { screens: [], leds: [], windows: [], lights: [], clocks: [], taps: [], misc: {}, fg: [] };

// ---------------------------------------------------------------- furnitur dasar
function chairOffice(ctx, x, f, face, opts) {
  opts = opts || {};
  const seat = opts.seat || ORANGE;
  contactShadow(ctx, x, f, 26, 0.25);
  // kaki roda
  line(ctx, x, f - 38, x, f - 12, '#8a9099', 3.2);
  rr(ctx, x - 5, f - 24, 10, 4, 1.5, '#6c727b');
  rr(ctx, x - 17, f - 12, 34, 4, 2, CHAR);
  [-14, 14].forEach((dx) => { circle(ctx, x + dx, f - 4, 3.6, '#1f2329'); circle(ctx, x + dx, f - 4, 1.2, '#8a9099'); });
  circle(ctx, x, f - 5, 3.2, '#1f2329');
  // sandaran (di sisi belakang)
  const bx = x - face * 17;
  ctx.beginPath();
  ctx.moveTo(bx + face * 2, f - 38);
  ctx.quadraticCurveTo(bx - face * 6, f - 62, bx - face * 2, f - 86);
  ctx.lineTo(bx + face * 6, f - 86);
  ctx.quadraticCurveTo(bx + face * 2, f - 62, bx + face * 9, f - 40);
  ctx.closePath();
  ctx.fillStyle = vgrad(ctx, f - 88, f - 38, [[0, CHAR_L], [1, CHAR]]); ctx.fill();
  rr(ctx, bx - (face > 0 ? 3 : 7), f - 91, 10, 6, 3, '#23272d');
  // dudukan
  rr(ctx, x - 19, f - 43, 38, 7, 3.5, seat);
  rr(ctx, x - 19, f - 43, 38, 3, 1.5, 'rgba(255,255,255,0.28)');
  // sandaran tangan
  rr(ctx, x - 10 + face * 2, f - 59, 18, 3.5, 1.7, CHAR_L);
  line(ctx, x - face * 2, f - 56, x - face * 2, f - 42, CHAR_L, 2.4);
}
function chairWood(ctx, x, f, face, col, cw) {
  col = col || ORANGE; cw = cw || 36;
  contactShadow(ctx, x, f, 22, 0.22);
  const bx = x - face * (cw / 2 - 2);
  rr(ctx, bx - 2, f - 76, 5, 38, 2.5, CHAR);
  rr(ctx, bx - 2, f - 76, 5, 14, 2.5, col);
  rr(ctx, x - cw / 2, f - 42, cw, 5, 2.5, col);
  [-cw / 2 + 3, cw / 2 - 3].forEach((dx) => rr(ctx, x + dx - 1.8, f - 38, 3.6, 38, 1.5, '#5b626c'));
  rr(ctx, x - cw / 2 + 3, f - 20, cw - 6, 2, 1, '#6c727b');
}
function plantSmall(ctx, x, f, scale) {
  const s = scale || 1;
  rr(ctx, x - 6 * s, f - 10 * s, 12 * s, 10 * s, 2, '#ffffff', '#d5dae0', 0.8);
  [[-5, -18, -0.5], [0, -22, 0], [5, -17, 0.5], [-2, -14, -0.2]].forEach(([dx, dy, rot], i) => {
    ellipse(ctx, x + dx * s, f + dy * s, 3 * s, 8 * s, i % 2 ? '#3f9b57' : '#2f8349', rot);
  });
}
function plantTall(ctx, x, f, h, potCol) {
  contactShadow(ctx, x, f, 24, 0.22);
  const w = 26;
  ctx.beginPath(); ctx.moveTo(x - w / 2, f - 30); ctx.lineTo(x + w / 2, f - 30); ctx.lineTo(x + w / 2 - 3, f); ctx.lineTo(x - w / 2 + 3, f); ctx.closePath();
  ctx.fillStyle = vgrad(ctx, f - 30, f, [[0, potCol || '#f4f5f7'], [1, '#d3d7dd']]); ctx.fill();
  rr(ctx, x - w / 2 - 1, f - 33, w + 2, 5, 2, '#ffffff', '#d3d7dd', 0.8);
  const r = rng(Math.floor(x * 7 + f));
  const n = 9;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / (n - 1) - 0.5) * 2.1;
    const len = (h - 34) * (0.62 + r() * 0.38);
    const tx = x + Math.cos(a) * len * 0.55, ty = f - 33 + Math.sin(a) * len;
    ctx.beginPath();
    ctx.moveTo(x, f - 33);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.2, f - 33 + Math.sin(a) * len * 0.6, tx, ty);
    ctx.strokeStyle = '#3b7a45'; ctx.lineWidth = 1.5; ctx.stroke();
    const rot = a + Math.PI / 2;
    ellipse(ctx, tx, ty, 8, 15, i % 2 ? '#3f9b57' : '#2f8349', rot * 0.7);
    ellipse(ctx, tx, ty, 2, 12, 'rgba(255,255,255,0.18)', rot * 0.7);
  }
}
function lampDesk(ctx, x, f, topY) {
  line(ctx, x, topY, x - 3, topY - 16, '#4a5059', 1.8);
  line(ctx, x - 3, topY - 16, x + 8, topY - 24, '#4a5059', 1.8);
  rr(ctx, x - 3, topY - 3, 10, 3, 1.5, '#4a5059');
  ctx.beginPath(); ctx.moveTo(x + 4, topY - 25); ctx.lineTo(x + 14, topY - 22); ctx.lineTo(x + 11, topY - 16); ctx.closePath();
  ctx.fillStyle = ORANGE; ctx.fill();
}
function monitor(ctx, x, topY, w, kind) {
  w = w || 34; const h = w * 0.62;
  rr(ctx, x - 9, topY - 2.5, 18, 2.5, 1.2, '#2a2e35');
  rr(ctx, x - 2, topY - 13, 4, 11, 1, '#3a3f47');
  const sy = topY - 12 - h;
  softShadow(ctx, 5, 'rgba(0,0,0,0.25)', 2);
  rr(ctx, x - w / 2, sy, w, h, 2.5, '#12151a');
  noShadow(ctx);
  rr(ctx, x - w / 2 + 1.6, sy + 1.6, w - 3.2, h - 3.2, 1.5, '#1d2a3c');
  reg.screens.push({ x: x - w / 2 + 1.6, y: sy + 1.6, w: w - 3.2, h: h - 3.2, kind: kind || 'code', seed: Math.floor(x * 3.1 + topY) });
}
function keyboard(ctx, x, topY, face) {
  rr(ctx, x - 11, topY - 2.5, 22, 2.5, 1, '#2d3138');
  rr(ctx, x - 9, topY - 3.4, 18, 1.2, 0.6, '#59606a');
  rr(ctx, x + face * 15, topY - 2.6, 5, 2.6, 1.3, '#2d3138');
}
function mug(ctx, x, topY, col) {
  rr(ctx, x - 3, topY - 7, 6, 7, 1.5, col || '#fff', '#c9ced6', 0.6);
  ctx.beginPath(); ctx.arc(x + 4, topY - 3.5, 2, -1.5, 1.5); ctx.strokeStyle = col || '#fff'; ctx.lineWidth = 1; ctx.stroke();
}
// meja kerja: sisi hadap = face; x0 tepi dekat kursi, panjang len
function deskWhite(ctx, x0, len, f, face, opts) {
  opts = opts || {};
  const a = face > 0 ? x0 : x0 - len, b = a + len;
  const top = f - SIZES_DESK;
  const topCol = opts.top || '#ffffff';
  // bayangan di lantai
  contactShadow(ctx, (a + b) / 2, f, len * 0.6, 0.2);
  // pedestal laci di ujung jauh
  const px = face > 0 ? b - 34 : a + 4;
  const g = hgrad(ctx, px, px + 30, [[0, '#f4f6f8'], [1, '#e3e7ec']]);
  rr(ctx, px, top + 5, 30, f - top - 5, 2, g, '#cfd5dc', 0.8);
  for (let i = 0; i < 3; i++) {
    const dy = top + 8 + i * 16;
    rr(ctx, px + 3, dy, 24, 13.5, 1.5, null, '#d3d8de', 0.8);
    rr(ctx, px + 10, dy + 5.5, 10, 2.2, 1.1, '#9aa2ad');
  }
  // kaki dekat
  const lx = face > 0 ? a + 3 : b - 6;
  rr(ctx, lx, top + 5, 3, f - top - 5, 1, '#d5dae0');
  rr(ctx, lx - 3, f - 3, 9, 3, 1, '#aab1ba');
  // papan atas
  softShadow(ctx, 6, 'rgba(30,40,60,0.2)', 2);
  rr(ctx, a - 1, top, len + 2, 5.5, 2.2, topCol, '#d7dce2', 0.8);
  noShadow(ctx);
  rr(ctx, a + 1, top + 0.6, len - 2, 1.6, 0.8, 'rgba(255,255,255,0.9)');
}
const SIZES_DESK = 58;

function bookshelf(ctx, x, y, w, h, rows, seed, opts) {
  opts = opts || {};
  const body = opts.body || '#e9ecef';
  rr(ctx, x, y, w, h, 2, vgrad(ctx, y, y + h, [[0, '#f3f4f6'], [1, body]]), '#c9ced6', 1);
  const rh = (h - 8) / rows;
  const r = rng(seed);
  const palette = ['#e8832a', '#2f6fb3', '#2f343c', '#3f9b57', '#d9534f', '#f0c24a', '#7a5aa6', '#4aa8b8', '#b9835a', '#f4f4f0'];
  for (let i = 0; i < rows; i++) {
    const ry = y + 5 + i * rh;
    rect(ctx, x + 3, ry, w - 6, rh - 3, '#d9dde3');
    rect(ctx, x + 3, ry + rh - 3, w - 6, 3, '#b8bec7');
    let bx = x + 4;
    while (bx < x + w - 8) {
      const bw = 3 + r() * 4, bh = (rh - 8) * (0.65 + r() * 0.35);
      if (r() < 0.07) { bx += 8 + r() * 8; continue; }
      const c = palette[Math.floor(r() * palette.length)];
      const lean = r() < 0.06;
      ctx.save();
      if (lean) { ctx.translate(bx + bw, ry + rh - 3); ctx.rotate(-0.25); ctx.translate(-bx - bw, -(ry + rh - 3)); }
      rect(ctx, bx, ry + rh - 3 - bh, bw, bh, c);
      rect(ctx, bx, ry + rh - 3 - bh, bw, 1.2, 'rgba(255,255,255,0.3)');
      ctx.restore();
      bx += bw + 0.6;
    }
  }
}
function wallClockFrame(ctx, x, y, r) {
  softShadow(ctx, 4, 'rgba(0,0,0,0.2)', 1.5);
  circle(ctx, x, y, r, '#2a2e35');
  noShadow(ctx);
  circle(ctx, x, y, r - 2, '#fbfbfc');
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    line(ctx, x + Math.cos(a) * (r - 4.5), y + Math.sin(a) * (r - 4.5), x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3), '#444', 1);
  }
  reg.clocks.push({ x, y, r });
}
function pictureFrame(ctx, x, y, w, h, kind) {
  softShadow(ctx, 4, 'rgba(0,0,0,0.18)', 1.5);
  rr(ctx, x, y, w, h, 2, '#ffffff', '#cfd4db', 1);
  noShadow(ctx);
  const ix = x + 3, iy = y + 3, iw = w - 6, ih = h - 6;
  ctx.save(); rrPath(ctx, ix, iy, iw, ih, 1); ctx.clip();
  if (kind === 'sunset') {
    ctx.fillStyle = vgrad(ctx, iy, iy + ih, [[0, '#6aa0d8'], [0.6, '#ffc28a'], [1, '#ff8a4a']]); ctx.fillRect(ix, iy, iw, ih);
    circle(ctx, ix + iw * 0.6, iy + ih * 0.62, ih * 0.16, '#fff1c8');
    ctx.fillStyle = '#2f4a6a'; ctx.beginPath(); ctx.moveTo(ix, iy + ih); ctx.lineTo(ix + iw * 0.35, iy + ih * 0.55); ctx.lineTo(ix + iw * 0.7, iy + ih); ctx.fill();
  } else if (kind === 'abstract') {
    ctx.fillStyle = '#f2ede4'; ctx.fillRect(ix, iy, iw, ih);
    circle(ctx, ix + iw * 0.35, iy + ih * 0.45, ih * 0.28, ORANGE);
    circle(ctx, ix + iw * 0.62, iy + ih * 0.55, ih * 0.22, CHAR);
    rect(ctx, ix + iw * 0.2, iy + ih * 0.8, iw * 0.6, 2, '#3f9b57');
  } else {
    ctx.fillStyle = '#e8eef5'; ctx.fillRect(ix, iy, iw, ih);
    for (let i = 0; i < 5; i++) rect(ctx, ix + 3 + i * (iw / 5), iy + ih - (6 + (i * 7) % 18), iw / 5 - 3, 6 + (i * 7) % 18, i % 2 ? ORANGE : '#2f6fb3');
  }
  ctx.restore();
}
function sofa(ctx, x, f, face, w, col) {
  col = col || ORANGE;
  const a = x - w / 2, b = x + w / 2;
  contactShadow(ctx, x, f, w * 0.6, 0.25);
  rr(ctx, a + 4, f - 6, 6, 6, 1, '#2a2e35'); rr(ctx, b - 10, f - 6, 6, 6, 1, '#2a2e35');
  // badan
  const backX = face > 0 ? a : b - 22;
  rr(ctx, a, f - 36, w, 30, 6, vgrad(ctx, f - 36, f - 6, [[0, col], [1, mix(col, '#7a3a08', 0.3)]]));
  // sandaran
  rr(ctx, backX, f - 74, 22, 58, 9, vgrad(ctx, f - 74, f - 16, [[0, mix(col, '#ffffff', 0.2)], [1, col]]));
  rr(ctx, backX + 3, f - 70, 5, 40, 2.5, 'rgba(255,255,255,0.18)');
  // bantalan duduk
  const n = Math.max(1, Math.round((w - 22) / 46));
  const sx = face > 0 ? a + 22 : a;
  const sw = (w - 22) / n;
  for (let i = 0; i < n; i++) {
    rr(ctx, sx + i * sw + 1, f - 44, sw - 2, 14, 5, vgrad(ctx, f - 44, f - 30, [[0, mix(col, '#ffffff', 0.2)], [1, col]]));
  }
  // lengan
  const armX = face > 0 ? b - 8 : a;
  rr(ctx, armX, f - 50, 8, 28, 4, mix(col, '#ffffff', 0.08));
  // bantal
  const px = face > 0 ? a + 26 : b - 38;
  ellipse(ctx, px + 6, f - 54, 7, 11, '#2f343c', 0.2);
}
function beanBag(ctx, x, f, col, sc) {
  sc = sc || 1;
  ctx.save(); ctx.translate(x, f); ctx.scale(sc, sc); ctx.translate(-x, -f);
  contactShadow(ctx, x, f, 28, 0.22);
  ctx.beginPath();
  ctx.moveTo(x - 26, f);
  ctx.bezierCurveTo(x - 30, f - 18, x - 16, f - 36, x - 2, f - 36);
  ctx.bezierCurveTo(x + 14, f - 36, x + 28, f - 20, x + 26, f);
  ctx.closePath();
  ctx.fillStyle = vgrad(ctx, f - 36, f, [[0, mix(col, '#ffffff', 0.2)], [1, col]]); ctx.fill();
  ellipse(ctx, x - 8, f - 26, 8, 4, 'rgba(255,255,255,0.28)', -0.5);
  ctx.restore();
}
function labelPill(ctx, room) {
  const l = room.level; const y = cy(l) + 13;
  const x = room.x1 + 12;
  ctx.font = `700 10.5px ${FONT}`;
  const tw = ctx.measureText(room.name).width;
  const w = tw + 36;
  softShadow(ctx, 4, 'rgba(20,30,50,0.15)', 1);
  rr(ctx, x, y, w, 20, 10, 'rgba(255,255,255,0.96)', 'rgba(205,211,219,1)', 0.8);
  noShadow(ctx);
  rr(ctx, x + 2, y + 2, 16, 16, 8, '#fdf0e2');
  ctx.font = `11px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
  ctx.fillText(room.icon, x + 10, y + 10.5);
  txt(ctx, room.name, x + 23, y + 14.2, 10.5, '#2f343c', 700);
}

// ---------------------------------------------------------------- cangkang gedung
const ROOM_TINT = {
  ketua: '#efe9df', rapat: '#e8eef4', mushola: '#edf3e8', wudhu: '#d9eeee', toilet3: '#e3edf0', toilet0: '#e3edf0',
  kerjaA: '#eceff3', kerjaB: '#eceff3', perpus: '#f0e9dd', lounge: '#f0eae4', kantin: '#f2eee6',
  lobi: '#edf0f4', server: '#d9e0e9', gym: '#e7ebee', klinik: '#e9f3f3',
};
const WINDOW_DEFS = [
  [3, 96, 236], [3, 436, 586], [3, 948, 1010], [3, 1298, 1350, 94, 150],
  [2, 76, 724], [2, 876, 1424],
  [1, 418, 520], [1, 980, 1420],
  [0, 120, 215], [0, 880, 1090],
];
function buildWindows() {
  reg.windows = WINDOW_DEFS.map(([l, x1, x2, top, bot]) => ({
    level: l, x1, x2, y1: top || cy(l) + 40, y2: bot || fy(l) - (l === 0 && x1 < 300 ? 125 : 108),
  }));
}
function drawWindowFrames(ctx) {
  reg.windows.forEach((w) => {
    const ww = w.x2 - w.x1, hh = w.y2 - w.y1;
    softShadow(ctx, 6, 'rgba(30,40,60,0.18)', 2);
    rr(ctx, w.x1 - 4, w.y1 - 4, ww + 8, hh + 8, 3, '#e4e8ed', '#bcc3cc', 1);
    noShadow(ctx);
    ctx.fillStyle = vgrad(ctx, w.y1, w.y2, [[0, '#8fc3f0'], [1, '#d6ecfb']]);
    ctx.fillRect(w.x1, w.y1, ww, hh);
    // mullion
    const n = Math.max(1, Math.round(ww / 78));
    for (let i = 1; i < n; i++) rect(ctx, w.x1 + (ww / n) * i - 1.5, w.y1, 3, hh, '#e9edf1');
    rect(ctx, w.x1, w.y1 + hh * 0.5 - 1, ww, 2, 'rgba(233,237,241,0.0)');
    // inner frame
    ctx.strokeStyle = '#f7f8fa'; ctx.lineWidth = 2; ctx.strokeRect(w.x1 + 1, w.y1 + 1, ww - 2, hh - 2);
    // ambang
    rr(ctx, w.x1 - 7, w.y2 + 3, ww + 14, 4, 2, '#f3f5f7', '#cdd3da', 0.7);
  });
}
function glassPath(ctx) {
  ctx.beginPath();
  reg.windows.forEach((w) => ctx.rect(w.x1, w.y1, w.x2 - w.x1, w.y2 - w.y1));
}

function drawWallBase(ctx) {
  for (let l = 0; l < 4; l++) {
    const f = fy(l), c = cy(l);
    ROOMS.filter((r) => r.level === l).forEach((r) => {
      const tint = ROOM_TINT[r.id] || '#eceff3';
      const x1 = Math.max(r.x1, BX1 + WALL_T), x2 = Math.min(r.x2, BX2 - WALL_T);
      ctx.fillStyle = vgrad(ctx, c, f, [[0, mix(tint, '#b9c0ca', 0.22)], [0.12, tint], [1, mix(tint, '#ffffff', 0.35)]]);
      ctx.fillRect(x1, c, x2 - x1, INTERIOR_H);
      // alur panel tipis
      ctx.fillStyle = 'rgba(80,90,110,0.045)';
      for (let x = x1 + 60; x < x2 - 20; x += 120) ctx.fillRect(x, c + 6, 1.5, INTERIOR_H - 15);
    });
  }
}
function drawTilesWall(ctx, x1, x2, f, hh, col, grid) {
  ctx.save(); ctx.beginPath(); ctx.rect(x1, f - hh, x2 - x1, hh); ctx.clip();
  ctx.fillStyle = vgrad(ctx, f - hh, f, [[0, mix(col, '#ffffff', 0.35)], [1, col]]); ctx.fillRect(x1, f - hh, x2 - x1, hh);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1;
  for (let x = x1; x <= x2; x += grid) { ctx.beginPath(); ctx.moveTo(x, f - hh); ctx.lineTo(x, f); ctx.stroke(); }
  for (let y = f; y >= f - hh; y -= grid) { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(60,110,120,0.12)';
  for (let x = x1 + 1; x <= x2; x += grid) { ctx.beginPath(); ctx.moveTo(x, f - hh); ctx.lineTo(x, f); ctx.stroke(); }
  ctx.restore();
}
function drawCeilingAndFloors(ctx) {
  // plafon + bayangan
  for (let l = 0; l < 4; l++) {
    const c = cy(l), f = fy(l);
    const g = vgrad(ctx, c, c + 34, [[0, 'rgba(70,80,100,0.22)'], [1, 'rgba(70,80,100,0)']]);
    ctx.fillStyle = g; ctx.fillRect(BX1 + WALL_T, c, BX2 - BX1 - 2 * WALL_T, 34);
    // lis lantai
    ctx.fillStyle = vgrad(ctx, f - 10, f, [[0, '#d2d7de'], [1, '#bfc5cd']]);
    ctx.fillRect(BX1 + WALL_T, f - 9, BX2 - BX1 - 2 * WALL_T, 9);
    rect(ctx, BX1 + WALL_T, f - 9, BX2 - BX1 - 2 * WALL_T, 1, 'rgba(255,255,255,0.65)');
  }
}
function drawSlabs(ctx) {
  const fl = [fy(3), fy(2), fy(1), fy(0)];
  fl.forEach((f, i) => {
    softShadow(ctx, 10, 'rgba(20,30,50,0.35)', 3);
    rect(ctx, BX1, f, BX2 - BX1, SLAB, '#5d636d');
    noShadow(ctx);
    ctx.fillStyle = vgrad(ctx, f, f + SLAB, [[0, '#a9aeb7'], [0.25, '#8e949d'], [1, '#6a707a']]);
    ctx.fillRect(BX1, f, BX2 - BX1, SLAB);
    rect(ctx, BX1 + WALL_T, f, BX2 - BX1 - 2 * WALL_T, 2.2, '#c8ccd2');
    rect(ctx, BX1 + WALL_T, f, BX2 - BX1 - 2 * WALL_T, 0.9, 'rgba(255,255,255,0.8)');
  });
  // atap
  const ry = BUILDING.roofY;
  softShadow(ctx, 8, 'rgba(20,30,50,0.3)', 2);
  rect(ctx, BX1 - 8, ry, BX2 - BX1 + 16, SLAB, '#434953');
  noShadow(ctx);
  ctx.fillStyle = vgrad(ctx, ry, ry + SLAB, [[0, '#6c727c'], [1, '#3a3f48']]);
  ctx.fillRect(BX1 - 8, ry, BX2 - BX1 + 16, SLAB);
  rect(ctx, BX1 - 8, ry, BX2 - BX1 + 16, 1.5, '#a3a9b2');
  // parapet
  rr(ctx, BX1 - 4, ry - 8, BX2 - BX1 + 8, 8, 2, '#d9dde3', '#b4bbc4', 0.8);
  rect(ctx, BX1 - 4, ry - 8, BX2 - BX1 + 8, 1.5, '#ffffff');
}
function drawOuterWalls(ctx) {
  [[BX1, BX1 + WALL_T], [BX2 - WALL_T, BX2]].forEach(([a, b], i) => {
    ctx.fillStyle = hgrad(ctx, a, b, i ? [[0, '#4d535d'], [1, '#2b2f36']] : [[0, '#2b2f36'], [1, '#4d535d']]);
    ctx.fillRect(a, BUILDING.roofY, b - a, GROUND_Y - BUILDING.roofY);
  });
  // kolom aksen oranye tipis di dekat dinding luar
  [[BX1 + WALL_T, 1.8], [BX2 - WALL_T - 1.8, 1.8]].forEach(([x, w]) => rect(ctx, x, BUILDING.roofY + SLAB, w, GROUND_Y - BUILDING.roofY - SLAB, 'rgba(232,131,42,0.55)'));
}
function drawPartitions(ctx) {
  for (let l = 0; l < 4; l++) {
    const f = fy(l), c = cy(l);
    const xs = new Set();
    ROOMS.filter((r) => r.level === l).forEach((r) => { xs.add(r.x1); xs.add(r.x2); });
    xs.forEach((x) => {
      if (x <= BX1 + 1 || x >= BX2 - 1) return;
      const isCore = x === CORE.x1 || x === CORE.x2;
      const w = isCore ? 6 : 4;
      ctx.fillStyle = vgrad(ctx, c, f, [[0, 'rgba(176,205,226,0.55)'], [1, 'rgba(225,238,246,0.38)']]);
      ctx.fillRect(x - w / 2, c, w, INTERIOR_H - 1);
      rect(ctx, x - w / 2, c, 1.1, INTERIOR_H - 1, 'rgba(255,255,255,0.85)');
      rect(ctx, x + w / 2 - 1.1, c, 1.1, INTERIOR_H - 1, 'rgba(120,135,155,0.5)');
      rect(ctx, x - w / 2 - 1, c, w + 2, 4, '#4a515b');
      rect(ctx, x - w / 2 - 1, f - 9, w + 2, 3, '#4a515b');
    });
  }
}
function drawLightFixtures(ctx) {
  ROOMS.forEach((r) => {
    const w = r.x2 - r.x1; const n = Math.max(1, Math.round(w / 135));
    const c = cy(r.level);
    for (let i = 0; i < n; i++) {
      const cx = r.x1 + w * (i + 0.5) / n; const len = Math.min(96, w / n - 22);
      rr(ctx, cx - len / 2 - 2, c, len + 4, 5.5, 2.5, '#9aa1ab');
      rr(ctx, cx - len / 2, c + 3, len, 4, 2, '#f6f8fb');
      reg.lights.push({ x: cx, y: c + 7, len, f: fy(r.level), level: r.level });
    }
  });
}
function drawLabels(ctx) { ROOMS.forEach((r) => labelPill(ctx, r)); }

// ---------------------------------------------------------------- inti: tangga + lift
const SH = { x1: 806, x2: 852 };
function drawCore(ctx) {
  for (let l = 0; l < 4; l++) {
    const f = fy(l), c = cy(l);
    ctx.fillStyle = vgrad(ctx, c, f, [[0, '#cdd3db'], [0.15, '#dfe4ea'], [1, '#eef1f4']]);
    ctx.fillRect(CORE.x1, c, CORE.x2 - CORE.x1, INTERIOR_H);
    // panel bergaris
    for (let x = CORE.x1 + 8; x < CORE.x2; x += 16) rect(ctx, x, c + 6, 1, INTERIOR_H - 16, 'rgba(90,100,120,0.07)');
  }
  // poros lift
  const top = cy(3), bot = fy(0);
  softShadow(ctx, 8, 'rgba(10,20,40,0.35)', 2);
  rr(ctx, SH.x1 - 4, top + 6, SH.x2 - SH.x1 + 8, bot - top - 6, 2, '#3b414b');
  noShadow(ctx);
  ctx.fillStyle = vgrad(ctx, top, bot, [[0, '#262a31'], [1, '#31363e']]);
  ctx.fillRect(SH.x1, top + 8, SH.x2 - SH.x1, bot - top - 8);
  // kabel & rel
  rect(ctx, SH.x1 + 6, top + 8, 1.5, bot - top - 8, '#4b525d'); rect(ctx, SH.x2 - 7.5, top + 8, 1.5, bot - top - 8, '#4b525d');
  rect(ctx, (SH.x1 + SH.x2) / 2 - 0.5, top + 8, 1, bot - top - 8, '#5a626e');
  for (let l = 0; l < 4; l++) {
    const f = fy(l);
    // pintu lift (tertutup) tiap lantai
    const dx = SH.x1 + 2, dw = SH.x2 - SH.x1 - 4;
    ctx.fillStyle = hgrad(ctx, dx, dx + dw, [[0, '#cfd5dc'], [0.5, '#eef1f4'], [1, '#c3cad2']]);
    ctx.fillRect(dx, f - 104, dw, 104);
    rect(ctx, dx + dw / 2 - 0.8, f - 104, 1.6, 104, '#8d949e');
    rr(ctx, dx - 1.5, f - 106, dw + 3, 3, 1, '#59606a');
    // panel indikator
    rr(ctx, SH.x1 + 8, f - 120, 30, 11, 2, '#14181d');
    txt(ctx, ['G', '1', '2', '3'][l] + '  ' + (l === 0 ? '' : ''), SH.x1 + 23, f - 111.5, 8.5, '#ffb15a', 800, 'center');
    // tombol panggil
    circle(ctx, SH.x2 + 7.5, f - 62, 2.2, '#c9ced6'); circle(ctx, SH.x2 + 7.5, f - 54, 2.2, '#c9ced6');
    // papan lantai
    rr(ctx, CORE.x1 + 8, f - 205, 38, 15, 3, '#2f343c');
    txt(ctx, l === 0 ? 'LT. DASAR' : 'LANTAI ' + l, CORE.x1 + 27, f - 194.5, 6.5, '#ffffff', 700, 'center');
    rect(ctx, CORE.x1 + 8, f - 190.5, 38, 1.5, ORANGE);
  }
}
function stairGeom(n) {
  const x0 = CORE.stairBottomX, y0 = fy(n), x1 = CORE.stairTopX, y1 = fy(n + 1);
  const steps = 12;
  return { x0, y0, x1, y1, steps, dx: (x1 - x0) / steps, dy: (y0 - y1) / steps };
}
function drawStairs(ctx) {
  for (let n = 0; n < 3; n++) {
    const s = stairGeom(n);
    ctx.beginPath();
    ctx.moveTo(s.x0, s.y0);
    for (let i = 0; i < s.steps; i++) {
      ctx.lineTo(s.x0 + i * s.dx, s.y0 - (i + 1) * s.dy);
      ctx.lineTo(s.x0 + (i + 1) * s.dx, s.y0 - (i + 1) * s.dy);
    }
    ctx.lineTo(s.x1, s.y1 + 20);
    ctx.lineTo(s.x0 + 8, s.y0);
    ctx.closePath();
    softShadow(ctx, 6, 'rgba(10,20,40,0.35)', 2);
    ctx.fillStyle = hgrad(ctx, s.x0, s.x1, [[0, '#9aa2ad'], [1, '#6f7782']]); ctx.fill();
    noShadow(ctx);
    ctx.strokeStyle = '#3a3f48'; ctx.lineWidth = 1; ctx.stroke();
    // rangka bawah miring
    line(ctx, s.x0 + 8, s.y0, s.x1, s.y1 + 20, '#2f343c', 2.2);
    for (let i = 0; i < s.steps; i++) {
      const px = s.x0 + i * s.dx, py = s.y0 - (i + 1) * s.dy;
      rr(ctx, px - 0.5, py - 2.6, s.dx + 2.5, 3.4, 1, '#eef0f3');
      rect(ctx, px - 0.5, py - 2.6, s.dx + 2.5, 1, '#ffffff');
      rect(ctx, px - 0.5, py + 0.4, 1.8, s.dy - 0.6, ORANGE);
    }
  }
}
function drawStairRails(ctx) {
  for (let n = 0; n < 3; n++) {
    const s = stairGeom(n); const rh = 60;
    // tiang & balustrade
    ctx.globalAlpha = 0.9;
    for (let i = 0; i <= s.steps; i += 2) {
      const px = s.x0 + i * s.dx + s.dx * 0.5, py = s.y0 - Math.max(i, 1) * s.dy;
      line(ctx, px, py, px, py - rh, 'rgba(205,211,219,0.9)', 1.2);
    }
    ctx.globalAlpha = 1;
    line(ctx, s.x0, s.y0 - rh + s.dy, s.x1, s.y1 - rh, '#2f343c', 3.2);
    line(ctx, s.x0, s.y0 - rh + s.dy - 1.4, s.x1, s.y1 - rh - 1.4, 'rgba(255,255,255,0.45)', 0.9);
    line(ctx, s.x0, s.y0 - rh * 0.5 + s.dy, s.x1, s.y1 - rh * 0.5, 'rgba(205,211,219,0.75)', 1.1);
    circle(ctx, s.x0, s.y0 - rh + s.dy, 2.6, ORANGE);
    circle(ctx, s.x1, s.y1 - rh, 2.6, ORANGE);
  }
}

// ---------------------------------------------------------------- RUANGAN LANTAI 3
function roomKetua(ctx) {
  const f = fy(3);
  // karpet
  rr(ctx, 104, f - 3.5, 206, 3.5, 1.5, '#4a4f58'); rect(ctx, 108, f - 3, 198, 1, ORANGE);
  // meja eksekutif (sisi kiri kursi)
  contactShadow(ctx, 192, f, 44, 0.28);
  rr(ctx, 168, f - 52, 52, 48, 2, vgrad(ctx, f - 52, f, [[0, '#6b4a33'], [1, '#4e3424']]), '#3b261a', 0.8);
  rr(ctx, 173, f - 46, 42, 36, 2, null, 'rgba(255,255,255,0.12)', 1);
  rr(ctx, 186, f - 32, 16, 3, 1.5, '#d9b867');
  softShadow(ctx, 6, 'rgba(30,20,10,0.3)', 2);
  rr(ctx, 160, f - 59, 66, 7, 3, vgrad(ctx, f - 59, f - 52, [[0, '#8a6244'], [1, '#6b4a33']]));
  noShadow(ctx);
  rr(ctx, 160, f - 59, 66, 1.8, 1, 'rgba(255,255,255,0.35)');
  monitor(ctx, 190, f - 59, 32, 'exec');
  keyboard(ctx, 212, f - 59, -1);
  lampDesk(ctx, 172, f, f - 59);
  // papan nama
  rr(ctx, 198, f - 66, 16, 7, 1.5, '#d9b867'); // pen holder like plaque
  // kursi ketua (kulit hitam)
  chairOffice(ctx, 250, f, -1, { seat: '#2a2e35' });
  // kursi tamu
  chairWood(ctx, 106, f, 1, '#d97a2a');
  plantTall(ctx, 76, f, 104);
  // rak buku
  bookshelf(ctx, 282, f - 180, 62, 180, 5, 31);
  // lemari piala kaca
  rr(ctx, 350, f - 150, 50, 150, 3, '#3d434d');
  rr(ctx, 353, f - 147, 44, 144, 2, 'rgba(196,225,244,0.55)', '#8aa3b8', 0.8);
  for (let i = 0; i < 4; i++) {
    const sy = f - 145 + i * 36 + 30;
    rect(ctx, 353, sy, 44, 3, '#aebac6');
    const cx = 364 + (i % 2) * 8;
    if (i === 3) { rr(ctx, 358, sy - 16, 34, 16, 1, '#2f343c'); txt(ctx, 'AI', 375, sy - 4, 8, ORANGE, 800, 'center'); continue; }
    // piala
    ctx.fillStyle = '#e1b94a';
    ctx.beginPath(); ctx.moveTo(cx - 6, sy - 20); ctx.lineTo(cx + 6, sy - 20); ctx.quadraticCurveTo(cx + 5, sy - 9, cx, sy - 9); ctx.quadraticCurveTo(cx - 5, sy - 9, cx - 6, sy - 20); ctx.fill();
    rect(ctx, cx - 1, sy - 10, 2, 6, '#e1b94a'); rr(ctx, cx - 5, sy - 4, 10, 4, 1, '#b8923a');
    ellipse(ctx, cx + 20, sy - 8, 5, 7, i % 2 ? '#cfd6dd' : '#e1b94a', 0);
    rr(ctx, cx + 16, sy - 3, 8, 3, 1, '#7a6a4a');
  }
  rect(ctx, 355, f - 145, 6, 140, 'rgba(255,255,255,0.18)');
  // bingkai
  pictureFrame(ctx, 246, 100, 24, 30, 'abstract');
  wallClockFrame(ctx, 312, 82, 11);
  // sertifikat
}
function roomRapat(ctx) {
  const f = fy(3);
  SPOTS.rapatSeats.forEach((s) => chairOffice(ctx, s.x, f, s.face));
  // meja panjang
  contactShadow(ctx, 556, f, 130, 0.25);
  [490, 622].forEach((x) => {
    ctx.beginPath(); ctx.moveTo(x - 14, f - 48); ctx.lineTo(x + 14, f - 48); ctx.lineTo(x + 6, f - 4); ctx.lineTo(x - 6, f - 4); ctx.closePath();
    ctx.fillStyle = hgrad(ctx, x - 14, x + 14, [[0, '#4a515b'], [1, '#2f343c']]); ctx.fill();
    rr(ctx, x - 20, f - 4, 40, 4, 2, '#2f343c');
  });
  softShadow(ctx, 8, 'rgba(30,30,40,0.3)', 3);
  rr(ctx, 438, f - 55, 236, 8, 3.5, vgrad(ctx, f - 55, f - 47, [[0, '#f8f5ee'], [1, '#e4ddd0']]), '#d0c8b8', 0.8);
  noShadow(ctx);
  rect(ctx, 440, f - 54.5, 232, 1.6, 'rgba(255,255,255,0.9)');
  rect(ctx, 438, f - 49, 236, 1.5, '#c9a977');
  // laptop, botol, kertas
  [468, 530, 585, 646].forEach((x, i) => {
    const t = f - 55;
    rr(ctx, x - 9, t - 2.5, 18, 2.5, 1, '#3a3f47');
    ctx.save(); ctx.translate(x - 8, t - 2.5); ctx.rotate(i < 2 ? -1.75 : -1.4);
    rr(ctx, 0, -1.5, 14, 2.5, 1, '#2a2e35'); ctx.restore();
    rr(ctx, x + 12, t - 9, 4, 9, 1.6, 'rgba(120,190,230,0.85)', '#6aa6c9', 0.6);
    rr(ctx, x + 12.5, t - 11, 3, 2, 1, '#fff');
  });
  rr(ctx, 553, f - 60, 14, 5, 2.5, '#2a2e35'); circle(ctx, 560, f - 57.5, 1.2, ORANGE);
  rr(ctx, 508, f - 57, 12, 2, 0.5, '#fff', '#d5d5d5', 0.5);
  // layar dinding
  softShadow(ctx, 8, 'rgba(0,0,0,0.3)', 3);
  rr(ctx, 612, 86, 124, 74, 4, '#14171c');
  noShadow(ctx);
  rr(ctx, 616, 90, 116, 66, 2, '#1d3350');
  reg.screens.push({ x: 616, y: 90, w: 116, h: 66, kind: 'slide', seed: 5 });
  rr(ctx, 662, 160, 24, 3, 1, '#2a2e35');
  // jendela sisi kiri: papan tulis
  wallClockFrame(ctx, 600, 124, 9);
  // tanaman
  plantTall(ctx, 424, f, 96);
  // bingkai
}
function roomMushola(ctx) {
  const f = fy(3);
  // karpet hijau
  ctx.save();
  rr(ctx, 874, f - 4, 372, 4, 1.5, vgrad(ctx, f - 4, f, [[0, '#3d9068'], [1, '#2a7050']]));
  for (let x = 880; x < 1240; x += 12) rect(ctx, x, f - 4, 1.4, 4, 'rgba(255,255,255,0.18)');
  rect(ctx, 874, f - 4, 372, 1, '#d4b25a');
  ctx.restore();
  // sajadah
  const xs = Array.from(new Set(SPOTS.shaf.map((s) => s.x))).sort((a, b) => a - b);
  xs.forEach((x, i) => {
    rr(ctx, x - 17, f - 6, 34, 3.2, 1.5, i % 2 ? '#f1e6c9' : '#efe0b8');
    rect(ctx, x - 14, f - 5, 28, 1, i % 2 ? '#2c6a8a' : '#a53a48');
  });
  // pita ornamen geometris
  rect(ctx, 866, cy(3) + 38, 384, 9, '#f5efdc');
  rect(ctx, 866, cy(3) + 37, 384, 1, '#c9a24a'); rect(ctx, 866, cy(3) + 47, 384, 1, '#c9a24a');
  for (let x = 874; x < 1244; x += 16) {
    ctx.save(); ctx.translate(x, cy(3) + 42.5); ctx.rotate(Math.PI / 4); rect(ctx, -3, -3, 6, 6, '#1f6a4a'); ctx.restore();
    rect(ctx, x - 3, cy(3) + 39.5, 6, 6, 'rgba(201,162,74,0.0)');
    ctx.save(); ctx.translate(x, cy(3) + 42.5); rect(ctx, -3, -3, 6, 6, '#c9a24a'); ctx.restore();
  }
  // mihrab
  const mx = 892, base = f, ty = f - 112;
  const arch = (x1, x2, top, r) => {
    ctx.beginPath(); ctx.moveTo(x1, base); ctx.lineTo(x1, top); ctx.arc((x1 + x2) / 2, top, (x2 - x1) / 2, Math.PI, 0); ctx.lineTo(x2, base); ctx.closePath();
  };
  softShadow(ctx, 8, 'rgba(60,40,10,0.3)', 2);
  arch(862, 922, ty, 0); ctx.fillStyle = vgrad(ctx, ty - 30, base, [[0, '#e5c36c'], [1, '#b98f35']]); ctx.fill();
  noShadow(ctx);
  arch(868, 916, ty, 0); ctx.fillStyle = vgrad(ctx, ty - 24, base, [[0, '#1a6a4a'], [1, '#0f4a34']]); ctx.fill();
  arch(874, 910, ty + 2, 0); ctx.fillStyle = vgrad(ctx, ty - 18, base, [[0, '#2d8a63'], [1, '#17583f']]); ctx.fill();
  // kerang/ornamen
  ctx.save(); arch(874, 910, ty + 2, 0); ctx.clip();
  for (let i = 0; i < 7; i++) { const a = Math.PI + i * Math.PI / 6; line(ctx, mx, ty - 10, mx + Math.cos(a) * 30, ty - 10 + Math.sin(a) * 30, 'rgba(240,215,140,0.55)', 1); }
  circle(ctx, mx, ty - 10, 6, null, 'rgba(240,215,140,0.7)', 1);
  ctx.restore();
  // mimbar kecil
  ctx.beginPath();
  ctx.moveTo(950, f); ctx.lineTo(950, f - 22); ctx.lineTo(942, f - 22); ctx.lineTo(942, f - 40); ctx.lineTo(934, f - 40); ctx.lineTo(934, f - 60); ctx.lineTo(924, f - 60); ctx.lineTo(924, f); ctx.closePath();
  ctx.fillStyle = vgrad(ctx, f - 60, f, [[0, '#9a6a40'], [1, '#6e4528']]); ctx.fill();
  rr(ctx, 921, f - 66, 18, 6, 2, '#d4b25a');
  rect(ctx, 924, f - 60, 1.5, 60, 'rgba(255,255,255,0.18)');
  // lampu gantung (digambar di depan kaca, lihat drawForeground)
  reg.fg.push((g) => {
    line(g, 1035, cy(3) + 7, 1035, 112, '#2f343c', 1.2);
    g.beginPath(); g.moveTo(1025, 138); g.lineTo(1045, 138); g.lineTo(1050, 120); g.lineTo(1020, 120); g.closePath();
    g.fillStyle = '#d4b25a'; g.fill();
    rr(g, 1028, 138, 14, 4, 2, '#8c6a22');
    rr(g, 1026, 123, 18, 13, 3, 'rgba(255,238,190,0.85)');
    circle(g, 1035, 112, 4, '#d4b25a');
  });
  reg.misc.lampM = { x: 1035, y: 130 };
  // jam sholat (bingkai)
  softShadow(ctx, 6, 'rgba(0,0,0,0.3)', 2);
  rr(ctx, 1056, 88, 118, 70, 4, '#14171c');
  noShadow(ctx);
  rr(ctx, 1056, 88, 118, 70, 4, null, '#3a3f47', 1.2);
  reg.misc.prayerBoard = { x: 1060, y: 92, w: 110, h: 62 };
  // kaligrafi abstrak (ornamen geometris)
  rr(ctx, 1188, 92, 48, 68, 4, '#c9a24a');
  rr(ctx, 1192, 96, 40, 60, 2, '#f6efdc');
  ctx.save(); ctx.translate(1212, 126);
  for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); rr(ctx, -4, -22, 8, 22, 4, i % 2 ? '#1f6a4a' : '#c9a24a'); }
  circle(ctx, 0, 0, 8, '#f6efdc', '#1f6a4a', 1.4); circle(ctx, 0, 0, 3, '#c9a24a');
  ctx.restore();
  for (let i = 0; i < 3; i++) { rr(ctx, 1198 + i * 11, 98, 6, 2, 1, '#1f6a4a'); rr(ctx, 1198 + i * 11, 152, 6, 2, 1, '#1f6a4a'); }
  // rak Al-Qur'an
  rr(ctx, 1210, f - 58, 36, 58, 2, vgrad(ctx, f - 58, f, [[0, '#a87a4e'], [1, '#7a5230']]));
  [f - 56, f - 30].forEach((sy, k) => {
    rect(ctx, 1213, sy + 24, 30, 2.5, '#5a3a20');
    const cols = ['#1f6a4a', '#d4b25a', '#1f6a4a', '#9a2f3a', '#1f6a4a', '#d4b25a', '#2c6a8a'];
    for (let i = 0; i < 7; i++) rect(ctx, 1214 + i * 4.2, sy + 24 - 18 + (i % 2), 3.6, 18 - (i % 2), cols[(i + k) % 7]);
  });
  // rehal di atas rak
  ctx.save(); ctx.translate(1228, f - 60);
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(0, -12); ctx.lineTo(9, 0); ctx.strokeStyle = '#8a5a30'; ctx.lineWidth = 2; ctx.stroke();
  rr(ctx, -7, -14, 14, 10, 1, '#1f6a4a'); rect(ctx, -2, -10, 4, 2, '#d4b25a'); ctx.restore();
  // pengatur arah kiblat: panah kecil di dinding
  ctx.beginPath(); ctx.moveTo(936, 98); ctx.lineTo(946, 98); ctx.lineTo(946, 94); ctx.lineTo(954, 100); ctx.lineTo(946, 106); ctx.lineTo(946, 102); ctx.lineTo(936, 102); ctx.closePath();
}
function roomWudhu(ctx) {
  const f = fy(3);
  drawTilesWall(ctx, 1250, 1400, f, 118, '#bfe3e4', 12);
  rect(ctx, 1250, f - 120, 150, 3, '#3a9aa0');
  // jendela buram
  // talang
  rr(ctx, 1262, f - 50, 130, 6, 3, vgrad(ctx, f - 50, f - 44, [[0, '#e5e9ee'], [1, '#aab3bd']]));
  rect(ctx, 1262, f - 46, 130, 1, 'rgba(0,0,0,0.12)');
  SPOTS.wudhu.forEach((s) => {
    const x = s.x + 16;
    rr(ctx, x - 6, f - 88, 12, 22, 3, '#f3f5f7', '#c5ccd4', 0.8);
    rr(ctx, x - 3, f - 82, 6, 4, 1, '#c5ccd4');
    // keran
    rr(ctx, x - 3, f - 78, 6, 9, 1.5, vgrad(ctx, f - 78, f - 69, [[0, '#f8fafc'], [1, '#9aa5b1']]));
    ctx.beginPath(); ctx.moveTo(x - 1, f - 74); ctx.quadraticCurveTo(x - 1, f - 66, x + 8, f - 66); ctx.lineTo(x + 8, f - 63);
    ctx.strokeStyle = '#aab3bd'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.strokeStyle = '#f2f4f7'; ctx.lineWidth = 1.6; ctx.stroke();
    rr(ctx, x - 7, f - 84, 4, 3, 1, '#3a9aa0');
    reg.taps.push({ x: x + 8, y: f - 62, f });
  });
  // lantai basah
  rect(ctx, 1252, f - 2, 146, 2, 'rgba(60,140,160,0.25)');
  rr(ctx, 1316, f - 2, 20, 2, 1, '#6c737c');
  // rak sandal
  rr(ctx, 1252, f - 34, 14, 34, 1.5, '#9aa2ad');
  [f - 34, f - 20, f - 6].forEach((y, i) => { rect(ctx, 1253, y + 6, 12, 2, '#69717c'); rr(ctx, 1255, y + 1, 8, 5, 2, i % 2 ? ORANGE : '#3f9b57'); });
  // bangku rendah
  contactShadow(ctx, 1388, f, 18, 0.22);
  rr(ctx, 1374, f - 22, 26, 5, 2, vgrad(ctx, f - 22, f - 17, [[0, '#b98a5a'], [1, '#8a6038']]));
  rect(ctx, 1377, f - 17, 3, 17, '#6b4a2e'); rect(ctx, 1394, f - 17, 3, 17, '#6b4a2e');
  // handuk
  rr(ctx, 1380, f - 118, 16, 4, 2, '#8a9099'); rr(ctx, 1382, f - 116, 12, 24, 2, '#ffffff', '#cfd6dd', 0.8);
  rect(ctx, 1382, f - 103, 12, 2, ORANGE);
}
function toiletRoom(ctx, room) {
  const f = fy(room.level);
  drawTilesWall(ctx, room.x1 + 4, room.x2 - 8, f, 100, '#cfe3e8', 14);
  rect(ctx, room.x1 + 4, f - 102, room.x2 - room.x1 - 12, 2.5, '#9fc2cc');
  // pintu
  const dx = room.x1 + 14;
  contactShadow(ctx, dx + 20, f, 24, 0.2);
  rr(ctx, dx - 3, f - 154, 46, 154, 2, '#aeb6c0');
  ctx.fillStyle = hgrad(ctx, dx, dx + 40, [[0, '#f1f3f6'], [1, '#d9dee4']]);
  ctx.fillRect(dx, f - 150, 40, 150);
  rect(ctx, dx, f - 150, 40, 5, ORANGE);
  rr(ctx, dx + 5, f - 138, 30, 70, 2, null, 'rgba(120,130,145,0.35)', 1);
  rect(ctx, dx + 5, f - 24, 30, 1, 'rgba(120,130,145,0.35)');
  rr(ctx, dx + 31, f - 76, 4, 14, 2, '#7a828d');
  // tanda toilet
  circle(ctx, dx + 20, f - 120, 12, '#2f6fb3');
  circle(ctx, dx + 20, f - 126, 2.6, '#fff');
  ctx.beginPath(); ctx.moveTo(dx + 16, f - 122); ctx.lineTo(dx + 24, f - 122); ctx.lineTo(dx + 25, f - 112); ctx.lineTo(dx + 15, f - 112); ctx.closePath(); ctx.fillStyle = '#fff'; ctx.fill();
  txt(ctx, 'WC', dx + 20, f - 100, 8, '#2f6fb3', 800, 'center');
  // wastafel & cermin
  const sx = room.x2 - 52;
  rr(ctx, sx - 3, f - 154, 36, 62, 3, '#c7cdd5');
  ctx.fillStyle = vgrad(ctx, f - 150, f - 96, [[0, '#dff0fa'], [1, '#b9d6e8']]);
  rrPath(ctx, sx, f - 151, 30, 56, 2); ctx.fill();
  ctx.save(); rrPath(ctx, sx, f - 151, 30, 56, 2); ctx.clip();
  line(ctx, sx - 10, f - 90, sx + 20, f - 160, 'rgba(255,255,255,0.7)', 5);
  line(ctx, sx + 6, f - 80, sx + 36, f - 150, 'rgba(255,255,255,0.4)', 3);
  ctx.restore();
  // sink
  rr(ctx, sx - 6, f - 62, 40, 6, 3, '#f4f6f8', '#c5ccd4', 0.8);
  ctx.beginPath(); ctx.moveTo(sx - 4, f - 56); ctx.quadraticCurveTo(sx + 14, f - 40, sx + 32, f - 56); ctx.fillStyle = '#e4e8ed'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(sx + 14, f - 40); ctx.lineTo(sx + 14, f - 20); ctx.strokeStyle = '#aab3bd'; ctx.lineWidth = 6; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx + 26, f - 64); ctx.quadraticCurveTo(sx + 26, f - 78, sx + 14, f - 78); ctx.strokeStyle = '#aab3bd'; ctx.lineWidth = 2.6; ctx.stroke();
  rr(ctx, sx + 22, f - 68, 6, 6, 2, '#d2d8df');
  // dispenser sabun
  rr(ctx, sx + 36, f - 86, 7, 14, 2, '#ffffff', '#c5ccd4', 0.8);
  // tempat sampah
  rr(ctx, room.x2 - 24, f - 24, 14, 24, 3, '#5b636d');
}

// ---------------------------------------------------------------- LANTAI 2
function roomKerja(ctx) {
  const f = fy(2);
  const list = DESKS.filter((d) => d.level === 2);
  list.forEach((d, i) => {
    const fc = d.face; const x0 = d.chairX + fc * 28; const len = 86;
    chairOffice(ctx, d.chairX, f, fc);
    deskWhite(ctx, x0, len, f, fc);
    const top = f - 58;
    keyboard(ctx, x0 + fc * 13, top, fc);
    if (i % 2 === 0) { monitor(ctx, x0 + fc * 34, top, 30, i % 4 === 0 ? 'code' : 'chart'); monitor(ctx, x0 + fc * 64, top, 28, 'chart'); }
    else monitor(ctx, x0 + fc * 40, top, 36, 'code');
    mug(ctx, x0 + fc * 24, top, i % 2 ? '#ffffff' : ORANGE_L);
    if (i % 3 === 1) plantSmall(ctx, x0 + fc * 78, top, 0.9);
    if (i % 3 === 0) lampDesk(ctx, x0 + fc * 80, f, top);
    // sekat antar-meja
    if (i % 4 !== 3) {
      const px = d.chairX + fc * 120;
      softShadow(ctx, 5, 'rgba(30,40,60,0.15)', 1);
      rr(ctx, px - 2, f - 96, 4, 90, 1.5, '#dfe3e9', '#c3c9d1', 0.6);
      noShadow(ctx);
      rect(ctx, px - 2, f - 96, 4, 4, ORANGE);
      rect(ctx, px - 6, f - 4, 12, 4, '#9aa2ad');
    }
  });
  // printer
  rr(ctx, 700, f - 30, 36, 30, 2, '#eef0f3', '#c9ced6', 0.8);
  rect(ctx, 708, f - 22, 20, 2, '#c9ced6');
  rr(ctx, 702, f - 50, 32, 20, 3, vgrad(ctx, f - 50, f - 30, [[0, '#f4f5f7'], [1, '#d1d6dd']]), '#bcc3cc', 0.8);
  rr(ctx, 706, f - 46, 16, 5, 1.5, '#2a2e35'); circle(ctx, 727, f - 43, 1.8, '#3fd16a');
  rr(ctx, 704, f - 54, 26, 5, 1, '#ffffff', '#d5d9df', 0.6);
  rr(ctx, 708, f - 31, 24, 2, 1, '#ffffff');
  rect(ctx, 736 - 3, f - 66, 2, 0, '#000');
  // tanaman besar di tepi
  plantTall(ctx, 1522, f, 100);
  // kanban
  softShadow(ctx, 5, 'rgba(30,40,60,0.2)', 2);
  rr(ctx, 1436, f - 190, 92, 100, 3, '#ffffff', '#b7bec8', 1.2);
  noShadow(ctx);
  rect(ctx, 1438, f - 170, 88, 1, '#d5dae0');
  [['TO DO', '#d9534f'], ['DOING', ORANGE], ['DONE', '#3f9b57']].forEach(([n, c], i) => {
    const cx = 1440 + i * 29.5;
    txt(ctx, n, cx + 13, f - 177, 6, c, 800, 'center');
    rect(ctx, cx + 1, f - 190 + 2, 0, 0, '#000');
    if (i) rect(ctx, cx - 1, f - 172, 1, 80, '#e1e5ea');
    const cols = ['#ffd966', '#ff9f80', '#7ed6a0', '#7ab8f5', '#f5a8d0'];
    const cnt = [4, 3, 4][i];
    for (let k = 0; k < cnt; k++) {
      ctx.save(); ctx.translate(cx + 14, f - 162 + k * 17.5 + 5); ctx.rotate(((k * 5 + i * 3) % 7 - 3) * 0.02);
      rect(ctx, -11, -6, 22, 14, cols[(k + i * 2) % 5]);
      rect(ctx, -8, -2, 14, 1.4, 'rgba(0,0,0,0.25)'); rect(ctx, -8, 2, 10, 1.4, 'rgba(0,0,0,0.2)');
      ctx.restore();
    }
  });
  // poster dinding
}

// ---------------------------------------------------------------- LANTAI 1
function roomPerpus(ctx) {
  const f = fy(1);
  [70, 133, 196, 259, 322].forEach((x, i) => bookshelf(ctx, x, f - 196, 61, 196, 6, 50 + i, { body: '#ece3d4' }));
  // karpet
  rr(ctx, 150, f - 3, 180, 3, 1.5, '#d8c9ae');
  rect(ctx, 154, f - 2, 172, 1, '#b3874f');
  // meja baca
  contactShadow(ctx, 240, f, 34, 0.2);
  rr(ctx, 215, f - 56, 50, 5, 2, '#f4f1ea', '#cfc7b5', 0.8);
  rect(ctx, 238, f - 51, 4, 51, '#4a515b'); rr(ctx, 226, f - 3, 28, 3, 1.5, '#4a515b');
  // buku & lampu baca
  rr(ctx, 224, f - 60, 14, 4, 1, '#2f6fb3'); rr(ctx, 225, f - 63, 12, 3, 1, ORANGE);
  rr(ctx, 248, f - 60.5, 11, 4.5, 1, '#fff', '#c9ced6', 0.6);
  mug(ctx, 258, f - 56, '#ffffff');
  lampDesk(ctx, 234, f, f - 56);
  sofa(ctx, 180, f, 1, 56, ORANGE);
  sofa(ctx, 300, f, -1, 56, '#3d6f9a');
  // lampu gantung
  line(ctx, 240, cy(1) + 7, 240, cy(1) + 40, '#2f343c', 1.2);
  ctx.beginPath(); ctx.moveTo(224, cy(1) + 58); ctx.lineTo(256, cy(1) + 58); ctx.lineTo(248, cy(1) + 40); ctx.lineTo(232, cy(1) + 40); ctx.closePath();
  ctx.fillStyle = ORANGE; ctx.fill();
  rect(ctx, 226, cy(1) + 56, 28, 2, 'rgba(255,255,255,0.4)');
  reg.misc.lampP = { x: 240, y: cy(1) + 60 };
  plantTall(ctx, 380, f, 96);
  // tangga rak
  line(ctx, 100, f - 170, 92, f, '#7a5a38', 2.2); line(ctx, 112, f - 170, 120, f, '#7a5a38', 2.2);
  for (let i = 0; i < 7; i++) { const y = f - 160 + i * 22; line(ctx, 101 - (160 + (y - f) * -1) * 0.0 - (f - y) * 0.0, y, 111, y, '#7a5a38', 2); }
}
function pingPongTable(ctx, f) {
  const a = 585, b = 682, ty = f - 46;
  contactShadow(ctx, (a + b) / 2, f, 60, 0.25);
  [[a + 8, b - 8]].forEach(([l, r]) => {
    [l, r].forEach((x) => { line(ctx, x, ty + 4, x - 6, f, '#3a3f47', 3); line(ctx, x, ty + 4, x + 6, f, '#3a3f47', 3); });
    rect(ctx, l, f - 14, r - l, 2, '#3a3f47');
  });
  softShadow(ctx, 6, 'rgba(20,30,50,0.25)', 2);
  rr(ctx, a, ty, b - a, 5, 2, vgrad(ctx, ty, ty + 5, [[0, '#2f78b8'], [1, '#1d4f80']]));
  noShadow(ctx);
  rect(ctx, a + 2, ty, b - a - 4, 1.4, 'rgba(255,255,255,0.8)');
  // jaring
  const nx = (a + b) / 2;
  rect(ctx, nx - 2, ty - 15, 4, 15, 'rgba(235,240,245,0.75)');
  rect(ctx, nx - 0.6, ty - 15, 1.2, 15, '#2a2e35');
  rect(ctx, nx - 3.5, ty - 16, 7, 2, '#fff');
}
function roomLounge(ctx) {
  const f = fy(1);
  rr(ctx, 404, f - 3, 150, 3, 1.5, '#d6cfc6'); rect(ctx, 406, f - 2, 146, 1, ORANGE);
  sofa(ctx, 470, f, 1, 120, ORANGE);
  beanBag(ctx, 540, f, '#2f9aa8', 0.6);
  pingPongTable(ctx, f);
  // TV
  softShadow(ctx, 8, 'rgba(0,0,0,0.3)', 3);
  rr(ctx, 596, 566, 108, 66, 4, '#14171c');
  noShadow(ctx);
  rr(ctx, 600, 570, 100, 58, 2, '#22345a');
  reg.screens.push({ x: 600, y: 570, w: 100, h: 58, kind: 'tv', seed: 9 });
  rr(ctx, 630, 634, 40, 6, 2, '#2a2e35');
  // bingkai
  pictureFrame(ctx, 532, 576, 40, 28, 'sunset');
  pictureFrame(ctx, 532, 610, 40, 22, 'chart');
  // rak sudut
  plantTall(ctx, 732, f, 80);
  // lampu lantai
  line(ctx, 414, f, 414, f - 120, '#3a3f47', 2);
  ctx.beginPath(); ctx.moveTo(406, f - 120); ctx.lineTo(422, f - 120); ctx.lineTo(419, f - 136); ctx.lineTo(409, f - 136); ctx.closePath(); ctx.fillStyle = '#f6e7c4'; ctx.fill();
  rr(ctx, 408, f - 4, 12, 4, 2, '#3a3f47');
}
function roomKantin(ctx) {
  const f = fy(1);
  // meja prasmanan
  contactShadow(ctx, 896, f, 34, 0.25);
  rr(ctx, 874, f - 56, 44, 56, 2, vgrad(ctx, f - 56, f, [[0, '#f6f7f9'], [1, '#d6dbe1']]), '#c2c8d0', 0.8);
  rect(ctx, 874, f - 38, 44, 3, ORANGE);
  rect(ctx, 876, f - 20, 40, 1, '#c2c8d0');
  rr(ctx, 870, f - 62, 52, 7, 2.5, vgrad(ctx, f - 62, f - 55, [[0, '#b98a5a'], [1, '#8a6038']]));
  // nampan makanan
  [[878, '#f7f2e4', '#e2a24a'], [888, '#c8352f', '#e86a3a'], [898, '#3f9b57', '#8fd19e'], [908, '#a06028', '#d89a58']].forEach(([x, c1, c2], i) => {
    rr(ctx, x, f - 70, 9, 8, 2, '#aeb6c0');
    ctx.beginPath(); ctx.ellipse(x + 4.5, f - 70, 4.2, 3.6, 0, Math.PI, 0); ctx.fillStyle = c1; ctx.fill();
    circle(ctx, x + 3, f - 72, 1.6, c2);
  });
  // kaca pelindung
  ctx.beginPath(); ctx.moveTo(874, f - 62); ctx.lineTo(874, f - 94); ctx.lineTo(918, f - 80); ctx.lineTo(918, f - 62); ctx.closePath();
  ctx.fillStyle = 'rgba(190,225,245,0.35)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1; ctx.stroke();
  // papan menu
  rr(ctx, 880, 560, 90, 54, 4, '#23282f');
  txt(ctx, 'MENU HARI INI', 925, 574, 7, ORANGE_L, 800, 'center');
  ['Nasi Goreng AI', 'Soto Ayam', 'Es Teh Prompt', 'Pisang Goreng'].forEach((m, i) => {
    txt(ctx, m, 887, 586 + i * 9, 6.4, '#f4f4f0', 600);
    txt(ctx, ['15k', '14k', '5k', '8k'][i], 962, 586 + i * 9, 6.4, '#ffd27a', 700, 'right');
  });
  // meja makan
  [1060, 1220, 1380].forEach((cx, ti) => {
    SPOTS.dining.filter((s) => Math.abs(s.x - cx) < 80).forEach((s) => chairWood(ctx, s.x, f, s.face, ti % 2 ? '#3d6f9a' : ORANGE, 26));
    contactShadow(ctx, cx, f, 52, 0.25);
    rect(ctx, cx - 3, f - 48, 6, 44, '#4a515b'); rr(ctx, cx - 22, f - 4, 44, 4, 2, '#3a3f47');
    softShadow(ctx, 6, 'rgba(30,30,40,0.25)', 2);
    rr(ctx, cx - 38, f - 55, 76, 7, 3, vgrad(ctx, f - 55, f - 48, [[0, '#f9f6ef'], [1, '#e2dac9']]), '#d0c8b6', 0.8);
    noShadow(ctx);
    rect(ctx, cx - 36, f - 54.5, 72, 1.5, 'rgba(255,255,255,0.9)');
    // piring, gelas
    [-26, 24].forEach((dx, k) => {
      ctx.beginPath(); ctx.ellipse(cx + dx, f - 55, 9, 2.6, 0, Math.PI, 0); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#d3d8de'; ctx.lineWidth = 0.7; ctx.stroke();
      circle(ctx, cx + dx - 2, f - 57, 2.6, k ? '#e2a24a' : '#d9534f');
    });
    rr(ctx, cx - 2.5, f - 63, 5, 8, 1.5, 'rgba(160,205,235,0.8)', '#6aa6c9', 0.6);
    plantSmall(ctx, cx + 8, f - 55, 0.55);
    reg.fg.push((g) => {
      line(g, cx, cy(1) + 7, cx, f - 170, '#2f343c', 1.2);
      g.beginPath(); g.moveTo(cx - 17, f - 150); g.quadraticCurveTo(cx - 17, f - 172, cx, f - 174); g.quadraticCurveTo(cx + 17, f - 172, cx + 17, f - 150); g.closePath();
      g.fillStyle = vgrad(g, f - 174, f - 150, [[0, ORANGE_L], [1, ORANGE_D]]); g.fill();
      rr(g, cx - 12, f - 152, 24, 3, 1.5, 'rgba(255,240,200,0.9)');
    });
    reg.lights.push({ x: cx, y: f - 150, len: 20, f, level: 1, pend: true });
  });
  // dispenser air
  rr(ctx, 1410, f - 78, 24, 78, 3, vgrad(ctx, f - 78, f, [[0, '#f7f8fa'], [1, '#d3d8de']]), '#c2c8d0', 0.8);
  rr(ctx, 1414, f - 112, 16, 36, 4, 'rgba(120,190,235,0.7)', '#6aa6c9', 0.8);
  rect(ctx, 1417, f - 66, 4, 5, '#3a8fd1'); rect(ctx, 1424, f - 66, 4, 5, '#d9534f');
  // kulkas
  contactShadow(ctx, 1460, f, 28, 0.25);
  rr(ctx, 1440, f - 148, 42, 148, 3, vgrad(ctx, f - 148, f, [[0, '#f3f5f7'], [1, '#c7ced6']]), '#b3bbc4', 1);
  rect(ctx, 1441, f - 92, 40, 2.5, '#9aa3ad');
  rr(ctx, 1472, f - 138, 3, 36, 1.5, '#7a828d'); rr(ctx, 1472, f - 84, 3, 28, 1.5, '#7a828d');
  rr(ctx, 1448, f - 130, 10, 12, 1, '#ffd966'); rr(ctx, 1452, f - 112, 9, 9, 1, '#7ab8f5');
  // konter kopi
  contactShadow(ctx, 1519, f, 24, 0.22);
  rr(ctx, 1500, f - 46, 32, 46, 2, vgrad(ctx, f - 46, f, [[0, '#f6f7f9'], [1, '#d6dbe1']]), '#c2c8d0', 0.8);
  rect(ctx, 1500, f - 30, 32, 2.5, ORANGE);
  rr(ctx, 1498, f - 51, 36, 6, 2.5, vgrad(ctx, f - 51, f - 45, [[0, '#b98a5a'], [1, '#8a6038']]));
  // mesin kopi
  rr(ctx, 1506, f - 92, 22, 42, 3, vgrad(ctx, f - 92, f - 50, [[0, '#4a515b'], [1, '#262a31']]));
  rr(ctx, 1509, f - 88, 16, 8, 1.5, '#14171c'); circle(ctx, 1513, f - 84, 1.5, '#3fd16a'); circle(ctx, 1520, f - 84, 1.5, ORANGE);
  rect(ctx, 1514, f - 74, 4, 8, '#8a9099');
  rr(ctx, 1510, f - 60, 12, 2, 1, '#14171c');
  rr(ctx, 1512, f - 59 + 0, 8, 8, 1.5, '#ffffff', '#d3d8de', 0.6);
  reg.misc.coffee = { x: 1517, y: f - 62 };
  // rak cangkir di dinding
  rr(ctx, 1488, f - 150, 40, 3, 1.5, '#8a6038');
  [1494, 1504, 1514, 1524].forEach((x, i) => rr(ctx, x - 3, f - 158, 6, 8, 1.5, ['#fff', ORANGE_L, '#fff', '#3d6f9a'][i], '#d3d8de', 0.5));
  wallClockFrame(ctx, 1458, 584, 11);
}

// ---------------------------------------------------------------- LANTAI DASAR
function roomLobi(ctx) {
  const f = fy(0);
  // pintu masuk kaca
  rr(ctx, 57, f - 162, 18, 162, 2, '#2a2f36');
  ctx.fillStyle = vgrad(ctx, f - 158, f, [[0, 'rgba(170,215,240,0.9)'], [1, 'rgba(210,235,248,0.85)']]);
  ctx.fillRect(60, f - 158, 12, 158);
  rect(ctx, 60, f - 158, 2, 158, 'rgba(255,255,255,0.7)');
  rr(ctx, 68, f - 86, 2.5, 24, 1.2, '#59606a');
  rr(ctx, 40, f - 176, 36, 10, 3, '#2a2f36');
  txt(ctx, 'MASUK', 58, f - 168.5, 5.5, ORANGE_L, 800, 'center');
  // keset
  rr(ctx, 76, f - 3, 44, 3, 1.5, '#3a3f47'); rect(ctx, 80, f - 2, 36, 1, ORANGE);
  // mesin absensi sidik jari
  contactShadow(ctx, 150, f - 66, 12, 0);
  softShadow(ctx, 5, 'rgba(0,0,0,0.3)', 2);
  rr(ctx, 134, f - 126, 32, 56, 5, vgrad(ctx, f - 126, f - 70, [[0, '#3a3f47'], [1, '#1f2329']]));
  noShadow(ctx);
  rr(ctx, 138, f - 121, 24, 18, 2, '#0e1115');
  reg.misc.absen = { x: 138, y: f - 121, w: 24, h: 18 };
  circle(ctx, 150, f - 90, 9, '#14171c', '#59606a', 1);
  circle(ctx, 150, f - 90, 5.5, '#1f6aa8');
  rr(ctx, 142, f - 77, 16, 3, 1.5, '#0e1115');
  txt(ctx, 'ABSEN', 150, f - 132, 6, '#59606a', 800, 'center');
  // jendela lobi sudah digambar; logo
  const lx = 238, ly = f - 166;
  rr(ctx, lx, ly, 34, 34, 9, vgrad(ctx, ly, ly + 34, [[0, ORANGE_L], [1, ORANGE_D]]));
  ctx.save(); ctx.translate(lx + 17, ly + 17);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  rrPath(ctx, -8, -8, 16, 16, 3); ctx.stroke();
  [-4, 4].forEach((o) => { line(ctx, o, -8, o, -12, '#fff', 2); line(ctx, o, 8, o, 12, '#fff', 2); line(ctx, -8, o, -12, o, '#fff', 2); line(ctx, 8, o, 12, o, '#fff', 2); });
  circle(ctx, 0, 0, 2.6, '#fff'); ctx.restore(); ctx.lineCap = 'butt';
  txt(ctx, 'KANTOR AI', lx + 44, ly + 24, 26, CHAR, 800);
  txt(ctx, 'Jakarta  \u2022  Digital Workplace', lx + 45, ly + 40, 8.5, '#6a727d', 600);
  rect(ctx, lx + 44, ly + 28.5, 100, 2.2, ORANGE);
  // meja resepsionis
  const rx = 272;
  deskWhite(ctx, rx, 96, f, -1);
  softShadow(ctx, 6, 'rgba(30,40,60,0.2)', 2);
  rr(ctx, 176, f - 98, 26, 40, 3, vgrad(ctx, f - 98, f - 58, [[0, '#ffffff'], [1, '#e3e7ec']]), '#d0d6dd', 0.8);
  noShadow(ctx);
  rect(ctx, 176, f - 98, 26, 3.5, ORANGE);
  txt(ctx, 'TAMU', 189, f - 80, 6, '#6a727d', 800, 'center');
  circle(ctx, 189, f - 72, 3, '#d9b867');
  monitor(ctx, 230, f - 58, 30, 'recep');
  keyboard(ctx, 254, f - 58, -1);
  plantSmall(ctx, 212, f - 58, 0.8);
  chairOffice(ctx, 300, f, -1);
  // sofa & meja kopi
  sofa(ctx, 452, f, -1, 120, ORANGE);
  rr(ctx, 366, f - 30, 22, 4, 2, '#f4f1ea', '#cfc7b5', 0.8);
  rect(ctx, 369, f - 26, 3, 26, '#4a515b'); rect(ctx, 382, f - 26, 3, 26, '#4a515b');
  rr(ctx, 370, f - 34, 12, 4, 1, '#2f6fb3'); rr(ctx, 372, f - 37, 10, 3, 1, ORANGE);
  plantTall(ctx, 344, f, 92);
  pictureFrame(ctx, 436, f - 128, 24, 30, 'abstract');
  pictureFrame(ctx, 468, f - 128, 24, 30, 'chart');
  wallClockFrame(ctx, 502, f - 146, 10);
  // lampu penanda
}
function roomServer(ctx) {
  const f = fy(0);
  [528, 562, 596].forEach((x, i) => {
    softShadow(ctx, 8, 'rgba(0,0,0,0.3)', 2);
    rr(ctx, x, f - 176, 32, 176, 2, vgrad(ctx, f - 176, f, [[0, '#2a2e35'], [1, '#14171c']]), '#0c0e12', 1);
    noShadow(ctx);
    rr(ctx, x + 2, f - 172, 28, 168, 1, '#1b1f25');
    for (let r = 0; r < 13; r++) {
      const ry = f - 168 + r * 12.5;
      rr(ctx, x + 3, ry, 26, 10, 1, '#272c34', '#3a3f47', 0.6);
      for (let k = 0; k < 6; k++) rect(ctx, x + 14 + k * 2.4, ry + 4, 1.3, 2.5, '#12151a');
      reg.leds.push({ x: x + 6, y: ry + 5, seed: i * 31 + r, c: 0 });
      reg.leds.push({ x: x + 10, y: ry + 5, seed: i * 17 + r * 3, c: 1 });
    }
    rect(ctx, x + 1, f - 175, 30, 1, 'rgba(255,255,255,0.15)');
  });
  // jalur kabel
  rr(ctx, 640, cy(0) + 8, 96, 8, 2, '#3a3f47');
  for (let x = 650; x < 730; x += 13) { ctx.beginPath(); ctx.moveTo(x, cy(0) + 16); ctx.quadraticCurveTo(x + 4, cy(0) + 28, x + 2, cy(0) + 36); ctx.strokeStyle = ['#e8832a', '#2f6fb3', '#3f9b57'][(x / 14 | 0) % 3]; ctx.lineWidth = 1.6; ctx.stroke(); }
  // AC dinding
  rr(ctx, 636, cy(0) + 50, 80, 18, 5, '#f5f7fa', '#c9ced6', 0.8);
  rect(ctx, 642, cy(0) + 62, 68, 2, '#c9ced6'); circle(ctx, 706, cy(0) + 57, 1.6, '#3a9fe0');
  // layar NOC di dinding
  softShadow(ctx, 6, 'rgba(0,0,0,0.3)', 2);
  rr(ctx, 650, cy(0) + 80, 80, 48, 3, '#14171c'); noShadow(ctx);
  reg.screens.push({ x: 653, y: cy(0) + 83, w: 74, h: 42, kind: 'noc', seed: 3 });
  // meja konsol
  chairOffice(ctx, 640, f, 1);
  deskWhite(ctx, 668, 56, f, 1, { top: '#e6eaef' });
  monitor(ctx, 686, f - 58, 26, 'noc'); monitor(ctx, 710, f - 58, 24, 'code');
  keyboard(ctx, 676, f - 58, 1);
  // alat pemadam
  rr(ctx, 725, f - 40, 9, 32, 3, '#c8352f'); rect(ctx, 727, f - 46, 5, 6, '#2a2e35'); rect(ctx, 725, f - 24, 9, 4, '#f4f4f0');
  // lantai raised-floor
  for (let x = 522; x < 738; x += 18) rect(ctx, x, f - 1, 0.8, 1, 'rgba(0,0,0,0.3)');
  rect(ctx, 522, f - 3, 214, 0.8, 'rgba(60,160,230,0.5)');
}
function roomGym(ctx) {
  const f = fy(0);
  rect(ctx, 866, f - 2.5, 350, 2.5, '#3a3f47');
  // cermin
  softShadow(ctx, 5, 'rgba(0,0,0,0.2)', 2);
  rr(ctx, 1104, f - 172, 108, 112, 3, '#8a9099'); noShadow(ctx);
  ctx.fillStyle = vgrad(ctx, f - 169, f - 63, [[0, '#d7ebf6'], [1, '#aacbdc']]);
  rrPath(ctx, 1107, f - 169, 102, 106, 2); ctx.fill();
  ctx.save(); rrPath(ctx, 1107, f - 169, 102, 106, 2); ctx.clip();
  line(ctx, 1100, f - 70, 1150, f - 190, 'rgba(255,255,255,0.65)', 9); line(ctx, 1150, f - 60, 1200, f - 180, 'rgba(255,255,255,0.35)', 5);
  ctx.restore();
  // poster
  rr(ctx, 1000, f - 178, 70, 24, 3, '#2f343c');
  txt(ctx, 'STAY ACTIVE', 1035, f - 162, 8.5, ORANGE_L, 800, 'center');
  // treadmill
  contactShadow(ctx, 936, f, 44, 0.25);
  rr(ctx, 898, f - 11, 72, 8, 4, vgrad(ctx, f - 11, f - 3, [[0, '#4a515b'], [1, '#22262c']]));
  rr(ctx, 902, f - 9.5, 64, 3.5, 2, '#14171c');
  circle(ctx, 903, f - 7, 4.5, '#6a727d'); circle(ctx, 965, f - 7, 4.5, '#6a727d');
  rect(ctx, 898, f - 3, 6, 3, '#14171c'); rect(ctx, 966, f - 3, 6, 3, '#14171c');
  line(ctx, 966, f - 8, 976, f - 98, '#3a3f47', 5);
  line(ctx, 976, f - 98, 950, f - 70, '#59606a', 3);
  rr(ctx, 960, f - 112, 30, 18, 3, '#2a2e35');
  rr(ctx, 963, f - 109, 24, 11, 2, '#0e1115');
  reg.screens.push({ x: 963, y: f - 109, w: 24, h: 11, kind: 'stats', seed: 2 });
  // sepeda statis
  contactShadow(ctx, 1046, f, 36, 0.25);
  rr(ctx, 1008, f - 6, 70, 6, 3, '#2a2e35');
  line(ctx, 1052, f - 6, 1020, f - 60, '#3a3f47', 5);
  line(ctx, 1052, f - 6, 1062, f - 84, '#3a3f47', 4);
  rr(ctx, 1008, f - 66, 28, 6, 3, '#14171c');
  rr(ctx, 1052, f - 92, 18, 5, 2.5, '#14171c');
  circle(ctx, 1056, f - 28, 20, '#2a2e35'); circle(ctx, 1056, f - 28, 16, '#3a3f47'); circle(ctx, 1056, f - 28, 5, ORANGE);
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; line(ctx, 1056, f - 28, 1056 + Math.cos(a) * 15, f - 28 + Math.sin(a) * 15, '#59606a', 1); }
  line(ctx, 1040, f - 26, 1052, f - 18, '#59606a', 2.5); rr(ctx, 1034, f - 28, 10, 3, 1, '#14171c');
  // matras yoga
  rr(ctx, 1114, f - 4.5, 78, 4.5, 2, vgrad(ctx, f - 4.5, f, [[0, '#4cc3b9'], [1, '#2a968e']]));
  rect(ctx, 1118, f - 3.4, 70, 1, 'rgba(255,255,255,0.4)');
  // rak dumbbell
  rr(ctx, 1082, f - 34, 26, 4, 1, '#2a2e35'); rect(ctx, 1084, f - 30, 3, 30, '#2a2e35'); rect(ctx, 1103, f - 30, 3, 30, '#2a2e35'); rect(ctx, 1082, f - 16, 26, 3, '#2a2e35');
  [1088, 1096, 1103].forEach((x, i) => { circle(ctx, x, f - 38, 5 - (i % 2), '#14171c'); circle(ctx, x, f - 38, 2, '#59606a'); });
  [1090, 1100].forEach((x) => { rr(ctx, x - 4, f - 22, 8, 6, 2, '#14171c'); });
  // bola
  contactShadow(ctx, 1204, f, 14, 0.2);
  circle(ctx, 1204, f - 13, 13, vgrad(ctx, f - 26, f, [[0, '#6ad2cc'], [1, '#2a968e']]));
  ellipse(ctx, 1200, f - 18, 4, 2.5, 'rgba(255,255,255,0.4)', -0.5);
  plantTall(ctx, 878, f, 90);
}
function roomKlinik(ctx) {
  const f = fy(0);
  drawTilesWall(ctx, 1226, 1376, f, 24, '#d4eaea', 12);
  // kasur periksa
  contactShadow(ctx, 1262, f, 36, 0.22);
  rr(ctx, 1236, f - 36, 54, 9, 4, vgrad(ctx, f - 36, f - 27, [[0, '#f4f9fb'], [1, '#c8dce4']]), '#b3c7cf', 0.8);
  rr(ctx, 1238, f - 42, 14, 6, 3, '#ffffff', '#d3d8de', 0.6);
  ctx.beginPath(); ctx.moveTo(1256, f - 36); ctx.lineTo(1288, f - 36); ctx.lineTo(1288, f - 28); ctx.lineTo(1256, f - 28); ctx.closePath(); ctx.fillStyle = '#6cc3c0'; ctx.fill();
  rect(ctx, 1243, f - 27, 4, 22, '#8a9099'); rect(ctx, 1279, f - 27, 4, 22, '#8a9099');
  circle(ctx, 1245, f - 4, 4, '#2a2e35'); circle(ctx, 1281, f - 4, 4, '#2a2e35');
  rect(ctx, 1240, f - 12, 46, 2, '#8a9099');
  // kotak P3K
  softShadow(ctx, 4, 'rgba(0,0,0,0.2)', 2);
  rr(ctx, 1326, f - 130, 34, 28, 3, '#ffffff', '#c9ced6', 1); noShadow(ctx);
  rect(ctx, 1339, f - 124, 8, 18, '#d9534f'); rect(ctx, 1334, f - 119, 18, 8, '#d9534f');
  rr(ctx, 1326, f - 130, 34, 4, 2, '#d9534f');
  // rak obat
  rr(ctx, 1326, f - 80, 34, 3, 1, '#9aa2ad');
  rr(ctx, 1330, f - 94, 6, 14, 2, '#7ab8f5'); rr(ctx, 1338, f - 90, 6, 10, 2, '#f5a257'); rr(ctx, 1346, f - 92, 8, 12, 2, '#fff', '#c9ced6', 0.6);
  // poster
  rr(ctx, 1240, f - 170, 40, 54, 2, '#ffffff', '#cfd4db', 1);
  ctx.beginPath(); ctx.arc(1260, f - 148, 8, 0, 6.3); ctx.fillStyle = '#f7c9a0'; ctx.fill();
  rect(ctx, 1256, f - 140, 8, 20, '#3d6f9a'); rect(ctx, 1246, f - 108, 28, 2, '#d9534f');
  // timbangan
  rr(ctx, 1348, f - 6, 26, 6, 2, '#8a9099'); rect(ctx, 1360, f - 74, 3, 68, '#6a727d'); rr(ctx, 1354, f - 80, 16, 8, 2, '#2a2e35');
  // salib hijau
  rr(ctx, 1296, 812, 34, 16, 4, '#fff', '#c9ced6', 0.8);
  rect(ctx, 1309, 814, 8, 12, '#3f9b57'); rect(ctx, 1304, 818, 18, 4, '#3f9b57');
}

// ---------------------------------------------------------------- atap & papan nama
function drawRoof(ctx) {
  const base = BUILDING.roofY - 8; // atas parapet
  // tangki air
  [[150], [182]].forEach(([x], i) => {
    if (i) return;
    [x - 22, x - 8, x + 8, x + 22].forEach((lx) => rect(ctx, lx - 1, base - 9, 2.2, 9, '#6a727d'));
    rect(ctx, x - 24, base - 8, 48, 1.6, '#6a727d');
    ctx.fillStyle = hgrad(ctx, x - 28, x + 28, [[0, '#7f8a98'], [0.4, '#c3cbd5'], [1, '#6f7a88']]);
    rr(ctx, x - 28, base - 28, 56, 20, 6, ctx.fillStyle);
    rect(ctx, x - 28, base - 22, 56, 1.4, 'rgba(0,0,0,0.18)'); rect(ctx, x - 28, base - 14, 56, 1.4, 'rgba(0,0,0,0.18)');
    ctx.beginPath(); ctx.ellipse(x, base - 28, 28, 4, 0, 0, 6.3); ctx.fillStyle = '#b4bdc8'; ctx.fill();
    txt(ctx, 'AIR', x, base - 15, 6, '#fff', 800, 'center');
  });
  // AC outdoor
  [320, 356, 392].forEach((x, i) => {
    rr(ctx, x, base - 18, 32, 18, 2, vgrad(ctx, base - 18, base, [[0, '#f1f3f6'], [1, '#c3c9d1']]), '#aeb5be', 0.8);
    circle(ctx, x + 11, base - 9, 6, '#dfe3e8', '#9aa2ad', 0.8);
    for (let k = 0; k < 3; k++) line(ctx, x + 11 - 5, base - 12 + k * 3, x + 11 + 5, base - 12 + k * 3, '#9aa2ad', 0.7);
    for (let k = 0; k < 5; k++) rect(ctx, x + 22, base - 15 + k * 3, 7, 1, '#aeb5be');
  });
  // panel surya
  for (let i = 0; i < 6; i++) {
    const x = 1020 + i * 66;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.lineTo(x + 56, base); ctx.lineTo(x + 62, base - 18); ctx.lineTo(x + 6, base - 18); ctx.closePath();
    ctx.fillStyle = vgrad(ctx, base - 18, base, [[0, '#2d5fa0'], [1, '#1b3d72']]); ctx.fill();
    ctx.strokeStyle = 'rgba(200,220,250,0.6)'; ctx.lineWidth = 0.7; ctx.stroke();
    for (let k = 1; k < 4; k++) line(ctx, x + k * 14 + 1.5 * 0, base, x + k * 14 + 6, base - 18, 'rgba(200,220,250,0.45)', 0.6);
    line(ctx, x + 3, base - 9, x + 59, base - 9, 'rgba(200,220,250,0.45)', 0.6);
    rect(ctx, x + 26, base, 3, 0, '#000');
  }
  // antena
  line(ctx, 1500, base, 1500, base - 40, '#59606a', 2); line(ctx, 1494, base - 30, 1506, base - 30, '#59606a', 1.5);
  circle(ctx, 1500, base - 41, 2, '#d9534f');
  line(ctx, 1480, base, 1480, base - 24, '#59606a', 1.4);
  // papan nama
  const sx = 690, sw = 220;
  [sx + 20, sx + sw - 20].forEach((x) => rect(ctx, x - 1.5, base - 6, 3, 6, '#4a515b'));
  softShadow(ctx, 8, 'rgba(0,0,0,0.3)', 2);
  rr(ctx, sx, base - 28, sw, 24, 6, vgrad(ctx, base - 28, base - 4, [[0, '#3a404a'], [1, '#22262c']]));
  noShadow(ctx);
  rr(ctx, sx + 4, base - 24, 24, 16, 5, vgrad(ctx, base - 24, base - 8, [[0, ORANGE_L], [1, ORANGE_D]]));
  ctx.save(); ctx.translate(sx + 16, base - 16); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
  rrPath(ctx, -4, -4, 8, 8, 1.5); ctx.stroke(); circle(ctx, 0, 0, 1.4, '#fff'); ctx.restore();
  txt(ctx, 'KANTOR AI', sx + 34, base - 10.5, 15.5, '#ffffff', 800);
  txt(ctx, 'DIGITAL WORKPLACE', sx + sw - 10, base - 10.5, 5.6, '#f5a257', 700, 'right');
}
function drawGroundShadow(ctx) {
  const g = ctx.createLinearGradient(0, GROUND_Y, 0, GROUND_Y + 22);
  g.addColorStop(0, 'rgba(20,25,40,0.38)'); g.addColorStop(1, 'rgba(20,25,40,0)');
  ctx.fillStyle = g; ctx.fillRect(BX1 - 24, GROUND_Y, BX2 - BX1 + 48, 22);
  // pondasi
  rr(ctx, BX1 - 6, GROUND_Y - 1, BX2 - BX1 + 12, 6, 2, '#5d636d');
  // planter box depan
  [[76, 70], [1450, 80]].forEach(([x, w]) => { rr(ctx, x, GROUND_Y + 2, w, 5, 2, '#8a9099'); });
}

// ---------------------------------------------------------------- DRAW STATIC
function drawStaticImpl(ctx) {
  reg.screens = []; reg.leds = []; reg.lights = []; reg.clocks = []; reg.taps = []; reg.misc = {}; reg.fg = [];
  buildWindows();
  ctx.save();
  drawGroundShadow(ctx);
  drawWallBase(ctx);
  drawCeilingAndFloors(ctx);
  drawWindowFrames(ctx);
  drawCore(ctx);
  // lantai 3
  roomKetua(ctx); roomRapat(ctx); roomMushola(ctx); roomWudhu(ctx);
  toiletRoom(ctx, roomById('toilet3'));
  // lantai 2
  roomKerja(ctx);
  // lantai 1
  roomPerpus(ctx); roomLounge(ctx); roomKantin(ctx);
  // lantai dasar
  roomLobi(ctx); roomServer(ctx); roomGym(ctx); roomKlinik(ctx);
  toiletRoom(ctx, roomById('toilet0'));
  drawPartitions(ctx);
  drawLightFixtures(ctx);
  drawSlabs(ctx);
  drawOuterWalls(ctx);
  drawLabels(ctx);
  drawRoof(ctx);
  // fixtures kantin pendant sudah ditambah ke reg.lights saat roomKantin; urutan: reset terjadi sebelum, aman
  ctx.restore();
}

// ---------------------------------------------------------------- DRAW LIVE
function pad2(n) { return String(n).padStart(2, '0'); }
function fmtClock(clock) { const m = Math.floor(clock) % 1440; return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60); }

function drawWindowBars(ctx) {
  reg.windows.forEach((w) => {
    const ww = w.x2 - w.x1, hh = w.y2 - w.y1;
    const n = Math.max(1, Math.round(ww / 78));
    for (let i = 1; i < n; i++) rect(ctx, w.x1 + (ww / n) * i - 1.5, w.y1, 3, hh, '#e9edf1');
    ctx.strokeStyle = '#f7f8fa'; ctx.lineWidth = 2; ctx.strokeRect(w.x1 + 1, w.y1 + 1, ww - 2, hh - 2);
  });
}

function drawScreenContent(ctx, s, t, dark) {
  const { x, y, w, h, kind, seed } = s;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const ph = t + seed;
  if (kind === 'code' || kind === 'exec' || kind === 'recep') {
    ctx.fillStyle = vgrad(ctx, y, y + h, [[0, '#142238'], [1, '#0e1726']]); ctx.fillRect(x, y, w, h);
    if (kind === 'exec') {
      ctx.fillStyle = '#1b2d48'; ctx.fillRect(x, y, w, 3);
      ctx.beginPath(); ctx.moveTo(x + 2, y + h - 3);
      for (let i = 0; i <= 8; i++) ctx.lineTo(x + 2 + (w - 4) * i / 8, y + h - 4 - (i * 1.1 + Math.sin(ph * 0.8 + i) * 1.2) * h / 12);
      ctx.strokeStyle = '#ffb15a'; ctx.lineWidth = 1; ctx.stroke();
    } else if (kind === 'recep') {
      for (let i = 0; i < 4; i++) { ctx.fillStyle = ['#3f9b57', '#2f6fb3', ORANGE, '#7a5aa6'][i]; ctx.fillRect(x + 2 + (i % 2) * (w / 2 - 1), y + 4 + Math.floor(i / 2) * (h / 2 - 1), w / 2 - 4, h / 2 - 4); }
    } else {
      const rows = Math.floor((h - 3) / 3);
      const off = (t * 0.9 + seed) % 1;
      for (let i = 0; i < rows; i++) {
        const k = Math.floor(t * 0.9 + seed) + i;
        const rnd = rng(k * 7919 + seed)();
        const rnd2 = rng(k * 104729 + 3)();
        const indent = (rnd2 < 0.4 ? 0 : rnd2 < 0.8 ? 4 : 8);
        const lw = Math.max(5, (w - 8 - indent) * (0.25 + rnd * 0.7));
        ctx.fillStyle = ['#7ee0a0', '#ff9a4a', '#6ab4ff', '#e6e9ef', '#d68cf0'][Math.floor(rnd * 5) % 5];
        ctx.globalAlpha = 0.9;
        ctx.fillRect(x + 3 + indent, y + 2.5 + (i - off) * 3, lw, 1.5);
      }
      ctx.globalAlpha = 1;
    }
  } else if (kind === 'chart') {
    ctx.fillStyle = '#eef3f9'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#2f6fb3'; ctx.fillRect(x, y, w, 3);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const v = 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(ph * 0.9 + i * 1.3));
      ctx.fillStyle = i % 2 ? ORANGE : '#2f6fb3';
      ctx.fillRect(x + 3 + i * (w - 6) / n, y + h - 2 - v * (h - 9), (w - 6) / n - 2, v * (h - 9));
    }
  } else if (kind === 'slide') {
    ctx.fillStyle = vgrad(ctx, y, y + h, [[0, '#1d3a64'], [1, '#13253f']]); ctx.fillRect(x, y, w, h);
    txt(ctx, 'ROADMAP Q3', x + 8, y + 12, 8, '#ffffff', 800);
    rect(ctx, x + 8, y + 16, 28, 1.6, ORANGE);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const v = 0.25 + 0.65 * (0.5 + 0.5 * Math.sin(t * 0.7 + i * 0.9));
      ctx.fillStyle = i % 2 ? '#ffb15a' : '#6ab4ff';
      ctx.fillRect(x + 8 + i * 9, y + h - 6 - v * 30, 6.5, v * 30);
    }
    ctx.beginPath(); ctx.arc(x + w - 28, y + h - 24, 15, 0, Math.PI * 2); ctx.fillStyle = '#3f9b57'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w - 28, y + h - 24); ctx.arc(x + w - 28, y + h - 24, 15, -1, 0.9); ctx.fillStyle = ORANGE; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w - 28, y + h - 24); ctx.arc(x + w - 28, y + h - 24, 15, 0.9, 2.2); ctx.fillStyle = '#2f6fb3'; ctx.fill();
    for (let i = 0; i < 3; i++) { ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(x + w - 50, y + 8 + i * 6, 40 - i * 10, 1.6); }
  } else if (kind === 'tv') {
    const hue = (t * 20) % 360;
    ctx.fillStyle = vgrad(ctx, y, y + h, [[0, `hsl(${(hue + 200) % 360},60%,35%)`], [1, `hsl(${(hue + 260) % 360},60%,18%)`]]); ctx.fillRect(x, y, w, h);
    ctx.beginPath(); ctx.arc(x + w * (0.3 + 0.4 * Math.sin(t * 0.5)), y + h * 0.4, 12, 0, 6.3); ctx.fillStyle = 'rgba(255,220,140,0.85)'; ctx.fill();
    ctx.fillStyle = 'rgba(10,20,40,0.65)';
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + h * 0.65); ctx.lineTo(x + w * 0.3, y + h * 0.45); ctx.lineTo(x + w * 0.6, y + h * 0.7); ctx.lineTo(x + w * 0.85, y + h * 0.5); ctx.lineTo(x + w, y + h * 0.7); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y + h - 9, w, 9);
    ctx.fillStyle = '#ffd966'; ctx.fillRect(x + w - ((t * 18) % (w + 40)), y + h - 6, 36, 2.4);
    ctx.fillStyle = '#d9534f'; ctx.fillRect(x + 3, y + 4, 14, 5);
  } else if (kind === 'noc') {
    ctx.fillStyle = '#071410'; ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(60,200,120,0.18)'; ctx.lineWidth = 0.5;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x, y + h * i / 4); ctx.lineTo(x + w, y + h * i / 4); ctx.stroke(); }
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const px = x + (w * i) / 24;
      const v = 0.5 + 0.3 * Math.sin(t * 1.3 + i * 0.5 + seed) + 0.12 * Math.sin(t * 3 + i * 1.7);
      if (i === 0) ctx.moveTo(px, y + h - 3 - v * (h - 8)); else ctx.lineTo(px, y + h - 3 - v * (h - 8));
    }
    ctx.strokeStyle = '#4cf09a'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#ffb15a'; ctx.fillRect(x + 2, y + 2, 8, 1.4);
  } else { // stats
    ctx.fillStyle = '#0e1726'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#7ee0a0'; ctx.fillRect(x + 2, y + 2, 4 + 10 * (0.5 + 0.5 * Math.sin(t)), 2);
    ctx.fillStyle = ORANGE; ctx.fillRect(x + 2, y + h - 4, 6 + 12 * (0.5 + 0.5 * Math.sin(t * 0.7)), 2);
  }
  // kilau kaca
  if (kind !== 'slide') { ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.55, y); ctx.lineTo(x + w * 0.2, y + h); ctx.lineTo(x, y + h); ctx.fill(); }
  ctx.restore();
}

function drawClockHands(ctx, c, clock) {
  const m = clock % 1440; const mins = m % 60, hrs = (m / 60) % 12;
  const am = (mins / 60) * Math.PI * 2 - Math.PI / 2, ah = (hrs / 12) * Math.PI * 2 - Math.PI / 2;
  line(ctx, c.x, c.y, c.x + Math.cos(ah) * c.r * 0.5, c.y + Math.sin(ah) * c.r * 0.5, '#2a2e35', Math.max(1.4, c.r * 0.14));
  line(ctx, c.x, c.y, c.x + Math.cos(am) * c.r * 0.78, c.y + Math.sin(am) * c.r * 0.78, '#2a2e35', Math.max(1, c.r * 0.09));
  const sec = ((clock * 60) % 60); const as = (sec / 60) * Math.PI * 2 - Math.PI / 2;
  line(ctx, c.x, c.y, c.x + Math.cos(as) * c.r * 0.8, c.y + Math.sin(as) * c.r * 0.8, ORANGE, 0.6);
  circle(ctx, c.x, c.y, Math.max(1.2, c.r * 0.12), ORANGE);
}

function elevatorY(t) {
  // siklus 48 dtk: 0 -> 3 -> 0, berhenti di tiap lantai
  const seq = [0, 1, 2, 3, 2, 1];
  const per = 4; // dtk per segmen (2 gerak + 2 diam)
  const u = (t / per) % seq.length;
  const i = Math.floor(u), k = u - i;
  const a = seq[i], b = seq[(i + 1) % seq.length];
  const e = k < 0.45 ? 0 : k > 0.95 ? 1 : (k - 0.45) / 0.5;
  const s = e * e * (3 - 2 * e);
  const lvl = lerp(a, b, s);
  const f = lerp(fy(0), fy(3), lvl / 3 * 0); // placeholder
  const lo = Math.floor(lvl), hi = Math.min(3, lo + 1), fr = lvl - lo;
  return { y: lerp(fy(lo), fy(hi), fr), still: k < 0.45 || k > 0.95, lvl };
}
function drawElevatorCar(ctx, t) {
  const e = elevatorY(t);
  const x = SH.x1 + 3, w = SH.x2 - SH.x1 - 6, y = e.y - 100;
  softShadow(ctx, 5, 'rgba(0,0,0,0.4)', 1);
  rr(ctx, x, y, w, 100, 2, '#9aa2ad');
  noShadow(ctx);
  ctx.fillStyle = vgrad(ctx, y, y + 100, [[0, '#f6f2e6'], [1, '#e2dccb']]);
  ctx.fillRect(x + 2, y + 3, w - 4, 94);
  // dinding belakang + pegangan
  rect(ctx, x + 2, y + 52, w - 4, 2, '#aab1ba');
  rr(ctx, x + 6, y + 10, w - 12, 18, 2, '#cfe3f2');
  rect(ctx, x + w / 2 - 0.7, y + 3, 1.4, 94, '#8d949e');
  rect(ctx, x + 2, y + 3, w - 4, 5, '#fff7d8');
  // lampu & display
  rr(ctx, x + w / 2 - 8, y - 6, 16, 6, 1.5, '#14181d');
  txt(ctx, ['G', '1', '2', '3'][Math.round(e.lvl)], x + w / 2, y - 1, 6, '#ffb15a', 800, 'center');
  line(ctx, x + w / 2, y - 100, x + w / 2, y - 6, 'rgba(120,128,140,0.7)', 1);
}

function drawLiveImpl(ctx, t, clock, info) {
  info = info || {};
  const night = nightness(clock);
  const glow = glowTime(clock);
  const bg = ensureBg(clock);
  // 1. kaca jendela = langit & kota
  ctx.save();
  glassPath(ctx); ctx.clip();
  ctx.drawImage(bg, 0, 0, W, H);
  reg.windows.forEach((w) => {
    ctx.fillStyle = vgrad(ctx, w.y1, w.y2, [[0, 'rgba(255,255,255,0.10)'], [1, 'rgba(255,255,255,0)']]);
    ctx.fillRect(w.x1, w.y1, w.x2 - w.x1, w.y2 - w.y1);
    if (night > 0.05) { ctx.fillStyle = `rgba(255,196,120,${0.1 * night})`; ctx.fillRect(w.x1, w.y1, w.x2 - w.x1, w.y2 - w.y1); }
  });
  ctx.restore();
  drawWindowBars(ctx);
  // 2. lift + tangga
  drawElevatorCar(ctx, t);
  drawStairs(ctx);
  // 3. gelap malam + senja
  const inner = [BX1 + WALL_T, BUILDING.roofY + SLAB, BX2 - BX1 - 2 * WALL_T, GROUND_Y - BUILDING.roofY - SLAB];
  if (night > 0.01) { ctx.fillStyle = `rgba(14,22,58,${0.34 * night})`; ctx.fillRect(...inner); }
  if (glow > 0.02) { ctx.fillStyle = `rgba(255,150,60,${0.07 * glow})`; ctx.fillRect(...inner); }
  // 4. cahaya lampu plafon
  const lv = 0.07 + 0.3 * night;
  ctx.save();
  reg.lights.forEach((L) => {
    if (L.pend) {
      if (night > 0.05) {
        const g = ctx.createRadialGradient(L.x, L.y + 6, 2, L.x, L.y + 6, 70);
        g.addColorStop(0, `rgba(255,214,150,${0.5 * night})`); g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g; ctx.fillRect(L.x - 70, L.y - 64, 140, 140);
      }
      return;
    }
    const h = L.f - L.y - 8, wd = L.len;
    const g = ctx.createLinearGradient(0, L.y, 0, L.y + h * 0.9);
    g.addColorStop(0, `rgba(255,244,214,${lv})`); g.addColorStop(1, 'rgba(255,244,214,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(L.x - wd / 2, L.y); ctx.lineTo(L.x + wd / 2, L.y); ctx.lineTo(L.x + wd / 2 + 52, L.y + h * 0.9); ctx.lineTo(L.x - wd / 2 - 52, L.y + h * 0.9); ctx.closePath(); ctx.fill();
    rr(ctx, L.x - wd / 2, L.y - 4, wd, 3.4, 1.7, `rgba(255,252,236,${0.75 + 0.25 * night})`);
  });
  ctx.restore();
  [reg.misc.lampM, reg.misc.lampP].forEach((L) => {
    if (!L) return;
    const g = ctx.createRadialGradient(L.x, L.y, 2, L.x, L.y, 60);
    g.addColorStop(0, `rgba(255,214,140,${0.22 + 0.4 * night})`); g.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = g; ctx.fillRect(L.x - 60, L.y - 60, 120, 120);
  });
  // papan nama atap menyala
  if (night > 0.05) {
    const g = ctx.createRadialGradient(800, 20, 10, 800, 20, 160);
    g.addColorStop(0, `rgba(255,170,80,${0.35 * night})`); g.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = g; ctx.fillRect(600, -140, 400, 300);
  }
  // 5. layar monitor dll
  const gl = 0.1 + 0.25 * night;
  reg.screens.forEach((s) => {
    drawScreenContent(ctx, s, t, night);
    if (gl > 0.12 || s.kind === 'slide' || s.kind === 'tv') {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const cx = s.x + s.w / 2, cyy = s.y + s.h / 2, R = Math.max(s.w, s.h) * (s.kind === 'tv' || s.kind === 'slide' ? 1.3 : 1.0);
      const g = ctx.createRadialGradient(cx, cyy, 2, cx, cyy, R);
      g.addColorStop(0, `rgba(110,170,255,${gl * 0.55})`); g.addColorStop(1, 'rgba(110,170,255,0)');
      ctx.fillStyle = g; ctx.fillRect(cx - R, cyy - R, R * 2, R * 2); ctx.restore();
    }
  });
  // LED server
  reg.leds.forEach((L) => {
    const on = Math.sin(t * (1.5 + (L.seed % 5) * 1.1) + L.seed * 2.3) > -0.2;
    const col = L.c === 0 ? (L.seed % 11 === 0 ? '#ffb02e' : '#3fd16a') : '#4aa8ff';
    ctx.globalAlpha = on ? 1 : 0.18; ctx.fillStyle = col; ctx.fillRect(L.x, L.y, 2.6, 2.2);
    if (on) { ctx.globalAlpha = 0.25; ctx.fillRect(L.x - 1.2, L.y - 1.2, 5, 4.6); }
  });
  ctx.globalAlpha = 1;
  // jam dinding
  reg.clocks.forEach((c) => drawClockHands(ctx, c, clock));
  drawPrayerBoard(ctx, t, clock, info);
  drawAbsen(ctx, t, clock);
  // bola pingpong
  {
    const f = fy(1); const a = 575, b = 692, per = 1.1;
    const u = ((t / per) % 2); const p = u < 1 ? u : 2 - u;
    const x = lerp(a, b, p);
    const bounce = Math.abs(Math.sin(p * Math.PI * 2));
    const y = f - 52 - bounce * 18;
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(x, f - 45.5, 3, 0.9, 0, 0, 6.3); ctx.fill();
    circle(ctx, x, y, 2.4, '#fff7e0', '#e0a050', 0.6);
  }
  // uap kopi
  if (reg.misc.coffee) {
    const c = reg.misc.coffee;
    for (let i = 0; i < 4; i++) {
      const p = ((t * 0.45 + i / 4) % 1);
      ctx.globalAlpha = (1 - p) * 0.5;
      ctx.beginPath(); ctx.arc(c.x + Math.sin(p * 6 + i) * 3, c.y - p * 26, 2 + p * 4, 0, 6.3); ctx.fillStyle = '#fff'; ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // air keran
  reg.taps.forEach((tp, i) => {
    const p = ((t * 1.7 + i * 0.37) % 1);
    ctx.fillStyle = 'rgba(90,190,240,0.75)';
    ctx.fillRect(tp.x - 0.6, tp.y + 2, 1.3, 8 * Math.min(1, p * 3));
    ctx.globalAlpha = 0.6 * (1 - p);
    ctx.beginPath(); ctx.arc(tp.x, tp.y + 12 + p * 26, 1.2, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 1;
  });
  // treadmill
  {
    const f = fy(0);
    ctx.save(); ctx.beginPath(); ctx.rect(906, f - 10, 56, 3); ctx.clip();
    for (let i = -1; i < 12; i++) rect(ctx, 906 + ((i * 6 + t * 40) % 72) - 6, f - 10, 2, 3, '#59606a');
    ctx.restore();
  }
  // bola lampu LED atap
}
function drawPrayerBoard(ctx, t, clock, info) {
  const b = reg.misc.prayerBoard; if (!b) return;
  const p = info.prayer || { subuh: '04:35', dzuhur: '11:55', ashar: '15:15', maghrib: '17:58', isya: '19:08' };
  const nm = String(info.nextPrayer || '').toLowerCase().replace('dhuhr', 'dzuhur').replace('zuhur', 'dzuhur').replace('subuh', 'subuh');
  ctx.save(); ctx.beginPath(); ctx.rect(b.x - 2, b.y - 2, b.w + 4, b.h + 4); ctx.clip();
  ctx.fillStyle = vgrad(ctx, b.y, b.y + b.h, [[0, '#0b1612'], [1, '#07100d']]); ctx.fillRect(b.x - 2, b.y - 2, b.w + 4, b.h + 4);
  txt(ctx, 'WAKTU SHOLAT', b.x + 4, b.y + 8, 5.6, '#7fe0b0', 800);
  txt(ctx, fmtClock(clock), b.x + b.w - 3, b.y + 8, 6.4, '#ffb15a', 800, 'right');
  rect(ctx, b.x + 3, b.y + 11, b.w - 6, 0.8, 'rgba(127,224,176,0.4)');
  const rows = [['SUBUH', 'subuh'], ['DZUHUR', 'dzuhur'], ['ASHAR', 'ashar'], ['MAGHRIB', 'maghrib'], ['ISYA', 'isya']];
  rows.forEach(([lab, key], i) => {
    const y = b.y + 14 + i * 9.4;
    const on = nm === key;
    if (on) { ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 3); ctx.fillStyle = '#1f8a5c'; ctx.fillRect(b.x + 2, y - 0.5, b.w - 4, 8.8); ctx.globalAlpha = 1; }
    txt(ctx, lab, b.x + 6, y + 6.2, 5.8, on ? '#ffffff' : '#c8efe0', 700);
    txt(ctx, p[key] || '--:--', b.x + b.w - 6, y + 6.2, 6.2, on ? '#ffffff' : '#ffc66e', 800, 'right');
  });
  ctx.restore();
}
function drawAbsen(ctx, t, clock) {
  const a = reg.misc.absen; if (!a) return;
  ctx.fillStyle = '#0e1a26'; ctx.fillRect(a.x, a.y, a.w, a.h);
  txt(ctx, fmtClock(clock), a.x + a.w / 2, a.y + 10, 9, '#7fe0b0', 800, 'center');
  rect(ctx, a.x + 3, a.y + 13, a.w - 6, 1.2, '#2f6fb3');
  const br = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.globalAlpha = 0.5 + 0.5 * br; circle(ctx, a.x + a.w / 2, a.y + 36, 3.2, '#3fd16a'); ctx.globalAlpha = 1;
  const g = ctx.createRadialGradient(a.x + a.w / 2, a.y + 36, 1, a.x + a.w / 2, a.y + 36, 9);
  g.addColorStop(0, `rgba(63,209,106,${0.4 * br})`); g.addColorStop(1, 'rgba(63,209,106,0)');
  ctx.fillStyle = g; ctx.fillRect(a.x - 4, a.y + 24, a.w + 8, 24);
}

// ---------------------------------------------------------------- DRAW FOREGROUND
function drawForegroundImpl(ctx, t, clock) {
  // refleksi kaca di jendela
  ctx.save();
  glassPath(ctx); ctx.clip();
  reg.windows.forEach((w) => {
    const hh = w.y2 - w.y1;
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    for (let x = w.x1 - hh; x < w.x2; x += 90) {
      ctx.beginPath(); ctx.moveTo(x + 30, w.y1); ctx.lineTo(x + 52, w.y1); ctx.lineTo(x + 52 - hh * 0.7, w.y2); ctx.lineTo(x + 30 - hh * 0.7, w.y2); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    for (let x = w.x1 - hh + 60; x < w.x2; x += 90) {
      ctx.beginPath(); ctx.moveTo(x + 4, w.y1); ctx.lineTo(x + 12, w.y1); ctx.lineTo(x + 12 - hh * 0.7, w.y2); ctx.lineTo(x + 4 - hh * 0.7, w.y2); ctx.closePath(); ctx.fill();
    }
  });
  ctx.restore();
  // kilau tipis di seluruh fasad
  ctx.save();
  ctx.beginPath(); ctx.rect(BX1, BUILDING.roofY, BX2 - BX1, GROUND_Y - BUILDING.roofY); ctx.clip();
  const sh = ctx.createLinearGradient(BX1, BUILDING.roofY, BX1 + 900, BUILDING.roofY + 1000);
  sh.addColorStop(0, 'rgba(255,255,255,0.06)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0.03)');
  ctx.fillStyle = sh; ctx.fillRect(BX1, BUILDING.roofY, BX2 - BX1, GROUND_Y - BUILDING.roofY);
  ctx.restore();
  reg.fg.forEach((fn) => fn(ctx));
  // pagar tangga
  drawStairRails(ctx);
  // tanaman depan
  [[70, 1], [868, 2]].forEach(([x, l]) => plantTall(ctx, x, fy(l), 80));
  // semak trotoar
  const night = nightness(clock);
  for (let x = 130; x < W - 100; x += 175) {
    const r = rng(x)();
    const g = mix('#3c9455', '#12301d', night * 0.75);
    [-10, 0, 10, 20].forEach((dx, i) => circle(ctx, x + dx, GROUND_Y + 9 - (i % 2) * 3, 8 + r * 3, i % 2 ? g : mix('#2f7d43', '#0e2616', night * 0.75)));
  }
}

// ---------------------------------------------------------------- API
export function createBuilding() {
  return {
    drawBackground(ctx, clock) {
      const c = ensureBg(clock == null ? 540 : clock);
      ctx.drawImage(c, 0, 0, W, H);
    },
    drawStatic(ctx) { drawStaticImpl(ctx); },
    drawLive(ctx, t, clock, info) {
      if (!reg.windows.length) buildWindows();
      drawLiveImpl(ctx, t || 0, clock == null ? 540 : clock, info);
    },
    drawForeground(ctx, t, clock) {
      if (!reg.windows.length) buildWindows();
      drawForegroundImpl(ctx, t || 0, clock == null ? 540 : clock);
    },
  };
}

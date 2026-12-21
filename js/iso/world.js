// Dunia isometrik Kantor Rakha: tanah, dinding, objek, overlay siang-malam.
// Canvas 2D murni, tanpa gambar eksternal. Hanya mengimpor dari ./layout.js.
import { GRID, ZONES, PATHS, OBJECTS, isWall, floorAt, toScreen } from './layout.js';

const TAU = Math.PI * 2;
const HW = 32, HH = 16;
const SPR = 2;                       // skala sprite cache
const px = (u, v, z = 0) => [(u - v) * HW, (u + v) * HH - z];
const INK = 'rgba(42,34,51,0.38)';
const FONT = '"Baloo 2", Nunito, Inter, system-ui, sans-serif';

// ---------- warna ----------
const _rgb = new Map();
function rgb(hex) {
  let c = _rgb.get(hex);
  if (!c) { if (hex[0] === 'r') c = hex.match(/[\d.]+/g).slice(0, 3).map(Number); else { const n = parseInt(hex.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; } _rgb.set(hex, c); }
  return c;
}
const cl = (v) => Math.max(0, Math.min(255, Math.round(v)));
function shade(hex, f) { const [r, g, b] = rgb(hex); return `rgb(${cl(r * f)},${cl(g * f)},${cl(b * f)})`; }
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return `rgb(${cl(A[0] + (B[0] - A[0]) * t)},${cl(A[1] + (B[1] - A[1]) * t)},${cl(A[2] + (B[2] - A[2]) * t)})`;
}
function rgba(hex, a) { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; }
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function poly(ctx, pts, fill, stroke, lw = 1.2) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.stroke(); }
}
function ell(ctx, x, y, rx, ry, fill, stroke, lw = 1.2) {
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
// bola 3D (kanopi, semak)
function blob(ctx, cx, cy, r, base, ry = r, outline = true) {
  const g = ctx.createRadialGradient(cx - r * 0.35, cy - ry * 0.45, r * 0.1, cx, cy, r * 1.05);
  g.addColorStop(0, shade(base, 1.2)); g.addColorStop(0.55, base); g.addColorStop(1, shade(base, 0.74));
  ctx.beginPath(); ctx.ellipse(cx, cy, r, ry, 0, 0, TAU);
  ctx.fillStyle = g; ctx.fill();
  if (outline) { ctx.strokeStyle = INK; ctx.lineWidth = 1.4; ctx.stroke(); }
}
function softShadow(ctx, cx, cy, rx, ry, a = 0.3) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(20,28,40,${a})`); g.addColorStop(0.65, `rgba(20,28,40,${a * 0.75})`); g.addColorStop(1, 'rgba(20,28,40,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
}
function leaf(ctx, x, y, len, ang, wd, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(len * 0.5, -wd, len, 0); ctx.quadraticCurveTo(len * 0.5, wd, 0, 0);
  const g = ctx.createLinearGradient(0, -wd, 0, wd); g.addColorStop(0, shade(col, 1.15)); g.addColorStop(1, shade(col, 0.8));
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
}

// transformasi ke bidang vertikal (wajah SE: bidang u, wajah SW: bidang v). x = px menyusuri wajah (kiri->kanan), y = px ke atas.
function faceT(ctx, plane, pos, sStart, z) {
  if (plane === 'v') { const [ox, oy] = px(sStart, pos, z); ctx.transform(0.8944, 0.4472, 0, -1, ox, oy); }
  else { const [ox, oy] = px(pos, sStart, z); ctx.transform(0.8944, -0.4472, 0, -1, ox, oy); }
}
const TL = 35.78; // panjang px satu ubin menyusuri wajah

// ---------- builder objek dengan sorting kotak (topologis) ----------
function makeG(ctx, dir = 'se', n = 1) {
  const items = [], shadows = [];
  const rot = (u, v) => dir === 'sw' ? [n - v, u] : dir === 'nw' ? [n - u, n - v] : dir === 'ne' ? [v, n - u] : [u, v];
  const rvec = (a, b) => dir === 'sw' ? [-b, a] : dir === 'nw' ? [-a, -b] : dir === 'ne' ? [b, -a] : [a, b];
  const g = { ctx, n };
  g.P = (u, v, z = 0) => { const [a, b] = rot(u, v); return px(a, b, z); };
  g.shadow = (u0, v0, u1, v1, a = 0.3) => {
    const [a0, b0] = rot(u0, v0), [a1, b1] = rot(u1, v1);
    const c = px((a0 + a1) / 2, (b0 + b1) / 2);
    shadows.push([c[0], c[1], (Math.abs(a1 - a0) + Math.abs(b1 - b0)) * HW * 0.46, a]);
  };
  const bb = (u0, v0, u1, v1) => { const [a0, b0] = rot(u0, v0), [a1, b1] = rot(u1, v1); return { u0: Math.min(a0, a1), u1: Math.max(a0, a1), v0: Math.min(b0, b1), v1: Math.max(b0, b1) }; };
  g.box = (u0, v0, u1, v1, z0, z1, col, o = {}) => items.push({ k: 'box', ...bb(u0, v0, u1, v1), z0, z1, col, o });
  g.cyl = (u, v, r, z0, z1, col, o = {}) => items.push({ k: 'cyl', ...bb(u - r * 0.8, v - r * 0.8, u + r * 0.8, v + r * 0.8), z0, z1, col, o, r, c: rot(u, v) });
  g.fn = (u0, v0, u1, v1, z0, z1, f) => items.push({ k: 'fn', ...bb(u0, v0, u1, v1), z0, z1, f });
  // wajah vertikal pada sisi kanonik: 'f' (+u), 'b' (-u), 'r' (+v), 'l' (-v). hanya digambar jika menghadap SE/SW.
  g.face = (side, pos, s0, s1, z0, z1, f) => {
    const nrm = side === 'f' ? [1, 0] : side === 'b' ? [-1, 0] : side === 'r' ? [0, 1] : [0, -1];
    const a = rvec(nrm[0], nrm[1]);
    const q0 = side === 'f' || side === 'b' ? [pos, s0] : [s0, pos];
    const q1 = side === 'f' || side === 'b' ? [pos, s1] : [s1, pos];
    const r0 = rot(q0[0], q0[1]), r1 = rot(q1[0], q1[1]);
    if (a[0] === 1) { // bidang u
      const vmax = Math.max(r0[1], r1[1]), vmin = Math.min(r0[1], r1[1]);
      items.push({ k: 'face', plane: 'u', pos: r0[0], s: vmax, w: (vmax - vmin) * TL, u0: r0[0], u1: r0[0], v0: vmin, v1: vmax, z0, z1, f });
    } else if (a[1] === 1) {
      const umax = Math.max(r0[0], r1[0]), umin = Math.min(r0[0], r1[0]);
      items.push({ k: 'face', plane: 'v', pos: r0[1], s: umin, w: (umax - umin) * TL, u0: umin, u1: umax, v0: r0[1], v1: r0[1], z0, z1, f });
    }
  };
  g.flush = () => {
    for (const s of shadows) softShadow(ctx, s[0], s[1], s[2], s[2] * 0.5, s[3]);
    const rem = items.map((it, i) => (it.i = i, it));
    const sep = (a, b) => a.u1 <= b.u0 + 1e-6 || a.v1 <= b.v0 + 1e-6 || a.z1 <= b.z0 + 1e-6;
    const before = (a, b) => { const ab = sep(a, b), ba = sep(b, a); return ab && !ba; };
    const out = [];
    while (rem.length) {
      let pick = 0;
      for (let i = 0; i < rem.length; i++) {
        let ok = true;
        for (let j = 0; j < rem.length; j++) if (j !== i && before(rem[j], rem[i])) { ok = false; break; }
        if (ok) { pick = i; break; }
      }
      out.push(rem.splice(pick, 1)[0]);
    }
    for (const it of out) drawItem(ctx, it);
  };
  return g;
}

function drawItem(ctx, it) {
  if (it.k === 'box') return drawBox(ctx, it);
  if (it.k === 'cyl') return drawCyl(ctx, it);
  if (it.k === 'fn') { ctx.save(); it.f(ctx); ctx.restore(); return; }
  if (it.k === 'face') {
    ctx.save(); faceT(ctx, it.plane, it.pos, it.s, it.z0); it.f(ctx, it.w, it.z1 - it.z0); ctx.restore();
  }
}

function drawBox(ctx, it) {
  const { u0, v0, u1, v1, z0, z1, col, o } = it;
  const A = px(u0, v0, z1), B = px(u1, v0, z1), C = px(u1, v1, z1), D = px(u0, v1, z1);
  const B0 = px(u1, v0, z0), C0 = px(u1, v1, z0), D0 = px(u0, v1, z0);
  const lc = o.left || shade(col, 0.85), rc = o.right || shade(col, 0.70);
  poly(ctx, [D, C, C0, D0], lc); poly(ctx, [C, B, B0, C0], rc);
  const g = ctx.createLinearGradient(D[0], D[1], B[0], B[1]);
  g.addColorStop(0, o.topL || shade(col, 1.07)); g.addColorStop(1, o.topR || shade(col, 0.96));
  poly(ctx, [A, B, C, D], g);
  if (!o.noStroke) {
    ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(D[0], D[1]); ctx.lineTo(D0[0], D0[1]); ctx.lineTo(C0[0], C0[1]); ctx.lineTo(B0[0], B0[1]);
    ctx.lineTo(B[0], B[1]); ctx.lineTo(A[0], A[1]); ctx.lineTo(D[0], D[1]); ctx.lineTo(C[0], C[1]); ctx.lineTo(B[0], B[1]);
    ctx.moveTo(C[0], C[1]); ctx.lineTo(C0[0], C0[1]); ctx.stroke();
  }
  if (!o.noHi) {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 1; ctx.beginPath();
    ctx.moveTo(D[0] + 0.5, D[1]); ctx.lineTo(A[0], A[1] + 0.5); ctx.lineTo(B[0] - 0.5, B[1]); ctx.stroke();
  }
}

function drawCyl(ctx, it) {
  const { r, z0, z1, col, o } = it, [cu, cv] = it.c;
  const [x, y] = px(cu, cv);
  const rx = r * 45.25, ry = r * 22.63, yb = y - z0, yt = y - z1;
  const g = ctx.createLinearGradient(x - rx, 0, x + rx, 0);
  g.addColorStop(0, shade(col, 0.98)); g.addColorStop(0.35, shade(col, 0.88)); g.addColorStop(1, shade(col, 0.62));
  ctx.beginPath(); ctx.moveTo(x - rx, yt); ctx.lineTo(x - rx, yb); ctx.ellipse(x, yb, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(x + rx, yt); ctx.closePath();
  ctx.fillStyle = g; ctx.fill();
  if (!o.noStroke) { ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); }
  const tg = ctx.createLinearGradient(x - rx, yt - ry, x + rx, yt + ry);
  tg.addColorStop(0, o.topL || shade(col, 1.1)); tg.addColorStop(1, o.topR || shade(col, 0.96));
  ctx.beginPath(); ctx.ellipse(x, yt, rx, ry, 0, 0, TAU); ctx.fillStyle = tg; ctx.fill();
  if (!o.noStroke) { ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke(); }
}

// bake sprite: fn(g) membangun objek; mengembalikan {c,x0,y0,w,h}
function bake(w, h, H, dir, n, fn, extraTop = 0) {
  const x0 = -h * HW - 22, x1 = w * HW + 22, y0 = -H - 22 - extraTop, y1 = (w + h) * HH + 18;
  const c = document.createElement('canvas');
  c.width = Math.ceil((x1 - x0) * SPR); c.height = Math.ceil((y1 - y0) * SPR);
  const ctx = c.getContext('2d');
  ctx.scale(SPR, SPR); ctx.translate(-x0, -y0);
  const g = makeG(ctx, dir, n);
  fn(g);
  g.flush();
  return { c, x0, y0, w: x1 - x0, h: y1 - y0 };
}

// ======================= TANAH =======================
const BOUNDS = { x: -1310, y: -210, w: 2620, h: 1650 };
const GB = { x: -1290, y: -4, w: 2580, h: 1432 };
const zoneOf = (i, j) => ZONES.find((z) => i >= z.x1 && i < z.x2 && j >= z.y1 && j < z.y2) || null;
const isDoor = (i, j) => ZONES.some((z) => (z.doors || []).some(([dx, dy]) => dx === i && dy === j));
function tileType(i, j) {
  if (j >= 38) return 'road';
  const z = zoneOf(i, j);
  if (z) return z.floor === 'tile' ? 'tile_' + z.id : z.floor;
  return floorAt(i, j);
}
const inGrid = (i, j) => i >= 0 && j >= 0 && i < GRID.w && j < GRID.h;

function diamond(c, i, j, pad = 0.7) {
  const [x, y] = px(i, j);
  c.beginPath(); c.moveTo(x, y - pad); c.lineTo(x + HW + pad, y + HH); c.lineTo(x, y + 2 * HH + pad); c.lineTo(x - HW - pad, y + HH); c.closePath();
}
// garis pada koordinat ubin (a,b dalam 0..1)
function tline(c, i, j, a0, b0, a1, b1, col, lw = 1, z = 0) {
  const p = px(i + a0, j + b0, z), q = px(i + a1, j + b1, z);
  c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke();
}
function tquad(c, i, j, a0, b0, a1, b1, fill) {
  const p = [px(i + a0, j + b0), px(i + a1, j + b0), px(i + a1, j + b1), px(i + a0, j + b1)];
  poly(c, p, fill);
}
// elips datar pada bidang tanah (u,v dalam koordinat grid mutlak)
function groundEll(c, gu, gv, rU, fill, a = 1) {
  const [x, y] = px(gu, gv);
  c.globalAlpha = a; ell(c, x, y, rU * 45.25, rU * 22.63, fill); c.globalAlpha = 1;
}

const FLOWER_COL = ['#FFFFFF', '#F5C542', '#F29BB8', '#B79BF2', '#FF8A5C'];
function paintGrass(c, i, j) {
  const r = hash(i, j, 1);
  const base = r < 0.42 ? '#7CC65A' : r < 0.78 ? '#76C055' : '#82CA5F';
  diamond(c, i, j); c.fillStyle = base; c.fill();
  // bercak terang / gelap
  const r2 = hash(i, j, 2);
  if (r2 < 0.22) groundEll(c, i + 0.3 + hash(i, j, 3) * 0.4, j + 0.3 + hash(i, j, 4) * 0.4, 0.28, '#A6DF7A', 0.5);
  else if (r2 < 0.38) groundEll(c, i + 0.3 + hash(i, j, 3) * 0.4, j + 0.3 + hash(i, j, 4) * 0.4, 0.3, '#5FA83E', 0.3);
  // rumput kecil
  const nt = hash(i, j, 5) < 0.55 ? 1 + ((hash(i, j, 6) * 3) | 0) : 0;
  for (let k = 0; k < nt; k++) {
    const [x, y] = px(i + 0.15 + hash(i, j, 10 + k) * 0.7, j + 0.15 + hash(i, j, 20 + k) * 0.7);
    c.strokeStyle = k % 2 ? '#4E9136' : '#97D872'; c.lineWidth = 1.3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 2.5, y + 1); c.lineTo(x - 3.5, y - 3); c.moveTo(x, y + 1); c.lineTo(x, y - 4.5); c.moveTo(x + 2.5, y + 1); c.lineTo(x + 3.5, y - 3); c.stroke();
  }
  if (hash(i, j, 7) < 0.09) {
    const n = 2 + ((hash(i, j, 8) * 3) | 0), col = FLOWER_COL[(hash(i, j, 9) * 5) | 0];
    for (let k = 0; k < n; k++) {
      const [x, y] = px(i + 0.2 + hash(i, j, 30 + k) * 0.6, j + 0.2 + hash(i, j, 40 + k) * 0.6);
      c.strokeStyle = '#4E9136'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + 2); c.lineTo(x, y); c.stroke();
      c.fillStyle = col; c.beginPath(); c.arc(x, y - 1, 2.1, 0, TAU); c.fill();
      c.fillStyle = col === '#F5C542' ? '#E8832A' : '#F5C542'; c.beginPath(); c.arc(x, y - 1, 0.9, 0, TAU); c.fill();
    }
  }
}
function paintPath(c, i, j) {
  const r = hash(i, j, 1);
  diamond(c, i, j); c.fillStyle = shade('#D9C49A', 0.96 + r * 0.08); c.fill();
  // paving 2 baris batu bergeser
  const off = (i + j) % 2 ? 0.25 : 0;
  tline(c, i, j, 0, 0.5, 1, 0.5, 'rgba(152,137,108,0.55)');
  tline(c, i, j, 0.5 + off, 0, 0.5 + off, 0.5, 'rgba(152,137,108,0.5)');
  tline(c, i, j, 0.25 - off, 0.5, 0.25 - off, 1, 'rgba(152,137,108,0.5)');
  tline(c, i, j, 0.75 - off, 0.5, 0.75 - off, 1, 'rgba(152,137,108,0.5)');
  groundEll(c, i + 0.3, j + 0.28, 0.12, '#F4EBDD', 0.35);
  if (hash(i, j, 3) < 0.25) groundEll(c, i + 0.7, j + 0.72, 0.1, '#B8A783', 0.5);
}
function paintPlaza(c, i, j) {
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? '#E7DBBD' : '#DFD1AE'; c.fill();
  tline(c, i, j, 0, 0.5, 1, 0.5, 'rgba(152,137,108,0.35)'); tline(c, i, j, 0.5, 0, 0.5, 1, 'rgba(152,137,108,0.35)');
  groundEll(c, i + 0.3, j + 0.3, 0.1, '#FFFFFF', 0.25);
}
function paintWood(c, i, j) {
  diamond(c, i, j); c.fillStyle = '#B07A46'; c.fill();
  for (let k = 0; k < 4; k++) {
    const r = hash(i, j, 50 + k);
    tquad(c, i, j, 0, k / 4, 1, (k + 1) / 4, shade('#B07A46', 0.94 + r * 0.12));
    if (r > 0.45) { const a = 0.2 + hash(i, j, 70 + k) * 0.6; tline(c, i, j, a, k / 4, a, (k + 1) / 4, 'rgba(110,70,36,0.6)'); }
  }
  for (let k = 1; k < 4; k++) tline(c, i, j, 0, k / 4, 1, k / 4, 'rgba(140,92,52,0.7)');
  if (hash(i, j, 3) < 0.08) groundEll(c, i + 0.5, j + 0.5, 0.05, '#7B5531', 0.7);
}
function paintCarpet(c, i, j) {
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? '#3E7CB1' : '#3A75A9'; c.fill();
  groundEll(c, i + 0.3, j + 0.3, 0.06, '#6FA6D4', 0.45); groundEll(c, i + 0.7, j + 0.7, 0.06, '#6FA6D4', 0.45);
}
function paintTile(c, i, j, id) {
  const pal = id === 'kantin' ? ['#F3E7CC', '#EBDDBC', 'rgba(150,120,80,0.35)']
    : id === 'toilet' ? ['#E0EEF5', '#D3E5EE', 'rgba(110,150,170,0.4)']
      : id === 'wudhu' ? ['#D8EAEE', '#C9DFE4', 'rgba(100,140,150,0.4)'] : ['#E9EEF2', '#DFE6EC', 'rgba(150,160,170,0.45)'];
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? pal[0] : pal[1]; c.fill();
  tline(c, i, j, 0, 0.5, 1, 0.5, pal[2]); tline(c, i, j, 0.5, 0, 0.5, 1, pal[2]);
  groundEll(c, i + 0.28, j + 0.28, 0.08, '#FFFFFF', 0.5);
}
function paintPrayer(c, i, j) {
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? '#3F8F5E' : '#3B8758'; c.fill();
  tline(c, i, j, 0, 0.5, 1, 0.5, 'rgba(255,255,255,0.07)'); tline(c, i, j, 0.5, 0, 0.5, 1, 'rgba(255,255,255,0.07)');
  groundEll(c, i + 0.5, j + 0.5, 0.1, '#6FBF8A', 0.35);
}
function paintCourt(c, i, j) {
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? '#4DA67C' : '#48A078'; c.fill();
  groundEll(c, i + 0.3, j + 0.3, 0.1, '#7CCBA0', 0.3);
}
function paintAsphalt(c, i, j, road) {
  const base = road ? '#4C525E' : '#5B6270';
  diamond(c, i, j); c.fillStyle = (i + j) % 2 ? base : shade(base, 1.05); c.fill();
  for (let k = 0; k < 4; k++) {
    const [x, y] = px(i + 0.1 + hash(i, j, 60 + k) * 0.8, j + 0.1 + hash(i, j, 80 + k) * 0.8);
    c.fillStyle = k % 2 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.14)'; c.fillRect(x, y, 2, 1.4);
  }
}

function buildGround() {
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = GB.w * S; cv.height = GB.h * S;
  const c = cv.getContext('2d');
  c.scale(S, S); c.translate(-GB.x, -GB.y);
  c.lineJoin = 'round';
  const N = GRID.w;

  // sisi pulau: tebing batu tinggi berlapis (bukan tanah tipis), deterministik via hash()
  const L = px(0, N), Bt = px(N, N), R = px(N, 0);
  const FH = 118, SEG = 160, LIP = 7;     // tinggi tebing di sudut depan, resolusi sepanjang sisi, tebal rumput
  const top = (f, k) => { // f=0: sisi kiri L->Bt (lebih terang), f=1: sisi kanan Bt->R (lebih gelap)
    const A = f ? Bt : L, B = f ? R : Bt, s = k / SEG;
    return [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s];
  };
  // kedalaman bawah: terbesar di sudut depan (Bt), menyusut dan bergerigi ke sudut belakang
  const depth = (f, k) => {
    const t = f ? 1 - k / SEG : k / SEG;
    const base = FH * (0.42 + 0.58 * Math.pow(t, 1.4));
    if (k === 0 || k === SEG) return base;
    const jag = (hash(k, 11 + f, 5) - 0.5) * 12 * (0.35 + 0.65 * t);
    const tooth = hash(k, 17 + f, 3) > 0.9 ? 4 + hash(k, 19 + f, 4) * 8 : 0;
    return Math.max(12, base + jag + tooth);
  };
  const at = (f, k, frac, wob = 0) => { const p = top(f, k); return [p[0], p[1] + depth(f, k) * frac + wob]; };
  const wob = (f, k, b) => Math.sin(k * 0.19 + b * 1.7 + f * 2.3) * 1.6 + (hash(k, 40 + b, f) - 0.5) * 2.4;
  const BANDS = [[0, 0.36], [0.36, 0.68], [0.68, 1]];
  const PAL = [['#B9AA94', '#A39279', '#8C7C66'], ['#8F7D68', '#7C6B58', '#675848']];
  // 3 pita lapisan batuan yang mengikuti sisi isometrik
  for (let f = 0; f < 2; f++) BANDS.forEach(([f0, f1], b) => {
    const w0 = (k) => (f0 > 0 ? wob(f, k, b) : 0), w1 = (k) => (f1 < 1 ? wob(f, k, b + 1) : 0);
    c.beginPath();
    for (let k = 0; k <= SEG; k++) { const [x, y] = at(f, k, f0, w0(k)); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
    for (let k = SEG; k >= 0; k--) { const [x, y] = at(f, k, f1, w1(k)); c.lineTo(x, y); }
    c.closePath(); c.fillStyle = PAL[f][b]; c.fill();
    if (f1 < 1) { // garis batas lapisan
      c.beginPath();
      for (let k = 0; k <= SEG; k++) { const [x, y] = at(f, k, f1, w1(k)); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
      c.strokeStyle = 'rgba(50,40,44,0.3)'; c.lineWidth = 1; c.stroke();
    }
  });
  // garis sudut depan (pertemuan dua sisi)
  c.strokeStyle = 'rgba(42,34,51,0.35)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(Bt[0], Bt[1]); c.lineTo(...at(0, SEG, 1)); c.stroke();
  // retakan gelap
  c.lineCap = 'round';
  for (let f = 0; f < 2; f++) for (let n = 0; n < 6; n++) {
    const k = 10 + Math.floor(hash(f, n, 50) * (SEG - 20));
    if (depth(f, k) < 70) continue;
    let [x, y] = at(f, k, 0.12 + hash(f, n, 51) * 0.4);
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 3; s++) {
      x += (hash(f * 10 + n, s, 52) - 0.5) * 6; y += 3 + hash(f * 10 + n, s, 53) * 3;
      c.lineTo(x, y);
    }
    c.strokeStyle = 'rgba(36,26,34,0.55)'; c.lineWidth = 1.1; c.stroke();
  }
  // bibir rumput di atas (bergerigi tipis)
  for (let f = 0; f < 2; f++) {
    c.beginPath();
    for (let k = 0; k <= SEG; k++) { const [x, y] = top(f, k); if (k) c.lineTo(x, y); else c.moveTo(x, y); }
    for (let k = SEG; k >= 0; k--) { const [x, y] = top(f, k); c.lineTo(x, y + LIP + hash(k, 80 + f, 1) * 4); }
    c.closePath(); c.fillStyle = f ? '#43762B' : '#5FA83E'; c.fill();
  }
  // semak lumut kecil di bawah bibir
  for (let f = 0; f < 2; f++) for (let k = 4; k < SEG - 4; k++) {
    if (hash(k, 60 + f, 2) > 0.07) continue;
    const [x, y] = top(f, k), ty = y + LIP + 2;
    c.fillStyle = hash(k, 61 + f, 3) < 0.5 ? '#5FA83E' : '#7CC65A';
    c.beginPath(); c.ellipse(x, ty, 5, 2.6, 0, 0, TAU); c.fill();
    c.strokeStyle = '#4E9136'; c.lineWidth = 1.2; c.beginPath();
    c.moveTo(x - 3, ty); c.lineTo(x - 4, ty - 4); c.moveTo(x, ty); c.lineTo(x, ty - 5); c.moveTo(x + 3, ty); c.lineTo(x + 4, ty - 3.5); c.stroke();
  }
  // akar menggantung dari bibir
  for (let f = 0; f < 2; f++) for (let k = 6; k < SEG - 6; k++) {
    if (hash(k, 70 + f, 4) > 0.03) continue;
    const len = 9 + hash(k, 72 + f, 5) * 12;
    if (depth(f, k) < LIP + len + 10) continue;
    const [x, y] = top(f, k), y0 = y + LIP - 1, sw = (hash(k, 74 + f, 6) - 0.5) * 6;
    c.strokeStyle = '#6B4A2E'; c.lineWidth = 1.7; c.beginPath();
    c.moveTo(x, y0); c.quadraticCurveTo(x + sw, y0 + len * 0.6, x + sw * 0.5, y0 + len); c.stroke();
    c.strokeStyle = '#8A6642'; c.lineWidth = 0.8; c.beginPath();
    c.moveTo(x + 1, y0); c.quadraticCurveTo(x + sw + 1, y0 + len * 0.6, x + sw * 0.5 + 1, y0 + len * 0.9); c.stroke();
  }
  // siluet bawah dan sisi luar
  c.strokeStyle = 'rgba(42,34,51,0.5)'; c.lineWidth = 1.5;
  c.beginPath(); c.moveTo(L[0], L[1]);
  for (let f = 0; f < 2; f++) for (let k = f ? 1 : 0; k <= SEG; k++) { const [x, y] = at(f, k, 1); c.lineTo(x, y); }
  c.lineTo(R[0], R[1]); c.stroke();

  // semua ubin, belakang ke depan
  for (let s = 0; s < 2 * N - 1; s++) {
    for (let i = Math.max(0, s - N + 1); i <= Math.min(N - 1, s); i++) {
      const j = s - i, t = tileType(i, j);
      if (t === 'grass') paintGrass(c, i, j);
      else if (t === 'path') paintPath(c, i, j);
      else if (t === 'plaza') paintPlaza(c, i, j);
      else if (t === 'wood') paintWood(c, i, j);
      else if (t === 'carpet') paintCarpet(c, i, j);
      else if (t.startsWith('tile_')) paintTile(c, i, j, t.slice(5));
      else if (t === 'prayer') paintPrayer(c, i, j);
      else if (t === 'court') paintCourt(c, i, j);
      else if (t === 'asphalt') paintAsphalt(c, i, j, false);
      else if (t === 'road') paintAsphalt(c, i, j, true);
      else paintGrass(c, i, j);
    }
  }

  // tepi jalan setapak: garis gelap halus ke rumput
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (tileType(i, j) !== 'path') continue;
    c.strokeStyle = 'rgba(120,100,70,0.55)'; c.lineWidth = 1.2;
    const [x, y] = px(i, j);
    const nb = (a, b) => !inGrid(a, b) || tileType(a, b) === 'grass';
    c.beginPath();
    if (nb(i, j - 1)) { c.moveTo(x, y); c.lineTo(x + HW, y + HH); }
    if (nb(i + 1, j)) { c.moveTo(x + HW, y + HH); c.lineTo(x, y + 2 * HH); }
    if (nb(i, j + 1)) { c.moveTo(x, y + 2 * HH); c.lineTo(x - HW, y + HH); }
    if (nb(i - 1, j)) { c.moveTo(x - HW, y + HH); c.lineTo(x, y); }
    c.stroke();
  }

  // bibir (curb) di tepi zona tanpa dinding
  const lipTypes = new Set(['plaza', 'court', 'asphalt', 'tile_wudhu']);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const t = tileType(i, j);
    if (!lipTypes.has(t)) continue;
    const diff = (a, b) => { if (!inGrid(a, b)) return true; const u = tileType(a, b); return u !== t && u !== 'path' && u !== 'road' && !(t === 'plaza' && u === 'plaza'); };
    const [x, y] = px(i, j);
    if (diff(i, j + 1)) { poly(c, [[x - HW, y + HH], [x, y + 2 * HH], [x, y + 2 * HH + 4], [x - HW, y + HH + 4]], '#B8A783'); tline(c, i, j, 0, 1, 1, 1, 'rgba(255,248,236,0.8)', 1.2); }
    if (diff(i + 1, j)) { poly(c, [[x, y + 2 * HH], [x + HW, y + HH], [x + HW, y + HH + 4], [x, y + 2 * HH + 4]], '#98896C'); tline(c, i, j, 1, 1, 1, 0, 'rgba(255,248,236,0.8)', 1.2); }
    if (diff(i, j - 1)) tline(c, i, j, 0, 0, 1, 0, 'rgba(120,100,70,0.7)', 1.2);
    if (diff(i - 1, j)) tline(c, i, j, 0, 1, 0, 0, 'rgba(120,100,70,0.7)', 1.2);
  }

  // lingkaran inlay plaza
  c.save(); c.globalAlpha = 0.55;
  const pc = px(20, 18);
  for (const [r, col, lw] of [[3.0, '#D9B27C', 5], [2.2, '#C99A5B', 2], [3.5, '#EBCFA0', 2]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.ellipse(pc[0], pc[1], r * 45.25, r * 22.63, 0, 0, TAU); c.stroke(); }
  c.restore();

  // sajadah di mushola (menghadap barat 'nw': ujung mihrab di sisi gx kecil)
  const rugs = [[26.7, 9, '#C9A24A']];
  for (const gx of [28, 30, 32]) for (const gy of [6.8, 7.8, 8.8, 9.8, 10.8]) if (!(gx === 32 && gy > 8.5 && gy < 10)) rugs.push([gx, gy, null]);
  const rugCols = ['#B04A4A', '#2F7F86', '#C7933A', '#7A4C9B', '#D9D2BC'];
  let ri = 0;
  for (const [gx, gy, forced] of rugs) {
    const col = forced || rugCols[(ri++ + (gx > 29 ? 2 : 0)) % rugCols.length];
    const u0 = gx - 0.62, u1 = gx + 0.62, v0 = gy - 0.3, v1 = gy + 0.3;
    poly(c, [px(u0, v0), px(u1, v0), px(u1, v1), px(u0, v1)], '#F4EBDD', 'rgba(42,34,51,0.3)', 1);
    const a = 0.07;
    poly(c, [px(u0 + a, v0 + a), px(u1 - a, v0 + a), px(u1 - a, v1 - a), px(u0 + a, v1 - a)], col);
    // pola mihrab (ujung barat)
    const cx = u0 + 0.38, [p1, p2, p3] = [px(cx, gy - 0.17), px(u0 + 0.12, gy), px(cx, gy + 0.17)];
    c.strokeStyle = 'rgba(255,240,200,0.85)'; c.lineWidth = 1.3; c.beginPath(); c.moveTo(p1[0], p1[1]); c.quadraticCurveTo(p2[0], p2[1], p3[0], p3[1]); c.stroke();
    const [m1, m2] = [px(u0 + 0.5, gy), px(u1 - 0.15, gy)]; c.strokeStyle = 'rgba(255,240,200,0.4)'; c.beginPath(); c.moveTo(m1[0], m1[1]); c.lineTo(m2[0], m2[1]); c.stroke();
  }

  // genangan wudhu
  for (const [gx, gy] of [[25.9, 14.3], [27.1, 14.5], [28.3, 14.2]]) { groundEll(c, gx, gy, 0.22, '#9ED8F5', 0.55); groundEll(c, gx - 0.05, gy - 0.05, 0.08, '#FFFFFF', 0.5); }

  // pintu: keset
  for (const z of ZONES) for (const [dx, dy] of z.doors || []) {
    const hr = (dx === z.x1 || dx === z.x2 - 1);
    const u0 = hr ? dx + 0.12 : dx + 0.1, u1 = hr ? dx + 0.88 : dx + 0.9, v0 = hr ? dy + 0.1 : dy + 0.2, v1 = hr ? dy + 0.9 : dy + 0.8;
    poly(c, [px(u0, v0), px(u1, v0), px(u1, v1), px(u0, v1)], '#8A5B34', 'rgba(42,34,51,0.35)', 1);
    for (let k = 1; k < 4; k++) { const f = k / 4; const p = hr ? [px(u0, v0 + (v1 - v0) * f), px(u1, v0 + (v1 - v0) * f)] : [px(u0 + (u1 - u0) * f, v0), px(u0 + (u1 - u0) * f, v1)]; c.strokeStyle = 'rgba(244,235,221,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]); c.stroke(); }
  }

  // garis parkir
  c.strokeStyle = 'rgba(255,255,255,0.88)'; c.lineWidth = 2; c.lineCap = 'butt';
  const seg = (u0, v0, u1, v1) => { const p = px(u0, v0), q = px(u1, v1); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
  for (const x of [26.5, 28.5, 30.5, 32.5]) seg(x, 29.5, x, 32.2);
  seg(26.5, 29.5, 32.5, 29.5);
  seg(32.5, 32.4, 32.5, 35.2); seg(34.5, 32.4, 34.5, 35.2); seg(32.5, 32.4, 34.5, 32.4);
  for (const x of [27, 28, 29, 30]) seg(x, 33.8, x, 35.3);
  seg(27, 35.3, 30, 35.3);
  // panah arah di parkiran
  { const p = px(31.5, 35.5); c.fillStyle = 'rgba(255,255,255,0.7)'; poly(c, [[p[0], p[1] - 6], [p[0] + 7, p[1]], [p[0] + 3, p[1]], [p[0] + 3, p[1] + 6], [p[0] - 3, p[1] + 6], [p[0] - 3, p[1]], [p[0] - 7, p[1]]], 'rgba(255,255,255,0.7)'); }

  // jalan raya: marka dan zebra cross di gerbang
  for (let i = 0; i < N; i++) {
    const [x, y] = px(i, 38); tline(c, i, 38, 0, 0, 1, 0, 'rgba(255,248,236,0.85)', 1.5);
    c.fillStyle = '#B8A783'; poly(c, [[x - HW, y + HH - 3], [x, y - 3], [x, y], [x - HW, y + HH]], '#B8A783');
  }
  c.strokeStyle = '#F5C542'; c.lineWidth = 2; c.setLineDash([14, 10]);
  { const p = px(0, 39), q = px(40, 39); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); }
  c.setLineDash([]);
  c.fillStyle = 'rgba(255,255,255,0.92)';
  for (let k = 0; k < 11; k++) {
    const u = 17.6 + k * 0.5;
    poly(c, [px(u, 38.12), px(u + 0.3, 38.12), px(u + 0.3, 39.88), px(u, 39.88)], 'rgba(255,255,255,0.92)');
  }

  // bayangan jatuh dinding (satu isian agar tidak bertumpuk)
  c.fillStyle = 'rgba(20,28,40,0.17)'; c.beginPath();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!isWall[j * N + i]) continue;
    const a = px(i + 0.2, j + 0.2), b = px(i + 0.8, j + 0.2), cc = px(i + 0.8, j + 0.8), d = px(i + 0.2, j + 0.8);
    const dx = 14, dy = 7;
    c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[0] + dx, b[1] + dy); c.lineTo(cc[0] + dx, cc[1] + dy); c.lineTo(d[0] + dx, d[1] + dy); c.lineTo(d[0], d[1]); c.lineTo(a[0], a[1]);
  }
  c.fill();
  return cv;
}

// ======================= DINDING =======================
const WALL_CAP = { kantor: '#F5CFA8', rapat: '#BFD8EE', toilet: '#C9E8F0', mushola: '#C9E8BE', kantin: '#F8E3A0' };
function buildWall(g, mask, zid) {
  const cap = WALL_CAP[zid] || '#F4EBDD';
  const a = 0.25, b = 0.75;
  const pieces = [[a, a, b, b]];
  if (mask & 1) pieces.push([a, 0, b, a]);   // utara (gy-1)
  if (mask & 2) pieces.push([b, a, 1, b]);   // timur (gx+1)
  if (mask & 4) pieces.push([a, b, b, 1]);   // selatan (gy+1)
  if (mask & 8) pieces.push([0, a, a, b]);   // barat (gx-1)
  g.shadow(0.05, 0.05, 0.95, 0.95, 0.18);
  for (const [u0, v0, u1, v1] of pieces) {
    g.box(u0 - 0.03, v0 - 0.03, u1 + 0.03, v1 + 0.03, 0, 5, '#B9B2A6', { noHi: true });
    g.box(u0, v0, u1, v1, 5, 15.5, '#F4EBDD', { noHi: true });
    g.box(u0 - 0.03, v0 - 0.03, u1 + 0.03, v1 + 0.03, 15.5, 18, cap);
  }
}

// ======================= OBJEK =======================
const woodC = '#B07A46', woodD = '#8A5B34', steel = '#C9CFD6', charcoal = '#3A3F48', white = '#F5F5F2';
const screenFill = (seed, lines = 3) => (c, W, H) => {
  const gr = c.createLinearGradient(0, H, W, 0); gr.addColorStop(0, '#3E86D9'); gr.addColorStop(1, '#8FD3F5');
  c.fillStyle = gr; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.8)';
  for (let k = 0; k < lines; k++) c.fillRect(1.5, H - 2.5 - k * (H / (lines + 0.6)), (0.3 + hash(seed, k) * 0.55) * W, 1.2);
};
const fill = (col, stroke) => (c, W, H) => { c.fillStyle = col; c.fillRect(0, 0, W, H); if (stroke) { c.strokeStyle = stroke; c.lineWidth = 1; c.strokeRect(0.5, 0.5, W - 1, H - 1); } };
const legs4 = (g, u0, v0, u1, v1, h, col, t = 0.07) => {
  g.box(u0, v0, u0 + t, v0 + t, 0, h, col); g.box(u1 - t, v0, u1, v0 + t, 0, h, col);
  g.box(u0, v1 - t, u0 + t, v1, 0, h, col); g.box(u1 - t, v1 - t, u1, v1, 0, h, col);
};
const MUG = (g, u, v, z, col) => { g.cyl(u, v, 0.07, z, z + 4.5, col); };

const K = {};
const LAYER0 = new Set(['chair', 'stool', 'bench', 'tap', 'court', 'flowerbed', 'pond']);

K.desk = { H: 44, build(g, o) {
  g.shadow(0.05, 0.08, 0.95, 0.92);
  g.box(0.1, 0.12, 0.9, 0.2, 0, 19, '#C9CFD6'); g.box(0.1, 0.8, 0.9, 0.88, 0, 19, '#C9CFD6');
  g.box(0.1, 0.2, 0.18, 0.8, 7, 19, '#B8BEC6');
  g.box(0.04, 0.05, 0.96, 0.95, 19, 22, white);
  g.box(0.5, 0.4, 0.62, 0.6, 22, 24, charcoal, { noHi: true });
  g.box(0.54, 0.46, 0.58, 0.54, 24, 28, charcoal, { noStroke: true });
  g.box(0.5, 0.18, 0.62, 0.82, 27, 40, '#2B303A');
  g.face('f', 0.62, 0.21, 0.79, 28.6, 38.4, screenFill(Math.round(o.gx * 7 + o.gy), 3));
  g.box(0.7, 0.28, 0.88, 0.68, 22, 23.2, '#E4E7EB');
  g.fn(0.7, 0.28, 0.88, 0.68, 23.2, 23.3, (c) => { c.strokeStyle = 'rgba(80,90,100,0.45)'; c.lineWidth = 0.8; for (let k = 1; k < 3; k++) { const p = g.P(0.7 + k * 0.06, 0.3, 23.3), q = g.P(0.7 + k * 0.06, 0.66, 23.3); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); } });
  g.box(0.74, 0.78, 0.82, 0.86, 22, 23.4, '#E4E7EB', { noStroke: true });
  g.box(0.2, 0.2, 0.4, 0.45, 22, 22.6, '#FFFFFF', { noStroke: true, noHi: true });
} };
// cangkir meja digambar dinamis: hilang sebentar saat pemiliknya sedang minum dari cangkir itu
const deskMug = (u, v, z, col) => (c, o, t, clock, info) => {
  if (info && info.mugAway && info.mugAway.has(o.gx + ',' + o.gy)) return;
  const n = o.w, rc = o.dir === 'nw' ? [n - u, n - v] : [u, v];
  drawCyl(c, { r: 0.07, z0: z, z1: z + 4.5, col, o: {}, c: rc });
};
K.desk.dyn = deskMug(0.3, 0.82, 22, '#E8832A');
K.bigdesk = { H: 56, build(g, o) {
  g.shadow(0.05, 0.1, 1.95, 1.9);
  g.box(0.3, 0.2, 1.75, 0.75, 0, 20, '#80532F'); g.box(0.3, 1.25, 1.75, 1.8, 0, 20, '#80532F');
  g.box(0.12, 0.25, 0.3, 1.75, 6, 20, '#6E4524');
  g.box(1.75 - 0.001, 0.2, 1.8, 0.75, 0, 0, '#000', { noStroke: true });
  g.box(0.1, 0.12, 1.9, 1.88, 20, 24, '#9A6234');
  g.fn(0.1, 0.12, 1.9, 1.88, 24, 24.1, (c) => { poly(c, [g.P(0.3, 0.3, 24), g.P(1.7, 0.3, 24), g.P(1.7, 1.7, 24), g.P(0.3, 1.7, 24)], 'rgba(60,30,12,0.35)'); });
  g.box(0.35, 0.35, 1.65, 1.65, 24, 24.6, '#4D3B52', { noStroke: true });
  // dua monitor menghadap kursi (+u)
  for (const vc of [0.72, 1.28]) {
    g.box(0.78, vc - 0.07, 0.9, vc + 0.07, 24.6, 26.5, charcoal, { noHi: true });
    g.box(0.8, vc - 0.28, 0.92, vc + 0.28, 28, 44, '#2B303A');
    g.face('f', 0.92, vc - 0.24, vc + 0.24, 29.8, 42.2, screenFill(vc * 10 + 3, 4));
  }
  g.box(1.55, 0.55, 1.8, 1.25, 24.6, 25.8, '#E4E7EB', { noStroke: true }); // keyboard dekat kursi supaya terjangkau tangan
  // pelat nama menghadap pengunjung (sisi -u)
  g.box(1.35, 0.25, 1.5, 0.95, 24.6, 29, '#D9A441');
  g.face('b', 1.35, 0.3, 0.9, 25.6, 28.2, (c, W, H) => { c.fillStyle = '#2E2A44'; c.fillRect(0, 0, W, H); c.fillStyle = '#FFE08A'; c.font = `800 ${H * 0.8}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(W / 2, H / 2); c.scale(1, -1); c.fillText('BUDI', 0, 0.5); c.restore(); });
  g.box(1.45, 1.3, 1.7, 1.65, 24.6, 28, '#F4EBDD', { noStroke: true });
  g.fn(1.0, 0.2, 1.5, 0.5, 24.6, 25, (c) => { poly(c, [g.P(1.0, 0.3, 24.6), g.P(1.3, 0.3, 24.6), g.P(1.3, 0.6, 24.6), g.P(1.0, 0.6, 24.6)], '#FFFFFF', 'rgba(42,34,51,0.25)', 0.8); });
  g.box(1.75, 0.25, 1.9, 1.75, 6, 20, '#6E4524', { noStroke: true });
} };
K.bigdesk.dyn = deskMug(1.55, 1.52, 24.6, '#3E86D9');
K.chair = { H: 52, build(g, o) {
  const ex = !!o.exec;
  if (ex) {
    g.shadow(0.08, 0.08, 0.92, 0.92);
    g.cyl(0.5, 0.5, 0.06, 0, 12, '#4A4F5A');
    g.box(0.14, 0.46, 0.86, 0.54, 1, 3.5, '#4A4F5A', { noStroke: true }); g.box(0.46, 0.14, 0.54, 0.86, 1, 3.5, '#4A4F5A', { noStroke: true });
    g.box(0.08, 0.08, 0.92, 0.92, 12, 16, '#E8832A');
    g.box(0.1, 0.04, 0.72, 0.16, 16, 23, charcoal); g.box(0.1, 0.84, 0.72, 0.96, 16, 23, charcoal);
    g.box(0.02, 0.12, 0.2, 0.88, 16, 42, charcoal);
    g.box(0.2, 0.18, 0.26, 0.82, 20, 38, '#E8832A', { noStroke: true });
    g.box(0.04, 0.26, 0.2, 0.74, 42, 50, charcoal);
  } else {
    g.shadow(0.15, 0.15, 0.85, 0.85);
    g.cyl(0.5, 0.5, 0.05, 0, 11, '#4A4F5A', { noStroke: true });
    g.box(0.22, 0.47, 0.78, 0.53, 1, 3, '#4A4F5A', { noStroke: true }); g.box(0.47, 0.22, 0.53, 0.78, 1, 3, '#4A4F5A', { noStroke: true });
    g.box(0.2, 0.2, 0.8, 0.8, 11, 14.5, '#E8832A');
    g.box(0.14, 0.2, 0.28, 0.8, 14.5, 30, charcoal);
  }
} };
K.kanban = { H: 54, build(g) {
  g.shadow(0.1, 0.1, 1.9, 0.9);
  g.box(0.12, 0.15, 0.28, 0.3, 0, 12, '#8A5B34'); g.box(1.72, 0.15, 1.88, 0.3, 0, 12, '#8A5B34');
  g.box(0.06, 0.1, 1.94, 0.3, 12, 46, '#C99A5B');
  g.face('r', 0.3, 0.14, 1.86, 15, 43, (c, W, H) => {
    c.fillStyle = '#FFF8EC'; c.fillRect(0, 0, W, H);
    const cols = [['#E5484D', 'TO DO'], ['#F5C542', 'DOING'], ['#5CC26B', 'DONE']];
    const cw = W / 3;
    cols.forEach(([col, txt], k) => {
      c.fillStyle = col; c.fillRect(k * cw + 1.5, H - 6, cw - 3, 4.5);
      c.fillStyle = 'rgba(42,34,51,0.15)'; c.fillRect(k * cw + cw - 0.5, 1, 0.8, H - 2);
      const nn = [3, 2, 3][k];
      for (let m = 0; m < nn; m++) {
        c.fillStyle = ['#FFE08A', '#FFB3C7', '#A8E6F0', '#C9F0A8'][(k + m) % 4];
        c.fillRect(k * cw + 3 + (m % 2) * 9, H - 14 - Math.floor(m / 1.2) * 6.4 - (m % 2) * 1, 8, 5.4);
        c.fillStyle = 'rgba(42,34,51,0.35)'; c.fillRect(k * cw + 4 + (m % 2) * 9, H - 12.4 - Math.floor(m / 1.2) * 6.4 - (m % 2) * 1, 5, 0.9);
      }
    });
  });
} };
K.dispenser = { H: 52, build(g) {
  g.shadow(0.2, 0.2, 0.8, 0.8);
  g.box(0.22, 0.22, 0.78, 0.78, 0, 22, '#E9EEF2');
  g.box(0.3, 0.3, 0.7, 0.7, 22, 24, '#C9CFD6', { noHi: true });
  g.cyl(0.5, 0.5, 0.2, 24, 44, '#8FD3F5');
  g.cyl(0.5, 0.5, 0.11, 44, 46, '#6FB8E8', { noStroke: true });
  g.face('f', 0.78, 0.36, 0.64, 10, 17, fill('#2E3440'));
  g.face('f', 0.78, 0.4, 0.48, 12, 15, fill('#3E86D9')); g.face('f', 0.78, 0.52, 0.6, 12, 15, fill('#E5484D'));
  g.face('r', 0.78, 0.4, 0.6, 14, 18, fill('#2E3440'));
} };
K.printer = { H: 42, build(g) {
  g.shadow(0.1, 0.1, 0.9, 0.9);
  g.box(0.12, 0.14, 0.88, 0.86, 0, 11, '#A07040');
  g.box(0.08, 0.1, 0.92, 0.9, 11, 22, '#D9DEE4');
  g.box(0.16, 0.16, 0.84, 0.84, 22, 25, '#EEF1F4');
  g.fn(0.55, 0.2, 0.85, 0.8, 25, 25.2, (c) => { poly(c, [g.P(0.5, 0.25, 25), g.P(0.82, 0.3, 25), g.P(0.82, 0.7, 25), g.P(0.5, 0.65, 25)], '#FFFFFF', 'rgba(42,34,51,0.3)', 0.8); });
  g.face('f', 0.92, 0.2, 0.8, 13, 20, fill('#B8BEC6'));
  g.face('f', 0.92, 0.55, 0.7, 16, 19, fill('#5CC26B')); g.face('f', 0.92, 0.25, 0.45, 15, 19, fill('#2E3440'));
  g.face('r', 0.9, 0.2, 0.8, 14, 20, fill('#B8BEC6'));
} };
K.bookshelf = { H: 48, build(g) {
  g.shadow(0.05, 0.1, 0.95, 0.9);
  g.box(0.1, 0.1, 0.9, 0.9, 0, 32, '#9A6234');
  g.box(0.12, 0.08, 0.92, 0.92, 31, 33, '#B07A46');
  const cols = ['#E5484D', '#3E86D9', '#F5C542', '#5CC26B', '#B79BF2', '#E8832A', '#FFFFFF'];
  g.face('f', 0.9, 0.14, 0.86, 3, 30, (c, W, H) => {
    c.fillStyle = '#5C3A1E'; c.fillRect(0, 0, W, H);
    for (let r = 0; r < 3; r++) {
      const y0 = 1 + r * 8.8; let x = 1.5;
      c.fillStyle = '#7B5531'; c.fillRect(0, y0 - 1, W, 1.2);
      let k = 0;
      while (x < W - 3) { const w = 2 + hash(r * 9 + k, 7) * 2.4, h = 5.4 + hash(r * 9 + k, 3) * 2.2; c.fillStyle = cols[((hash(r, k, 5) * 7) | 0)]; c.fillRect(x, y0, w, h); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(x + w - 0.6, y0, 0.6, h); x += w + 0.3; k++; }
    }
  });
  g.face('r', 0.9, 0.14, 0.86, 3, 30, (c, W, H) => { c.fillStyle = '#5C3A1E'; c.fillRect(0, 0, W, H); for (let r = 0; r < 3; r++) { c.fillStyle = '#7B5531'; c.fillRect(0, 1 + r * 8.8 - 1, W, 1.2); let x = 1.5, k = 0; while (x < W - 3) { const w = 2 + hash(r * 5 + k, 17) * 2.4; c.fillStyle = cols[((hash(r, k, 15) * 7) | 0)]; c.fillRect(x, 1 + r * 8.8, w, 5.5); x += w + 0.3; k++; } } });
} };
K.plant = { H: 62, variant: (o) => (o.gx * 3 + o.gy) % 3, build(g, o) {
  const v = (o.gx * 3 + o.gy) % 3;
  g.shadow(0.15, 0.15, 0.85, 0.85);
  const potCol = ['#C4553A', '#E9EEF2', '#B07A46'][v];
  g.cyl(0.5, 0.5, 0.3, 0, 13, potCol);
  g.fn(0.2, 0.2, 0.8, 0.8, 13, 40, (c) => {
    const [x, y] = g.P(0.5, 0.5, 13);
    ell(c, x, y, 12, 6, '#5C3A1E');
    const gc = ['#4E9A3A', '#5FA83E', '#3F8F4C'][v];
    if (v === 0) { // monstera
      for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.45; leaf(c, x, y - 1, 24 + (k % 2) * 6, a, 7.5, k % 2 ? gc : shade(gc, 1.12)); }
    } else if (v === 1) { // sansevieria
      for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.22; leaf(c, x + (k - 3) * 2, y - 1, 28 + hash(k, 2) * 10, a, 3.6, k % 2 ? '#3F8F4C' : '#6CB04A'); }
    } else { // pohon kecil bulat
      c.strokeStyle = '#7B5531'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 14); c.stroke();
      blob(c, x - 6, y - 20, 9, gc); blob(c, x + 6, y - 21, 9, shade(gc, 1.08)); blob(c, x, y - 29, 10, shade(gc, 1.15));
    }
  });
} };
K.sofa = { H: 44, build(g) {
  const col = '#3FA7A0';
  g.shadow(0.05, 0.1, 1.95, 0.95);
  g.box(0.1, 0.12, 1.9, 0.9, 0, 11, shade(col, 0.8));
  g.box(0.1, 0.6, 1.9, 0.9, 11, 28, col);
  g.box(0.1, 0.12, 0.34, 0.9, 11, 21, shade(col, 1.05)); g.box(1.66, 0.12, 1.9, 0.9, 11, 21, shade(col, 1.05));
  g.box(0.36, 0.14, 1.0, 0.6, 11, 16, shade(col, 1.18), { noHi: false }); g.box(1.0, 0.14, 1.64, 0.6, 11, 16, shade(col, 1.18));
  g.box(0.5, 0.64, 0.8, 0.88, 18, 25, '#FFE08A', { noStroke: false });
} };
K.meetingtable = { H: 44, build(g) {
  g.shadow(0.05, 0.05, 1.95, 2.95);
  legs4(g, 0.2, 0.2, 1.8, 2.8, 20, '#6E4524', 0.12);
  g.box(0.1, 0.1, 1.9, 2.9, 20, 24, '#C99A5B');
  g.box(0.2, 0.2, 1.8, 2.8, 24, 24.4, '#D7AC70', { noStroke: true, noHi: true });
  // laptop + kertas + gelas + mikrofon
  for (const [u, v] of [[0.55, 0.55], [0.55, 2.0], [1.45, 0.9], [1.45, 2.3]]) {
    g.box(u - 0.2, v - 0.18, u + 0.2, v + 0.18, 24.4, 25.2, '#D9DEE4', { noHi: true });
  }
  g.box(0.95, 1.3, 1.1, 1.7, 24.4, 28, '#3A3F48');
  for (const [u, v, c] of [[0.35, 1.3, '#FFFFFF'], [1.65, 1.5, '#E8832A'], [0.4, 2.55, '#3E86D9'], [1.6, 0.4, '#E5484D']]) MUG(g, u, v, 24.4, c);
  g.cyl(1.0, 1.0, 0.14, 24.4, 27, '#5CC26B', { noStroke: true });
} };
K.tv = { H: 56, build(g) {
  g.shadow(0.1, 0.0, 1.9, 0.4, 0.2);
  g.box(0.08, 0.02, 1.92, 0.16, 10, 46, '#1F2430');
  g.box(0.9, 0.0, 1.1, 0.04, 6, 12, '#5B6270', { noStroke: true });
  g.face('r', 0.16, 0.12, 1.88, 12, 44, (c, W, H) => {
    const gr = c.createLinearGradient(0, H, W, 0); gr.addColorStop(0, '#2E5FA8'); gr.addColorStop(1, '#6FB8F0');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.92)'; c.font = `800 ${H * 0.22}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle';
    c.save(); c.translate(4, H - 5); c.scale(1, -1); c.fillText('BRIEFING PAGI', 0, 0); c.restore();
    const bars = [0.35, 0.6, 0.45, 0.8, 0.7];
    bars.forEach((b, k) => { c.fillStyle = ['#F5C542', '#5CC26B', '#E8832A', '#FFFFFF', '#E5484D'][k]; c.fillRect(6 + k * (W - 14) / 5, 3, (W - 14) / 5 - 3, b * (H - 14)); });
  });
} };
K.toiletstall = { H: 46, build(g) {
  g.shadow(0.1, 0.1, 1.9, 1.9);
  g.box(0.06, 0.06, 0.16, 1.94, 0, 22, '#8FD3F5'); g.box(1.84, 0.06, 1.94, 1.94, 0, 22, '#8FD3F5');
  g.box(0.06, 0.06, 1.94, 0.16, 0, 22, '#7BC4EC');
  // toilet
  g.box(0.55, 0.22, 1.45, 0.6, 0, 20, '#F4F6F8');
  g.cyl(1.0, 0.98, 0.3, 0, 12, '#F4F6F8');
  g.fn(0.7, 0.7, 1.3, 1.3, 12, 12.2, (c) => { const [x, y] = g.P(1.0, 0.98, 12); ell(c, x, y, 9.5, 4.8, '#9ED8F5', 'rgba(42,34,51,0.35)', 1); });
  g.box(0.9, 0.08, 1.1, 0.22, 20, 22, '#8FD3F5', { noStroke: true });
  g.fn(0.2, 1.4, 1.8, 1.95, 0, 12, (c) => {});
  // pintu setengah tinggi
  g.box(0.16, 1.86, 1.84, 1.94, 0, 11, '#6FB8E8');
  g.face('r', 1.94, 0.5, 1.5, 3, 9, fill('#FFFFFF'));
  g.face('r', 1.94, 0.85, 1.15, 4, 8, (c, W, H) => { c.fillStyle = '#E5484D'; c.fillRect(0, 0, W, H); });
} };
K.sink = { H: 52, build(g) {
  g.shadow(0.05, 0.05, 0.95, 0.95);
  g.box(0.06, 0.12, 0.94, 0.88, 0, 18, '#F4F6F8');
  g.box(0.02, 0.08, 0.98, 0.92, 18, 21, '#E9EEF2');
  g.fn(0.2, 0.2, 0.8, 0.8, 21, 22, (c) => { const [x, y] = g.P(0.52, 0.5, 21); ell(c, x, y, 11, 5.6, '#BDEBFF', 'rgba(42,34,51,0.4)', 1); ell(c, x - 2, y - 1, 4, 2, '#FFFFFF'); });
  g.box(0.08, 0.46, 0.14, 0.54, 21, 30, '#C9CFD6', { noStroke: true }); g.box(0.08, 0.46, 0.3, 0.54, 28, 31, '#C9CFD6', { noStroke: true });
  g.box(0.0, 0.12, 0.05, 0.88, 28, 48, '#BDEBFF', { noStroke: false });
} };
K.mihrab = { H: 60, build(g) {
  g.shadow(0.0, 0.05, 0.6, 1.95, 0.22);
  g.box(0.0, 0.0, 0.34, 2.0, 0, 8, '#C9A24A');
  g.box(0.0, 0.02, 0.3, 1.98, 8, 50, '#EBDDB8');
  g.box(0.0, 0.0, 0.34, 2.0, 50, 54, '#C9A24A');
  g.face('f', 0.3, 0.06, 1.94, 8, 50, (c, W, H) => {
    const grd = c.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, '#F4EBDD'); grd.addColorStop(1, '#E2D0A6');
    c.fillStyle = grd; c.fillRect(0, 0, W, H);
    const cx = W / 2, nw = W * 0.34, sp = H * 0.52;
    c.beginPath(); c.moveTo(cx - nw, 0); c.lineTo(cx - nw, sp);
    c.bezierCurveTo(cx - nw, sp + H * 0.2, cx - nw * 0.4, sp + H * 0.34, cx, H * 0.97);
    c.bezierCurveTo(cx + nw * 0.4, sp + H * 0.34, cx + nw, sp + H * 0.2, cx + nw, sp);
    c.lineTo(cx + nw, 0); c.closePath();
    c.fillStyle = '#1F6B4A'; c.fill(); c.strokeStyle = '#C9A24A'; c.lineWidth = 2.2; c.stroke();
    c.beginPath(); c.moveTo(cx - nw * 0.7, 0); c.lineTo(cx - nw * 0.7, sp);
    c.bezierCurveTo(cx - nw * 0.7, sp + H * 0.15, cx - nw * 0.3, sp + H * 0.25, cx, H * 0.84);
    c.bezierCurveTo(cx + nw * 0.3, sp + H * 0.25, cx + nw * 0.7, sp + H * 0.15, cx + nw * 0.7, sp); c.lineTo(cx + nw * 0.7, 0);
    c.fillStyle = '#2E8B62'; c.fill();
    c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(cx, H * 0.7, 2.2, 0, TAU); c.fill();
    c.fillStyle = '#C9A24A'; for (let k = 0; k < 4; k++) c.fillRect(2 + k * (W - 6) / 3.2, H - 3, 3, 3);
    c.strokeStyle = '#C9A24A'; c.lineWidth = 1; c.strokeRect(1.5, 1.5, W - 3, H - 3);
  });
  g.box(0.02, 0.5, 0.2, 1.5, 54, 62, '#C9A24A', { noStroke: false });
} };
K.quranshelf = { H: 44, build(g) {
  g.shadow(0.05, 0.05, 0.95, 0.95);
  g.box(0.1, 0.1, 0.9, 0.9, 0, 24, '#7B5531');
  g.box(0.06, 0.06, 0.94, 0.94, 24, 27, '#9A6234');
  for (let k = 0; k < 3; k++) g.box(0.2 + k * 0.22, 0.3, 0.38 + k * 0.22, 0.7, 27, 33, ['#1F6B4A', '#2E8B62', '#C9A24A'][k], { noHi: true });
  g.face('f', 0.9, 0.14, 0.86, 3, 22, (c, W, H) => { c.fillStyle = '#4A2E18'; c.fillRect(0, 0, W, H); for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) { c.fillStyle = k % 3 === 0 ? '#C9A24A' : k % 3 === 1 ? '#1F6B4A' : '#2E8B62'; c.fillRect(1.5 + k * 2.7, 1 + r * 10, 2.2, 8); } c.fillStyle = '#7B5531'; c.fillRect(0, 9.5, W, 1.2); });
  g.face('r', 0.9, 0.14, 0.86, 3, 22, (c, W, H) => { c.fillStyle = '#4A2E18'; c.fillRect(0, 0, W, H); for (let r = 0; r < 2; r++) for (let k = 0; k < 7; k++) { c.fillStyle = k % 2 ? '#1F6B4A' : '#C9A24A'; c.fillRect(1.5 + k * 2.7, 1 + r * 10, 2.2, 8); } c.fillStyle = '#7B5531'; c.fillRect(0, 9.5, W, 1.2); });
} };
K.prayerclock = { H: 50, build(g) {
  g.shadow(0.1, 0.0, 1.9, 0.4, 0.15);
  g.box(0.04, 0.0, 1.96, 0.2, 12, 46, '#5C3A1E');
  g.box(0.1, 0.18, 1.9, 0.24, 14, 44, '#C9A24A', { noStroke: true, noHi: true });
} };
K.prayerclock.dyn = (c, o, t, clock, info) => {
  const pr = (info && info.prayer) || { subuh: '04:35', dzuhur: '11:55', ashar: '15:15', maghrib: '17:50', isya: '19:05' };
  const names = [['SUBUH', pr.subuh], ['DZUHUR', pr.dzuhur], ['ASHAR', pr.ashar], ['MAGHRIB', pr.maghrib], ['ISYA', pr.isya]];
  const mins = names.map(([, s]) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + m; });
  let cur = -1; for (let k = 0; k < 5; k++) if (clock >= mins[k]) cur = k;
  c.save(); faceT(c, 'v', 0.24, 0.12, 15);
  const W = 1.76 * TL, H = 28;
  c.fillStyle = '#12382B'; c.fillRect(0, 0, W, H);
  c.strokeStyle = '#C9A24A'; c.lineWidth = 1.4; c.strokeRect(1, 1, W - 2, H - 2);
  c.fillStyle = '#FFE08A'; c.font = `800 5px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.save(); c.translate(W / 2, H - 5); c.scale(1, -1); c.fillText('WAKTU SHOLAT', 0, 0); c.restore();
  const cw = (W - 6) / 5;
  names.forEach(([n, s], k) => {
    const x = 3 + k * cw;
    if (k === cur) { c.fillStyle = 'rgba(255,224,138,0.35)'; c.fillRect(x, 2, cw - 1, 15); }
    c.fillStyle = k === cur ? '#FFFFFF' : '#9FE0B8'; c.font = `800 2.9px ${FONT}`;
    c.save(); c.translate(x + cw / 2, 13); c.scale(1, -1); c.fillText(n, 0, 0); c.restore();
    c.fillStyle = k === cur ? '#FFE08A' : '#7CE6A6'; c.font = `800 4.3px ${FONT}`;
    c.save(); c.translate(x + cw / 2, 6); c.scale(1, -1); c.fillText(s, 0, 0); c.restore();
  });
  c.restore();
};
K.lamp = { H: 62, build(g) {
  g.shadow(0.25, 0.25, 0.75, 0.75, 0.25);
  g.cyl(0.5, 0.5, 0.18, 0, 4, '#C9A24A');
  g.cyl(0.5, 0.5, 0.04, 4, 40, '#8A6A2A', { noStroke: true });
  g.cyl(0.5, 0.5, 0.2, 40, 52, '#FFE08A');
  g.cyl(0.5, 0.5, 0.24, 52, 55, '#C9A24A'); g.cyl(0.5, 0.5, 0.1, 55, 60, '#C9A24A');
} };
K.tap = { H: 36, build(g) {
  g.shadow(0.15, 0.1, 0.85, 0.7, 0.2);
  g.box(0.12, 0.4, 0.88, 0.95, 0, 2.5, '#B8B2A6');
  g.box(0.2, 0.06, 0.8, 0.36, 0, 12, '#C6CACE');
  g.box(0.16, 0.04, 0.84, 0.4, 12, 15, '#E9EEF2');
  g.box(0.46, 0.2, 0.54, 0.36, 15, 22, '#C9CFD6', { noStroke: true });
  g.box(0.46, 0.2, 0.54, 0.52, 20, 23, '#C9CFD6', { noStroke: true });
  g.box(0.4, 0.18, 0.6, 0.3, 22, 25, '#3E86D9', { noStroke: true });
} };
K.tap.dyn = (c, o, t) => {
  const [x, y] = px(0.5, 0.52, 20);
  c.strokeStyle = 'rgba(160,220,250,0.85)'; c.lineWidth = 1.6; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + 11); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (let k = 0; k < 2; k++) { const f = (t * 1.6 + k * 0.5 + o.gx * 0.3) % 1; c.beginPath(); c.arc(x + (k ? 1 : -1), y + 3 + f * 9, 0.9, 0, TAU); c.fill(); }
  ell(c, x, y + 13.5, 3 + Math.sin(t * 6 + o.gx) * 0.6, 1.4, 'rgba(190,235,255,0.6)');
};
K.slipperrack = { H: 34, build(g) {
  g.shadow(0.08, 0.1, 0.92, 0.9);
  g.box(0.1, 0.12, 0.9, 0.88, 0, 22, '#9A6234');
  g.box(0.08, 0.1, 0.92, 0.9, 20, 23, '#B07A46');
  const sandals = ['#E5484D', '#3E86D9', '#F5C542', '#5CC26B', '#FFFFFF', '#E8832A'];
  for (const [side, pos] of [['f', 0.9], ['r', 0.9]]) {
    g.face(side, pos, 0.14, 0.86, 2, 20, (c, W, H) => {
      c.fillStyle = '#4A2E18'; c.fillRect(0, 0, W, H); c.fillStyle = '#7B5531'; c.fillRect(0, H / 2 - 0.6, W, 1.2);
      for (let r = 0; r < 2; r++) for (let k = 0; k < 4; k++) { c.fillStyle = sandals[(k + r * 2 + (side === 'f' ? 0 : 3)) % 6]; rrect(c, 2 + k * (W - 3) / 4, 1.5 + r * (H / 2), (W - 3) / 4 - 2, 4, 1.5); c.fill(); }
    });
  }
  for (let k = 0; k < 3; k++) g.box(0.2 + k * 0.22, 0.3, 0.36 + k * 0.22, 0.55, 23, 25, sandals[k + 1], { noHi: true });
} };
K.counter = { H: 62, build(g) {
  g.shadow(0.0, 0.05, 1.0, 4.95);
  g.box(0.08, 0.08, 0.92, 4.92, 0, 17, '#B07A46');
  g.face('f', 0.92, 0.2, 4.8, 3, 15, (c, W, H) => { c.fillStyle = '#8A5B34'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,0.12)'; for (let k = 1; k < 5; k++) c.fillRect(k * W / 5 - 0.5, 0, 1, H); c.fillStyle = '#E8832A'; c.fillRect(0, H - 3, W, 3); });
  g.box(0.02, 0.02, 1.0, 4.98, 17, 21, '#F4EBDD');
  const foods = [['#FFFFFF', '#F4EBDD'], ['#C98A4B', '#E0A862'], ['#5CC26B', '#3F8F4C'], ['#E5484D', '#B8302F'], ['#F5C542', '#E8A82A']];
  foods.forEach(([f1, f2], k) => {
    const v0 = 0.25 + k * 0.92;
    g.box(0.2, v0, 0.82, v0 + 0.72, 21, 23.4, '#C9CFD6', { noHi: true });
    g.fn(0.2, v0, 0.82, v0 + 0.72, 23.4, 25.5, (c) => { const [x, y] = g.P(0.51, v0 + 0.36, 23.5); ell(c, x, y, 11, 5.6, f2); ell(c, x - 1, y - 1.4, 8, 3.6, f1); ell(c, x - 3, y - 2, 2.4, 1.2, 'rgba(255,255,255,0.7)'); });
  });
  // kaca pelindung
  g.box(0.1, 0.1, 0.16, 4.9, 28, 40, 'rgba(0,0,0,0)', { noStroke: true, noHi: true, left: 'rgba(190,235,255,0.22)', right: 'rgba(190,235,255,0.3)', topL: 'rgba(255,255,255,0.4)', topR: 'rgba(255,255,255,0.3)' });
  for (let k = 0; k < 6; k++) g.box(0.1, 0.08 + k * 0.97, 0.16, 0.18 + k * 0.97, 21, 40, '#C9CFD6', { noStroke: true });
  g.box(0.08, 0.08, 0.2, 4.92, 38, 40.5, '#C9CFD6');
} };
K.coffeemachine = { H: 54, build(g) {
  g.shadow(0.08, 0.08, 0.92, 0.92);
  g.box(0.1, 0.12, 0.9, 0.88, 0, 16, '#8A5B34');
  g.box(0.14, 0.16, 0.86, 0.84, 16, 40, '#2E3440');
  g.box(0.1, 0.12, 0.9, 0.88, 40, 44, '#C4553A');
  g.face('f', 0.86, 0.22, 0.78, 20, 36, (c, W, H) => { c.fillStyle = '#3A3F48'; c.fillRect(0, 0, W, H); c.fillStyle = '#5CC26B'; c.fillRect(2, H - 5, 3, 2); c.fillStyle = '#E5484D'; c.fillRect(7, H - 5, 3, 2); c.fillStyle = '#F5C542'; c.fillRect(12, H - 5, 3, 2); c.fillStyle = '#6E4524'; c.fillRect(W / 2 - 2, 0, 4, H * 0.45); });
  g.face('r', 0.88, 0.2, 0.8, 22, 36, (c, W, H) => { c.fillStyle = '#C4553A'; c.fillRect(0, 0, W, 4); c.fillStyle = '#FFE08A'; c.font = `800 5px ${FONT}`; c.textAlign = 'center'; c.save(); c.translate(W / 2, H - 6); c.scale(1, -1); c.fillText('KOPI', 0, 0); c.restore(); });
  g.cyl(0.8, 0.5, 0.1, 16, 21, '#FFFFFF', { noStroke: false });
} };
K.coffeemachine.dyn = (c, o, t) => {
  const [x, y] = px(0.5, 0.5, 46);
  for (let k = 0; k < 3; k++) { const f = (t * 0.5 + k / 3) % 1; c.fillStyle = `rgba(255,255,255,${0.5 * (1 - f)})`; c.beginPath(); c.arc(x + Math.sin(t * 2 + k * 2) * 2, y - f * 14, 2 + f * 2.6, 0, TAU); c.fill(); }
};
K.fridge = { H: 58, build(g) {
  g.shadow(0.08, 0.08, 0.92, 0.92);
  g.box(0.1, 0.12, 0.9, 0.88, 0, 46, '#E9EEF2');
  g.box(0.1, 0.12, 0.9, 0.88, 28, 29, '#B8BEC6', { noStroke: true, noHi: true });
  g.face('f', 0.9, 0.18, 0.82, 4, 24, (c, W, H) => { c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, 0, W, H); c.fillStyle = '#C9CFD6'; for (let k = 0; k < 5; k++) c.fillRect(2, 2 + k * 4, W - 4, 1.4); });
  g.face('r', 0.88, 0.14, 0.86, 30, 44, (c, W, H) => { c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 0, W, H); c.fillStyle = '#FFE08A'; c.fillRect(4, 4, 5, 5); c.fillStyle = '#FFB3C7'; c.fillRect(11, 7, 5, 5); c.fillStyle = '#A8E6F0'; c.fillRect(W - 10, 4, 5, 5); });
} };
K.roundtable = { H: 40, build(g) {
  g.shadow(0.08, 0.08, 0.92, 0.92);
  g.cyl(0.5, 0.5, 0.07, 0, 18, '#8A5B34');
  g.cyl(0.5, 0.5, 0.17, 0, 3, '#6E4524', { noStroke: true });
  g.cyl(0.5, 0.5, 0.44, 18, 22, '#F4EBDD');
  g.fn(0.2, 0.2, 0.8, 0.8, 22, 30, (c) => { const [x, y] = g.P(0.5, 0.5, 22); ell(c, x, y, 9, 4.5, '#E8832A'); ell(c, x, y - 1, 7, 3.2, '#F5C542'); const [a, b] = g.P(0.28, 0.6, 22); ell(c, a, b - 1, 5, 2.5, '#FFFFFF', 'rgba(42,34,51,0.3)', 0.8); const [d, e] = g.P(0.72, 0.4, 22); ell(c, d, e - 1, 5, 2.5, '#FFFFFF', 'rgba(42,34,51,0.3)', 0.8); });
} };
K.stool = { H: 26, build(g) {
  g.shadow(0.2, 0.2, 0.8, 0.8);
  g.cyl(0.5, 0.5, 0.05, 0, 10, '#8A8F99', { noStroke: true });
  g.cyl(0.5, 0.5, 0.15, 0, 2, '#6B707A', { noStroke: true });
  g.cyl(0.5, 0.5, 0.25, 10, 14, '#3FA7A0');
} };
K.vending = { H: 58, build(g) {
  g.shadow(0.08, 0.08, 0.92, 0.92);
  g.box(0.12, 0.12, 0.9, 0.88, 0, 46, '#C4553A');
  g.face('f', 0.9, 0.18, 0.64, 18, 42, (c, W, H) => {
    c.fillStyle = '#1F2430'; c.fillRect(0, 0, W, H);
    const cols = ['#E5484D', '#F5C542', '#3E86D9', '#5CC26B', '#E8832A', '#FFFFFF'];
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { c.fillStyle = cols[(r * 3 + k) % 6]; rrect(c, 1.5 + k * (W - 3) / 4, H - 6 - r * 5.6, (W - 3) / 4 - 1.2, 4.2, 1); c.fill(); }
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.beginPath(); c.moveTo(0, 0); c.lineTo(W * 0.5, H); c.lineTo(W * 0.7, H); c.lineTo(W * 0.2, 0); c.fill();
  });
  g.face('f', 0.9, 0.7, 0.84, 18, 42, (c, W, H) => { c.fillStyle = '#2E3440'; c.fillRect(0, 0, W, H); c.fillStyle = '#5CC26B'; c.fillRect(1.5, H - 5, W - 3, 3); c.fillStyle = '#B8BEC6'; for (let k = 0; k < 6; k++) c.fillRect(1.6 + (k % 2) * 3, H - 11 - Math.floor(k / 2) * 3, 2, 2); });
  g.face('f', 0.9, 0.2, 0.7, 4, 14, (c, W, H) => { c.fillStyle = '#12161F'; rrect(c, 3, 2, W - 6, H - 4, 2); c.fill(); });
  g.face('f', 0.9, 0.3, 0.6, 43, 46, fill('#FFE08A'));
  g.face('r', 0.88, 0.14, 0.86, 28, 40, (c, W, H) => { c.fillStyle = '#E8832A'; c.beginPath(); c.arc(W / 2, H / 2, H * 0.4, 0, TAU); c.fill(); c.fillStyle = '#FFF8EC'; c.font = `800 ${H * 0.34}px ${FONT}`; c.textAlign = 'center'; c.save(); c.translate(W / 2, H / 2); c.scale(1, -1); c.fillText('SNACK', 0, 2); c.restore(); });
} };
K.fountain = { H: 70, build(g) {
  g.shadow(0.0, 0.0, 2.0, 2.0, 0.25);
  g.cyl(1, 1, 0.97, 0, 11, '#CFC8BC');
  g.fn(0.1, 0.1, 1.9, 1.9, 11, 12, (c) => {
    const [x, y] = g.P(1, 1, 11), rx = 0.8 * 45.25, ry = 0.8 * 22.63;
    ell(c, x, y, rx, ry, '#8F887C', 'rgba(42,34,51,0.35)', 1.2);
    c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.clip();
    const gr = c.createLinearGradient(x - rx, y - ry, x + rx, y + ry); gr.addColorStop(0, '#6FCBF3'); gr.addColorStop(1, '#4FB8E8');
    c.fillStyle = gr; c.beginPath(); c.ellipse(x, y + 2.6, rx, ry, 0, 0, TAU); c.fill();
    c.restore();
  });
  g.cyl(1, 1, 0.2, 10, 26, '#E2D8C3');
  g.cyl(1, 1, 0.55, 22, 27, '#D9C49A');
  g.fn(0.4, 0.4, 1.6, 1.6, 27, 28, (c) => { const [x, y] = g.P(1, 1, 27); ell(c, x, y, 0.42 * 45.25, 0.42 * 22.63, '#5BC0EE'); });
  g.cyl(1, 1, 0.1, 27, 38, '#E2D8C3');
  g.fn(0.8, 0.8, 1.2, 1.2, 38, 46, (c) => { const [x, y] = g.P(1, 1, 38); blob(c, x, y - 3, 5, '#F4EBDD'); });
} };
K.fountain.dyn = (c, o, t) => {
  const [cx, cy] = px(1, 1, 44);
  // riak di kolam
  for (let k = 0; k < 3; k++) { const f = (t * 0.4 + k / 3) % 1; c.strokeStyle = `rgba(255,255,255,${0.55 * (1 - f)})`; c.lineWidth = 1.2; const [x, y] = px(1, 1, 11); c.beginPath(); c.ellipse(x, y + 2, 14 + f * 22, 7 + f * 11, 0, 0, TAU); c.stroke(); }
  // pancuran
  c.fillStyle = 'rgba(190,235,255,0.95)';
  for (let k = 0; k < 14; k++) {
    const f = (t * 0.9 + k / 14) % 1, a = (k / 14) * TAU + 0.4;
    const R = 24 * f, x = cx + Math.cos(a) * R * 0.9, y = cy + 6 + Math.sin(a) * R * 0.45 + (-30 * f * (1 - f) * 1.5) + f * f * 28;
    c.beginPath(); c.arc(x, y, 1.5 + (1 - f) * 0.7, 0, TAU); c.fill();
  }
  c.strokeStyle = 'rgba(190,235,255,0.9)'; c.lineWidth = 2.4; c.lineCap = 'round';
  c.beginPath(); c.moveTo(cx, cy + 6); c.lineTo(cx, cy - 8 - Math.sin(t * 5) * 2); c.stroke();
  for (let k = 0; k < 5; k++) { const f = (t * 1.2 + k / 5) % 1; c.fillStyle = `rgba(255,255,255,${1 - f})`; c.beginPath(); c.arc(cx + Math.sin(k * 5 + t) * 2, cy - 8 - f * 8, 1.6, 0, TAU); c.fill(); }
};
K.clocktower = { H: 160, build(g) {
  g.shadow(-0.1, -0.1, 1.1, 1.1, 0.32);
  g.box(0.02, 0.02, 0.98, 0.98, 0, 10, '#9D978D');
  g.box(0.14, 0.14, 0.86, 0.86, 10, 34, '#B9B2A6');
  g.box(0.1, 0.1, 0.9, 0.9, 34, 38, '#9D978D');
  g.box(0.2, 0.2, 0.8, 0.8, 38, 82, '#F4EBDD');
  g.box(0.16, 0.16, 0.84, 0.84, 82, 86, '#C9A24A');
  g.box(0.0, 0.0, 1.0, 1.0, 86, 130, '#F4EBDD');
  g.box(-0.04, -0.04, 1.04, 1.04, 130, 136, '#C9A24A');
  g.face('r', 0.2, 0.26, 0.74, 44, 78, (c, W, H) => { c.fillStyle = '#8A6A2A'; c.fillRect(0, 0, W, H); });
  g.fn(0, 0, 1, 1, 136, 170, (c) => {
    const a = g.P(-0.04, -0.04, 136), b = g.P(1.04, -0.04, 136), cc = g.P(1.04, 1.04, 136), d = g.P(-0.04, 1.04, 136), top = g.P(0.5, 0.5, 168);
    poly(c, [d, cc, top], '#C4553A', INK); poly(c, [cc, b, top], '#9A412B', INK);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1; c.beginPath(); c.moveTo(d[0] + 2, d[1] - 1); c.lineTo(top[0], top[1] + 2); c.stroke();
    c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(top[0], top[1] - 4, 3.2, 0, TAU); c.fill(); c.strokeStyle = INK; c.stroke();
    c.strokeStyle = '#8A6A2A'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(top[0], top[1] - 6); c.lineTo(top[0], top[1] - 14); c.stroke();
  });
} };
function clockFace(c, W, H, clock, glow) {
  const r = Math.min(W, H) * 0.5 - 2, cx = W / 2, cy = H / 2;
  c.fillStyle = '#C9A24A'; c.beginPath(); c.arc(cx, cy, r + 2.5, 0, TAU); c.fill();
  c.strokeStyle = INK; c.lineWidth = 1; c.stroke();
  c.fillStyle = glow ? '#FFF1C0' : '#FFFDF6'; c.beginPath(); c.arc(cx, cy, r, 0, TAU); c.fill();
  c.strokeStyle = '#5B3A1E'; c.lineWidth = 1; c.stroke();
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU, l = k % 3 === 0 ? 3.4 : 1.8; c.strokeStyle = '#3B2A1A'; c.lineWidth = k % 3 === 0 ? 1.7 : 1; c.beginPath(); c.moveTo(cx + Math.sin(a) * (r - 1.2), cy + Math.cos(a) * (r - 1.2)); c.lineTo(cx + Math.sin(a) * (r - 1.2 - l), cy + Math.cos(a) * (r - 1.2 - l)); c.stroke(); }
  const m = clock % 60, h = (clock / 60) % 12;
  const hand = (ang, len, lw, col) => { c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.sin(ang) * len, cy + Math.cos(ang) * len); c.stroke(); };
  hand(Math.PI - h / 12 * TAU, r * 0.5, 2.4, '#3B2A1A');
  hand(Math.PI - m / 60 * TAU, r * 0.78, 1.6, '#3B2A1A');
  c.fillStyle = '#E5484D'; c.beginPath(); c.arc(cx, cy, 1.7, 0, TAU); c.fill();
}
K.clocktower.dyn = (c, o, t, clock) => {
  // dua wajah jam (SE dan SW)
  c.save(); faceT(c, 'u', 1.0, 1.0, 92); c.translate(3, 0); clockFace(c, TL - 6, 36, clock, false); c.restore();
  c.save(); faceT(c, 'v', 1.0, 0.0, 92); c.translate(3, 0); clockFace(c, TL - 6, 36, clock, false); c.restore();
  // papan digital di batang menara
  const hh = String(Math.floor(clock / 60) % 24).padStart(2, '0'), mm = String(Math.floor(clock % 60)).padStart(2, '0');
  for (const pl of ['u', 'v']) {
    c.save();
    if (pl === 'u') faceT(c, 'u', 0.8, 0.72, 52); else faceT(c, 'v', 0.8, 0.28, 52);
    const W = 0.56 * TL, H = 10;
    c.fillStyle = '#1B1F2A'; c.fillRect(0, 0, W, H); c.strokeStyle = '#C9A24A'; c.lineWidth = 1; c.strokeRect(0.5, 0.5, W - 1, H - 1);
    c.fillStyle = '#FFB84A'; c.font = `800 6.4px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.save(); c.translate(W / 2, H / 2 - 0.5); c.scale(1, -1); c.fillText(hh + ':' + mm, 0, 0.5); c.restore();
    c.restore();
  }
};
K.flagpole = { H: 150, build(g) {
  g.shadow(0.15, 0.15, 0.85, 0.85, 0.25);
  g.cyl(0.5, 0.5, 0.3, 0, 6, '#B9B2A6'); g.cyl(0.5, 0.5, 0.18, 6, 10, '#9D978D');
  g.cyl(0.5, 0.5, 0.035, 10, 118, '#E9EEF2', { noStroke: false });
  g.fn(0.4, 0.4, 0.6, 0.6, 118, 124, (c) => { const [x, y] = g.P(0.5, 0.5, 120); blob(c, x, y, 3.2, '#FFD34D', 3.2); });
} };
K.flagpole.dyn = (c, o, t) => {
  const [x0, y0] = px(0.5, 0.5, 112);
  const W = 30, Hh = 19, N = 10;
  const pt = (f, e) => { const amp = f * 3.4; return [x0 + 1 + f * W, y0 + e * Hh + Math.sin(t * 4 + f * 6) * amp + f * 1.5]; };
  for (let half = 0; half < 2; half++) {
    c.beginPath();
    const e0 = half * 0.5, e1 = e0 + 0.5;
    for (let k = 0; k <= N; k++) { const p = pt(k / N, e0); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
    for (let k = N; k >= 0; k--) { const p = pt(k / N, e1); c.lineTo(p[0], p[1]); }
    c.closePath(); c.fillStyle = half ? '#FFFFFF' : '#D8262F'; c.fill();
  }
  c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath();
  for (let k = 0; k <= N; k++) { const p = pt(k / N, 0); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); }
  for (let k = 0; k <= N; k++) { const p = pt(1 - k / N, 1); c.lineTo(p[0], p[1]); }
  c.closePath(); c.stroke();
  // sedikit bayangan lipatan
  c.fillStyle = 'rgba(0,0,0,0.07)';
  for (let k = 1; k < N; k += 3) { const a = pt(k / N, 0), b = pt((k + 1) / N, 0), d = pt((k + 1) / N, 1), e = pt(k / N, 1); poly(c, [a, b, d, e], 'rgba(0,0,0,0.07)'); }
};
K.bench = { H: 38, build(g) {
  g.shadow(0.1, 0.0, 0.9, 1.0, 0.25);
  g.box(0.2, 0.05, 0.7, 0.14, 0, 10, '#6B707A'); g.box(0.2, 0.86, 0.7, 0.95, 0, 10, '#6B707A');
  g.box(0.24, 0.02, 0.74, 0.98, 10, 13, '#B07A46');
  g.box(0.16, 0.04, 0.26, 0.96, 13, 27, '#9A6234');
  g.box(0.14, 0.04, 0.2, 0.96, 18, 20, '#B07A46', { noStroke: true });
  g.box(0.2, 0.0, 0.7, 0.06, 13, 19, '#6B707A', { noStroke: true }); g.box(0.2, 0.94, 0.7, 1.0, 13, 19, '#6B707A', { noStroke: true });
} };
K.lamppost = { H: 78, build(g) {
  g.shadow(0.2, 0.2, 0.8, 0.8, 0.25);
  g.cyl(0.5, 0.5, 0.14, 0, 5, '#3A3F48'); g.cyl(0.5, 0.5, 0.05, 5, 38, '#3A3F48', { noStroke: true });
  g.cyl(0.5, 0.5, 0.1, 36, 38, '#C9A24A', { noStroke: true });
  g.cyl(0.5, 0.5, 0.16, 38, 49, '#FFF2C0');
  g.cyl(0.5, 0.5, 0.2, 49, 52, '#3A3F48'); g.cyl(0.5, 0.5, 0.07, 52, 56, '#3A3F48');
} };
K.pond = { H: 18, build(g) {
  g.shadow(0.0, 0.0, 3.0, 3.0, 0.2);
  g.fn(0, 0, 3, 3, 0, 4, (c) => {
    const ring = (rad, z) => { c.beginPath(); for (let k = 0; k <= 36; k++) { const a = k / 36 * TAU, r = rad * (1 + 0.07 * Math.sin(a * 3 + 0.6) + 0.04 * Math.cos(a * 2)); const p = g.P(1.5 + Math.cos(a) * r, 1.5 + Math.sin(a) * r, z); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.closePath(); };
    ring(1.48, 0); c.fillStyle = '#8F887C'; c.fill();
    ring(1.48, 5); c.fillStyle = '#CFC8BC'; c.fill(); c.strokeStyle = INK; c.lineWidth = 1.3; c.stroke();
    ring(1.3, 5); c.fillStyle = '#9D978D'; c.fill();
    c.save(); ring(1.3, 5); c.clip();
    ring(1.28, 2.5); const gr = c.createLinearGradient(...g.P(0, 0, 0), ...g.P(3, 3, 0)); gr.addColorStop(0, '#6FCBF3'); gr.addColorStop(0.55, '#4FB8E8'); gr.addColorStop(1, '#3FA6D8');
    c.fillStyle = gr; c.fill(); c.restore();
    // bata rim
    for (let k = 0; k < 24; k++) { const a = k / 24 * TAU + 0.1, r = 1.4 * (1 + 0.07 * Math.sin(a * 3 + 0.6) + 0.04 * Math.cos(a * 2)); const p = g.P(1.5 + Math.cos(a) * r, 1.5 + Math.sin(a) * r, 5); c.fillStyle = k % 2 ? 'rgba(255,255,255,0.3)' : 'rgba(120,110,95,0.25)'; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, TAU); c.fill(); }
    // teratai
    for (const [u, v, f] of [[1.0, 1.9, 0], [2.1, 1.0, 1], [1.75, 2.1, 0]]) { const p = g.P(u, v, 2.5); ell(c, p[0], p[1], 7.5, 3.8, '#4E9A3A', 'rgba(42,34,51,0.35)', 1); ell(c, p[0] - 2, p[1] - 1, 3, 1.4, '#7CC65A'); if (f) { ell(c, p[0] + 1, p[1] - 2, 3, 2.2, '#F29BB8'); ell(c, p[0] + 1, p[1] - 3, 1.4, 1.2, '#FFE08A'); } }
  });
} };
K.pond.dyn = (c, o, t) => {
  const W = (u, v) => px(u, v, 2.5);
  // kilau air
  for (let k = 0; k < 7; k++) {
    const a = 0.5 + 0.5 * Math.sin(t * 2.2 + k * 1.7); const [x, y] = W(0.8 + hash(k, 1) * 1.5, 0.8 + hash(k, 2) * 1.5);
    c.strokeStyle = `rgba(255,255,255,${0.25 + 0.6 * a})`; c.lineWidth = 1.2; c.lineCap = 'round'; c.beginPath(); c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.stroke();
  }
  // ikan koi
  for (let k = 0; k < 3; k++) {
    const sp = 0.35 + k * 0.1, a = t * sp + k * 2.2, R = 0.65 + 0.1 * k;
    const u = 1.5 + Math.cos(a) * R * (1 + 0.2 * Math.sin(a * 2)), v = 1.5 + Math.sin(a) * R * 0.9;
    const u2 = 1.5 + Math.cos(a + 0.05) * R, v2 = 1.5 + Math.sin(a + 0.05) * R * 0.9;
    const p = W(u, v), q = W(u2, v2), ang = Math.atan2(q[1] - p[1], q[0] - p[0]);
    c.save(); c.translate(p[0], p[1] + 1); c.rotate(ang);
    c.fillStyle = 'rgba(30,60,90,0.18)'; c.beginPath(); c.ellipse(-1, 2, 6, 2.4, 0, 0, TAU); c.fill();
    const wag = Math.sin(t * 8 + k) * 1.4;
    c.fillStyle = k === 1 ? '#FFFFFF' : '#FF8A3D'; c.beginPath(); c.moveTo(-5, 0); c.quadraticCurveTo(-9, wag - 3, -11, wag + 1); c.quadraticCurveTo(-9, wag + 3, -5, 0); c.fill();
    ell(c, 0, 0, 6, 2.6, k === 1 ? '#FFFFFF' : '#FF8A3D'); ell(c, 1, -0.4, 2.2, 1.2, k === 2 ? '#FFFFFF' : '#E5484D'); c.fillStyle = '#2A2233'; c.fillRect(3.6, -1.2, 1, 1);
    c.restore();
  }
};
K.gazebo = { H: 100, solid: false, parts: ['A', 'B'], build(g, o, part) {
  const wd = '#B07A46', roof = '#C4553A';
  if (part === 'A') {
    g.shadow(0.0, 0.0, 3.0, 3.0, 0.22);
    g.box(0.1, 0.1, 2.9, 2.9, 0, 5, '#B8A783');
    g.fn(0.1, 0.1, 2.9, 2.9, 5, 5.2, (c) => { for (let k = 0; k <= 7; k++) { const f = 0.1 + k * 0.4; const p = g.P(0.1, f, 5), q = g.P(2.9, f, 5); c.strokeStyle = 'rgba(110,70,36,0.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); } });
    // bangku & meja tengah
    g.box(0.4, 0.75, 0.82, 1.65, 5, 11, wd); g.box(0.4, 0.75, 0.5, 1.65, 11, 20, shade(wd, 0.9));
    g.box(2.18, 1.35, 2.6, 2.25, 5, 11, wd); g.box(2.5, 1.35, 2.6, 2.25, 11, 20, shade(wd, 0.9));
    g.cyl(1.5, 1.5, 0.3, 5, 15, '#F4EBDD');
    g.cyl(1.5, 1.5, 0.08, 15, 20, '#FFFFFF', { noStroke: false });
    // pagar belakang
    g.box(0.06, 0.06, 0.12, 2.94, 5, 17, wd); g.box(0.06, 0.06, 2.94, 0.12, 5, 17, wd);
    g.box(0.04, 0.04, 0.14, 2.96, 17, 19, '#8A5B34'); g.box(0.04, 0.04, 2.96, 0.14, 17, 19, '#8A5B34');
    // tiang belakang
    g.box(0.08, 0.08, 0.28, 0.28, 5, 56, '#F4EBDD');
    // atap
    const A = g.P(-0.2, -0.2, 56), B = g.P(3.2, -0.2, 56), C = g.P(3.2, 3.2, 56), D = g.P(-0.2, 3.2, 56), T = g.P(1.5, 1.5, 98);
    g.fn(-0.2, -0.2, 3.2, 3.2, 56, 100, (c) => {
      poly(c, [A, B, T], '#B04A33', INK); poly(c, [A, D, T], '#B04A33', INK);
      poly(c, [D, C, T], '#C4553A', INK); poly(c, [C, B, T], '#A74831', INK);
      c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(D[0] + 2, D[1] - 1); c.lineTo(T[0], T[1] + 2); c.stroke();
      c.strokeStyle = 'rgba(70,25,15,0.35)'; c.lineWidth = 1;
      for (let k = 1; k < 5; k++) { const f = k / 5; const p1 = [D[0] + (T[0] - D[0]) * f, D[1] + (T[1] - D[1]) * f], p2 = [C[0] + (T[0] - C[0]) * f, C[1] + (T[1] - C[1]) * f]; c.beginPath(); c.moveTo(p1[0], p1[1]); c.lineTo(p2[0], p2[1]); c.stroke(); }
      poly(c, [D, C, [C[0], C[1] + 4], [D[0], D[1] + 4]], '#8A3B27', INK);
      c.fillStyle = '#FFD34D'; c.beginPath(); c.arc(T[0], T[1] - 3, 3, 0, TAU); c.fill(); c.strokeStyle = INK; c.stroke();
    });
  } else {
    g.box(2.72, 2.72, 2.92, 2.92, 5, 56, '#F4EBDD');
    g.box(0.08, 2.72, 0.28, 2.92, 5, 56, '#F4EBDD', {});
    g.box(2.72, 0.08, 2.92, 0.28, 5, 56, '#F4EBDD');
    g.box(0.04, 2.84, 3.0, 2.96, 52, 56, '#C4553A', { noStroke: false });
    g.box(2.84, 0.04, 2.96, 3.0, 52, 56, '#A74831', { noStroke: false });
  }
} };

const TREE_COLS = ['#5FA83E', '#4E9A3A', '#6BB84A', '#3F8F4C', '#5FA83E'];
K.tree = { H: 108, variant: (o) => ((o.gx * 7 + o.gy * 3) % 5 + 5) % 5, build(g, o) {
  const v = ((o.gx * 7 + o.gy * 3) % 5 + 5) % 5;
  const s = [1.0, 1.12, 0.92, 1.05, 1.18][v];
  g.shadow(-0.1, -0.1, 1.15, 1.15, 0.3);
  g.fn(0.2, 0.2, 0.8, 0.8, 0, 30, (c) => { const [x, y] = g.P(0.5, 0.5); ell(c, x + 14 * s, y + 3, 24 * s, 9 * s, 'rgba(20,28,40,0.14)'); });
  g.cyl(0.5, 0.5, 0.13, 0, 30, '#8A5B34');
  g.fn(0.1, 0.1, 0.9, 0.9, 20, 100, (c) => {
    const [x, y] = g.P(0.5, 0.5, 0);
    const base = v === 4 ? '#F29BB8' : TREE_COLS[v];
    const blobs = [[-15, -42, 15], [15, -44, 14], [0, -62, 18], [-9, -30, 14], [11, -31, 14], [0, -45, 17]];
    for (const [dx, dy, r] of blobs) blob(c, x + dx * s, y + dy * s, r * s, shade(base, 0.95 + hash(dx, dy) * 0.14));
    // bercak terang
    c.fillStyle = 'rgba(255,255,255,0.14)';
    for (const [dx, dy, r] of [[-10, -64, 6], [-18, -46, 5], [4, -50, 4]]) { c.beginPath(); c.ellipse(x + dx * s, y + dy * s, r * s, r * 0.7 * s, -0.5, 0, TAU); c.fill(); }
    if (v === 3 || v === 4) for (let k = 0; k < 9; k++) { const a = hash(k, v) * TAU, rr = 10 + hash(k, v, 2) * 17; c.fillStyle = v === 3 ? '#E5484D' : '#FFFFFF'; c.beginPath(); c.arc(x + Math.cos(a) * rr * s, y + (-46 + Math.sin(a) * rr * 0.9) * s, 1.8, 0, TAU); c.fill(); }
  });
} };
K.bush = { H: 34, variant: (o) => ((o.gx + o.gy) % 3 + 3) % 3, build(g, o) {
  const v = ((o.gx + o.gy) % 3 + 3) % 3;
  g.shadow(0.05, 0.05, 0.95, 0.95, 0.28);
  g.fn(0.1, 0.1, 0.9, 0.9, 0, 24, (c) => {
    const [x, y] = g.P(0.5, 0.5, 0);
    const base = ['#4E9A3A', '#5FA83E', '#3F8F4C'][v];
    blob(c, x - 10, y - 9, 11, base); blob(c, x + 10, y - 9, 11, shade(base, 1.06)); blob(c, x, y - 14, 12, shade(base, 1.12));
    if (v !== 1) for (let k = 0; k < 6; k++) { c.fillStyle = v === 0 ? '#F29BB8' : '#FFE08A'; c.beginPath(); c.arc(x - 12 + hash(k, v, 4) * 24, y - 8 - hash(k, v, 5) * 12, 1.8, 0, TAU); c.fill(); }
  });
} };
K.flowerbed = { H: 30, build(g) {
  g.shadow(0.05, 0.05, 0.95, 0.95, 0.22);
  g.box(0.08, 0.08, 0.92, 0.92, 0, 5, '#B8A783');
  g.fn(0.12, 0.12, 0.88, 0.88, 5, 6, (c) => { poly(c, [g.P(0.2, 0.2, 5), g.P(0.8, 0.2, 5), g.P(0.8, 0.8, 5), g.P(0.2, 0.8, 5)], '#6E4524'); });
  g.fn(0.2, 0.2, 0.8, 0.8, 5, 20, (c) => {
    const cols = ['#E5484D', '#F5C542', '#F29BB8', '#B79BF2', '#FFFFFF'];
    const pts = []; for (let k = 0; k < 14; k++) pts.push([0.22 + hash(k, 1, 3) * 0.56, 0.22 + hash(k, 2, 3) * 0.56]);
    pts.sort((a, b) => a[0] + a[1] - b[0] - b[1]);
    pts.forEach(([u, v], k) => { const [x, y] = g.P(u, v, 5); c.strokeStyle = '#4E9A3A'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 6 - hash(k, 4) * 4); c.stroke(); leaf(c, x, y - 2, 6, -2.4, 2, '#5FA83E'); const col = cols[k % 5]; c.fillStyle = col; c.beginPath(); c.arc(x, y - 8 - hash(k, 4) * 4, 3, 0, TAU); c.fill(); c.strokeStyle = INK; c.lineWidth = 0.8; c.stroke(); c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(x, y - 8 - hash(k, 4) * 4, 1.1, 0, TAU); c.fill(); });
  });
} };
K.court = { H: 6, build(g) {
  g.fn(0, 0, 7, 5, 0, 1, (c) => {
    const P = (u, v) => g.P(u, v, 0);
    poly(c, [P(0.12, 0.12), P(6.88, 0.12), P(6.88, 4.88), P(0.12, 4.88)], '#3E86B9', 'rgba(42,34,51,0.2)', 1);
    poly(c, [P(0.4, 0.4), P(6.6, 0.4), P(6.6, 4.6), P(0.4, 4.6)], '#4A97CC');
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = 2; c.lineJoin = 'round';
    const L = (u0, v0, u1, v1) => { const p = P(u0, v0), q = P(u1, v1); c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
    L(0.4, 0.4, 6.6, 0.4); L(6.6, 0.4, 6.6, 4.6); L(6.6, 4.6, 0.4, 4.6); L(0.4, 4.6, 0.4, 0.4);
    L(0.4, 0.8, 6.6, 0.8); L(0.4, 4.2, 6.6, 4.2);
    L(0.8, 0.4, 0.8, 4.6); L(6.2, 0.4, 6.2, 4.6);
    L(2.3, 0.8, 2.3, 4.2); L(4.7, 0.8, 4.7, 4.2);
    L(0.8, 2.5, 2.3, 2.5); L(4.7, 2.5, 6.2, 2.5);
  });
} };
K.net = { H: 56, build(g) {
  g.shadow(0.2, 0.0, 0.8, 5.0, 0.22);
  g.cyl(0.5, 0.18, 0.06, 0, 36, '#3A3F48'); g.cyl(0.5, 4.82, 0.06, 0, 36, '#3A3F48');
  g.face('f', 0.5, 0.2, 4.8, 15, 33, (c, W, H) => {
    c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.8;
    for (let x = 0; x < W; x += 4) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y < H; y += 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    c.fillStyle = '#FFFFFF'; c.fillRect(0, H - 3.5, W, 3.5); c.strokeStyle = INK; c.lineWidth = 0.8; c.strokeRect(0, H - 3.5, W, 3.5);
  });
} };
const CAR_COLS = ['#D84A3A', '#3E7CB1', '#F2F2F0', '#F5C542', '#3FA7A0', '#7A5BA8'];
K.car = { H: 40, variant: (o) => Math.floor(hash(o.gx, o.gy) * 6), build(g, o) {
  const col = CAR_COLS[Math.floor(hash(o.gx, o.gy) * 6)];
  g.shadow(0.0, 0.0, 1.0, 2.0, 0.33);
  g.box(0.08, 0.08, 0.92, 1.92, 4, 15, col);
  g.box(0.12, 0.5, 0.88, 1.5, 15, 25, col);
  // jendela (sisi SE dan belakang SW)
  g.face('f', 0.88, 0.58, 1.42, 17, 23.5, (c, W, H) => { c.fillStyle = '#9ED8F5'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,0.45)'; c.beginPath(); c.moveTo(2, 0); c.lineTo(6, H); c.lineTo(9, H); c.lineTo(5, 0); c.fill(); c.fillStyle = shade(col, 0.7); c.fillRect(W * 0.46, 0, 1.6, H); });
  g.face('r', 1.5, 0.2, 0.8, 17, 23.5, (c, W, H) => { c.fillStyle = '#8CCBEA'; c.fillRect(0, 0, W, H); });
  g.face('r', 1.92, 0.12, 0.88, 7, 12, (c, W, H) => { c.fillStyle = shade(col, 0.8); c.fillRect(0, 0, W, H); c.fillStyle = '#E5484D'; c.fillRect(1.5, 1.5, 6, 2.5); c.fillRect(W - 7.5, 1.5, 6, 2.5); c.fillStyle = '#FFFFFF'; c.fillRect(W / 2 - 4, 1, 8, 3.5); });
  g.face('f', 0.92, 0.1, 0.5, 11, 14, fill(shade(col, 0.8)));
  // roda
  for (const v of [0.45, 1.55]) g.face('f', 0.93, v - 0.17, v + 0.17, 0, 10, (c, W, H) => { c.fillStyle = '#23262E'; c.beginPath(); c.arc(W / 2, 5.5, 5.5, 0, TAU); c.fill(); c.fillStyle = '#B8BEC6'; c.beginPath(); c.arc(W / 2, 5.5, 2.5, 0, TAU); c.fill(); c.fillStyle = '#6B707A'; c.beginPath(); c.arc(W / 2, 5.5, 1, 0, TAU); c.fill(); });
  g.fn(0.0, 0.0, 1, 2, 4, 16, (c) => { /* lampu depan */ const p = g.P(0.2, 0.1, 10), q = g.P(0.8, 0.1, 10); ell(c, p[0], p[1], 2.5, 1.4, '#FFF2C0'); ell(c, q[0], q[1], 2.5, 1.4, '#FFF2C0'); });
} };
K.motorbike = { H: 36, build(g) {
  g.shadow(0.1, 0.2, 0.9, 0.8, 0.28);
  for (const u of [0.22, 0.8]) g.face('r', 0.58, u - 0.17, u + 0.17, 0, 11, (c, W, H) => { c.fillStyle = '#23262E'; c.beginPath(); c.arc(W / 2, 5.5, 5.5, 0, TAU); c.fill(); c.fillStyle = '#B8BEC6'; c.beginPath(); c.arc(W / 2, 5.5, 2.4, 0, TAU); c.fill(); });
  g.box(0.25, 0.43, 0.75, 0.57, 6, 11, '#3A3F48');
  g.box(0.35, 0.4, 0.6, 0.6, 11, 17, '#E5484D');
  g.box(0.1, 0.43, 0.38, 0.57, 15, 18, '#23262E');
  g.box(0.68, 0.45, 0.76, 0.55, 11, 24, '#6B707A', { noStroke: true });
  g.box(0.66, 0.28, 0.74, 0.72, 24, 26, '#23262E');
  g.box(0.8, 0.4, 0.88, 0.6, 20, 25, '#FFF2C0', { noStroke: false });
} };
K.gate = { H: 96, build(g) {
  g.shadow(0.0, 0.0, 4.0, 1.0, 0.25);
  for (const u0 of [0.1, 3.1]) {
    g.box(u0, 0.12, u0 + 0.8, 0.88, 0, 6, '#9D978D');
    g.box(u0 + 0.08, 0.2, u0 + 0.72, 0.8, 6, 62, '#E4D3B0');
    g.box(u0 + 0.02, 0.14, u0 + 0.78, 0.86, 62, 67, '#C4553A');
    g.cyl(u0 + 0.4, 0.5, 0.17, 67, 77, '#FFF2C0');
    g.cyl(u0 + 0.4, 0.5, 0.2, 77, 80, '#3A3F48');
  }
  g.box(0.98, 0.2, 3.02, 0.8, 52, 56, '#8A5B34');
  g.box(0.9, 0.16, 3.1, 0.84, 56, 82, '#E8832A');
  g.box(0.88, 0.12, 3.12, 0.88, 82, 86, '#C56F24');
  g.face('r', 0.84, 0.98, 3.02, 58, 80, (c, W, H) => {
    const gr = c.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, '#C56F24'); gr.addColorStop(1, '#F0A050'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#5B3A1E'; c.lineWidth = 1.5; c.strokeRect(1.5, 1.5, W - 3, H - 3);
    c.font = `800 ${H * 0.52}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    { const tw = c.measureText('KANTOR RAKHA').width; if (tw > W * 0.86) c.font = `800 ${H * 0.52 * W * 0.86 / tw}px ${FONT}`; } // nama panjang tetap muat di papan
    c.save(); c.translate(W / 2, H / 2); c.scale(1, -1);
    c.lineWidth = 3.2; c.strokeStyle = '#5B3A1E'; c.lineJoin = 'round'; c.strokeText('KANTOR RAKHA', 0, 1); c.fillStyle = '#FFF8EC'; c.fillText('KANTOR RAKHA', 0, 1); c.restore();
  });
  // kait lengkung di bawah papan
  g.fn(1, 0.2, 3, 0.8, 44, 56, (c) => {
    const l = g.P(1.0, 0.84, 52), r = g.P(3.0, 0.84, 52);
    c.strokeStyle = '#8A5B34'; c.lineWidth = 3; c.beginPath(); c.moveTo(l[0], l[1] + 3); c.quadraticCurveTo((l[0] + r[0]) / 2, l[1] + 18, r[0], r[1] + 3); c.stroke();
  });
} };
K.guardpost = { H: 70, build(g) {
  g.shadow(0.0, 0.0, 2.0, 2.0, 0.28);
  g.box(0.1, 0.1, 1.9, 1.9, 0, 5, '#9D978D');
  g.box(0.2, 0.2, 1.8, 1.8, 5, 32, '#F4EBDD');
  g.face('f', 1.8, 0.35, 1.65, 12, 27, (c, W, H) => { c.fillStyle = '#9ED8F5'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgba(255,255,255,0.4)'; c.beginPath(); c.moveTo(4, 0); c.lineTo(12, H); c.lineTo(18, H); c.lineTo(10, 0); c.fill(); c.strokeStyle = '#5B3A1E'; c.lineWidth = 1.6; c.strokeRect(0.8, 0.8, W - 1.6, H - 1.6); c.beginPath(); c.moveTo(W / 2, 0); c.lineTo(W / 2, H); c.stroke(); });
  g.face('r', 1.8, 0.3, 1.2, 9, 28, (c, W, H) => { c.fillStyle = '#8A5B34'; c.fillRect(0, 0, W, H); c.fillStyle = '#9A6234'; c.fillRect(2, 2, W - 4, H - 4); c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(W - 5, H / 2, 1.5, 0, TAU); c.fill(); });
  g.face('r', 1.8, 1.25, 1.7, 14, 26, (c, W, H) => { c.fillStyle = '#9ED8F5'; c.fillRect(0, 0, W, H); c.strokeStyle = '#5B3A1E'; c.lineWidth = 1.4; c.strokeRect(0.7, 0.7, W - 1.4, H - 1.4); });
  g.box(-0.05, -0.05, 2.05, 2.05, 32, 37, '#C4553A');
  g.box(0.25, 0.25, 1.75, 1.75, 37, 47, '#B04A33');
  g.face('r', 2.05, 0.4, 1.6, 33, 36.4, (c, W, H) => { c.fillStyle = '#FFF8EC'; c.font = `800 ${H * 0.9}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(W / 2, H / 2); c.scale(1, -1); c.fillText('SATPAM', 0, 0.5); c.restore(); });
  g.cyl(1.0, 1.0, 0.07, 47, 56, '#6B707A', { noStroke: true });
  g.box(0.92, 0.92, 1.08, 1.08, 56, 58, '#E5484D');
} };
K.absen = { H: 56, build(g) {
  g.shadow(0.15, 0.15, 0.85, 0.85, 0.28);
  g.cyl(0.5, 0.5, 0.2, 0, 4, '#5B6270');
  g.cyl(0.5, 0.5, 0.08, 4, 26, '#6B707A', { noStroke: true });
  g.box(0.22, 0.2, 0.78, 0.8, 26, 40, '#2E3440');
  g.face('f', 0.78, 0.26, 0.74, 30, 38, (c, W, H) => { c.fillStyle = '#12161F'; c.fillRect(0, 0, W, H); c.fillStyle = '#5CC26B'; c.font = `800 ${H * 0.5}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(W / 2, H * 0.6); c.scale(1, -1); c.fillText('ABSEN', 0, 0); c.restore(); });
  g.box(0.3, 0.3, 0.7, 0.7, 40, 42, '#3E86D9', { noHi: true });
  g.fn(0.3, 0.3, 0.7, 0.7, 42, 43, (c) => { const [x, y] = g.P(0.5, 0.5, 42); ell(c, x, y, 7.5, 3.8, '#5CC26B', 'rgba(255,255,255,0.7)', 1); ell(c, x, y, 4, 2, '#BFF2C8'); });
} };

// ======================= RAKIT DUNIA =======================
const SIGN_POS = {
  kantor: [11, 5, 40], rapat: [9, 17, 34], toilet: [20.5, 2, 34], mushola: [29, 5, 40], wudhu: [26.5, 13, 20],
  kantin: [29, 18, 34], plaza: [21.5, 21.5, 14], taman: [15.5, 22, 14], lapangan: [8.5, 26, 16], parkir: [31.5, 29, 16], gerbang: [21, 34, 18],
};
function makeSign(z) {
  const c = document.createElement('canvas'); const S = 3;
  const ctx = c.getContext('2d');
  ctx.font = `800 13px ${FONT}`;
  const label = z.name, tw = ctx.measureText(label).width, iw = 22;
  const W = Math.ceil(tw + iw + 24), H = 26, pad = 6;
  c.width = (W + pad * 2) * S; c.height = (H + pad * 2 + 12) * S;
  const x = c.getContext('2d'); x.scale(S, S); x.translate(pad, pad);
  x.fillStyle = '#8A6A4A'; rrect(x, 0, 0, W, H + 3, 13); x.fill();
  x.fillStyle = '#FFF8EC'; rrect(x, 0, 0, W, H, 13); x.fill(); x.strokeStyle = '#5B3A1E'; x.lineWidth = 2.6; x.stroke();
  x.fillStyle = '#E8832A'; x.beginPath(); x.arc(15, H / 2, 10, 0, TAU); x.fill(); x.strokeStyle = '#5B3A1E'; x.lineWidth = 1.8; x.stroke();
  x.font = '13px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(z.icon, 15, H / 2 + 1);
  x.font = `800 13px ${FONT}`; x.textAlign = 'left'; x.fillStyle = '#3B2A1A'; x.fillText(label, iw + 10, H / 2 + 1);
  x.fillStyle = '#5B3A1E'; x.beginPath(); x.moveTo(W / 2 - 5, H + 1); x.lineTo(W / 2 + 5, H + 1); x.lineTo(W / 2, H + 9); x.closePath(); x.fill();
  return { c, w: W + pad * 2, h: H + pad * 2 + 12, anchorX: pad + W / 2, anchorY: pad + H + 10 };
}

export function createWorld() {
  const bounds = { ...BOUNDS };
  let ground = null, drawables = null;

  // sumber cahaya malam
  const lights = [];
  for (const o of OBJECTS) {
    const {x: x, y: y} = toScreen(o.gx + o.w / 2, o.gy + o.h / 2);
    if (o.kind === 'lamppost') lights.push({ x, y: y - 44, r: 78, a: 0.8, pool: true });
    else if (o.kind === 'lamp') lights.push({ x, y: y - 46, r: 58, a: 0.7, pool: true });
    else if (o.kind === 'desk') lights.push({ x: x + 6, y: y - 30, r: 24, a: 0.3, cool: true });
    else if (o.kind === 'bigdesk') lights.push({ x, y: y - 34, r: 34, a: 0.35, cool: true });
    else if (o.kind === 'vending') lights.push({ x, y: y - 28, r: 34, a: 0.4 });
    else if (o.kind === 'tv') lights.push({ x, y: y - 28, r: 40, a: 0.35, cool: true });
    else if (o.kind === 'gate') lights.push({ x: x - 56, y: y - 74, r: 40, a: 0.6 }, { x: x + 56, y: y - 74, r: 40, a: 0.6 });
    else if (o.kind === 'clocktower') lights.push({ x, y: y - 106, r: 50, a: 0.4 });
  }
  for (const z of ZONES) if (z.walls) { const {x: x, y: y} = toScreen((z.x1 + z.x2) / 2, (z.y1 + z.y2) / 2); lights.push({ x, y: y - 6, r: Math.max(z.x2 - z.x1, z.y2 - z.y1) * 22, a: 0.2, room: true }); }

  const glowSpr = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,200,110,0.65)'); g.addColorStop(0.45, 'rgba(255,190,100,0.28)'); g.addColorStop(1, 'rgba(255,200,110,0)');
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const y = c2.getContext('2d');
    const g2 = y.createRadialGradient(64, 64, 0, 64, 64, 64);
    g2.addColorStop(0, 'rgba(140,200,255,0.6)'); g2.addColorStop(1, 'rgba(140,200,255,0)'); y.fillStyle = g2; y.fillRect(0, 0, 128, 128);
    return { warm: c, cool: c2 };
  })();
  const cloudSpr = (() => {
    const c = document.createElement('canvas'); c.width = 420; c.height = 210; const x = c.getContext('2d');
    for (const [cx, cy, r] of [[120, 110, 80], [210, 90, 90], [300, 115, 72], [200, 130, 70]]) {
      x.save(); x.translate(cx, cy); x.scale(1, 0.5);
      const g = x.createRadialGradient(0, 0, 0, 0, 0, r); g.addColorStop(0, 'rgba(15,35,55,0.55)'); g.addColorStop(1, 'rgba(15,35,55,0)');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); x.restore();
    }
    return c;
  })();

  function getGround() { if (!ground) ground = buildGround(); return ground; }

  function drawGround(ctx, t, clock) {
    ctx.drawImage(getGround(), GB.x, GB.y, GB.w, GB.h);
  }

  function objects() {
    if (drawables) return drawables;
    const out = [];
    const N = GRID.w;
    const cache = new Map();
    const sprite = (key, w, h, H, dir, n, fn) => { let s = cache.get(key); if (!s) { s = bake(w, h, H, dir, n, fn); cache.set(key, s); } return s; };
    const blit = (ctx, s, ox, oy) => ctx.drawImage(s.c, ox + s.x0, oy + s.y0, s.w, s.h);

    // dinding
    const zoneOfWall = (i, j) => { const z = ZONES.find((zz) => zz.walls && i >= zz.x1 && i < zz.x2 && j >= zz.y1 && j < zz.y2); return z ? z.id : ''; };
    const wl = (i, j) => i >= 0 && j >= 0 && i < N && j < N && isWall[j * N + i] === 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!wl(i, j)) continue;
      const mask = (wl(i, j - 1) ? 1 : 0) | (wl(i + 1, j) ? 2 : 0) | (wl(i, j + 1) ? 4 : 0) | (wl(i - 1, j) ? 8 : 0);
      const zid = zoneOfWall(i, j);
      const s = sprite(`wall|${mask}|${zid}`, 1, 1, 22, 'se', 1, (g) => buildWall(g, mask, zid));
      const {x: ox, y: oy} = toScreen(i, j);
      out.push({ depth: i + j + 1, layer: 1, draw: (ctx) => blit(ctx, s, ox, oy) });
    }

    // objek
    for (const o of OBJECTS) {
      const k = K[o.kind]; if (!k) continue;
      const {x: ox, y: oy} = toScreen(o.gx, o.gy);
      const dir = (o.w === o.h && o.w <= 2 && o.kind !== 'tree') ? (o.dir || 'se') : 'se';
      const n = o.w;
      const depth = o.depth != null ? o.depth : (o.gx + o.w - 1) + (o.gy + o.h - 1) + 1;
      const layer = LAYER0.has(o.kind) ? 0 : 1;
      const variant = k.variant ? k.variant(o) : 0;
      const base = `${o.kind}|${dir}|${o.w}x${o.h}|${variant}|${o.exec ? 1 : 0}`;
      const parts = k.parts || [null];
      parts.forEach((part, pi) => {
        const s = sprite(base + '|' + part, o.w, o.h, k.H, dir, n, (g) => k.build(g, o, part));
        const d = part === 'A' ? o.gx + o.gy + 0.5 - 1.5 : part === 'B' ? depth : depth;
        const dyn = pi === 0 ? k.dyn : null;
        out.push({
          depth: part === 'A' ? 43.5 + (o.gx - 19) + (o.gy - 25) : depth, layer: part === 'A' ? 0 : layer,
          draw: (ctx, t, clock, info) => {
            blit(ctx, s, ox, oy);
            if (dyn) { ctx.save(); ctx.translate(ox, oy); dyn(ctx, o, t, clock, info); ctx.restore(); }
          },
        });
      });
    }

    // papan nama zona (melayang)
    for (const z of ZONES) {
      const sp = makeSign(z); const [gx, gy, dz] = SIGN_POS[z.id] || [(z.x1 + z.x2) / 2, z.y1, 30];
      const {x: sx, y: sy} = toScreen(gx, gy);
      const ph = hash(z.x1, z.y1) * 6;
      out.push({ depth: 9999, layer: 1, draw: (ctx, t) => {
        const bob = Math.sin(t * 1.6 + ph) * 2.2;
        softShadow(ctx, sx, sy, 22, 7, 0.22 - bob * 0.01);
        ctx.drawImage(sp.c, sx - sp.anchorX, sy - dz - sp.anchorY + bob, sp.w, sp.h);
      } });
    }
    drawables = out;
    return out;
  }

  // ---------- siang-malam ----------
  const MUL = [[0, 30, 40, 90, 0.48], [300, 30, 40, 90, 0.48], [360, 255, 214, 160, 0.18], [540, 255, 214, 160, 0.18], [570, 255, 250, 235, 0],
    [900, 255, 250, 235, 0], [930, 255, 180, 90, 0.2], [1050, 255, 180, 90, 0.2], [1110, 30, 40, 90, 0.48], [1440, 30, 40, 90, 0.48]];
  const OVL = [[0, 0], [1020, 0], [1050, 0.28], [1095, 0.28], [1140, 0], [1440, 0]];
  const lerpKeys = (keys, m) => {
    for (let i = 1; i < keys.length; i++) if (m <= keys[i][0]) { const a = keys[i - 1], b = keys[i], f = (m - a[0]) / (b[0] - a[0] || 1); return a.map((v, k) => (k ? v + (b[k] - v) * f : v)); }
    return keys[keys.length - 1];
  };
  function tint(clock) {
    const m = ((clock % 1440) + 1440) % 1440;
    const a = lerpKeys(MUL, m), b = lerpKeys(OVL, m);
    // malam 0..1: lampu menyala (senja 17:30 s/d 05:00 pagi mulai padam)
    let night = 0;
    if (m >= 1050) night = Math.min(1, (m - 1050) / 60); else if (m < 300) night = 1; else if (m < 360) night = 1 - (m - 300) / 60;
    return { multiply: [a[1], a[2], a[3], a[4]], overlay: [255, 120, 70, b[1]], night, day: m > 360 && m < 1050 ? 1 : 0 };
  }

  function drawOverlay(ctx, t, clock) {
    const { multiply: M, overlay: O, night } = tint(clock);
    ctx.save();
    // warna siang/malam menutupi seluruh layar (kampus + latar gunung) supaya tidak ada sambungan
    if (M[3] > 0.003) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = `rgba(${M[0] | 0},${M[1] | 0},${M[2] | 0},${M[3]})`; ctx.fillRect(-1e5, -1e5, 2e5, 2e5); }
    if (O[3] > 0.003) { ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = `rgba(${O[0]},${O[1]},${O[2]},${O[3]})`; ctx.fillRect(-1e5, -1e5, 2e5, 2e5); }
    // awan: bayangan lembut melayang di siang hari
    const dayAmt = 1 - Math.min(1, night * 1.5);
    if (dayAmt > 0.02) {
      ctx.globalCompositeOperation = 'source-over';
      const span = BOUNDS.w + 900;
      for (let k = 0; k < 5; k++) {
        const x = BOUNDS.x - 450 + ((t * (9 + k * 2) + k * 620) % span);
        const y = BOUNDS.y + 260 + ((k * 331) % 760) + Math.sin(t * 0.05 + k) * 20;
        ctx.globalAlpha = 0.17 * dayAmt; ctx.drawImage(cloudSpr, x, y, 420 * (1 + (k % 3) * 0.3), 210 * (1 + (k % 3) * 0.3));
      }
      ctx.globalAlpha = 1;
    }
    if (night > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      for (const l of lights) {
        const s = l.cool ? glowSpr.cool : glowSpr.warm;
        const flick = l.pool ? 1 : 1;
        ctx.globalAlpha = Math.min(1, l.a * night * (l.room ? 0.8 : 1) * flick);
        ctx.drawImage(s, l.x - l.r, l.y - l.r * (l.room ? 0.55 : 1), l.r * 2, l.r * 2 * (l.room ? 0.55 : 1));
        if (l.pool) { ctx.globalAlpha = 0.35 * night; ctx.save(); ctx.translate(l.x, l.y + 44); ctx.scale(1, 0.5); ctx.drawImage(glowSpr.warm, -l.r * 0.9, -l.r * 0.9, l.r * 1.8, l.r * 1.8); ctx.restore(); }
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  return { bounds, drawGround, objects, drawOverlay, tint };
}

// Karakter chibi isometrik untuk kampus Kantor AI (Canvas 2D murni, tanpa library).
//
// Teknik: setiap karakter adalah rig 3D kecil (pinggul, dada, kepala, lengan & kaki
// dengan IK dua ruas). Sendi diproyeksikan dengan proyeksi ortografis isometrik
// yang sama dengan ubin 64x32, lalu digambar sebagai bola / kapsul / poligon yang
// diurutkan menurut kedalaman. Hasilnya tampak 3D dari 4 arah hadap, tetap ringan.
//
// API:
//   import { createCharacter, POSES } from './characters.js';
//   const ch = createCharacter(member);
//   ch.draw(ctx, x, y, dir, pose, t, opts);   // x,y = titik kaki di tanah (px layar, zoom 1)
//   ch.headTop(pose)                         // offset y negatif puncak kepala (untuk label nama)
//
// dir : 'se' | 'sw' | 'ne' | 'nw' (juga 's','e','n','w' atau sudut radian di bidang grid)
// opts: { talking, moving, speed, selected, hold, emotion, seat, sitting }
//
// Satuan dunia: 1 unit horizontal = 1 px layar; tinggi z dikali 0.866 di layar.

export const POSES = [
  'stand', 'walk', 'sit', 'type', 'eat', 'drink', 'talk', 'phone', 'read', 'stretch',
  'present', 'sleep', 'yawn', 'wave', 'wudhu', 'badminton',
  'pray_qiyam', 'pray_ruku', 'pray_sujud', 'pray_duduk', 'pray_salam',
  // kebiasaan kecil (bisa berdiri atau duduk lewat opts.sitting)
  'think', 'rub_eyes', 'check_watch', 'scroll', 'neck', 'tidy', 'shoes', 'sleeve',
];

// ---------------------------------------------------------------- konstanta
const TAU = Math.PI * 2;
const SQ = Math.SQRT1_2;      // proyeksi x
const PY = 0.353553;          // proyeksi y untuk bidang tanah
const ZS = 0.866025;          // proyeksi tinggi
const VX = 0.612372, VZ = 0.5; // vektor ke arah kamera (untuk kedalaman & visibilitas)
const BLEND = 0.25;           // detik transisi pose
const OL = 1.6;               // tebal outline luar
const OUT = 'rgba(42,34,51,0.92)';
const INK = 'rgba(42,34,51,0.45)';
const DESK = 22 / ZS;         // tinggi meja di unit dunia
const CAM = Math.PI / 4;      // arah horizontal kamera

const PRAY = new Set(['pray_qiyam', 'pray_ruku', 'pray_sujud', 'pray_duduk', 'pray_salam']);
const SEATED = new Set(['sit', 'type', 'eat', 'sleep']);
const WALKABLE = new Set(['stand', 'walk', 'talk', 'phone', 'drink', 'read', 'wave', 'yawn', 'present', 'eat', 'scroll', 'check_watch']);
const PROP_POSE = { drink: 'coffee', eat: 'food', phone: 'phone', read: 'book', badminton: 'racket', scroll: 'phone' };
// pose yang memakai kedua tangan: barang bawaan disimpan dulu (tidak digambar)
const HANDS_BUSY = new Set(['type', 'sleep', 'stretch', 'yawn', 'wave', 'think', 'rub_eyes', 'check_watch', 'neck', 'tidy', 'shoes', 'sleeve']);
const DIR_ANG = { se: 0, sw: Math.PI / 2, nw: Math.PI, ne: -Math.PI / 2, s: Math.PI / 4, e: -Math.PI / 4, n: -3 * Math.PI / 4, w: 3 * Math.PI / 4, right: -Math.PI / 4, left: 3 * Math.PI / 4 };

// ---------------------------------------------------------------- util
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const easeOut = (k) => { k = clamp(k, 0, 1); return 1 - (1 - k) * (1 - k) * (1 - k); };
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x) => { const i = Math.floor(x); const f = x - i; return lerp(rnd(i), rnd(i + 1), f * f * (3 - 2 * f)) * 2 - 1; };
const wrapA = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const bell = (k, a, b) => smooth((k - a) / 0.08) * (1 - smooth((k - b) / 0.1));
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

// vektor 3D sebagai array [x,y,z]
const v3 = (x, y, z) => [x, y, z];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1e-6; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const V = [VX, VX, VZ];

// proyeksi dunia -> layar (relatif terhadap titik kaki)
const PX = (p) => (p[0] - p[1]) * SQ;
const PYf = (p) => (p[0] + p[1]) * PY - p[2] * ZS;
const DEP = (p) => (p[0] + p[1]) * VX + p[2] * VZ;

// ---------------------------------------------------------------- warna
function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((ch) => ch + ch).join('');
  const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(r, g, b) { return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
const _sc = new Map();
function shade(hex, amt) {
  const key = hex + amt; let v = _sc.get(key); if (v) return v;
  const [r, g, b] = hexRgb(hex); const tt = amt < 0 ? 0 : 255; const k = Math.abs(amt);
  v = rgbHex(lerp(r, tt, k), lerp(g, tt, k), lerp(b, tt, k)); _sc.set(key, v); return v;
}
function mixHex(a, b, k) { const p = hexRgb(a), q = hexRgb(b); return rgbHex(lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)); }
function lum(hex) { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }
function sat(hex) { const c = hexRgb(hex); return (Math.max(...c) - Math.min(...c)) / 255; }

// ---------------------------------------------------------------- IK 2 ruas (3D)
function ik(a, t, l1, l2, pole) {
  const d = sub(t, a); const dl = len(d) || 1e-4;
  const dd = clamp(dl, Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.05);
  const dir = mul(d, 1 / dl);
  const along = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const pp = nrm(sub(pole, mul(dir, dot(pole, dir))));
  return [add(a, add(mul(dir, along), mul(pp, h))), add(a, mul(dir, dd))];
}

// ---------------------------------------------------------------- path helper
function capPath(ctx, x1, y1, r1, x2, y2, r2) {
  const dx = x2 - x1, dy = y2 - y1, d = Math.hypot(dx, dy);
  if (d <= Math.abs(r1 - r2) + 0.01) {
    if (r1 >= r2) { ctx.moveTo(x1 + r1, y1); ctx.arc(x1, y1, r1, 0, TAU); } else { ctx.moveTo(x2 + r2, y2); ctx.arc(x2, y2, r2, 0, TAU); }
    return;
  }
  const a = Math.atan2(dy, dx), th = Math.acos(clamp((r1 - r2) / d, -1, 1));
  ctx.arc(x1, y1, r1, a + th, a + TAU - th);
  ctx.arc(x2, y2, r2, a - th, a + th);
  ctx.closePath();
}
function hull(pts) {
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const p of pts) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
  for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
  up.pop(); lo.pop(); return lo.concat(up);
}
function polyPath(ctx, pts) { ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
const S2 = (p) => [PX(p), PYf(p)];

// gambar satu primitif. pass 0 = outline tebal, pass 1 = isi + shading
function renderPrim(ctx, p, pass) {
  if (p.k === 3) { p.f(ctx, pass); return; }
  if (pass === 0) {
    if (p.noOut) return;
    ctx.beginPath();
    if (p.k === 0) ctx.arc(p.x, p.y, p.r + OL, 0, TAU);
    else capPath(ctx, p.x1, p.y1, p.r1 + OL, p.x2, p.y2, p.r2 + OL);
    ctx.fill(); return;
  }
  const small = p.k === 0 ? p.r < 3.4 : p.r1 < 3.4 && p.r2 < 3.4;
  if (small) { // bentuk kecil: satu isi saja (hemat draw call)
    ctx.fillStyle = p.col; ctx.beginPath();
    if (p.k === 0) ctx.arc(p.x, p.y, p.r, 0, TAU); else capPath(ctx, p.x1, p.y1, p.r1, p.x2, p.y2, p.r2);
    ctx.fill(); return;
  }
  ctx.fillStyle = shade(p.col, p.dk || -0.2);
  ctx.beginPath();
  if (p.k === 0) ctx.arc(p.x, p.y, p.r, 0, TAU);
  else capPath(ctx, p.x1, p.y1, p.r1, p.x2, p.y2, p.r2);
  ctx.fill();
  if (p.ink) { ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke(); }
  ctx.fillStyle = p.col;
  ctx.beginPath();
  if (p.k === 0) ctx.arc(p.x - p.r * 0.1, p.y - p.r * 0.12, p.r * 0.8, 0, TAU);
  else capPath(ctx, p.x1 - p.r1 * 0.1, p.y1 - p.r1 * 0.12, p.r1 * 0.8, p.x2 - p.r2 * 0.1, p.y2 - p.r2 * 0.12, p.r2 * 0.8);
  ctx.fill();
  if (p.gl) {
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.beginPath();
    if (p.k === 0) ctx.ellipse(p.x - p.r * 0.38, p.y - p.r * 0.42, p.r * 0.28, p.r * 0.16, -0.6, 0, TAU);
    else ctx.ellipse(p.x1 - p.r1 * 0.4, p.y1 - p.r1 * 0.35, p.r1 * 0.25, p.r1 * 0.15, -0.6, 0, TAU);
    ctx.fill();
  }
}

// ---------------------------------------------------------------- pose
function base() {
  return {
    pel: [0, 0, 20], chest: [0.2, 0, 30], head: [0.7, 0, 52], hY: 0, hP: 0, hR: 0,
    hl: [0.8, -10.4, 19.5], hr: [0.8, 10.4, 19.5], el: [-0.6, -1, -0.5], er: [-0.6, 1, -0.5], arm: 1,
    fl: [0, -4.6, 3], fr: [0, 4.6, 3], tl: [1, 0, -0.25], tr: [1, 0, -0.25], kl: [1, -0.15, 0.1], kr: [1, 0.15, 0.1],
    lid: 0, smile: 0.45, mo: 0, brow: 0, lx: 0, ly: 0, sq: 0, point: 0, zzz: 0, drops: 0, swing: 0, book: 0, sitting: 0,
    mouth: 'smile', eyes: 'open', emo: null, mukLegs: 1,
  };
}
const H = (r, f, s, z) => [r.chest[0] + f, r.chest[1] + s, r.chest[2] + z];
const HD = (r, f, s, z) => [r.head[0] + f, r.head[1] + s, r.head[2] + z];
const breath = (t, c, per = 3.4) => Math.sin((t / per) * TAU + c.seed * 40);

function standBase(t, c, still) {
  const r = base(); const b = breath(t, c);
  const w = still ? 0 : vnoise(t * 0.23 + c.seed * 13);
  r.pel = [0, w * 0.6, 20 + b * 0.12];
  r.chest = [0.2 + b * 0.1, w * 0.9, 30 + b * 0.45];
  r.head = [0.7, w * 1.1, 52 + b * 0.5];
  if (!still) {
    r.hY = vnoise(t * 0.17 + c.seed * 5) * 0.45;
    r.hP = vnoise(t * 0.13 + c.seed * 9) * 0.08;
    r.hR = vnoise(t * 0.11 + c.seed * 3) * 0.07;
  }
  r.hl = [0.8 + b * 0.2, -10.4 + w * 0.6, 19.5 + b * 0.4];
  r.hr = [0.8 + b * 0.2, 10.4 + w * 0.6, 19.5 + b * 0.4];
  r.sq = b * 0.02;
  return r;
}
function seatBase(t, c, S) {
  const r = base(); const b = breath(t, c);
  r.sitting = 1;
  r.pel = [0, 0, S + 6 + b * 0.1];
  r.chest = [1.4 + b * 0.1, 0, S + 16 + b * 0.45];
  r.head = [2, 0, S + 38 + b * 0.5];
  r.hY = vnoise(t * 0.17 + c.seed * 5) * 0.4;
  r.hP = vnoise(t * 0.13 + c.seed * 9) * 0.08;
  r.hR = vnoise(t * 0.11 + c.seed * 3) * 0.06;
  const ph = t * 1.6 + c.seed * 9;
  const kick = vnoise(t * 0.3 + c.seed) > 0.1 ? 1 : 0.25;
  r.fl = [9.5 + Math.sin(ph) * 1.4 * kick, -4.4, S - 6 + Math.max(0, Math.sin(ph)) * 0.8 * kick];
  r.fr = [9.5 + Math.sin(ph + 2.2) * 1.4 * kick, 4.4, S - 6 + Math.max(0, Math.sin(ph + 2.2)) * 0.8 * kick];
  r.tl = [1, 0, -0.55]; r.tr = [1, 0, -0.55];
  r.kl = [1, -0.1, 0.8]; r.kr = [1, 0.1, 0.8];
  r.hl = [8.5, -5.6, S + 7.5 + b * 0.3]; r.hr = [8.5, 5.6, S + 7.5 + b * 0.3];
  r.el = [-0.5, -1, -0.2]; r.er = [-0.5, 1, -0.2];
  r.sq = b * 0.012;
  return r;
}
function baseFor(t, c, o, pose) {
  const sitting = o.sitting != null ? !!o.sitting : SEATED.has(pose);
  return sitting ? seatBase(t, c, o.seatW) : standBase(t, c);
}

// gerak jalan (kaki, ayun badan); arms = ayunkan lengan
function applyWalk(r, t, c, o, arms) {
  const sp = clamp(o.speed == null ? 1 : o.speed, 0.2, 2.5);
  const ph = t * TAU * (1.25 + 0.55 * sp) + c.seed * 20;
  const A = 4.2 + 1.6 * Math.min(sp, 1.6);
  const s = Math.sin(ph), co = Math.cos(ph);
  r.sitting = 0;
  r.fl = [s * A, -4.3, 3 + Math.max(0, co) * 3.2];
  r.fr = [-s * A, 4.3, 3 + Math.max(0, -co) * 3.2];
  r.tl = [1, 0, -0.25 + co * 0.35]; r.tr = [1, 0, -0.25 - co * 0.35];
  r.kl = [1, -0.1, 0.1]; r.kr = [1, 0.1, 0.1];
  const bob = 0.9 - Math.abs(s) * 1.7;
  const lean = 0.8 + sp * 0.5;
  r.pel = [0, s * 0.5, 20 + bob];
  r.chest = [r.chest[0] - r.pel[0] * 0 + lean, s * 0.7, 30 + bob + 0.2];
  r.head = [r.head[0] + lean * 1.1, s * 0.8, 52 + bob * 0.8 + 0.3];
  r.hR += s * 0.05;
  if (arms) {
    r.hl = [1 - s * 3.6, -10.3, 19.8 + Math.max(0, -s) * 1.2 + bob];
    r.hr = [1 + s * 3.6, 10.3, 19.8 + Math.max(0, s) * 1.2 + bob];
  } else {
    r.hl[2] += bob; r.hr[2] += bob;
  }
  r.sq = (Math.abs(s) - 0.55) * -0.06;
  r.walkS = s;
}

// tangan bebas memegang barang di depan perut
function holdRight(r) { r.hr = H(r, 6.5, 7, -6.5); r.er = [-0.8, 1, -0.6]; }

// gestur tangan saat bicara
function gesture(r, t, c, amt) {
  const g = smooth(vnoise(t * 0.7 + c.seed * 9) * 1.5 + 0.4) * amt;
  const tR = H(r, 7 + vnoise(t * 2.1 + c.seed) * 2.5, 8 + vnoise(t * 1.3) * 1.5, -5 + vnoise(t * 1.7 + c.seed * 2) * 3.5);
  r.hr = mix(r.hr, tR, g);
  const g2 = smooth(vnoise(t * 0.55 + c.seed * 4 + 7) * 1.5) * amt;
  const tL = H(r, 6 + vnoise(t * 1.9 + 3) * 2, -8.5, -6 + vnoise(t * 1.5 + c.seed * 5) * 3);
  r.hl = mix(r.hl, tL, g2);
  r.er = [-0.6, 1, -0.8]; r.el = [-0.6, -1, -0.8];
}

const P = {};
P.stand = (t, c, o) => standBase(t, c);
P.walk = (t, c, o) => { const r = standBase(t, c); applyWalk(r, t, c, o, true); r.hY *= 0.5; return r; };
P.sit = (t, c, o) => seatBase(t, c, o.seatW);
P.type = (t, c, o) => {
  const r = baseFor(t, c, o, 'type');
  const S = o.seatW;
  // condong ke depan supaya tangan sampai ke keyboard di atas meja
  r.chest[0] += 3.2; r.chest[2] -= 0.6; r.head[0] += 4.6; r.head[2] -= 1.4;
  r.hY = vnoise(t * 0.12 + c.seed * 5) * 0.15; r.hP = 0.16 + vnoise(t * 0.2) * 0.05;
  const pause = vnoise(t * 0.4 + c.seed * 3) > 0.45 ? 0 : 1;
  const tapL = Math.max(0, Math.sin(t * 15 + c.seed * 5)) * 1.3 * pause;
  const tapR = Math.max(0, Math.sin(t * 13.3 + c.seed * 7 + 1.3)) * 1.3 * pause;
  const kx = 15.5 + (o.reach || 0);
  r.hl = [kx + Math.sin(t * 1.3 + c.seed) * 0.6 * pause, -4.6 + Math.sin(t * 2.1) * 0.7 * pause, DESK + 2.4 + tapL];
  r.hr = [kx + Math.sin(t * 1.1 + c.seed * 2) * 0.6 * pause, 4.6 + Math.sin(t * 1.7 + 1) * 0.7 * pause, DESK + 2.4 + tapR];
  r.el = [-0.2, -1, -0.5]; r.er = [-0.2, 1, -0.5];
  r.fingers = 1; r.tapL = tapL; r.tapR = tapR; r.over = 'arms';
  r.ly = 0.3; r.lx = vnoise(t * 0.8 + c.seed) * 0.8; r.emo = 'focused';
  return r;
};
P.eat = (t, c, o) => {
  const r = baseFor(t, c, o, 'eat');
  const k = ((t / 3.4) + c.seed) % 1;
  const bowl = H(r, 7.5, -3.2, -5);
  r.hl = bowl; r.el = [-0.5, -1, -0.5];
  const mouth = HD(r, 9.5, 1, -5.5);
  const scoop = H(r, 8.5, -1.5, -3.5);
  const rest = H(r, 7, 5, -6);
  let e;
  if (k < 0.25) r.hr = mix(rest, scoop, smooth(k / 0.25));
  else if (k < 0.45) { e = smooth((k - 0.25) / 0.2); r.hr = mix(scoop, mouth, e); }
  else if (k < 0.55) r.hr = mouth;
  else r.hr = mix(mouth, rest, smooth((k - 0.55) / 0.3));
  r.arm = 1.25; r.er = [-0.3, 1, -1];
  r.hP = 0.18 - bell(k, 0.38, 0.55) * 0.12; r.ly = 0.7;
  r.mouth = k > 0.4 && k < 0.5 ? 'open' : k >= 0.5 ? 'chew' : 'smile'; r.mo = 0.6;
  return r;
};
P.drink = (t, c, o) => {
  const r = baseFor(t, c, o, 'drink');
  const k = ((t / 5) + c.seed) % 1;
  const sip = bell(k, 0.3, 0.55);
  const rest = H(r, 6.5, 6.5, -5);
  const lip = HD(r, 9, 2.5, -5);
  r.hr = mix(rest, lip, sip); r.arm = 1 + 0.25 * sip; r.er = [-0.4, 1, -1];
  r.hP = -0.28 * sip; r.lid = sip * 0.9;
  r.mouth = sip > 0.5 ? 'o' : 'smile'; r.mo = 0.3;
  return r;
};
P.talk = (t, c, o) => {
  const r = baseFor(t, c, o, 'talk');
  gesture(r, t, c, 1);
  r.hP += Math.sin(t * 3.1 + c.seed) * 0.05;
  r.brow = 0.3 + vnoise(t * 1.1) * 0.4; r.mouth = 'talk';
  return r;
};
P.phone = (t, c, o) => {
  const r = baseFor(t, c, o, 'phone');
  r.hr = HD(r, 1.2, 9.6, -2.5); r.arm = 1.18; r.er = [-0.2, 1, -1];
  r.hR = -0.16; r.hY = vnoise(t * 0.2 + c.seed) * 0.5;
  r.hl = H(r, 2.2, -11.5, -7); r.el = [-0.5, -1, 0.2];
  r.mouth = vnoise(t * 0.6 + c.seed * 3) > -0.1 ? 'talk' : 'smile';
  r.brow = vnoise(t * 0.9) * 0.4; r.lx = vnoise(t * 0.5) * 0.8;
  r.phoneEar = 1;
  return r;
};
P.read = (t, c, o) => {
  const r = baseFor(t, c, o, 'read');
  r.hl = H(r, 7.5, -3.6, -2.5); r.hr = H(r, 7.5, 3.6, -2.5);
  r.el = [-0.5, -1, -0.6]; r.er = [-0.5, 1, -0.6];
  r.hP = 0.36; r.hY = vnoise(t * 0.2) * 0.08; r.ly = 1; r.lx = Math.sin(t * 1.3) * 0.7; r.lid = 0.2;
  r.book = ((t / 7) + c.seed) % 1;
  return r;
};
P.stretch = (t, c, o) => {
  const r = baseFor(t, c, o, 'stretch');
  const k = ((t / 5) + c.seed) % 1;
  const up = bell(k, 0.08, 0.8);
  const lean = Math.sin(k * TAU * 2) * up;
  r.hl = mix(r.hl, HD(r, -1, -9.5 + lean * 2, 3), up);
  r.hr = mix(r.hr, HD(r, -1, 9.5 + lean * 2, 3), up);
  r.arm = 1 + 0.4 * up; r.el = [0, -1, 0.2]; r.er = [0, 1, 0.2];
  r.chest[1] += lean * 1.6; r.head[1] += lean * 2.6; r.hR = lean * 0.22; r.hP = -0.12 * up;
  r.sq = 0.045 * up + r.sq * (1 - up);
  r.lid = up; r.eyes = up > 0.5 ? 'happy' : 'open'; r.mouth = up > 0.4 ? 'o' : 'smile'; r.mo = 0.5;
  return r;
};
P.present = (t, c, o) => {
  const r = baseFor(t, c, o, 'present');
  const beat = Math.sin(t * 2.2 + c.seed) * 0.6;
  r.hr = H(r, 13, 6, 9 + beat); r.arm = 1.18; r.er = [-0.4, 1, -0.6]; r.point = 1;
  r.hl = H(r, 5.5, -10, -3 + vnoise(t * 1.4) * 2); r.el = [-0.6, -1, -0.6];
  r.hY = Math.sin(t * 0.55 + c.seed * 3) * 0.4; r.hP = -0.05;
  r.mouth = 'talk'; r.brow = 0.35; r.emo = 'happy';
  return r;
};
P.sleep = (t, c, o) => {
  const S = o.seatW;
  const r = seatBase(t, c, S);
  const b = Math.sin(t / 4.6 * TAU + c.seed * 9);
  r.chest = [6.5, 0, S + 13.5 + b * 0.7];
  r.head = [10, 0, DESK + 12.5 + b * 0.6];
  r.hY = 0.35; r.hP = 1.0; r.hR = 0.35;
  r.hl = [11, -3.2, DESK + 1.8]; r.hr = [11.5, 3.6, DESK + 2.1];
  r.el = [0, -1, -0.3]; r.er = [0, 1, -0.3];
  r.fl = [8.5, -4.4, S - 6.5]; r.fr = [9.5, 4.4, S - 6.5];
  r.lid = 1; r.eyes = 'closed'; r.mouth = 'o'; r.mo = 0.25 + b * 0.1; r.zzz = 1; r.over = 'upper';
  r.sq = b * 0.02;
  return r;
};
P.yawn = (t, c, o) => {
  const r = baseFor(t, c, o, 'yawn');
  const k = ((t / 6) + c.seed) % 1;
  const y = bell(k, 0.1, 0.55);
  r.hl = mix(r.hl, HD(r, -1, -11, 1), y); r.el = [-0.2, -1, 0];
  r.hr = mix(r.hr, HD(r, 9.5, 2, -6), y); r.er = [-0.2, 1, -1];
  r.arm = 1 + 0.3 * y;
  r.hP = -0.22 * y; r.hR = 0.12 * y;
  r.mouth = y > 0.2 ? 'yawn' : 'smile'; r.mo = y;
  r.eyes = y > 0.3 ? 'happy' : 'open'; r.lid = y > 0.3 ? 1 : 0.45;
  r.sq = 0.03 * y + r.sq;
  r.emo = 'tired';
  return r;
};
P.wave = (t, c, o) => {
  const r = baseFor(t, c, o, 'wave');
  r.hr = HD(r, 3, 11.5 + Math.sin(t * 10) * 2.8, -3.5); r.arm = 1.2; r.er = [0, 1, -1];
  r.hR = Math.sin(t * 5) * 0.06; r.hY = 0.1;
  r.mouth = 'open'; r.mo = 0.45; r.emo = 'happy'; r.brow = 0.4;
  return r;
};
P.wudhu = (t, c, o) => {
  const r = standBase(t, c, true);
  const k = ((t / 7) + c.seed) % 1;
  r.chest[0] += 2.2; r.head[0] += 3.2; r.head[2] -= 1; r.hP = 0.28;
  const face = bell(k, 0.42, 0.62);
  const rub = Math.sin(t * 9) * (1 - face);
  r.hl = mix([11, -2.6 + rub * 0.8, 19 + rub * 0.6], HD(r, 8, -3, -2.5), face);
  r.hr = mix([11, 2.6 - rub * 0.8, 19 - rub * 0.6], HD(r, 8, 3, -2.5), face);
  r.arm = 1 + 0.25 * face; r.el = [-0.3, -1, -0.8]; r.er = [-0.3, 1, -0.8];
  r.lid = face > 0.3 ? 1 : 0.3; r.eyes = face > 0.3 ? 'closed' : 'open'; r.ly = 1;
  r.hP = 0.28 - face * 0.2;
  r.mouth = 'smile'; r.smile = 0.2; r.drops = 1 - face;
  return r;
};
P.badminton = (t, c, o) => {
  const r = standBase(t, c);
  const k = ((t / 1.5) + c.seed) % 1;
  r.fl = [3, -6, 3]; r.fr = [-2.5, 6, 3];
  const ready = H(r, 7, 9, -3), back = HD(r, -4, 10, 2), hit = H(r, 12, 3, -2);
  let e;
  if (k < 0.5) { e = smooth(k / 0.5); r.hr = mix(ready, back, e); }
  else if (k < 0.62) { e = easeOut((k - 0.5) / 0.12); r.hr = mix(back, hit, e); }
  else { e = smooth((k - 0.62) / 0.38); r.hr = mix(hit, ready, e); }
  r.arm = 1.2; r.er = [-0.4, 1, -0.2];
  r.hl = H(r, 8, -8, 6 - smooth(k / 0.5) * 4); r.el = [-0.4, -1, -0.4];
  const hop = Math.max(0, Math.sin(clamp((k - 0.42) / 0.3, 0, 1) * Math.PI)) * 2.2;
  r.pel[2] += hop - 1; r.chest[2] += hop - 1; r.head[2] += hop - 1;
  r.fl[2] += hop; r.fr[2] += hop;
  const tw = k < 0.5 ? smooth(k / 0.5) : 1 - easeOut((k - 0.5) / 0.3);
  r.chest[1] -= tw * 1.5; r.chest[0] -= tw * 1;
  r.hY = 0.15; r.hP = -0.15; r.ly = -1;
  r.mouth = k > 0.5 && k < 0.7 ? 'open' : 'smile'; r.mo = 0.5; r.emo = 'happy';
  r.swing = k > 0.5 && k < 0.7 ? 1 - Math.abs(k - 0.58) / 0.12 : 0;
  return r;
};
// ---- kebiasaan kecil (semua memakai baseFor: bisa berdiri atau duduk di kursi)
// garuk kepala sambil mikir: tangan kanan di sisi kepala, tangan kiri di dagu, mata melirik ke atas
P.think = (t, c, o) => {
  const r = baseFor(t, c, o, 'think');
  const k = ((t / 4) + c.seed) % 1;
  const scr = bell(k, 0.05, 0.6) * Math.sin(t * 13) * 0.9;
  r.hr = HD(r, -0.5, 9.2, 4.5 + scr); r.arm = 1.22; r.er = [-0.2, 1, 0.7];
  r.hl = HD(r, 8.6, -0.5, -9.5); r.el = [-0.4, -1, -0.9];
  r.hR = 0.12 + scr * 0.03; r.hP = -0.06; r.hY = 0.18;
  r.lx = 0.7; r.ly = -0.9; r.brow = 0.45; r.mouth = 'flat'; r.smile = 0.1;
  return r;
};
// kucek mata (lelah setelah lama menatap layar)
P.rub_eyes = (t, c, o) => {
  const r = baseFor(t, c, o, 'rub_eyes');
  const k = ((t / 3.5) + c.seed) % 1;
  const up = bell(k, 0.05, 0.75);
  const rub = Math.sin(t * 11) * up;
  r.hl = mix(r.hl, HD(r, 9.6, -3.4 + rub * 0.9, 0.6 + Math.cos(t * 11) * 0.5), up);
  r.hr = mix(r.hr, HD(r, 9.6, 3.4 - rub * 0.9, 0.6 - Math.cos(t * 11) * 0.5), up);
  r.arm = 1 + 0.22 * up; r.el = [-0.3, -1, -0.8]; r.er = [-0.3, 1, -0.8];
  r.hP = 0.14 * up; r.lid = up > 0.3 ? 1 : 0.5; r.eyes = up > 0.3 ? 'closed' : 'open';
  r.mouth = 'flat'; r.brow = -0.3; r.emo = 'tired';
  return r;
};
// lirik jam tangan (menjelang sholat, makan siang, atau pulang)
P.check_watch = (t, c, o) => {
  const r = baseFor(t, c, o, 'check_watch');
  r.hl = H(r, 9.5, -1.5, -2.2); r.el = [-0.3, -1, -0.9]; r.arm = 1.05;
  r.hP = 0.38; r.hY = -0.32; r.ly = 1; r.lx = -0.6; r.brow = 0.2;
  r.watch = 1;
  return r;
};
// baca chat di HP dengan dua tangan (beda dengan 'phone' = menelepon)
P.scroll = (t, c, o) => {
  const r = baseFor(t, c, o, 'scroll');
  const thumb = Math.max(0, Math.sin(t * 6 + c.seed * 3)) * 0.7;
  r.hr = H(r, 8.4, 1.6, -4.6 + thumb * 0.4); r.hl = H(r, 8, -2.2, -5); r.arm = 1.05;
  r.er = [-0.6, 1, -0.9]; r.el = [-0.6, -1, -0.9];
  r.hP = 0.42; r.hY = vnoise(t * 0.3 + c.seed) * 0.08; r.ly = 1; r.lx = vnoise(t * 0.9) * 0.5;
  r.smile = 0.6 + vnoise(t * 0.4 + c.seed) * 0.4;
  return r;
};
// regang leher: tangan di tengkuk, kepala miring kiri-kanan
P.neck = (t, c, o) => {
  const r = baseFor(t, c, o, 'neck');
  const k = ((t / 4.5) + c.seed) % 1;
  const tilt = 0.55 + 0.45 * Math.sin(k * TAU);   // kepala dimiringkan menjauhi tangan, pelan-pelan
  r.hr = HD(r, -1.5, 8.2, -8.5 + tilt); r.arm = 1.12; r.er = [-0.2, 1, 0.1];
  r.hl = H(r, 1, -11, -8); r.el = [-0.6, -1, 0];
  r.hR = -tilt * 0.36; r.hP = -0.04; r.head[1] -= tilt * 1.4;
  r.lid = 0.8; r.eyes = Math.abs(tilt) > 0.5 ? 'closed' : 'open'; r.mouth = 'o'; r.mo = 0.2;
  return r;
};
// rapikan meja: tumpuk kertas, geser keyboard, tutup laptop
P.tidy = (t, c, o) => {
  const r = baseFor(t, c, o, 'tidy');
  const k = ((t / 2.6) + c.seed) % 1;
  const sw = Math.sin(k * TAU);
  r.chest[0] += 2.5; r.head[0] += 3.5; r.head[2] -= 1;
  const zz = o.sitting ? DESK + 2 : DESK + 3;
  r.hl = [14 + sw * 1.5, -5 + sw * 2.5, zz + Math.max(0, -sw) * 1.5];
  r.hr = [14 - sw * 1.5, 5 + sw * 2.5, zz + Math.max(0, sw) * 1.5];
  r.el = [-0.3, -1, -0.6]; r.er = [-0.3, 1, -0.6]; r.arm = 1.12;
  r.hP = 0.45; r.ly = 1; r.lx = sw * 0.5; r.over = 'arms';
  return r;
};
// pakai / lepas sepatu di rak sandal: membungkuk, tangan ke sepatu kanan
P.shoes = (t, c, o) => {
  const r = base(); const b = breath(t, c);
  const k = ((t / 2.2) + c.seed) % 1;
  const tug = Math.sin(k * TAU) * 0.8;
  r.pel = [-2.5, 0, 16.5]; r.chest = [5.5, 0, 22.5 + b * 0.2]; r.head = [15, 0, 27 + b * 0.2];
  r.fl = [-1.5, -4.8, 3]; r.fr = [4.5, 4.2, 3.4 + Math.max(0, tug) * 0.6];
  r.kl = [1, -0.2, 0.2]; r.kr = [1, 0.2, 0.3];
  r.hr = [7 + tug * 0.6, 5.6, 6.5]; r.hl = [6.5, 2.2, 7.5 - tug * 0.4]; r.arm = 1.16;
  r.el = [0.3, -1, 0.6]; r.er = [0.3, 1, 0.6];
  r.hP = 0.95; r.ly = 1; r.lid = 0.3; r.smile = 0.3;
  return r;
};
// gulung / turunkan lengan baju (sebelum dan sesudah wudhu)
P.sleeve = (t, c, o) => {
  const r = baseFor(t, c, o, 'sleeve');
  const k = ((t / 3) + c.seed) % 1;
  const side = k < 0.5 ? 1 : -1;
  const roll = Math.sin(t * 9) * 0.8;
  const fore = H(r, 7.5, side * 5.5, -6.5);
  const grip = H(r, 8.8 + roll * 0.4, side * 2.2, -5.2 + roll);
  if (side > 0) { r.hr = fore; r.hl = grip; } else { r.hl = fore; r.hr = grip; }
  r.el = [-0.6, -1, -0.8]; r.er = [-0.6, 1, -0.8];
  r.hP = 0.4; r.hY = side * 0.2; r.ly = 1; r.lx = side * 0.4;
  return r;
};
// ---- sholat (selalu tenang, tanpa goyangan idle)
P.pray_qiyam = (t, c, o) => {
  const r = standBase(t, c, true);
  r.hl = H(r, 6.5, -1.2, -4.2); r.hr = H(r, 7.2, 1.2, -3.4);
  r.el = [-0.5, -1, -0.6]; r.er = [-0.5, 1, -0.6];
  r.hP = 0.28; r.ly = 1; r.lid = 0.45; r.smile = 0.1; r.sq *= 0.5;
  return r;
};
P.pray_ruku = (t, c, o) => {
  const r = base(); const b = breath(t, c);
  r.pel = [-2.5, 0, 19.5]; r.chest = [7.5, 0, 20.5 + b * 0.2]; r.head = [19.5, 0, 19.5 + b * 0.2];
  r.hP = 1.35; r.fl = [0, -4.6, 3]; r.fr = [0, 4.6, 3];
  r.hl = [1.6, -5.4, 11.5]; r.hr = [1.6, 5.4, 11.5]; r.el = [0.2, -1, 0.3]; r.er = [0.2, 1, 0.3];
  r.kl = [1, -0.1, 0]; r.kr = [1, 0.1, 0];
  r.lid = 0.5; r.smile = 0.1;
  return r;
};
P.pray_sujud = (t, c, o) => {
  const r = base(); const b = breath(t, c);
  r.pel = [-1, 0, 13.5 + b * 0.15]; r.chest = [8.5, 0, 13 + b * 0.25]; r.head = [19.5, 0, 11.2];
  r.hP = 1.45;
  r.fl = [-6, -4.2, 4.6]; r.fr = [-6, 4.2, 4.6];
  r.tl = [-0.25, 0, -1]; r.tr = [-0.25, 0, -1];
  r.kl = [1, -0.1, -0.6]; r.kr = [1, 0.1, -0.6];
  r.hl = [17, -9, 3]; r.hr = [17, 9, 3]; r.el = [-0.2, -1, 0.8]; r.er = [-0.2, 1, 0.8];
  r.lid = 1; r.eyes = 'closed'; r.smile = 0.1;
  return r;
};
function duduk(t, c) {
  const r = base(); const b = breath(t, c);
  r.pel = [-2.5, 0, 12.8 + b * 0.1]; r.chest = [-1.6, 0, 22.6 + b * 0.4]; r.head = [-0.8, 0, 44.6 + b * 0.45];
  r.fl = [-6.5, -4.2, 3]; r.fr = [-6.5, 4.2, 3];
  r.tl = [-1, 0, -0.15]; r.tr = [-1, 0, -0.15];
  r.kl = [1, -0.12, -0.3]; r.kr = [1, 0.12, -0.3];
  r.hl = [4.8, -5.4, 12.5]; r.hr = [4.8, 5.4, 12.5]; r.el = [-0.6, -1, -0.3]; r.er = [-0.6, 1, -0.3];
  r.hP = 0.25; r.ly = 1; r.lid = 0.45; r.smile = 0.15; r.sq = b * 0.01;
  return r;
}
P.pray_duduk = (t, c, o) => duduk(t, c);
P.pray_salam = (t, c, o) => {
  const r = duduk(t, c);
  const k = (t / 5) % 1;
  const right = smooth((k - 0.1) / 0.12) * (1 - smooth((k - 0.42) / 0.12));
  const left = smooth((k - 0.55) / 0.12) * (1 - smooth((k - 0.87) / 0.12));
  r.hY = (right - left) * 1.15; r.hP = 0.05;
  r.lid = 0.25; r.ly = 0.3;
  r.mouth = right > 0.6 || left > 0.6 ? 'talk' : 'smile';
  return r;
};

// ---------------------------------------------------------------- blending
function cloneP(p) { const o = {}; for (const k in p) { const v = p[k]; o[k] = Array.isArray(v) ? v.slice() : v; } return o; }
function blendP(a, b, k) {
  const o = {};
  for (const key in b) {
    const va = a[key], vb = b[key];
    if (typeof vb === 'number' && typeof va === 'number') o[key] = lerp(va, vb, k);
    else if (Array.isArray(vb) && Array.isArray(va)) o[key] = [lerp(va[0], vb[0], k), lerp(va[1], vb[1], k), lerp(va[2], vb[2], k)];
    else o[key] = vb;
  }
  return o;
}

// ---------------------------------------------------------------- rambut (garis poni)
function fringeElev(style, phi) {
  const ap = Math.abs(phi);
  switch (style) {
    case 'slick': return 0.66 + 0.16 * phi - 0.25 * smooth((ap - 1.0) / 0.5);
    case 'long': return 0.66 - 0.42 * Math.min(1, ap / 1.0) - 0.1 * smooth((ap - 1.1) / 0.4);
    case 'pony': return 0.42 + 0.2 * (phi + 1.5) / 3 - 0.09 * Math.abs(Math.sin(phi * 4.2)) - 0.2 * smooth((ap - 1.1) / 0.4);
    default: return 0.5 - 0.15 * Math.abs(Math.sin(phi * 3.6 + 0.3)) - 0.3 * smooth((ap - 1.05) / 0.45);
  }
}

// ---------------------------------------------------------------- pabrik karakter
export function createCharacter(member) {
  const look = member.look || {};
  const id = String(member.id || member.name || 'x');
  const style = look.style || 'short';
  const acc = new Set(look.acc || []);
  const female = look.gender === 'f' || id === 'sonnet' || id === 'haiku' || style === 'long' || style === 'pony';
  const lead = !!(member.imam || id === 'budi' || /lead/i.test(member.role || ''));
  const c = { seed: hashStr(id), id };
  const accent = member.color || '#e8832a';
  const body = look.body || '#3b4250';
  const pants = lead ? '#2e3240' : sat(body) > 0.4 || lum(body) > 0.6 ? '#3d4a66' : shade(body, -0.3);
  const pal = {
    body, shirt: look.shirt || '#ffffff', skin: look.skin || '#e9bf98', hair: look.hair || '#2a1d14',
    pants, shoe: style === 'pony' ? '#f1ede6' : '#3a2c26', accent,
  };
  const scale = lead ? 1.07 : 1;
  const st = { key: null, from: null, t0: 0, last: null, yaw: null, lt: null };

  function evalPose(pose, t, o) {
    const fn = P[pose] || P.stand;
    let r = fn(t, c, o);
    const moving = o.moving && pose !== 'walk' && WALKABLE.has(pose);
    if (moving) applyWalk(r, t, c, o, false);
    return r;
  }

  function headTop(pose) {
    const o = { seatW: 14 / ZS };
    const r = (P[pose] || P.stand)(0, c, o);
    const pray = PRAY.has(pose) || pose === 'wudhu';
    const extra = pray ? (female ? 2 : 4.5) : 1.5;
    return -(r.head[2] * ZS + 11 * Math.cos(Math.min(r.hP, 1.2) * 0.5) + extra) * scale;
  }

  function draw(ctx, x, y, dir, pose, t, opts) {
    const o = opts || {};
    if (!P[pose]) pose = 'stand';
    o.seatW = (o.seat == null ? 14 : o.seat) / ZS;
    // --- arah hadap halus
    const target = typeof dir === 'number' ? dir : (DIR_ANG[dir] ?? 0);
    let dt = st.lt == null ? 1 : t - st.lt;
    if (dt < 0 || dt > 1) dt = 1;
    st.lt = t;
    if (st.yaw == null || dt >= 1) st.yaw = target;
    else st.yaw = wrapA(st.yaw + wrapA(target - st.yaw) * (1 - Math.exp(-dt * 13)));

    // --- pose + blending 0.25 s
    const key = pose + (o.moving ? '+m' : '') + (o.sitting != null ? (o.sitting ? '+s' : '+u') : '');
    let r = evalPose(pose, t, o);
    if (st.key !== key) {
      if (st.last && st.key != null && dt < 1) { st.from = st.last; st.t0 = t; } else st.from = null;
      st.key = key;
    }
    if (st.from) {
      const k = (t - st.t0) / (PRAY.has(pose) ? 0.7 : BLEND); // gerakan sholat pelan dan tenang
      if (k >= 1 || k < 0) st.from = null; else r = blendP(st.from, r, smooth(k));
    }
    st.last = cloneP(r);

    const pray = PRAY.has(pose);
    const covered = pray || pose === 'wudhu';
    const mukena = covered && female;
    const peci = covered && !female;
    const barefoot = pray || (!!o.barefoot && pose !== 'shoes');
    let prop = covered ? null : (PROP_POSE[pose] ? (o.hold || PROP_POSE[pose]) : (o.hold || null));
    if (pose === 'badminton') prop = 'racket';
    if (prop && !PROP_POSE[pose] && !HANDS_BUSY.has(pose)) {
      if (pose === 'walk' || pose === 'stand' || pose === 'sit' || pose === 'talk' || pose === 'present' || o.moving) holdRight(r);
    }
    if (HANDS_BUSY.has(pose)) prop = null;

    // --- ekspresi
    const emo = o.emotion || r.emo || 'neutral';
    let smile = r.smile, brow = r.brow, lid = r.lid, mouth = r.mouth, mo = r.mo, eyes = r.eyes;
    if (!pray && eyes === 'open') {
      if (emo === 'happy') { smile = Math.max(smile, 1); brow = Math.max(brow, 0.3); }
      else if (emo === 'tired') { lid = Math.max(lid, 0.45); smile = Math.min(smile, 0.05); brow = -0.25; }
      else if (emo === 'focused') { brow = Math.min(brow, -0.55); smile = Math.min(smile, 0.15); if (mouth === 'smile') mouth = 'flat'; }
    }
    if (o.talking && !pray && pose !== 'sleep' && mouth !== 'yawn' && mouth !== 'chew') mouth = 'talk';
    // kedip + lirikan
    let blink = 0;
    if (eyes === 'open') {
      const per = 3.1 + c.seed * 1.6; const kb = Math.floor(t / per + c.seed * 7);
      const tb = t - (kb - c.seed * 7) * per - rnd(kb) * (per - 0.4);
      if (tb > 0 && tb < 0.16) blink = 1 - Math.abs(tb - 0.08) / 0.08;
      if (rnd(kb + 99) > 0.8 && tb > 0.25 && tb < 0.41) blink = Math.max(blink, 1 - Math.abs(tb - 0.33) / 0.08);
    }
    let lx = r.lx, ly = r.ly;
    if (!pray && eyes === 'open') {
      const ks = Math.floor(t / 1.9 + c.seed * 11);
      const g = rnd(ks * 3.1) > 0.4 ? 1 : 0;
      lx = clamp(lx + (rnd(ks) * 2 - 1) * 0.9 * g, -1, 1); ly = clamp(ly + (rnd(ks + 17) * 2 - 1) * 0.45 * g, -1, 1);
    }

    // --- rangka dunia
    const bodyCheat = (pray ? -0.3 : 0.14) * Math.sin(2 * wrapA(CAM - st.yaw));
    const yaw = st.yaw + bodyCheat;
    const ca = Math.cos(yaw), sa = Math.sin(yaw);
    const F = [ca, sa, 0], S = [-sa, ca, 0], U = [0, 0, 1];
    const W = (p) => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca, p[2]];
    const pel = W(r.pel), chest = W(r.chest), head = W(r.head);
    const tU = nrm(sub(chest, pel)); const tF = nrm(cross(S, tU));
    const shL = madd(madd(chest, tU, 3.4), S, -8.8), shR = madd(madd(chest, tU, 3.4), S, 8.8);
    const hipL = madd(madd(pel, tU, -1.6), S, -4.5), hipR = madd(madd(pel, tU, -1.6), S, 4.5);
    const am = r.arm || 1;
    const [elL, wrL] = ik(shL, W(r.hl), 7.4 * am, 7 * am, W(r.el));
    const [elR, wrR] = ik(shR, W(r.hr), 7.4 * am, 7 * am, W(r.er));
    const [knL, anL] = ik(hipL, W(r.fl), 8.6, 8.2, W(r.kl));
    const [knR, anR] = ik(hipR, W(r.fr), 8.6, 8.2, W(r.kr));
    const toeL = madd(anL, nrm(W(r.tl)), barefoot ? 3.8 : 4.4), toeR = madd(anR, nrm(W(r.tr)), barefoot ? 3.8 : 4.4);

    // kerangka kepala (yaw / pitch / roll) + sedikit "cheat" agar wajah lebih menghadap kamera
    const hc = (pray ? -0.3 : 0.4) * Math.sin(2 * wrapA(CAM - st.yaw)) - bodyCheat;
    const hy = yaw + r.hY + hc;
    let hF = [Math.cos(hy), Math.sin(hy), 0], hS = [-Math.sin(hy), Math.cos(hy), 0], hU = [0, 0, 1];
    const cp = Math.cos(r.hP), sp = Math.sin(r.hP);
    const hF2 = sub(mul(hF, cp), mul(hU, sp)); const hU2 = add(mul(hU, cp), mul(hF, sp)); hF = hF2; hU = hU2;
    const cr = Math.cos(r.hR), sr = Math.sin(r.hR);
    const hS2 = add(mul(hS, cr), mul(hU, sr)); const hU3 = sub(mul(hU, cr), mul(hS, sr)); hS = hS2; hU = hU3;
    const HR = 11;

    let L = [];
    const sph = (w, rad, col, extra) => { const p = { k: 0, d: DEP(w), x: PX(w), y: PYf(w), r: rad, col }; if (extra) Object.assign(p, extra); L.push(p); return p; };
    const cap = (a, ra, b, rb, col, extra) => { const p = { k: 1, d: (DEP(a) + DEP(b)) / 2, x1: PX(a), y1: PYf(a), r1: ra, x2: PX(b), y2: PYf(b), r2: rb, col }; if (extra) Object.assign(p, extra); L.push(p); return p; };
    const fn = (d, f) => L.push({ k: 3, d, f });

    const skin = pal.skin;
    const MUK = '#fbfaf5';
    const jacket = mukena ? MUK : pal.body;
    const legCol = pal.pants;
    const footCol = barefoot ? skin : pal.shoe;

    // --- kaki
    if (!mukena) {
      cap(hipL, 4.3, knL, 3.8, legCol); cap(knL, 3.8, anL, 3.2, legCol);
      cap(hipR, 4.3, knR, 3.8, legCol); cap(knR, 3.8, anR, 3.2, legCol);
      sph(madd(pel, tU, -1.4), 7.9, legCol, { noInk: true });
    } else {
      const kM = mix(knL, knR, 0.5), aM = mix(anL, anR, 0.5);
      const pM = madd(pel, tU, -1);
      cap(pM, 9.4, kM, 9.6, MUK, { noInk: true, dk: -0.08 });
      cap(kM, 9.6, [aM[0], aM[1], Math.max(aM[2], 7)], 7.6, MUK, { noInk: true, dk: -0.08 });
    }
    const fdd = mukena ? 8 : 0;
    const f1 = cap(anL, barefoot ? 2.5 : 3.1, toeL, barefoot ? 2.2 : 2.8, footCol); f1.d += fdd - 0.5;
    const f2 = cap(anR, barefoot ? 2.5 : 3.1, toeR, barefoot ? 2.2 : 2.8, footCol); f2.d += fdd - 0.5;

    // --- badan
    const tBot = madd(pel, tU, 1.6), tTop = chest;
    const torso = cap(tBot, 8.4, tTop, 9.5, jacket, mukena ? { dk: -0.08 } : null);
    const torsoD = torso.d;
    // detail depan/belakang badan
    const tvis = dot(tF, V);
    const cpt = (ax, ay, az, rr = 9.45) => { const n = nrm(add(add(mul(tF, ax), mul(S, ay)), mul(tU, az))); return add(chest, mul(n, rr)); };
    if (!mukena) fn(torsoD + 0.01, (cx, pass) => {
      if (pass === 0) return;
      cx.lineJoin = 'round'; cx.lineCap = 'round';
      if (lead) {
        // batik navy: motif kawung emas di seluruh badan
        const motifs = [[0.0, 0.55], [-0.75, 0.3], [0.75, 0.3], [-0.4, -0.15], [0.4, -0.15], [0, -0.55], [-1.05, -0.4], [1.05, -0.4], [Math.PI, 0.2], [Math.PI - 0.7, -0.3], [Math.PI + 0.7, -0.3], [Math.PI * 0.5, 0.1], [-Math.PI * 0.5, 0.1]];
        const gold = [], dots = [];
        for (const [ang, el] of motifs) {
          const n = nrm(add(add(mul(tF, Math.cos(ang) * Math.cos(el)), mul(S, Math.sin(ang) * Math.cos(el))), mul(tU, Math.sin(el))));
          const vv = dot(n, V); if (vv < 0.12) continue;
          const pc = el < -0.2 ? add(mix(tBot, chest, 0.45), mul(n, 8.9)) : add(chest, mul(n, 9.3));
          const px = PX(pc), py = PYf(pc), s = 1.15 * (0.5 + 0.5 * vv);
          for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const ex = px + Math.cos(a) * s * 1.1, ey = py + Math.sin(a) * s * 1.1; gold.push(ex, ey, s, a); }
          dots.push(px, py, s * 0.45);
        }
        cx.fillStyle = '#e3b65a'; cx.beginPath();
        for (let i = 0; i < gold.length; i += 4) { cx.moveTo(gold[i] + Math.cos(gold[i + 3]) * gold[i + 2], gold[i + 1] + Math.sin(gold[i + 3]) * gold[i + 2]); cx.ellipse(gold[i], gold[i + 1], gold[i + 2], gold[i + 2] * 0.55, gold[i + 3], 0, TAU); }
        cx.fill();
        cx.fillStyle = '#7fb0e6'; cx.beginPath();
        for (let i = 0; i < dots.length; i += 3) { cx.moveTo(dots[i] + dots[i + 2], dots[i + 1]); cx.arc(dots[i], dots[i + 1], dots[i + 2], 0, TAU); }
        cx.fill();
      }
      if (tvis > 0.02) {
        const a1 = cpt(0.5, -0.46, 0.74), a2 = cpt(0.5, 0.46, 0.74), b1 = cpt(1, 0, lead ? 0.28 : -0.2);
        if (!lead) {
          // jaket terbuka: kemeja berbentuk V
          cx.fillStyle = pal.shirt;
          cx.beginPath(); cx.moveTo(PX(a1), PYf(a1)); cx.lineTo(PX(a2), PYf(a2)); cx.lineTo(PX(b1), PYf(b1)); cx.closePath(); cx.fill();
          cx.strokeStyle = shade(pal.body, -0.35); cx.lineWidth = 1; cx.stroke();
          const z1 = b1, z2 = add(tBot, mul(tF, 8.3));
          cx.strokeStyle = shade(pal.body, -0.28); cx.beginPath(); cx.moveTo(PX(z1), PYf(z1)); cx.lineTo(PX(z2), PYf(z2)); cx.stroke();
          // kerah kemeja
          const k1 = cpt(0.62, -0.3, 0.8, 9.9), k2 = cpt(0.62, 0.3, 0.8, 9.9), km = cpt(0.9, 0, 0.45, 9.7);
          cx.fillStyle = shade(pal.shirt, -0.06);
          cx.beginPath(); cx.moveTo(PX(a1), PYf(a1)); cx.lineTo(PX(k1), PYf(k1)); cx.lineTo(PX(km), PYf(km)); cx.closePath(); cx.fill();
          cx.beginPath(); cx.moveTo(PX(a2), PYf(a2)); cx.lineTo(PX(k2), PYf(k2)); cx.lineTo(PX(km), PYf(km)); cx.closePath(); cx.fill();
        } else {
          // kerah batik + kancing
          const km = cpt(1, 0, 0.42);
          cx.fillStyle = shade(pal.body, 0.18);
          cx.beginPath(); cx.moveTo(PX(a1), PYf(a1)); cx.lineTo(PX(km), PYf(km)); cx.lineTo(PX(cpt(0.85, -0.25, 0.5)), PYf(cpt(0.85, -0.25, 0.5))); cx.closePath(); cx.fill();
          cx.beginPath(); cx.moveTo(PX(a2), PYf(a2)); cx.lineTo(PX(km), PYf(km)); cx.lineTo(PX(cpt(0.85, 0.25, 0.5)), PYf(cpt(0.85, 0.25, 0.5))); cx.closePath(); cx.fill();
          const z2 = add(tBot, mul(tF, 8.3));
          cx.strokeStyle = shade(pal.body, -0.3); cx.lineWidth = 1;
          cx.beginPath(); cx.moveTo(PX(km), PYf(km)); cx.lineTo(PX(z2), PYf(z2)); cx.stroke();
        }
        // lanyard + kartu ID
        if (acc.has('lanyard')) {
          const sw = (r.walkS || 0) * 0.8;
          const card = add(cpt(1, 0.05 * sw, lead ? -0.12 : -0.3, 10.2), mul(S, sw));
          const l1 = cpt(0.35, -0.62, 0.7, 9.8), l2 = cpt(0.35, 0.62, 0.7, 9.8);
          const cx0 = PX(card), cy0 = PYf(card);
          cx.strokeStyle = lead ? accent : '#3f7fd0'; cx.lineWidth = 1.5;
          cx.beginPath(); cx.moveTo(PX(l1), PYf(l1)); cx.quadraticCurveTo(cx0 - 2, cy0 - 5, cx0, cy0 - 3); cx.quadraticCurveTo(cx0 + 2, cy0 - 5, PX(l2), PYf(l2)); cx.stroke();
          const w = 4.6 * (0.6 + 0.4 * tvis / 0.62), h = 5.8;
          cx.fillStyle = OUT; cx.fillRect(cx0 - w / 2 - 0.8, cy0 - 3.4, w + 1.6, h + 1.6);
          cx.fillStyle = '#fffdf6'; cx.fillRect(cx0 - w / 2, cy0 - 2.6, w, h);
          cx.fillStyle = lead ? accent : '#3f7fd0'; cx.fillRect(cx0 - w / 2, cy0 - 2.6, w, 1.8);
          cx.fillStyle = '#8b97a8'; cx.fillRect(cx0 - w / 2 + 0.8, cy0 + 0.2, w * 0.35, 1.8);
        }
        if (lead) { // pin bintang pemimpin
          const pn = cpt(0.72, -0.62, 0.22, 9.8); const px = PX(pn), py = PYf(pn);
          cx.fillStyle = '#ffcf4a'; cx.strokeStyle = OUT; cx.lineWidth = 0.7;
          cx.beginPath();
          for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? 0.9 : 2.1; cx.lineTo(px + Math.cos(a) * rr, py + Math.sin(a) * rr); }
          cx.closePath(); cx.fill();
        }
      } else if (acc.has('lanyard')) {
        const a1 = cpt(-0.2, -0.75, 0.72), a2 = cpt(-0.2, 0.75, 0.72), m = cpt(-0.6, 0, 0.88);
        cx.strokeStyle = lead ? accent : '#3f7fd0'; cx.lineWidth = 1.5;
        cx.beginPath(); cx.moveTo(PX(a1), PYf(a1)); cx.quadraticCurveTo(PX(m), PYf(m), PX(a2), PYf(a2)); cx.stroke();
      }
    });
    // syal Fable: cincin tebal di leher + ujung syal menjuntai di depan
    if (acc.has('scarf') && !covered) {
      const nk = madd(chest, tU, 7.4);
      const nx = PX(nk), ny = PYf(nk);
      fn(torsoD + 0.02, (cx, pass) => {
        if (pass === 0) { cx.fillStyle = OUT; cx.beginPath(); cx.ellipse(nx, ny, 7.6 + OL, 4.6 + OL, 0, 0, TAU); cx.fill(); return; }
        cx.fillStyle = shade(accent, -0.2); cx.beginPath(); cx.ellipse(nx, ny, 7.6, 4.6, 0, 0, TAU); cx.fill();
        cx.fillStyle = accent; cx.beginPath(); cx.ellipse(nx - 0.6, ny - 0.9, 6.6, 3.4, 0, 0, TAU); cx.fill();
        cx.strokeStyle = shade(accent, 0.3); cx.lineWidth = 0.9; cx.beginPath(); cx.ellipse(nx - 0.6, ny - 0.4, 5.2, 2.4, 0, Math.PI * 0.15, Math.PI * 0.85); cx.stroke();
      });
      if (tvis > 0) {
        const tl0 = cpt(0.85, 0.35, 0.5, 10), tl1 = add(cpt(1, 0.45, -0.3, 10.4), [0, 0, -1]);
        cap(tl0, 2.2, tl1, 1.9, accent).d = torsoD + 0.03;
      }
    }
    // jubah mukena atas (tudung sampai pinggang)
    if (mukena) {
      const top = madd(head, hF, -1.2);
      cap(top, 11.9, madd(pel, tU, -1.5), 13.8, MUK, { d: torsoD + 0.05, noInk: true, dk: -0.09 }).d = torsoD + 0.05;
    }

    // --- lengan
    const sleeve = jacket;
    const ovFrom = L.length; // bagian setelah ini boleh digambar ulang di atas meja (opts.overDesk)
    const ovArm = r.over === 'arms' ? { ov: 1 } : null;
    cap(shL, 3.6, elL, 3.2, sleeve); cap(elL, 3.2, wrL, 2.9, sleeve, ovArm);
    cap(shR, 3.6, elR, 3.2, sleeve); cap(elR, 3.2, wrR, 2.9, sleeve, ovArm);
    const handL = sph(wrL, 3.2, skin, ovArm), handR = sph(wrR, 3.2, skin, ovArm);
    handL.d += 0.3; handR.d += 0.3;
    if (r.watch) {
      // jam tangan di pergelangan kiri, kacanya berkilat
      const wa = madd(wrL, nrm(sub(elL, wrL)), 2.6);
      sph(wa, 2.1, '#2b2f3e', { noInk: true }).d = handL.d + 0.05;
      sph(add(wa, [0, 0, 1.2]), 1.2, '#dff3ff', { noOut: true }).d = handL.d + 0.1;
    }
    if (r.fingers) {
      // jari-jari mengetik: tiga ruas kecil di depan tiap telapak, naik-turun bergantian
      for (const [wr, el, hd, tp, sd] of [[wrL, elL, handL, r.tapL || 0, -1], [wrR, elR, handR, r.tapR || 0, 1]]) {
        const fw = nrm([wr[0] - el[0], wr[1] - el[1], 0]);
        const sideV = [-fw[1], fw[0], 0];
        for (let j = 0; j < 3; j++) {
          const off = (j - 1) * 1.5;
          const lift = Math.max(0, Math.sin(t * 17 + j * 2.1 + sd * 1.3 + c.seed * 4)) * 1.1 * Math.min(1, tp + 0.4);
          const a = madd(madd(wr, fw, 2.2), sideV, off);
          const b = add(madd(madd(wr, fw, 4.4), sideV, off * 1.15), [0, 0, -1.6 + lift]);
          cap(a, 1.15, b, 0.95, skin, { ov: 1 }).d = hd.d + 0.05;
        }
      }
    }
    if (r.point > 0.5) {
      const dirR = nrm(sub(wrR, elR)); const tip = madd(wrR, dirR, 4.2);
      cap(wrR, 1.2, tip, 1, skin).d = handR.d + 0.1;
    }

    // --- leher & kepala
    const neckA = madd(chest, tU, 6), neckB = madd(head, hU, -7);
    if (!mukena) cap(neckA, 3.6, neckB, 3.4, skin, { noInk: true });
    const hd = DEP(head);
    const hx = PX(head), hyS = PYf(head);
    const fvis = dot(hF, V);
    const fv = smooth((fvis + 0.12) / 0.5);

    // rambut belakang (panjang / kuncir)
    const sway = Math.sin(t * 2.3 + c.seed * 5) * 0.8 + (r.walkS || 0) * 1.5;
    if (!mukena) {
      if (style === 'long') {
        cap(add(head, add(mul(hF, -3), mul(hU, 1))), 10.6, add(head, add(add(mul(hF, -5), mul(hU, -17)), mul(hS, sway * 0.5))), 9.4, pal.hair, { gl: true });
        for (const sd of [-1, 1]) cap(add(head, add(add(mul(hS, 9.8 * sd), mul(hF, 1.2)), mul(hU, -1))), 3.4, add(head, add(add(mul(hS, 10.4 * sd), mul(hF, 0.6)), mul(hU, -15))), 3.1, pal.hair);
      } else if (style === 'pony') {
        const tie = add(head, add(mul(hF, -10.2), mul(hU, 4.5)));
        const end = add(tie, add(add(mul(hF, -4.5 - Math.abs(sway) * 0.4), mul(hU, -12)), mul(hS, sway * 1.6)));
        cap(add(tie, mul(hU, -1)), 4.2, end, 2.4, pal.hair, { gl: true });
        sph(tie, 2.3, accent).d = DEP(tie) + 0.2;
        for (const sd of [-1, 1]) cap(add(head, add(add(mul(hS, 9.6 * sd), mul(hF, 4.2)), mul(hU, 0))), 2.6, add(head, add(add(mul(hS, 9.8 * sd), mul(hF, 4)), mul(hU, -7.5))), 2, pal.hair);
      } else {
        for (const sd of [-1, 1]) {
          const e = add(head, add(add(mul(hS, 10.4 * sd), mul(hU, -1.2)), mul(hF, -0.4)));
          const ev = dot(nrm(sub(e, head)), V);
          if (ev > -0.25) sph(e, 2.7, skin);
        }
      }
    }
    // headset Haiku
    const headset = acc.has('headset') && !covered;
    if (headset) {
      for (const sd of [-1, 1]) {
        const e = add(head, add(mul(hS, 11.4 * sd), mul(hU, -0.6)));
        const p = sph(e, 3.5, '#3b4150', { gl: true });
        if (sd > 0) {
          const ev = dot(mul(hS, sd), V);
          if (ev > -0.3) {
            const m1 = add(head, add(add(mul(hF, 9.2), mul(hS, 5.5)), mul(hU, -7.2)));
            cap(e, 0.9, m1, 0.8, '#3b4150').d = p.d + 0.05;
            sph(m1, 1.5, accent).d = p.d + 0.06;
          }
        }
      }
    }

    // kepala utama
    fn(hd, (cx, pass) => {
      const hr = mukena ? HR * 1.16 : HR * 1.06;
      const hc0 = mukena ? add(head, add(mul(hU, 0.4), mul(hF, -0.9))) : add(head, add(mul(hU, 1.1), mul(hF, -0.9)));
      const qx = PX(hc0), qy = PYf(hc0);
      if (pass === 0) { cx.fillStyle = OUT; cx.beginPath(); cx.arc(qx, qy, hr + OL, 0, TAU); cx.fill(); return; }
      const top = mukena ? MUK : pal.hair;
      // lapisan rambut / tudung
      cx.fillStyle = shade(top, mukena ? -0.09 : -0.22); cx.beginPath(); cx.arc(qx, qy, hr, 0, TAU); cx.fill();
      cx.fillStyle = top; cx.beginPath(); cx.arc(qx - hr * 0.09, qy - hr * 0.11, hr * 0.84, 0, TAU); cx.fill();
      // wajah
      if (fv > 0.01) {
        cx.save();
        cx.beginPath(); cx.arc(hx, hyS, HR - 0.3, 0, TAU); cx.clip();
        const fc = add(head, add(mul(hF, mukena ? 6.6 : 6.2), mul(hU, mukena ? -1.6 : -1.8)));
        const fr = (mukena ? 7.9 : 10.6) * (0.35 + 0.65 * fv);
        cx.fillStyle = skin; cx.beginPath(); cx.arc(PX(fc), PYf(fc), fr, 0, TAU); cx.fill();
        cx.fillStyle = 'rgba(120,60,40,0.10)'; cx.beginPath(); cx.arc(PX(fc) + fr * 0.15, PYf(fc) + fr * 0.2, fr * 0.95, -0.3, Math.PI * 0.7); cx.fill();
        if (mukena) { cx.strokeStyle = 'rgba(150,140,125,0.55)'; cx.lineWidth = 1; cx.beginPath(); cx.arc(PX(fc), PYf(fc), fr, 0, TAU); cx.stroke(); }
        // poni
        if (!mukena && fvis > -0.05) {
          cx.fillStyle = pal.hair; cx.beginPath();
          for (let i = 0; i <= 18; i++) {
            const phi = -1.55 + i * (3.1 / 18); const e = fringeElev(style, phi);
            const n = add(add(mul(hF, Math.cos(e) * Math.cos(phi)), mul(hS, Math.cos(e) * Math.sin(phi))), mul(hU, Math.sin(e)));
            const p = add(head, mul(n, HR + 0.2));
            i ? cx.lineTo(PX(p), PYf(p)) : cx.moveTo(PX(p), PYf(p));
          }
          for (let i = 0; i <= 6; i++) {
            const phi = 1.55 - i * (3.1 / 6), e = 1.3;
            const n = add(add(mul(hF, Math.cos(e) * Math.cos(phi)), mul(hS, Math.cos(e) * Math.sin(phi))), mul(hU, Math.sin(e)));
            const p = add(head, mul(n, HR + 2));
            cx.lineTo(PX(p), PYf(p));
          }
          cx.closePath(); cx.fill();
        }
        cx.restore();
      }
      // kilau rambut
      if (!mukena) {
        cx.strokeStyle = 'rgba(255,255,255,0.28)'; cx.lineWidth = 1.8; cx.lineCap = 'round';
        cx.beginPath(); cx.arc(qx, qy, hr * 0.72, Math.PI * 1.12, Math.PI * 1.42); cx.stroke();
        if (style === 'slick') { cx.beginPath(); cx.arc(qx, qy, hr * 0.5, Math.PI * 1.25, Math.PI * 1.5); cx.stroke(); }
      } else {
        cx.fillStyle = 'rgba(255,255,255,0.7)'; cx.beginPath(); cx.ellipse(qx - hr * 0.4, qy - hr * 0.45, hr * 0.3, hr * 0.15, -0.6, 0, TAU); cx.fill();
      }
      if (fv > 0.15) drawFace(cx, fv);
    });

    function fp(n, rr = HR) { const p = add(head, mul(n, rr)); return [PX(p), PYf(p)]; }
    function drawFace(cx, fv) {
      cx.lineCap = 'round'; cx.lineJoin = 'round';
      const al = smooth((fv - 0.15) / 0.3);
      cx.globalAlpha = al;
      const eyeN = [], eyeV = [];
      for (const sd of [-1, 1]) {
        const n = nrm(add(add(mul(hF, 0.92), mul(hS, 0.37 * sd)), mul(hU, -0.1)));
        eyeN.push(n); eyeV.push(dot(n, V));
      }
      // pipi merona
      for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        const n = nrm(add(add(mul(hF, 0.8), mul(hS, 0.52 * sd)), mul(hU, -0.36)));
        const v = dot(n, V); if (v < 0.15) continue;
        const [px, py] = fp(n); cx.fillStyle = 'rgba(255,110,110,0.32)';
        cx.beginPath(); cx.ellipse(px, py, 2.1 * (0.5 + 0.5 * v), 1.2, 0, 0, TAU); cx.fill();
      }
      const closed = Math.max(lid, blink);
      for (let i = 0; i < 2; i++) {
        const v = eyeV[i]; if (v < 0.04) continue;
        const [px0, py0] = fp(eyeN[i], HR * 0.98);
        const sqz = clamp(0.4 + 0.6 * v / 0.8, 0.4, 1);
        const rx = 2.45 * sqz, ry = 3.1;
        const px = px0 + lx * 0.45, py = py0 + ly * 0.35;
        if (eyes === 'happy' || (eyes === 'closed' && closed > 0.5)) {
          cx.strokeStyle = '#2a2233'; cx.lineWidth = 1.3; cx.beginPath();
          if (eyes === 'happy') cx.arc(px, py + 1, rx, Math.PI * 1.1, Math.PI * 1.9);
          else cx.arc(px, py - 0.5, rx, Math.PI * 0.1, Math.PI * 0.9);
          cx.stroke(); continue;
        }
        if (closed > 0.85) {
          cx.strokeStyle = '#2a2233'; cx.lineWidth = 1.3; cx.beginPath(); cx.arc(px, py - 1, rx * 1.05, Math.PI * 0.15, Math.PI * 0.85); cx.stroke(); continue;
        }
        const ryy = ry * (1 - closed * 0.85);
        const cy = py + (ry - ryy) * 0.75;
        cx.fillStyle = '#2a2233'; cx.beginPath(); cx.ellipse(px, cy, rx, ryy, 0, 0, TAU); cx.fill();
        cx.fillStyle = '#5b3a2a'; cx.beginPath(); cx.ellipse(px + lx * 0.3, cy + ryy * 0.38, rx * 0.68, ryy * 0.48, 0, 0, TAU); cx.fill();
        cx.fillStyle = '#fff';
        cx.beginPath(); cx.arc(px - rx * 0.35 + lx * 0.4, cy - ryy * 0.4, 1.05, 0, TAU); cx.fill();
        if (ryy > 1.5) { cx.beginPath(); cx.arc(px + rx * 0.35, cy + ryy * 0.4, 0.5, 0, TAU); cx.fill(); }
        if (closed > 0.15) { cx.strokeStyle = '#2a2233'; cx.lineWidth = 1.1; cx.beginPath(); cx.moveTo(px - rx * 1.1, cy - ryy); cx.lineTo(px + rx * 1.1, cy - ryy); cx.stroke(); }
      }
      // alis
      cx.strokeStyle = shade(pal.hair, -0.1); cx.lineWidth = 1.25;
      if (!mukena || true) for (let i = 0; i < 2; i++) {
        const sd = i ? 1 : -1;
        const n = nrm(add(add(mul(hF, 0.86), mul(hS, 0.4 * sd)), mul(hU, 0.33)));
        const v = dot(n, V); if (v < 0.08) continue;
        const [px, py] = fp(n, HR * 1.0);
        const w = 1.9 * clamp(0.4 + 0.6 * v / 0.8, 0.4, 1);
        const lift = -brow * 0.9;
        const tilt = (brow < 0 ? -brow * 0.9 : -brow * 0.35);
        // ujung dalam alis menurun saat fokus
        const inX = px - sd * w * Math.sign(PX(mul(hS, 1)) || 1), outX = px + sd * w * Math.sign(PX(mul(hS, 1)) || 1);
        cx.beginPath(); cx.moveTo(inX, py + lift + tilt); cx.lineTo(outX, py + lift - tilt * 0.3); cx.stroke();
      }
      // kacamata Opus
      if (acc.has('glasses') && pose !== 'wudhu') {
        const pts = [];
        for (let i = 0; i < 2; i++) { if (eyeV[i] < 0.04) { pts.push(null); continue; } pts.push(fp(eyeN[i], HR * 1.0)); }
        cx.strokeStyle = '#2f2a38'; cx.lineWidth = 1.15;
        pts.forEach((p, i) => {
          if (!p) return; const sqz = clamp(0.4 + 0.6 * eyeV[i] / 0.8, 0.4, 1);
          cx.fillStyle = 'rgba(210,235,255,0.22)';
          cx.beginPath(); cx.ellipse(p[0], p[1], 3.9 * sqz + 0.4, 3.5, 0, 0, TAU); cx.fill(); cx.stroke();
        });
        if (pts[0] && pts[1]) {
          const a = pts[0], b = pts[1]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - 1.2;
          cx.beginPath(); cx.moveTo(lerp(a[0], b[0], 0.3), a[1] - 0.8); cx.quadraticCurveTo(mx, my - 0.6, lerp(a[0], b[0], 0.7), b[1] - 0.8); cx.stroke();
        }
      }
      // hidung
      const nn = nrm(add(mul(hF, 1), mul(hU, -0.24)));
      if (dot(nn, V) > 0.1) { const [px, py] = fp(nn, HR * 1.01); cx.fillStyle = shade(skin, -0.22); cx.beginPath(); cx.ellipse(px, py, 0.8, 0.55, 0, 0, TAU); cx.fill(); }
      // mulut
      const mn = nrm(add(mul(hF, 0.93), mul(hU, -0.42)));
      const mv = dot(mn, V);
      if (mv > 0.05) {
        const [px, py] = fp(mn, HR * 1.0);
        const w = 2.5 * clamp(0.45 + 0.55 * mv / 0.8, 0.45, 1);
        let open = 0;
        if (mouth === 'talk') { const g = vnoise(t * 1.6 + c.seed * 5) > -0.55 ? 1 : 0; open = g * (0.2 + 0.8 * Math.abs(vnoise(t * 10 + c.seed * 3))); }
        else if (mouth === 'open') open = 0.35 + 0.5 * mo;
        else if (mouth === 'yawn') open = mo * 1.6;
        else if (mouth === 'o') open = 0.35 * (mo || 0.5) + 0.15;
        else if (mouth === 'chew') open = 0.15 + 0.25 * Math.max(0, Math.sin(t * 11));
        if (mouth === 'flat') {
          cx.strokeStyle = '#6b3a2e'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(px - w * 0.6, py); cx.lineTo(px + w * 0.6, py); cx.stroke();
        } else if (open < 0.12 && mouth !== 'o') {
          const sm = clamp(smile, -1, 1.2);
          if (sm > 0.8) {
            cx.fillStyle = '#7a2e2a'; cx.beginPath(); cx.moveTo(px - w, py - 0.5); cx.quadraticCurveTo(px, py + 3.4, px + w, py - 0.5); cx.closePath(); cx.fill();
            cx.fillStyle = '#ff8f86'; cx.beginPath(); cx.ellipse(px, py + 1.4, w * 0.45, 0.7, 0, 0, TAU); cx.fill();
          } else {
            cx.strokeStyle = '#6b3a2e'; cx.lineWidth = 1.2; cx.beginPath(); cx.moveTo(px - w * 0.8, py - 0.3); cx.quadraticCurveTo(px, py + 0.4 + sm * 2.2, px + w * 0.8, py - 0.3); cx.stroke();
          }
        } else {
          const ow = mouth === 'o' ? w * 0.55 : mouth === 'chew' ? w * (0.6 + 0.2 * Math.sin(t * 11)) : w * (0.75 + 0.15 * open);
          const oh = 0.7 + open * 2.4;
          cx.fillStyle = '#7a2e2a'; cx.beginPath(); cx.ellipse(px, py + oh * 0.35, ow, oh, 0, 0, TAU); cx.fill();
          if (oh > 1.6) { cx.fillStyle = '#ff8f86'; cx.beginPath(); cx.ellipse(px, py + oh * 0.8, ow * 0.6, oh * 0.35, 0, 0, TAU); cx.fill(); }
        }
      }
      cx.globalAlpha = 1;
    }

    // peci hitam
    if (peci) {
      fn(hd + 0.4, (cx, pass) => {
        const b0 = add(head, add(mul(hU, 6.2), mul(hF, -1.2)));
        const pts = [], topPts = [];
        const u1 = hF, u2 = hS;
        for (let i = 0; i < 12; i++) {
          const a = i / 12 * TAU; const off = add(mul(u1, Math.cos(a) * 9.3), mul(u2, Math.sin(a) * 9.3));
          const pb = add(b0, off), pt = add(add(b0, mul(hU, 5.4)), mul(off, 0.96));
          pts.push(S2(pb)); pts.push(S2(pt)); topPts.push(S2(pt));
        }
        const hl = hull(pts);
        if (pass === 0) { cx.fillStyle = OUT; cx.strokeStyle = OUT; cx.lineWidth = OL * 2; cx.lineJoin = 'round'; cx.beginPath(); polyPath(cx, hl); cx.fill(); cx.stroke(); return; }
        cx.fillStyle = '#1e1e26'; cx.beginPath(); polyPath(cx, hl); cx.fill();
        cx.fillStyle = '#32323e'; cx.beginPath(); polyPath(cx, topPts); cx.fill();
        cx.strokeStyle = 'rgba(255,255,255,0.18)'; cx.lineWidth = 1; cx.beginPath();
        const m0 = add(b0, mul(hU, 1.6));
        for (let i = 0; i <= 12; i++) { const a = i / 12 * TAU; const p = add(m0, add(mul(u1, Math.cos(a) * 10), mul(u2, Math.sin(a) * 10))); if (dot(add(mul(u1, Math.cos(a)), mul(u2, Math.sin(a))), V) < 0) { cx.moveTo(PX(p), PYf(p)); continue; } cx.lineTo(PX(p), PYf(p)); }
        cx.stroke();
      });
    }
    // bando headset
    if (headset) {
      fn(hd + 0.3, (cx, pass) => {
        cx.lineCap = 'round'; cx.lineJoin = 'round';
        cx.strokeStyle = pass ? '#4a5060' : OUT; cx.lineWidth = pass ? 2.2 : 2.2 + OL * 2;
        cx.beginPath();
        for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI; const p = add(head, add(add(mul(hS, Math.cos(a) * 11.8), mul(hU, Math.sin(a) * 11.8)), mul(hF, -1.2))); i ? cx.lineTo(PX(p), PYf(p)) : cx.moveTo(PX(p), PYf(p)); }
        cx.stroke();
      });
    }

    // --- barang bawaan
    if (prop) addProp(prop);
    function addProp(kind) {
      const hRw = wrR, hLw = wrL;
      const dR = DEP(hRw);
      if (kind === 'coffee' || kind === 'bottle' || kind === 'mug') {
        const isB = kind === 'bottle', isM = kind === 'mug';
        const bot = add(hRw, add(mul(F, isB ? 0.6 : 1.4), [0, 0, isB ? -3.5 : -2.6]));
        fn(DEP(bot) + 0.5, (cx, pass) => {
          const rad = isB ? 1.8 : 2.5, h = isB ? 8.5 : 5.2;
          const pts = [], tp = [];
          for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; const off = [Math.cos(a) * rad, Math.sin(a) * rad, 0]; pts.push(S2(add(bot, off))); const q = S2(add(bot, [off[0], off[1], h])); pts.push(q); tp.push(q); }
          const hl = hull(pts);
          if (pass === 0) { cx.fillStyle = OUT; cx.strokeStyle = OUT; cx.lineWidth = OL * 2; cx.lineJoin = 'round'; cx.beginPath(); polyPath(cx, hl); cx.fill(); cx.stroke(); return; }
          // mug = cangkir dari meja sendiri (oranye; biru untuk Budi), sama dengan yang ada di meja
          cx.fillStyle = isB ? '#58b4ee' : isM ? (lead ? '#3E86D9' : '#E8832A') : '#fbf7ef'; cx.beginPath(); polyPath(cx, hl); cx.fill();
          cx.fillStyle = isB ? '#9fd8fa' : '#5b3620'; cx.beginPath(); polyPath(cx, tp); cx.fill();
          const mid = add(bot, [0, 0, h * 0.5]);
          cx.fillStyle = isB || isM ? '#ffffff' : accent; cx.fillRect(PX(mid) - rad * 0.55, PYf(mid) - 1, rad * 1.1, 2);
          if (!isB) { // uap kopi
            cx.strokeStyle = 'rgba(255,255,255,0.65)'; cx.lineWidth = 1;
            const tp0 = add(bot, [0, 0, h]);
            for (let j = 0; j < 2; j++) {
              const ph = (t * 0.7 + j * 0.5) % 1; cx.globalAlpha = 1 - ph;
              cx.beginPath(); const sx0 = PX(tp0) - 1 + j * 2, sy0 = PYf(tp0) - 2 - ph * 7;
              cx.moveTo(sx0, sy0); cx.quadraticCurveTo(sx0 + Math.sin(t * 4 + j) * 2, sy0 - 3, sx0, sy0 - 5); cx.stroke();
            }
            cx.globalAlpha = 1;
          } else { const cap0 = add(bot, [0, 0, h]); cx.fillStyle = '#ffffff'; cx.fillRect(PX(cap0) - 1.3, PYf(cap0) - 2, 2.6, 2.2); }
        });
      } else if (kind === 'phone' || kind === 'paper') {
        const ear = r.phoneEar && kind === 'phone';
        const cen = ear ? add(hRw, add(mul(F, 0.6), [0, 0, 1.5])) : add(hRw, add(mul(F, 1.5), [0, 0, 1.5]));
        let ax, ay, az, hx2, hy2, hz;
        if (ear) { ax = nrm(add(mul(U, 1), mul(F, 0.55))); ay = nrm(cross(S, ax)); az = S; hx2 = 3; hy2 = 1.6; hz = 0.45; }
        else if (kind === 'phone') { ax = F; ay = S; az = U; hx2 = 2.8; hy2 = 1.6; hz = 0.4; }
        else { ax = nrm(add(mul(U, 0.85), mul(F, -0.5))); ay = S; az = nrm(cross(ax, ay)); hx2 = 3.6; hy2 = 2.8; hz = 0.15; }
        fn(DEP(cen) + (ear ? -0.2 : 0.4), (cx, pass) => boxDraw(cx, pass, cen, ax, ay, az, hx2, hy2, hz, kind === 'phone' ? '#2b2f3e' : '#fbfaf4', kind === 'phone' ? '#7fd3ff' : '#e8e4d8', kind === 'paper'));
      } else if (kind === 'book') {
        const cen = add(mix(hLw, hRw, 0.5), add(mul(F, 0.8), [0, 0, 1.6]));
        const up = nrm(add(mul(F, 0.75), mul(U, 0.65))); const nrmB = nrm(cross(up, S));
        fn(DEP(cen) + 0.4, (cx, pass) => {
          const open = 0.32;
          const corners = (sd) => {
            const out = madd(madd(cen, S, 6 * sd), nrmB, -Math.abs(sd) * 2.2 * open * -1);
            return [madd(cen, up, 4.2), madd(out, up, 4.2), madd(out, up, -4.2), madd(cen, up, -4.2)].map(S2);
          };
          const L1 = corners(-1), R1 = corners(1);
          const pageSide = dot(nrmB, V) < 0 || pose === 'read';
          if (pass === 0) { cx.fillStyle = OUT; cx.strokeStyle = OUT; cx.lineWidth = OL * 2; cx.lineJoin = 'round'; for (const q of [L1, R1]) { cx.beginPath(); polyPath(cx, q); cx.fill(); cx.stroke(); } return; }
          for (const q of [L1, R1]) {
            cx.fillStyle = accent; cx.beginPath(); polyPath(cx, q); cx.fill();
            if (pageSide) { cx.fillStyle = '#fffaf0'; cx.beginPath(); const ins = q.map((p, i) => [lerp(p[0], (q[0][0] + q[2][0]) / 2, 0.12), lerp(p[1], (q[0][1] + q[2][1]) / 2, 0.12)]); polyPath(cx, ins); cx.fill();
              cx.strokeStyle = 'rgba(80,80,100,0.35)'; cx.lineWidth = 0.6; for (let j = 1; j < 4; j++) { const a = mixS(q[0], q[3], j / 4), b = mixS(q[1], q[2], j / 4); cx.beginPath(); cx.moveTo(lerp(a[0], b[0], 0.2), lerp(a[1], b[1], 0.2)); cx.lineTo(lerp(a[0], b[0], 0.8), lerp(a[1], b[1], 0.8)); cx.stroke(); } }
          }
          const bk = r.book || 0;
          if (bk > 0.85 && pageSide) { // balik halaman
            const k = (bk - 0.85) / 0.15; const sd = 1 - 2 * k;
            const q = corners(sd * 0.98); cx.fillStyle = '#fffdf7'; cx.beginPath(); polyPath(cx, q); cx.fill(); cx.strokeStyle = INK; cx.lineWidth = 0.7; cx.stroke();
          }
        });
      } else if (kind === 'food') {
        const bot = add(hLw, [0, 0, 0.6]);
        fn(DEP(bot) + 0.6, (cx, pass) => {
          const pts = [], tp = [];
          for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; pts.push(S2(add(bot, [Math.cos(a) * 3, Math.sin(a) * 3, 0]))); const q = S2(add(bot, [Math.cos(a) * 4.6, Math.sin(a) * 4.6, 3.2])); pts.push(q); tp.push(q); }
          const hl = hull(pts);
          if (pass === 0) { cx.fillStyle = OUT; cx.strokeStyle = OUT; cx.lineWidth = OL * 2; cx.lineJoin = 'round'; cx.beginPath(); polyPath(cx, hl); cx.fill(); cx.stroke(); return; }
          cx.fillStyle = '#fbf7ef'; cx.beginPath(); polyPath(cx, hl); cx.fill();
          cx.fillStyle = '#f4efe2'; cx.beginPath(); polyPath(cx, tp); cx.fill();
          const tc = S2(add(bot, [0, 0, 3.4]));
          cx.fillStyle = '#ffffff'; cx.beginPath(); cx.ellipse(tc[0], tc[1] - 0.6, 3.2, 1.6, 0, 0, TAU); cx.fill();
          cx.fillStyle = '#e8832a'; cx.beginPath(); cx.arc(tc[0] + 1.6, tc[1] - 0.4, 1, 0, TAU); cx.fill();
          cx.fillStyle = '#5cb85c'; cx.beginPath(); cx.arc(tc[0] - 1.4, tc[1] - 0.2, 0.9, 0, TAU); cx.fill();
          cx.strokeStyle = accent; cx.lineWidth = 1; cx.beginPath(); cx.moveTo(hl[0][0], hl[0][1]); cx.stroke();
        });
        // sendok
        const sp0 = madd(hRw, F, 1), sp1 = add(madd(hRw, F, 4.5), [0, 0, 1.5]);
        fn(dR + 0.4, (cx, pass) => { cx.lineCap = 'round'; cx.strokeStyle = pass ? '#c9ced8' : OUT; cx.lineWidth = pass ? 1.2 : 1.2 + OL * 1.6; cx.beginPath(); cx.moveTo(PX(sp0), PYf(sp0)); cx.lineTo(PX(sp1), PYf(sp1)); cx.stroke(); if (pass) { cx.fillStyle = '#e4e8ee'; cx.beginPath(); cx.ellipse(PX(sp1), PYf(sp1), 1.4, 1, 0, 0, TAU); cx.fill(); } });
      } else if (kind === 'racket') {
        const dir2 = nrm(sub(wrR, elR));
        const hc = madd(wrR, dir2, 10.5);
        const side = nrm(cross(dir2, U)); const side2 = len(side) > 0.1 ? side : S;
        fn((DEP(wrR) + DEP(hc)) / 2 + 0.5, (cx, pass) => {
          const ring = [];
          for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; ring.push(S2(add(add(hc, mul(dir2, Math.cos(a) * 4.4)), mul(side2, Math.sin(a) * 3.5)))); }
          const h0 = S2(wrR), h1 = S2(madd(wrR, dir2, 6));
          cx.lineCap = 'round'; cx.lineJoin = 'round';
          if (pass === 0) { cx.strokeStyle = OUT; cx.lineWidth = 1.6 + OL * 2; cx.beginPath(); cx.moveTo(h0[0], h0[1]); cx.lineTo(h1[0], h1[1]); cx.stroke(); cx.beginPath(); polyPath(cx, ring); cx.stroke(); return; }
          cx.strokeStyle = '#3b4150'; cx.lineWidth = 1.6; cx.beginPath(); cx.moveTo(h0[0], h0[1]); cx.lineTo(h1[0], h1[1]); cx.stroke();
          cx.fillStyle = 'rgba(255,255,255,0.35)'; cx.beginPath(); polyPath(cx, ring); cx.fill();
          cx.strokeStyle = 'rgba(80,80,90,0.35)'; cx.lineWidth = 0.5;
          for (let j = 1; j < 4; j++) { const a = ring[j], b = ring[14 - j]; cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); }
          cx.strokeStyle = accent; cx.lineWidth = 1.6; cx.beginPath(); polyPath(cx, ring); cx.stroke();
        });
      }
    }
    function boxDraw(cx, pass, cen, ax, ay, az, hx2, hy2, hz, col, faceCol, paper) {
      const pts = [];
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) pts.push(S2(add(add(add(cen, mul(ax, a * hx2)), mul(ay, b * hy2)), mul(az, d * hz))));
      const hl = hull(pts);
      if (pass === 0) { cx.fillStyle = OUT; cx.strokeStyle = OUT; cx.lineWidth = OL * 1.6; cx.lineJoin = 'round'; cx.beginPath(); polyPath(cx, hl); cx.fill(); cx.stroke(); return; }
      cx.fillStyle = col; cx.beginPath(); polyPath(cx, hl); cx.fill();
      const sd = dot(az, V) > 0 ? 1 : -1;
      const fc = add(cen, mul(az, sd * hz * 1.01));
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => S2(add(add(fc, mul(ax, a * hx2 * 0.8)), mul(ay, b * hy2 * 0.75))));
      cx.fillStyle = faceCol; cx.beginPath(); polyPath(cx, q); cx.fill();
      if (paper) { cx.strokeStyle = 'rgba(80,80,100,0.4)'; cx.lineWidth = 0.6; for (let j = 1; j < 4; j++) { const a = mixS(q[0], q[3], j / 4), b = mixS(q[1], q[2], j / 4); cx.beginPath(); cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); cx.stroke(); } }
    }

    // ================================================================ render
    // kebiasaan lain di kursi meja (minum, mikir, cek HP): seluruh badan atas digambar ulang di atas meja
    if (r.over === 'upper' || (o.overDesk && !r.over)) for (let i = ovFrom; i < L.length; i++) L[i].ov = 1;
    // pass kedua (dipanggil setelah meja digambar): hanya tangan/kepala yang ada di atas meja
    if (o.overDesk) { L = L.filter((p) => p.ov); if (!L.length) return; }
    L.sort((a, b) => a.d - b.d);
    const sq = clamp(r.sq || 0, -0.08, 0.08);
    ctx.save();
    ctx.translate(x, y);
    // bayangan kontak + cincin pilihan (tanpa squash)
    const gx = (pel[0] * 2 + anL[0] + anR[0] + head[0]) / 5, gy = (pel[1] * 2 + anL[1] + anR[1] + head[1]) / 5;
    const spread = Math.hypot(head[0] - (anL[0] + anR[0]) / 2, head[1] - (anL[1] + anR[1]) / 2);
    const shx = PX([gx, gy, 0]) * scale, shy = PYf([gx, gy, 0]) * scale;
    const srx = (8.5 + spread * 0.45) * scale, sry = (4.3 + spread * 0.12) * scale;
    if (!o.overDesk) {
      ctx.fillStyle = 'rgba(20,28,40,0.30)';
      ctx.beginPath(); ctx.ellipse(shx, shy, srx, sry, 0, 0, TAU); ctx.fill();
    }
    if (o.selected && !o.overDesk) {
      const pu = 0.5 + 0.5 * Math.sin(t * 5);
      ctx.strokeStyle = accent; ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.75 + 0.25 * pu;
      ctx.beginPath(); ctx.ellipse(shx, shy, srx + 5 + pu * 1.5, sry + 2.5 + pu * 0.75, 0, 0, TAU); ctx.stroke();
      const k2 = (t * 0.9) % 1; ctx.globalAlpha = 0.5 * (1 - k2); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(shx, shy, srx + 5 + k2 * 9, sry + 2.5 + k2 * 4.5, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.scale(scale * (1 - sq * 0.6), scale * (1 + sq));
    // pass outline: semua bentuk sederhana digabung jadi satu path (satu fill)
    ctx.fillStyle = OUT;
    ctx.beginPath();
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; if (p.k === 3 || p.noOut) continue;
      if (p.k === 0) { ctx.moveTo(p.x + p.r + OL, p.y); ctx.arc(p.x, p.y, p.r + OL, 0, TAU); }
      else { const a = Math.atan2(p.y2 - p.y1, p.x2 - p.x1); ctx.moveTo(p.x1 + Math.cos(a + Math.PI) * (p.r1 + OL), p.y1 + Math.sin(a + Math.PI) * (p.r1 + OL)); capPath(ctx, p.x1, p.y1, p.r1 + OL, p.x2, p.y2, p.r2 + OL); }
    }
    ctx.fill();
    for (let i = 0; i < L.length; i++) { const p = L[i]; if (p.k === 3) { renderPrim(ctx, p, 0); } }
    for (let i = 0; i < L.length; i++) renderPrim(ctx, L[i], 1);

    // --- efek: Zzz, tetes air, ayunan raket
    if (o.overDesk) { ctx.restore(); return; }
    if (r.zzz > 0.5) {
      ctx.font = 'bold 9px "Baloo 2", Nunito, system-ui, sans-serif';
      ctx.lineJoin = 'round';
      for (let j = 0; j < 3; j++) {
        const k = ((t * 0.45) + j / 3) % 1;
        const zx = hx + 6 + k * 9 + Math.sin(k * 6 + j) * 2, zy = hyS - 10 - k * 18;
        ctx.globalAlpha = Math.min(1, k * 4) * (1 - k);
        ctx.font = `bold ${7 + k * 6}px "Baloo 2", Nunito, system-ui, sans-serif`;
        ctx.strokeStyle = OUT; ctx.lineWidth = 2.5; ctx.strokeText('z', zx, zy);
        ctx.fillStyle = '#ffffff'; ctx.fillText('z', zx, zy);
      }
      ctx.globalAlpha = 1;
    }
    if (r.drops > 0.3) {
      ctx.fillStyle = '#7fcff5';
      for (let j = 0; j < 4; j++) {
        const k = ((t * 1.6) + j * 0.27 + c.seed) % 1;
        const src = j % 2 ? wrR : wrL;
        const dx = PX(src) + (rnd(j + Math.floor(t * 1.6 + j * 0.27)) - 0.5) * 3, dy = PYf(src) + 2 + k * 14;
        ctx.globalAlpha = (1 - k) * r.drops;
        ctx.beginPath(); ctx.ellipse(dx, dy, 0.9, 1.4, 0, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (r.swing > 0.05) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.2 * r.swing; ctx.lineCap = 'round';
      const a = S2(madd(shR, U, 14)), b = S2(madd(madd(chest, F, 14), U, 2));
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.quadraticCurveTo(a[0] + (b[0] - a[0]) * 1.1, a[1], b[0], b[1]); ctx.stroke();
    }
    ctx.restore();
  }

  return { member, draw, headTop };
}

function mixS(a, b, k) { return [lerp(a[0], b[0], k), lerp(a[1], b[1], k)]; }

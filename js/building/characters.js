// Karakter Kantor AI: ilustrasi vektor HD dengan Canvas 2D (tanpa Three.js).
// Tampak samping 3/4, kerangka sederhana (pinggul, tulang belakang, kepala,
// lengan & kaki dengan IK dua ruas), transisi pose halus ~0,3 detik,
// napas, kedip, mata melirik, alis, bentuk mulut, dan gestur.
//
// API:
//   const ch = createCharacter(member);
//   ch.draw(ctx, x, y, face, pose, t, opts);  // x,y = posisi kaki di garis lantai
//   ch.headTop(pose)                          // offset y (negatif) puncak kepala
//
// Satuan: karakter berdiri ~100 unit. Sumbu y ke bawah (canvas).

export const POSES = [
  'stand', 'walk', 'run', 'cycle', 'sit', 'type', 'eat', 'drink', 'talk', 'phone',
  'read', 'stretch', 'present', 'pingpong', 'sleep', 'yawn', 'wave', 'wudhu',
  'pray_qiyam', 'pray_ruku', 'pray_sujud', 'pray_duduk', 'pray_salam',
];

// ---------------------------------------------------------------- ukuran tubuh
const TH = 25;      // paha
const SH = 28;      // betis (lutut -> pergelangan kaki)
const UA = 15;      // lengan atas
const FA = 14;      // lengan bawah (siku -> pusat tangan)
const TORSO = 22;   // pinggul -> pangkal leher
const NECK = 11;    // pangkal leher -> pusat kepala
const HR = 11;      // jari-jari kepala
const BLEND = 0.3;  // detik transisi antar pose

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const frac = (v) => v - Math.floor(v);
const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const easeIO = (k) => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
const rnd = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x) => { const i = Math.floor(x); const f = x - i; return lerp(rnd(i), rnd(i + 1), f * f * (3 - 2 * f)) * 2 - 1; };
const rot = (a, x, y) => { const c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; };
const add = (p, q) => [p[0] + q[0], p[1] + q[1]];
const mix2 = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)];

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; }

// ---------------------------------------------------------------- warna
function hexRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbHex(r, g, b) { return '#' + [r, g, b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
const _shadeCache = new Map();
function shade(hex, amt) { // amt < 0 = lebih gelap, > 0 = lebih terang
  const key = hex + amt; let v = _shadeCache.get(key); if (v) return v;
  const [r, g, b] = hexRgb(hex); const t = amt < 0 ? 0 : 255; const k = Math.abs(amt);
  v = rgbHex(lerp(r, t, k), lerp(g, t, k), lerp(b, t, k)); _shadeCache.set(key, v); return v;
}
function mixHex(a, b, k) { const p = hexRgb(a), q = hexRgb(b); return rgbHex(lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)); }
function lum(hex) { const [r, g, b] = hexRgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255; }

// ---------------------------------------------------------------- IK 2 ruas
// bend = +1 sendi menekuk ke belakang/bawah (siku), -1 ke depan (lutut).
function ik(a, t, l1, l2, bend) {
  const dx = t[0] - a[0], dy = t[1] - a[1];
  let d = Math.hypot(dx, dy) || 0.001;
  const ang = Math.atan2(dy, dx);
  const dd = clamp(d, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.01);
  const al = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1));
  const ja = ang + bend * al;
  const j = [a[0] + Math.cos(ja) * l1, a[1] + Math.sin(ja) * l1];
  const e = d > l1 + l2 - 0.01 ? [a[0] + Math.cos(ang) * (l1 + l2 - 0.01), a[1] + Math.sin(ang) * (l1 + l2 - 0.01)] : [t[0], t[1]];
  return { j, e };
}

// ---------------------------------------------------------------- rig
// Semua koordinat lokal: kaki di (0,0), menghadap ke kanan (+x), y negatif = atas.
function baseRig() {
  return {
    hip: [0, -54.6], sp: 0.02, nk: 0.04,
    hn: [3, -48], hf: [-2, -48], bn: 1, bf: 1,
    fn: [4, -3], ff: [-3.5, -3], pn: 0, pf: 0,
    fx: 0.55, look: [0, 0], lookAuto: 1,
    mouth: 'smile', mo: 0.35, eyes: 'open', lid: 0, brow: 0, browTilt: 0,
    br: 0, sit: 0, ground: 1,
    prop: null, propA: 0, propK: 0, fprop: null,
    point: 0, palm: 0, rolled: 0, zzz: 0, drops: 0, hairSway: 0, hipPitch: 0,
  };
}
const neckOf = (r) => add(r.hip, rot(r.sp, 0, -TORSO));
const shoOf = (r) => add(r.hip, rot(r.sp, -0.5, -TORSO + 4));
const headAng = (r) => r.sp * 0.6 + r.nk;
const headOf = (r) => add(neckOf(r), rot(headAng(r), 0.6, -NECK));

function blendRig(a, b, k) {
  const o = {};
  for (const key in b) {
    const va = a[key], vb = b[key];
    if (typeof vb === 'number' && typeof va === 'number') o[key] = lerp(va, vb, k);
    else if (Array.isArray(vb) && Array.isArray(va)) o[key] = [lerp(va[0], vb[0], k), lerp(va[1], vb[1], k)];
    else o[key] = vb;
  }
  return o;
}

// ---------------------------------------------------------------- pose
function breath(t, c, period = 3.6) { return Math.sin((t / period) * TAU + c.seed * 40); }

function standBase(t, c, still = false) {
  const r = baseRig();
  const b = breath(t, c);
  const w = still ? 0 : vnoise(t * 0.2 + c.seed * 13);
  r.br = b;
  r.hip = [w * 1.7, -54.6 + b * 0.22];
  r.sp = 0.025 + b * 0.008 + (still ? 0 : vnoise(t * 0.17 + c.seed * 3) * 0.02);
  r.nk = 0.03 + (still ? 0 : vnoise(t * 0.31 + c.seed * 17) * 0.07);
  r.fn = [4.2, -3]; r.ff = [-3.6, -3];
  const s = shoOf(r);
  r.hn = [s[0] + 3 + b * 0.25, s[1] + 27.6];
  r.hf = [s[0] - 1.2, s[1] + 27.4];
  return r;
}

function seatBase(t, c, o) {
  const r = baseRig();
  const seat = o.seat ?? 40;
  const b = breath(t, c);
  r.br = b; r.sit = 1; r.ground = 0;
  r.hip = [0, -(seat + 4) - b * 0.15];
  r.sp = -0.03 + b * 0.01;
  r.nk = 0.05 + vnoise(t * 0.29 + c.seed * 17) * 0.07;
  r.fn = [23, -3]; r.ff = [19, -3];
  const hy = r.hip[1];
  r.hn = [13.5, hy - 1.2]; r.hf = [11.2, hy - 2];
  return r;
}

// gestur tangan saat bicara (dipakai beberapa pose)
function gesture(r, t, c, amt = 1) {
  const s = shoOf(r);
  const g = clamp(vnoise(t * 0.75 + c.seed * 9) * 1.6 + 0.35, 0, 1) * amt;
  const tgt = [s[0] + 11 + vnoise(t * 2.1 + c.seed) * 3.5, s[1] + 15 + vnoise(t * 1.7 + c.seed * 2) * 4];
  r.hn = mix2(r.hn, tgt, smooth(g));
  r.palm = g;
  const g2 = clamp(vnoise(t * 0.6 + c.seed * 21 + 7) * 1.6, 0, 1) * amt * 0.8;
  r.hf = mix2(r.hf, [s[0] + 7 + vnoise(t * 1.9 + 5) * 2.5, s[1] + 17 + vnoise(t * 1.4 + 9) * 3], smooth(g2));
  r.brow = Math.max(r.brow, (g - 0.4) * 0.8);
  r.nk += vnoise(t * 2.3 + c.seed * 5) * 0.06;
}

function walkLeg(p, A, lift) {
  p = frac(p);
  if (p < 0.5) return [A - 4 * A * p, 0];
  const u = (p - 0.5) * 2;
  return [-A + 2 * A * easeIO(u), Math.sin(u * Math.PI) * lift];
}

const P = {};

P.stand = (t, c, o) => standBase(t, c);

P.walk = (t, c, o) => {
  const r = baseRig();
  const sp = clamp(o.speed ?? 1, 0.2, 3);
  const ph = t * 1.0 * sp + c.seed * 7;
  const A = 11.5, lift = 5.5;
  const ln = walkLeg(ph, A, lift), lf = walkLeg(ph + 0.5, A, lift);
  const p = frac(ph);
  r.hip = [1.5, -54.4 + 0.9 * Math.cos(4 * Math.PI * p)];
  r.sp = 0.07 + 0.015 * Math.cos(4 * Math.PI * p);
  r.nk = -0.02;
  r.fn = [ln[0] + 1.5, -3 - ln[1]]; r.ff = [lf[0] + 1.5, -3 - lf[1]];
  r.pn = -ln[1] * 0.04 + (ln[0] < 0 && ln[1] === 0 ? 0 : 0);
  r.pf = -lf[1] * 0.04;
  const s = shoOf(r);
  r.hn = [s[0] + 2 - ln[0] * 0.75, s[1] + 26.5 - Math.abs(ln[0]) * 0.12];
  r.hf = [s[0] - 0.5 - lf[0] * 0.75, s[1] + 26.5 - Math.abs(lf[0]) * 0.12];
  if (o.hold) { r.hn = [s[0] + 10, s[1] + 17 + Math.cos(4 * Math.PI * p) * 0.6]; }
  r.hairSway = Math.sin(ph * TAU) * 0.12;
  r.br = breath(t, c, 2.6);
  return r;
};

P.run = (t, c, o) => {
  const r = baseRig();
  const sp = clamp(o.speed ?? 1, 0.3, 3);
  const ph = t * 1.45 * sp + c.seed * 7;
  const A = 12, lift = 11;
  const ln = walkLeg(ph, A, lift), lf = walkLeg(ph + 0.5, A, lift);
  const p = frac(ph);
  r.hip = [3, -52.5 + 1.6 * Math.cos(4 * Math.PI * p)];
  r.sp = 0.2; r.nk = -0.12;
  r.fn = [ln[0] + 3, -3 - ln[1]]; r.ff = [lf[0] + 3, -3 - lf[1]];
  r.pn = ln[1] > 0 ? 0.35 : 0; r.pf = lf[1] > 0 ? 0.35 : 0;
  const s = shoOf(r);
  r.hn = [s[0] + 5 - ln[0] * 0.65, s[1] + 13 - Math.max(0, -ln[0]) * 0.25];
  r.hf = [s[0] + 3 - lf[0] * 0.65, s[1] + 13 - Math.max(0, -lf[0]) * 0.25];
  r.mouth = 'open'; r.mo = 0.4 + 0.2 * Math.sin(ph * TAU * 2); r.brow = 0.2;
  r.hairSway = Math.sin(ph * TAU * 2) * 0.2;
  r.br = Math.sin(ph * TAU * 2);
  return r;
};

P.cycle = (t, c, o) => {
  const r = seatBase(t, c, o);
  const a = t * TAU * 1.1 * clamp(o.speed ?? 1, 0.3, 3) + c.seed * 9;
  const hy = r.hip[1];
  const cx = 13, cy = hy + 30, R = 7.5;
  r.hip = [-3, hy + Math.sin(a * 2) * 0.4];
  r.sp = 0.38; r.nk = -0.25;
  r.fn = [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
  r.ff = [cx + Math.cos(a + Math.PI) * R, cy + Math.sin(a + Math.PI) * R];
  r.pn = 0.15 + Math.sin(a) * 0.2; r.pf = 0.15 + Math.sin(a + Math.PI) * 0.2;
  r.hn = [27, hy - 22]; r.hf = [25, hy - 22.5];
  r.mouth = 'smile'; r.brow = 0.1;
  r.hairSway = Math.sin(a) * 0.08;
  return r;
};

P.sit = (t, c, o) => { const r = seatBase(t, c, o); if (o.talking) gesture(r, t, c, 0.7); return r; };

P.type = (t, c, o) => {
  const r = seatBase(t, c, { ...o, seat: o.seat ?? 40 });
  r.hip[0] = -1; r.sp = 0.36 + r.br * 0.008; r.nk = -0.24 + vnoise(t * 0.4 + c.seed) * 0.04;
  const k1 = Math.max(0, Math.sin(t * 17 + c.seed * 30)) * (vnoise(t * 1.3 + c.seed) > -0.3 ? 1 : 0);
  const k2 = Math.max(0, Math.sin(t * 15.3 + c.seed * 50 + 1.7)) * (vnoise(t * 1.1 + c.seed + 9) > -0.3 ? 1 : 0);
  r.hn = [33 + vnoise(t * 0.9 + c.seed) * 1.5, -60.6 - k1 * 1.4];
  r.hf = [30 + vnoise(t * 0.8 + c.seed + 3) * 1.5, -61.2 - k2 * 1.4];
  r.look = [0.6 + vnoise(t * 0.6 + c.seed) * 0.3, -0.15]; r.lookAuto = 0.25;
  r.mouth = 'flat'; r.mo = 0.2; r.browTilt = 0.3;
  return r;
};

P.eat = (t, c, o) => {
  const r = seatBase(t, c, o);
  r.sp = 0.16; r.nk = 0.02;
  const L = 3.6; const u = frac(t / L + c.seed);
  const plate = [32, -58.5];
  const hc = headOf(r); const ha = headAng(r);
  const mouth = add(hc, rot(ha, 8.5, 6.5));
  let h, open = 0, chew = 0;
  if (u < 0.22) { h = [plate[0] + Math.sin(u / 0.22 * Math.PI) * 2.5, plate[1] + Math.sin(u / 0.22 * Math.PI) * 1.2]; chew = 1; }
  else if (u < 0.42) { const k = easeIO((u - 0.22) / 0.2); h = mix2(plate, mouth, k); open = smooth((u - 0.3) / 0.1); }
  else if (u < 0.58) { h = mouth; open = u < 0.5 ? 1 : 1 - smooth((u - 0.5) / 0.06); r.nk += 0.06; }
  else if (u < 0.78) { const k = easeIO((u - 0.58) / 0.2); h = mix2(mouth, plate, k); chew = 1; }
  else { h = plate; chew = 1; }
  r.hn = [h[0] + 1, h[1] + 1.5]; r.hf = [26.5, -57.2];
  r.prop = 'spoon'; r.propA = u > 0.25 && u < 0.7 ? -0.5 : 0.25;
  r.fprop = 'bowl';
  if (open > 0.02) { r.mouth = 'open'; r.mo = open; }
  else { r.mouth = 'chew'; r.mo = chew; }
  r.look = [0.5, 0.4]; r.lookAuto = 0.5;
  return r;
};

P.drink = (t, c, o) => {
  const r = standBase(t, c);
  const s = shoOf(r);
  const L = 4.4; const u = frac(t / L + c.seed);
  let k = 0;
  if (u < 0.22) k = 0; else if (u < 0.36) k = easeIO((u - 0.22) / 0.14); else if (u < 0.62) k = 1; else if (u < 0.76) k = 1 - easeIO((u - 0.62) / 0.14);
  r.nk -= 0.16 * k; r.sp -= 0.03 * k;
  const hc = headOf(r); const ha = headAng(r);
  const rest = [s[0] + 9, s[1] + 17];
  const mouth = add(hc, rot(ha, 11, 6.5));
  r.hn = mix2(rest, mouth, k);
  r.prop = 'coffee'; r.propA = -0.9 * smooth((k - 0.5) * 2);
  r.propK = 1 - k; // uap terlihat saat tidak diminum
  if (k > 0.8) { r.eyes = 'closed'; r.mouth = 'open'; r.mo = 0.25; }
  else if (u > 0.76 && u < 0.92) { r.mouth = 'grin'; r.mo = 0.6; r.eyes = 'happy'; }
  return r;
};

P.talk = (t, c, o) => {
  const r = standBase(t, c);
  gesture(r, t, c, 1);
  r.mouth = 'talk'; r.fx = 0.48;
  return r;
};

P.phone = (t, c, o) => {
  const r = standBase(t, c);
  const w = vnoise(t * 0.35 + c.seed * 3);
  r.hip[0] = w * 2.4;
  r.nk += 0.08 + vnoise(t * 0.5 + c.seed) * 0.06;
  const hc = headOf(r); const ha = headAng(r);
  r.hn = add(hc, rot(ha, -7.6, 5.4)); r.bn = 1;
  r.prop = 'phone'; r.propA = -0.45;
  r.hf = [r.hip[0] - 2.5, r.hip[1] - 4]; r.bf = 1;
  const speaking = vnoise(t * 0.45 + c.seed * 4) > -0.1;
  r.mouth = speaking ? 'talk' : 'smile'; r.mo = 0.4;
  r.brow = speaking ? 0.3 : 0;
  r.look = [-0.4, 0.3]; r.lookAuto = 0.7;
  return r;
};

P.read = (t, c, o) => {
  const seated = o.seat != null || o.sitting;
  const r = seated ? seatBase(t, c, o) : standBase(t, c);
  r.nk += 0.3; r.sp += seated ? 0.04 : 0;
  const s = shoOf(r);
  r.hn = [s[0] + 15.5, s[1] + 13]; r.hf = [s[0] + 13, s[1] + 14];
  r.prop = 'book';
  const fl = frac(t / 7 + c.seed); r.propK = fl > 0.9 ? (fl - 0.9) / 0.1 : 0; // balik halaman
  r.look = [0.5 + (frac(t / 2.2 + c.seed) * 2 - 1) * 0.35, 0.9]; r.lookAuto = 0;
  r.mouth = 'smile'; r.mo = 0.2; r.eyes = 'down';
  return r;
};

P.stretch = (t, c, o) => {
  const r = standBase(t, c, true);
  const L = 5.5; const u = frac(t / L + c.seed);
  let k = 0;
  if (u < 0.18) k = easeIO(u / 0.18); else if (u < 0.68) k = 1; else if (u < 0.86) k = 1 - easeIO((u - 0.68) / 0.18);
  const sway = Math.sin(clamp((u - 0.18) / 0.5, 0, 1) * TAU) * k;
  r.hip = [sway * 1.5, -54.6 - 0.8 * k];
  r.sp = -0.1 * k + sway * 0.04; r.nk = -0.18 * k;
  const s = shoOf(r);
  const rest = [[s[0] + 3, s[1] + 27.6], [s[0] - 1.2, s[1] + 27.4]];
  r.hn = mix2(rest[0], [s[0] - 2.5 + sway * 2, s[1] - 27.5], k);
  r.hf = mix2(rest[1], [s[0] - 4.5 + sway * 2, s[1] - 27.8], k);
  r.bn = -1; r.bf = -1;
  r.fn = [4, -3 - 1.5 * k]; r.ff = [-3.5, -3 - 1.5 * k]; r.pn = 0.35 * k; r.pf = 0.35 * k;
  if (k > 0.5) { r.eyes = 'happy'; r.mouth = 'open'; r.mo = 0.45; }
  return r;
};

P.present = (t, c, o) => {
  const r = standBase(t, c);
  r.fx = 0.34; r.sp = 0.0;
  const s = shoOf(r);
  const m = vnoise(t * 0.5 + c.seed);
  r.hn = [s[0] + 26.5, s[1] - 4 + m * 4]; r.point = 1;
  const g = clamp(vnoise(t * 0.8 + c.seed * 9) * 1.5 + 0.5, 0, 1);
  r.hf = mix2([s[0] + 1, s[1] + 26], [s[0] + 9 + vnoise(t * 2 + 3) * 2, s[1] + 15], smooth(g));
  r.mouth = o.talking === false ? 'smile' : 'talk'; r.brow = 0.3;
  r.look = [0.9, -0.2]; r.lookAuto = 0.4;
  return r;
};

P.pingpong = (t, c, o) => {
  const r = baseRig();
  const L = 1.25; const u = frac(t / L + c.seed);
  const bounce = Math.abs(Math.sin(u * TAU)) * 1.2;
  r.hip = [0, -50.5 - bounce]; r.sp = 0.24; r.nk = -0.2;
  r.fn = [9.5, -3]; r.ff = [-8.5, -3]; r.ground = 1;
  const s = shoOf(r);
  const B = [s[0] - 6, s[1] + 18], F = [s[0] + 20, s[1] + 1], R = [s[0] + 10, s[1] + 14];
  let h, a;
  if (u < 0.45) { const k = easeIO(u / 0.45); h = mix2(R, B, k); a = lerp(-0.4, 0.6, k); }
  else if (u < 0.6) { const k = easeIO((u - 0.45) / 0.15); h = mix2(B, F, k); a = lerp(0.6, -1.3, k); }
  else { const k = easeIO((u - 0.6) / 0.4); h = mix2(F, R, k); a = lerp(-1.3, -0.4, k); }
  r.hn = h; r.prop = 'paddle'; r.propA = a;
  r.hf = [s[0] + 9, s[1] + 18 - bounce];
  r.look = [0.9, 0.1]; r.lookAuto = 0; r.mouth = u > 0.45 && u < 0.7 ? 'grin' : 'smile'; r.mo = 0.6; r.browTilt = 0.15;
  r.hairSway = Math.sin(u * TAU) * 0.15;
  return r;
};

P.sleep = (t, c, o) => {
  const r = seatBase(t, c, o);
  const b = breath(t, c, 5);
  r.br = b;
  r.hip = [1, r.hip[1]]; r.sp = 0.86 + b * 0.02; r.nk = 0.55 + b * 0.02;
  r.hn = [39, -60.8]; r.hf = [36, -61.4];
  r.eyes = 'closed'; r.mouth = 'open'; r.mo = 0.18 + 0.08 * b; r.lookAuto = 0;
  r.zzz = 1;
  return r;
};

P.yawn = (t, c, o) => {
  const r = standBase(t, c);
  const L = 5.5; const u = frac(t / L + c.seed);
  let k = 0;
  if (u < 0.12) k = easeIO(u / 0.12); else if (u < 0.45) k = 1; else if (u < 0.58) k = 1 - easeIO((u - 0.45) / 0.13);
  r.nk -= 0.2 * k; r.sp -= 0.06 * k; r.hip[1] -= 0.6 * k;
  const s = shoOf(r);
  const hc = headOf(r); const ha = headAng(r);
  r.hn = mix2(r.hn, add(hc, rot(ha, 13, 9)), k);
  r.hf = mix2(r.hf, [s[0] - 6, s[1] - 22], k * 0.9);
  r.bf = -1;
  r.mouth = 'yawn'; r.mo = k;
  r.eyes = k > 0.3 ? 'closed' : 'half';
  r.brow = 0.4 * k; r.lookAuto = 0.5;
  return r;
};

P.wave = (t, c, o) => {
  const r = standBase(t, c);
  r.fx = 0.36;
  const s = shoOf(r);
  r.hn = [s[0] + 22 + Math.sin(t * TAU * 2.2) * 3, s[1] - 16 + Math.cos(t * TAU * 4.4) * 0.6];
  r.palm = 1; r.bn = 1;
  r.nk -= 0.03 + Math.sin(t * 2) * 0.04;
  r.mouth = 'grin'; r.mo = 0.8; r.eyes = 'happy'; r.brow = 0.35;
  return r;
};

P.wudhu = (t, c, o) => {
  const r = standBase(t, c, true);
  r.sp = 0.2; r.nk = 0.12; r.rolled = 1;
  const hc = headOf(r); const ha = headAng(r);
  const L = 8; const u = frac(t / L + c.seed);
  const Pw = [20, -54];
  const face = add(hc, rot(ha, 9.5, 2));
  const top = add(hc, rot(ha, 1, -10));
  let n, f; r.drops = 0;
  const ring = (cen, ph, rr) => [[cen[0] + Math.cos(ph) * rr, cen[1] + Math.sin(ph) * rr * 0.6], [cen[0] - Math.cos(ph) * rr, cen[1] - Math.sin(ph) * rr * 0.6]];
  if (u < 0.36) { [n, f] = ring(Pw, t * 9, 2.2); r.drops = 1; r.look = [0.6, 0.9]; }
  else if (u < 0.44) { const k = easeIO((u - 0.36) / 0.08); n = mix2(Pw, face, k); f = mix2(Pw, [face[0] - 1, face[1] + 1], k); }
  else if (u < 0.66) { const k = Math.sin((u - 0.44) / 0.22 * TAU * 3) * 2.2; n = [face[0], face[1] + k]; f = [face[0] - 1, face[1] + 1 + k]; r.eyes = 'closed'; r.drops = 0.6; }
  else if (u < 0.72) { const k = easeIO((u - 0.66) / 0.06); n = mix2(face, top, k); f = mix2(face, top, k); r.eyes = 'closed'; }
  else if (u < 0.86) { const k = Math.sin((u - 0.72) / 0.14 * Math.PI); n = add(top, rot(ha, -7 * k, -1 * k)); f = add(n, [-1, 0.5]); r.eyes = 'closed'; }
  else { const k = easeIO((u - 0.86) / 0.14); n = mix2(top, Pw, k); f = mix2(top, Pw, k); }
  r.hn = n; r.hf = f; r.bn = 1; r.bf = 1;
  r.lookAuto = 0; r.mouth = 'closed';
  return r;
};

function prayBase(t, c) {
  const r = standBase(t, c, true);
  r.lookAuto = 0; r.mouth = 'closed'; r.eyes = 'down'; r.look = [0.4, 1];
  return r;
}

P.pray_qiyam = (t, c, o) => {
  const r = prayBase(t, c);
  r.hip = [0, -54.8 + r.br * 0.2]; r.sp = 0.02; r.nk = 0.3;
  r.fn = [3, -3]; r.ff = [-2.5, -3];
  const s = shoOf(r);
  r.hn = [s[0] + 8.2, s[1] + 9]; r.hf = [s[0] + 7, s[1] + 10.5];
  r.mouth = 'recite'; r.mo = 0;
  return r;
};

P.pray_ruku = (t, c, o) => {
  const r = prayBase(t, c);
  r.hip = [-9.5, -53.5]; r.sp = 1.52 + r.br * 0.01; r.nk = 0.45;
  r.fn = [1, -3]; r.ff = [-1.5, -3];
  r.hn = [-1.5, -32]; r.hf = [-3, -32.5];
  r.look = [0.2, 1];
  return r;
};

P.pray_sujud = (t, c, o) => {
  const r = prayBase(t, c);
  r.hip = [-5, -29]; r.sp = 2.02 + r.br * 0.01; r.nk = 0.78;
  r.fn = [-24, -8]; r.ff = [-26, -8]; r.pn = 1.3; r.pf = 1.3;
  r.hn = [25, -2.7]; r.hf = [23, -2.9];
  r.eyes = 'closed'; r.ground = 2;
  return r;
};

P.pray_duduk = (t, c, o) => {
  const r = prayBase(t, c);
  r.hip = [-10, -15.5 - r.br * 0.15]; r.sp = 0.1; r.nk = 0.28;
  r.fn = [-15, -3.6]; r.ff = [-17, -3.6]; r.pn = Math.PI; r.pf = Math.PI;
  r.hn = [9.5, -12.5]; r.hf = [8, -13];
  r.ground = 2;
  return r;
};

P.pray_salam = (t, c, o) => {
  const r = P.pray_duduk(t, c, o);
  const L = 6.5; const u = frac(t / L + c.seed);
  let fx = 0.55, tilt = 0;
  // salam kanan (ke arah penonton), lalu salam kiri (menjauh)
  if (u < 0.12) fx = 0.55;
  else if (u < 0.2) { const k = easeIO((u - 0.12) / 0.08); fx = lerp(0.55, 0.0, k); tilt = k; }
  else if (u < 0.4) { fx = 0.0; tilt = 1; }
  else if (u < 0.48) { const k = easeIO((u - 0.4) / 0.08); fx = lerp(0.0, 0.55, k); tilt = 1 - k; }
  else if (u < 0.56) { const k = easeIO((u - 0.48) / 0.08); fx = lerp(0.55, 1.5, k); tilt = k; }
  else if (u < 0.76) { fx = 1.5; tilt = 1; }
  else if (u < 0.84) { const k = easeIO((u - 0.76) / 0.08); fx = lerp(1.5, 0.55, k); tilt = 1 - k; }
  r.fx = fx; r.nk = 0.28 - 0.12 * tilt; r.look = [fx < 0.3 ? 0 : 0.6, 0.5];
  return r;
};

// ---------------------------------------------------------------- penggambaran
function capsule(ctx, a, b, w, color) {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}
function circle(ctx, x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function ellipse(ctx, x, y, rx, ry, rotA, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rotA, 0, TAU); ctx.fill(); }
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function drawLeg(ctx, hipP, j, pal, far, pitch, bare) {
  const pants = far ? pal.pantsFar : pal.pants;
  capsule(ctx, hipP, j.j, 9.6, pants);
  capsule(ctx, j.j, j.e, 7.8, pants);
  // bayangan lipatan lutut
  circle(ctx, j.j[0], j.j[1], 4.6, pants);
  drawFoot(ctx, j.e, pitch, pal, far, bare);
}

function drawFoot(ctx, p, pitch, pal, far, bare) {
  ctx.save(); ctx.translate(p[0], p[1]); ctx.rotate(pitch);
  if (bare) {
    const sk = far ? pal.skinFar : pal.skin;
    ctx.fillStyle = sk; ctx.beginPath();
    ctx.moveTo(-3, -2.2); ctx.quadraticCurveTo(-4.2, 2.8, -1.5, 3); ctx.lineTo(7.2, 3);
    ctx.quadraticCurveTo(9.4, 2.6, 8.4, 0.6); ctx.quadraticCurveTo(5, -1.2, 2.6, -2.6); ctx.closePath(); ctx.fill();
    capsule(ctx, [0, -4], [0, -0.5], 5.2, sk);
  } else {
    const sc = far ? shade(pal.shoe, -0.15) : pal.shoe;
    ctx.fillStyle = sc; ctx.beginPath();
    ctx.moveTo(-3.6, -2.6); ctx.quadraticCurveTo(-4.4, 3.1, -1.6, 3.1); ctx.lineTo(8.4, 3.1);
    ctx.quadraticCurveTo(10.6, 2.8, 9.8, 0.2); ctx.quadraticCurveTo(7.6, -2.2, 2.8, -3.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.sole; ctx.fillRect(-3.4, 2.1, 13.1, 1.1);
  }
  ctx.restore();
}

function drawArm(ctx, sh, j, pal, far, rolled, palm, point) {
  const sleeve = far ? pal.jacketFar : pal.jacket;
  const skin = far ? pal.skinFar : pal.skin;
  const fore = rolled ? skin : sleeve;
  if (!far) { // garis tepi halus supaya lengan terpisah dari badan
    const ol = shade(sleeve, -0.22);
    capsule(ctx, sh, j.j, 7.9, ol);
    capsule(ctx, j.j, j.e, 6.6, rolled ? shade(skin, -0.2) : ol);
  }
  capsule(ctx, sh, j.j, 6.8, sleeve);
  const d = [j.e[0] - j.j[0], j.e[1] - j.j[1]]; const L = Math.hypot(d[0], d[1]) || 1;
  const u = [d[0] / L, d[1] / L];
  const wrist = [j.e[0] - u[0] * 2.2, j.e[1] - u[1] * 2.2];
  capsule(ctx, j.j, wrist, 5.7, fore);
  if (rolled) { capsule(ctx, j.j, [j.j[0] + u[0] * 2.5, j.j[1] + u[1] * 2.5], 7, sleeve); }
  else { capsule(ctx, [wrist[0] - u[0] * 0.8, wrist[1] - u[1] * 0.8], wrist, 5.2, far ? shade(pal.shirt, -0.12) : pal.shirt); }
  // tangan
  if (point) {
    circle(ctx, j.e[0], j.e[1], 2.7, skin);
    capsule(ctx, j.e, [j.e[0] + u[0] * 4.6, j.e[1] + u[1] * 4.6], 1.7, skin);
  } else if (palm > 0.5) {
    ctx.save(); ctx.translate(j.e[0], j.e[1]); ctx.rotate(Math.atan2(u[1], u[0]));
    ellipse(ctx, 1.2, 0, 3.8, 2.9, 0, skin);
    capsule(ctx, [1.5, -2.4], [3.8, -3.6], 1.5, skin);
    ctx.restore();
  } else circle(ctx, j.e[0], j.e[1], 2.75, skin);
}

function torsoPath(ctx, w = 0) {
  ctx.beginPath();
  ctx.moveTo(-8.4 - w, 3.6);
  ctx.bezierCurveTo(-9.6 - w, -5, -9.8 - w, -14, -8.4 - w, -19.6);
  ctx.quadraticCurveTo(-7 - w, -24, -1, -24.2);
  ctx.lineTo(2.5, -24.2);
  ctx.quadraticCurveTo(9.2 + w, -23.6, 9.4 + w, -17.5);
  ctx.bezierCurveTo(9.8 + w, -11, 9.2 + w, -4, 8.4 + w, 3.6);
  ctx.quadraticCurveTo(0, 5.8, -8.4 - w, 3.6);
  ctx.closePath();
}

function drawTorso(ctx, r, pal, m, ch) {
  ctx.save();
  ctx.translate(r.hip[0], r.hip[1]); ctx.rotate(r.sp);
  const bs = 1 + r.br * 0.012;
  // panggul (celana)
  ellipse(ctx, 0, 1.2, 8.9, 5.8, 0, pal.pants);
  ctx.scale(1, bs);
  const g = ctx.createLinearGradient(-9, 0, 9, 0);
  g.addColorStop(0, pal.jacketDark); g.addColorStop(0.45, pal.jacket); g.addColorStop(1, pal.jacketLight);
  ctx.fillStyle = g; torsoPath(ctx); ctx.fill();
  if (pal.mukena) {
    // jubah atas mukena (lebih lebar, melambai)
    ctx.fillStyle = pal.jacket; torsoPath(ctx, 1.6); ctx.fill();
    ctx.strokeStyle = 'rgba(80,70,60,0.14)'; ctx.lineWidth = 0.6; ctx.stroke();
    ctx.strokeStyle = 'rgba(80,70,60,0.10)'; ctx.beginPath(); ctx.moveTo(2, -20); ctx.quadraticCurveTo(4, -8, 3, 2); ctx.stroke();
    ctx.restore(); return;
  }
  // kemeja di bagian depan (kerah terbuka)
  ctx.fillStyle = pal.shirt;
  ctx.beginPath(); ctx.moveTo(1, -24.1); ctx.lineTo(7.6, -22.2); ctx.quadraticCurveTo(8.3, -16, 7.4, -8.5); ctx.lineTo(5.6, -9); ctx.closePath(); ctx.fill();
  // kerah jaket (lapel)
  ctx.fillStyle = pal.jacketDark;
  ctx.beginPath(); ctx.moveTo(1.6, -23.6); ctx.lineTo(4.2, -20.2); ctx.lineTo(2.9, -19.2); ctx.lineTo(5.9, -9.2); ctx.lineTo(4.6, -9.6); ctx.lineTo(0.6, -22.4); ctx.closePath(); ctx.fill();
  // garis jahitan & kancing
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.6;
  ctx.beginPath(); ctx.moveTo(6.1, -9); ctx.lineTo(7.2, 3.6); ctx.stroke();
  circle(ctx, 6.6, -4, 0.55, 'rgba(0,0,0,0.25)');
  if (ch.id === 'fable') { // dasi kecil
    ctx.fillStyle = m.color; ctx.beginPath(); ctx.moveTo(6.2, -21.8); ctx.lineTo(7.4, -21.8); ctx.lineTo(7.6, -13); ctx.lineTo(6.9, -11.6); ctx.lineTo(6.2, -13); ctx.closePath(); ctx.fill();
  }
  // lanyard + id card
  if (ch.acc.has('lanyard') && !r.prayMode) {
    ctx.strokeStyle = m.color; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.moveTo(-1.5, -23.5); ctx.quadraticCurveTo(2, -14, 5.2, -10.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3.5, -23.6); ctx.quadraticCurveTo(5.5, -16, 5.4, -10.5); ctx.stroke();
    ctx.save(); ctx.translate(5.6, -8.2); ctx.rotate(0.08 + r.sp * -0.4);
    ctx.fillStyle = '#ffffff'; rrect(ctx, -2.1, -2.4, 4.2, 5.4, 0.7); ctx.fill();
    ctx.fillStyle = m.color; ctx.fillRect(-2.1, -2.4, 4.2, 1.5);
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-1.3, 0.2, 2.6, 0.5); ctx.fillRect(-1.3, 1.2, 1.8, 0.5);
    ctx.restore();
  }
  ctx.restore();
}

function drawScarf(ctx, r, pal, t, moving) {
  const nk = neckOf(r);
  ctx.save(); ctx.translate(nk[0], nk[1]); ctx.rotate(r.sp);
  const sc = '#e8832a';
  ellipse(ctx, 0.8, 0.6, 6.2, 2.8, -0.05, shade(sc, -0.1));
  ellipse(ctx, 1.4, -0.2, 5.6, 2.3, -0.05, sc);
  const sw = Math.sin(t * (moving ? 7 : 1.3)) * (moving ? 1.5 : 0.4);
  ctx.fillStyle = shade(sc, -0.05);
  ctx.beginPath(); ctx.moveTo(4, 0.5); ctx.quadraticCurveTo(7.5 + sw * 0.4, 6, 6.4 + sw, 13); ctx.lineTo(9.2 + sw, 12.6);
  ctx.quadraticCurveTo(9.8 + sw * 0.4, 5, 6.5, 0.2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.4;
  ctx.beginPath(); ctx.moveTo(6.5 + sw, 11.6); ctx.lineTo(9 + sw, 11.3); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- kepala
function eyeShape(ctx, x, y, sx, mode, blink, look, pal) {
  const ink = '#2a211c';
  ctx.save(); ctx.translate(x, y);
  if (mode === 'happy') {
    ctx.strokeStyle = ink; ctx.lineWidth = 0.95; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-1.5 * sx, 0.5); ctx.quadraticCurveTo(0, -1.6, 1.5 * sx, 0.5); ctx.stroke();
  } else if (mode === 'closed' || blink > 0.85) {
    ctx.strokeStyle = ink; ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-1.5 * sx, 0); ctx.quadraticCurveTo(0, 1.2, 1.5 * sx, 0); ctx.stroke();
  } else {
    let open = 1 - blink;
    if (mode === 'half') open = Math.min(open, 0.5);
    if (mode === 'down') open = Math.min(open, 0.62);
    const lx = look[0] * 0.45 * sx, ly = look[1] * 0.35;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(lx, ly, 1.38 * sx, 1.95, 0, 0, TAU); ctx.clip();
    ellipse(ctx, lx, ly, 1.38 * sx, 1.95, 0, ink);
    circle(ctx, lx + 0.45 * sx, ly - 0.7, 0.5, 'rgba(255,255,255,0.95)');
    circle(ctx, lx - 0.4 * sx, ly + 0.8, 0.22, 'rgba(255,255,255,0.6)');
    // kelopak
    if (open < 0.999) {
      ctx.fillStyle = pal.skin;
      const top = ly - 2 + 4 * (1 - open);
      ctx.fillRect(lx - 2, ly - 2.2, 4, top - (ly - 2.2));
      ctx.strokeStyle = shade(pal.skin, -0.45); ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(lx - 1.6 * sx, top); ctx.lineTo(lx + 1.6 * sx, top); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawMouth(ctx, x, y, r, t, c, pal) {
  const ink = '#5a2a22';
  ctx.lineCap = 'round';
  let type = r.mouth, o = r.mo;
  if (type === 'talk') {
    o = clamp(0.5 + 0.5 * Math.sin(t * 13 + c.seed * 10) * (0.6 + 0.4 * vnoise(t * 3 + c.seed)), 0, 1);
    if (vnoise(t * 1.6 + c.seed * 3) < -0.55) o *= 0.15; // jeda antar kalimat
    ellipse(ctx, x, y + 0.1, 1.45 + 0.4 * o, 0.35 + 1.45 * o, 0, ink);
    if (o > 0.45) ellipse(ctx, x, y + 0.9 * o, 0.9, 0.45 * o, 0, '#e07a6f');
  } else if (type === 'yawn') {
    if (o < 0.05) { type = 'flat'; o = 0.2; }
    else {
      ellipse(ctx, x + 0.2, y + 0.9 * o, 1.4 + 0.9 * o, 0.6 + 2.9 * o, 0, ink);
      ellipse(ctx, x + 0.2, y + 2.4 * o, 1.0 * o, 0.9 * o, 0, '#e07a6f');
      return;
    }
  } else if (type === 'open') {
    ellipse(ctx, x, y + 0.3, 0.9 + 0.5 * o, 0.5 + 1.2 * o, 0, ink); return;
  } else if (type === 'grin') {
    ctx.fillStyle = ink; ctx.beginPath(); ctx.moveTo(x - 2.4, y - 0.5); ctx.quadraticCurveTo(x, y + 0.2 + 3.6 * o, x + 2.4, y - 0.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(x - 2, y - 0.35); ctx.lineTo(x + 2, y - 0.35); ctx.lineTo(x + 1.6, y + 0.4); ctx.lineTo(x - 1.6, y + 0.4); ctx.closePath(); ctx.fill();
    return;
  } else if (type === 'chew') {
    const k = o * Math.abs(Math.sin(t * 9 + c.seed));
    ctx.strokeStyle = ink; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(x - 1.3, y); ctx.quadraticCurveTo(x, y + 0.6 + k * 0.8, x + 1.3, y); ctx.stroke();
    return;
  } else if (type === 'recite') {
    const k = Math.max(0, Math.sin(t * 6 + c.seed)) * (vnoise(t * 0.8 + c.seed) > 0 ? 0.5 : 0);
    ellipse(ctx, x, y + 0.1, 0.9, 0.25 + k * 0.5, 0, ink); return;
  }
  if (type === 'flat' || type === 'closed') {
    ctx.strokeStyle = ink; ctx.lineWidth = 0.85;
    ctx.beginPath(); ctx.moveTo(x - 1.2, y); ctx.quadraticCurveTo(x, y + (type === 'closed' ? 0.5 : 0.25), x + 1.2, y); ctx.stroke();
    return;
  }
  // smile
  ctx.strokeStyle = ink; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(x - 1.9, y - 0.3); ctx.quadraticCurveTo(x, y + 0.6 + 1.9 * o, x + 1.9, y - 0.3); ctx.stroke();
}

function hairCap(ctx, style, hair) {
  ctx.fillStyle = hair; ctx.beginPath();
  const R = HR;
  switch (style) {
    case 'buzz':
      ctx.arc(0, 0, R + 0.5, -0.55, 2.25, true);
      ctx.quadraticCurveTo(-5.6, 3, -4.2, -1); ctx.quadraticCurveTo(-1, -6.8, 4, -7.6);
      ctx.quadraticCurveTo(7.5, -8, 9.6, -6.3); break;
    case 'slick':
      ctx.arc(0, 0, R + 1.3, -0.42, 2.3, true);
      ctx.quadraticCurveTo(-5.6, 3.5, -4.2, -0.5); ctx.quadraticCurveTo(-1.5, -6.5, 4, -7.2);
      ctx.quadraticCurveTo(9.5, -7.8, 11.4, -5.6);
      ctx.bezierCurveTo(13.6, -7.4, 13, -11.6, 8.6, -11.4); break;
    case 'bob':
      ctx.arc(0, 0, R + 1.6, -0.12, 2.2, true);
      ctx.lineTo(-12.2, 9.5); ctx.quadraticCurveTo(-8, 11.6, -2.4, 10.2); ctx.lineTo(-1.6, 1);
      ctx.quadraticCurveTo(-0.4, -4.4, 3, -4.6); ctx.lineTo(12.4, -2.8); break;
    case 'long':
      ctx.arc(0, 0, R + 1.5, -0.3, 2.3, true);
      ctx.quadraticCurveTo(-5.6, 3, -3.6, -1); ctx.quadraticCurveTo(0, -5, 4, -5.2);
      ctx.quadraticCurveTo(9, -5.4, 11.9, -2.4); break;
    case 'curly':
      ctx.arc(0, 0, R + 1.4, -0.4, 2.35, true);
      ctx.quadraticCurveTo(-5.6, 3.5, -4.2, -0.6); ctx.quadraticCurveTo(-1, -5.8, 4, -6.4);
      ctx.quadraticCurveTo(9, -6.8, 11.2, -4.6); break;
    case 'cap':
      ctx.arc(0, 0, R + 0.8, -1.2, 2.3, true);
      ctx.quadraticCurveTo(-5.6, 3, -4.2, -1); ctx.lineTo(0, -8); break;
    default: // short, bun, pony
      ctx.arc(0, 0, R + 1.2, -0.38, 2.3, true);
      ctx.quadraticCurveTo(-5.6, 3.2, -4.2, -0.8); ctx.quadraticCurveTo(-1.2, -6.2, 3.4, -6.4);
      if (style === 'short') {
        ctx.lineTo(5, -5); ctx.lineTo(6.4, -6.6); ctx.lineTo(8, -5.2); ctx.lineTo(9.4, -6.8); ctx.lineTo(11.3, -4.4);
      } else { ctx.quadraticCurveTo(8.6, -7.4, 11.4, -4.2); }
  }
  ctx.closePath(); ctx.fill();
  if (style === 'curly') {
    for (let i = 0; i <= 9; i++) {
      const a = -0.55 - i * 0.33; circle(ctx, Math.cos(a) * (R + 1), Math.sin(a) * (R + 1), 3.1, hair);
    }
    circle(ctx, 7.8, -6.6, 2.6, hair); circle(ctx, 4.2, -7.4, 2.8, hair);
  }
  // kilau rambut
  if (style !== 'buzz' && style !== 'cap') {
    ctx.strokeStyle = shade(hair, 0.22); ctx.globalAlpha = 0.55; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, R - 0.6, -2.2, -1.5); ctx.stroke(); ctx.globalAlpha = 1;
  } else if (style === 'buzz') {
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; ctx.beginPath(); ctx.arc(-1, -2, R - 2, -2.6, -1.2); ctx.lineTo(-1, -2); ctx.fill();
  }
}

function drawBackHair(ctx, ch, pal, r, t) {
  if (pal.covered) return;
  const st = ch.style; const hair = pal.hair;
  if (st === 'long') {
    const sw = r.hairSway * 6;
    ctx.fillStyle = shade(hair, -0.08); ctx.beginPath();
    ctx.moveTo(-3, -11); ctx.quadraticCurveTo(-14.5, -8, -13.4 + sw * 0.3, 6);
    ctx.quadraticCurveTo(-13.5 + sw, 18, -11 + sw, 22.5); ctx.quadraticCurveTo(-6, 21.5, -1.5 + sw * 0.5, 23);
    ctx.quadraticCurveTo(-3.5, 12, -2, 4); ctx.closePath(); ctx.fill();
  } else if (st === 'bun') {
    circle(ctx, -8.4, -8.6, 5.1, hair);
    ctx.strokeStyle = shade(hair, 0.2); ctx.lineWidth = 0.7; ctx.globalAlpha = 0.6;
    ctx.beginPath(); ctx.arc(-8.4, -8.6, 3.2, -2.4, -0.4); ctx.stroke(); ctx.globalAlpha = 1;
  } else if (st === 'pony') {
    const sw = Math.sin(t * 2.2 + ch.seed * 9) * 0.08 + r.hairSway;
    ctx.save(); ctx.translate(-9.4, -6.5); ctx.rotate(0.2 + sw);
    ctx.fillStyle = shade(hair, -0.05); ctx.beginPath();
    ctx.moveTo(0, -2.4); ctx.quadraticCurveTo(-8, 2, -6.4, 13); ctx.quadraticCurveTo(-5, 17, -2.6, 18.5);
    ctx.quadraticCurveTo(-2.4, 12, 2, 2); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
}

function drawHead(ctx, r, ch, pal, t, st) {
  const m = ch.m; const hc = st.hc; const ha = st.ha;
  ctx.save(); ctx.translate(hc[0], hc[1]); ctx.rotate(ha);
  const fx = r.fx;
  const back = clamp((fx - 0.95) / 0.45, 0, 1);
  const cx = clamp(fx, -1, 2) * 7.4 + st.look[0] * 0.35;
  const skin = pal.skin;
  // kepala
  ellipse(ctx, 0, 0, HR, HR, 0, skin);
  ellipse(ctx, clamp(cx, -6, 6) * 0.45 + 1, 4.2, 8.6, 7.3, 0, skin);
  // bayangan sisi belakang kepala
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, HR, 0, TAU); ctx.clip();
  ellipse(ctx, -12.5 + cx * 0.3, 2, 7, 13, 0, 'rgba(120,60,30,0.10)');
  ctx.restore();
  // fitur wajah (di-clip ke kepala supaya bisa "menoleh")
  ctx.save(); ctx.beginPath(); ctx.arc(0, 0, HR, 0, TAU); ctx.ellipse(clamp(cx, -6, 6) * 0.45 + 1, 4.2, 8.6, 7.3, 0, 0, TAU); ctx.clip();
  const ey = 1.1;
  const eA = cx - 3.3, eB = cx + 3.3 - Math.max(0, fx) * 0.9;
  const sB = clamp(1 - Math.abs(fx) * 0.33, 0.55, 1), sA = clamp(1 - Math.max(0, -fx) * 0.33, 0.6, 1);
  // pipi merona
  ellipse(ctx, eA - 0.6, ey + 3.4, 1.7 * sA, 1.05, 0, 'rgba(240,120,110,0.30)');
  ellipse(ctx, eB + 0.6, ey + 3.4, 1.5 * sB, 1.0, 0, 'rgba(240,120,110,0.30)');
  // hidung
  ctx.strokeStyle = shade(skin, -0.22); ctx.lineWidth = 0.8; ctx.lineCap = 'round';
  const nx = cx + 1.3 + fx * 2.8;
  ctx.beginPath(); ctx.moveTo(nx - 0.2, ey + 1.2); ctx.quadraticCurveTo(nx + 1.1, ey + 2.6, nx - 0.3, ey + 3.1); ctx.stroke();
  // mata
  eyeShape(ctx, eA, ey, sA, st.eyes, st.blink, st.look, pal);
  eyeShape(ctx, eB, ey, sB, st.eyes, st.blink, st.look, pal);
  // alis
  if (!pal.covered || pal.mukena) {
    const bc = pal.covered ? '#3a2c25' : shade(pal.hair, -0.1);
    ctx.strokeStyle = bc; ctx.lineWidth = 0.95;
    const by = ey - 3.4 - st.brow * 0.9;
    const tl = st.browTilt;
    ctx.beginPath(); ctx.moveTo(eA - 1.5 * sA, by + 0.2 - tl * 0.3); ctx.quadraticCurveTo(eA, by - 0.6, eA + 1.4 * sA, by + 0.2 + tl * 0.7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(eB - 1.3 * sB, by + 0.2 + tl * 0.7); ctx.quadraticCurveTo(eB, by - 0.6, eB + 1.3 * sB, by + 0.3 - tl * 0.3); ctx.stroke();
  }
  // mulut
  drawMouth(ctx, cx + 0.9 + fx * 0.6, ey + 5, st.mr, t, ch, pal);
  if (st.tired) { // kantung mata lelah
    ctx.strokeStyle = 'rgba(120,80,90,0.35)'; ctx.lineWidth = 0.5;
    ctx.beginPath(); ctx.arc(eA, ey + 1.2, 1.4, 0.4, 2.7); ctx.stroke();
  }
  ctx.restore();

  const prayer = r.prayMode;
  // rambut depan
  if (!pal.covered) {
    const style = prayer && ch.style === 'cap' ? 'short' : ch.style;
    hairCap(ctx, style, pal.hair);
    if (back > 0) { ctx.globalAlpha = back; ellipse(ctx, 0, 0, HR + 1.2, HR + 1.2, 0, pal.hair); ctx.globalAlpha = 1; }
  }
  // telinga
  const earX = cx - 8.7;
  if (!pal.covered && earX > -11 && earX < 9 && ch.style !== 'long' && ch.style !== 'bob') {
    ellipse(ctx, earX, ey + 1.2, 1.9, 2.6, 0, skin);
    ctx.strokeStyle = shade(skin, -0.2); ctx.lineWidth = 0.55;
    ctx.beginPath(); ctx.arc(earX + 0.2, ey + 1.2, 1.1, -1.2, 1.6); ctx.stroke();
  }
  if (!pal.covered && ch.style === 'long') { // helai depan menutupi telinga
    ctx.fillStyle = pal.hair; ctx.beginPath();
    ctx.moveTo(-3.5, -5); ctx.quadraticCurveTo(-6.6, 4, -5.4, 14.5); ctx.quadraticCurveTo(-3.6, 16, -1.8, 14);
    ctx.quadraticCurveTo(-2.6, 4, 0.6, -3.6); ctx.closePath(); ctx.fill();
  }

  // aksesori kepala
  if (!pal.covered && ch.acc.has('glasses')) {
    ctx.strokeStyle = '#2b2b30'; ctx.lineWidth = 0.65;
    ctx.beginPath(); ctx.ellipse(eA, ey, 2.45 * sA, 2.3, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(eB, ey, 2.3 * sB, 2.3, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(eA + 2.45 * sA, ey - 0.3); ctx.quadraticCurveTo((eA + eB) / 2, ey - 1.2, eB - 2.3 * sB, ey - 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(eA - 2.45 * sA, ey - 0.4); ctx.lineTo(earX + 1.5, ey - 0.4); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(eA, ey, 2.2 * sA, 2.1, 0, 0, TAU); ctx.fill();
  }
  if (!prayer && st.pose !== 'wudhu' && !pal.covered && ch.acc.has('headset')) {
    ctx.strokeStyle = '#2a2d34'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, HR + 1.9, -2.6, -0.9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(Math.cos(-2.6) * (HR + 1.9), Math.sin(-2.6) * (HR + 1.9)); ctx.quadraticCurveTo(earX - 2.5, -4, earX, ey - 0.5); ctx.stroke();
    ellipse(ctx, earX, ey + 1.2, 2.5, 3.1, 0, '#2a2d34');
    ellipse(ctx, earX + 0.4, ey + 1.2, 1.3, 1.9, 0, m.color);
    ctx.strokeStyle = '#2a2d34'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(earX + 0.8, ey + 3.4); ctx.quadraticCurveTo(cx - 2, ey + 8.6, cx + 0.2, ey + 6.4); ctx.stroke();
    circle(ctx, cx + 0.2, ey + 6.4, 0.75, '#2a2d34');
  }
  if (!prayer && !pal.covered && ch.style === 'cap') {
    const cc = m.color;
    ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(0, 0, HR + 1.3, Math.PI + 0.12, -0.12); ctx.quadraticCurveTo(0, -3.6, -HR - 1.2, -1.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(cc, -0.15); ctx.beginPath(); ctx.moveTo(8.5, -4.6); ctx.quadraticCurveTo(15, -5.2, 18.4, -2.6); ctx.quadraticCurveTo(14, -1.5, 8.6, -2.3); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = shade(cc, -0.2); ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(-3, -12.2); ctx.quadraticCurveTo(1, -7, 1, -3.2); ctx.stroke();
    circle(ctx, -1.4, -12.3, 0.9, shade(cc, -0.15));
  }
  if (!prayer && !pal.covered && ch.acc.has('beret')) {
    ctx.save(); ctx.rotate(-0.22);
    ellipse(ctx, -1.5, -10.6, 11, 3.6, 0, shade(m.color, -0.25));
    ellipse(ctx, -1.2, -11.6, 9.4, 2.6, 0, shade(m.color, -0.15));
    capsule(ctx, [-1, -14.2], [-0.4, -15.8], 1, shade(m.color, -0.3));
    ctx.restore();
  }
  if (!prayer && ch.id === 'fable') { // mahkota kecil
    ctx.save(); ctx.translate(-1.2, -HR - 1.2); ctx.rotate(-0.12);
    ctx.fillStyle = '#f2b632'; ctx.beginPath();
    ctx.moveTo(-5, 1.4); ctx.lineTo(-5.4, -4.2); ctx.lineTo(-2.7, -1.6); ctx.lineTo(0, -5.6); ctx.lineTo(2.7, -1.6); ctx.lineTo(5.4, -4.2); ctx.lineTo(5, 1.4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#d9921c'; ctx.fillRect(-5, -0.2, 10, 1.6);
    circle(ctx, 0, -5.6, 0.9, '#fde68a'); circle(ctx, -5.4, -4.2, 0.7, '#fde68a'); circle(ctx, 5.4, -4.2, 0.7, '#fde68a');
    circle(ctx, 0, 0.6, 0.7, '#e8452a');
    ctx.restore();
  }
  // peci (songkok) saat sholat
  if (prayer && !pal.covered) {
    ctx.save(); ctx.rotate(-0.08);
    ctx.fillStyle = '#1c1c1f'; ctx.beginPath();
    ctx.moveTo(-11.2, -3.4); ctx.lineTo(-10.2, -12.4); ctx.quadraticCurveTo(-1, -14.8, 8.6, -12.6);
    ctx.lineTo(10.2, -4.6); ctx.quadraticCurveTo(-0.5, -6.6, -11.2, -3.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3b3b40'; ctx.lineWidth = 0.7;
    ctx.beginPath(); ctx.moveTo(-10.2, -12.2); ctx.quadraticCurveTo(-1, -14.5, 8.6, -12.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(-9.6, -6); ctx.quadraticCurveTo(-0.5, -8.4, 9.4, -7); ctx.stroke();
    ctx.restore();
  }
  // mukena / hijab: tudung menutupi kepala, wajah tetap terlihat
  if (pal.covered) {
    const fc = clamp(cx, -3, 6) * 0.75 + 0.8;
    ctx.fillStyle = pal.hood; ctx.beginPath();
    ctx.arc(-0.4, 0.4, HR + 2.6, 0, TAU);
    ctx.moveTo(fc + 6.8, 2); ctx.ellipse(fc, 2, 6.8, 8.6, 0, 0, TAU, true);
    ctx.fill('evenodd');
    if (back > 0) { ctx.globalAlpha = back; circle(ctx, -0.4, 0.4, HR + 2.6, pal.hood); ctx.globalAlpha = 1; }
    ctx.strokeStyle = pal.hoodLine; ctx.lineWidth = 0.6;
    ctx.globalAlpha = 1 - back;
    ctx.beginPath(); ctx.ellipse(fc, 2, 6.9, 8.7, 0, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.arc(-0.4, 0.4, HR + 2.6, -2.8, -0.6); ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- properti
function drawProp(ctx, kind, p, a, k, t, ch) {
  const m = ch.m;
  ctx.save(); ctx.translate(p[0], p[1]);
  switch (kind) {
    case 'coffee': {
      ctx.rotate(a); ctx.translate(2.2, -2.5);
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-2.9, -4.2); ctx.lineTo(2.9, -4.2); ctx.lineTo(2.2, 4.2); ctx.lineTo(-2.2, 4.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8832a'; ctx.beginPath(); ctx.moveTo(-2.7, -1.6); ctx.lineTo(2.7, -1.6); ctx.lineTo(2.4, 1.8); ctx.lineTo(-2.4, 1.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#5b3b2a'; rrect(ctx, -3.3, -5.4, 6.6, 1.5, 0.6); ctx.fill();
      if (k > 0.5) {
        ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 0.6; ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          const ph = frac(t * 0.6 + i * 0.5); ctx.globalAlpha = (1 - ph) * 0.8 * (k - 0.5) * 2;
          const x0 = -0.8 + i * 1.6, y0 = -6.5 - ph * 6;
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x0 + 1.2, y0 - 1.2, x0, y0 - 2.4); ctx.quadraticCurveTo(x0 - 1.2, y0 - 3.6, x0, y0 - 4.6); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
    case 'phone':
      ctx.rotate(a); ctx.fillStyle = '#23252b'; rrect(ctx, -1.7, -4.2, 3.4, 7.4, 0.8); ctx.fill();
      ctx.fillStyle = '#4f7fd8'; ctx.fillRect(-1.1, -3.5, 2.2, 5.6); break;
    case 'book': {
      ctx.rotate(-0.55); ctx.scale(1.3, 1.3);
      const cov = shade(m.color, -0.1);
      ctx.fillStyle = cov; ctx.beginPath(); ctx.moveTo(0, 0.8); ctx.lineTo(-6.8, -1.2); ctx.lineTo(-6.6, -9.4); ctx.lineTo(0, -7.6); ctx.lineTo(6.6, -9.4); ctx.lineTo(6.8, -1.2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fbfaf5'; ctx.beginPath(); ctx.moveTo(0, -0.2); ctx.lineTo(-6, -2); ctx.lineTo(-5.8, -9.2); ctx.lineTo(0, -7.6); ctx.lineTo(5.8, -9.2); ctx.lineTo(6, -2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.14)'; ctx.lineWidth = 0.4;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-5, -7.6 + i * 1.6); ctx.lineTo(-1, -6.4 + i * 1.6); ctx.stroke(); ctx.beginPath(); ctx.moveTo(1, -6.4 + i * 1.6); ctx.lineTo(5, -7.6 + i * 1.6); ctx.stroke(); }
      if (k > 0) { // halaman dibalik
        const x = lerp(5.8, -5.8, easeIO(k));
        ctx.fillStyle = '#f1efe6'; ctx.beginPath(); ctx.moveTo(0, -0.2); ctx.lineTo(x, -2 - Math.sin(k * Math.PI) * 2); ctx.lineTo(x * 0.98, -9.2 - Math.sin(k * Math.PI) * 2); ctx.lineTo(0, -7.6); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.moveTo(0, -7.6); ctx.lineTo(0, -0.2); ctx.stroke();
      break;
    }
    case 'spoon':
      ctx.rotate(a); capsule(ctx, [-1, 0], [5.5, -1.5], 0.9, '#b8bcc4'); ellipse(ctx, 6.6, -1.8, 1.7, 1.1, -0.2, '#c9ccd3'); break;
    case 'paddle':
      ctx.rotate(a); capsule(ctx, [0, 0], [0, -4], 1.8, '#a0703f'); ellipse(ctx, 0, -8, 4.4, 4.8, 0, '#d63a2f'); ellipse(ctx, -0.8, -8.6, 2.5, 2.8, 0, 'rgba(255,255,255,0.13)'); break;
    case 'food':
      ctx.fillStyle = '#f4f1e8'; rrect(ctx, -3.6, -5, 7.2, 4.6, 1); ctx.fill();
      ctx.fillStyle = '#e8832a'; ctx.fillRect(-3.6, -3.4, 7.2, 1.2); break;
    case 'paper':
      ctx.rotate(a - 0.2); ctx.fillStyle = '#ffffff'; ctx.fillRect(-2, -7, 6, 8);
      ctx.fillStyle = 'rgba(0,0,0,0.15)'; for (let i = 0; i < 4; i++) ctx.fillRect(-1, -5.6 + i * 1.6, 4, 0.4); break;
    case 'bottle':
      ctx.rotate(a); ctx.fillStyle = 'rgba(120,190,240,0.85)'; rrect(ctx, -1.7, -7, 3.4, 9, 1.2); ctx.fill();
      ctx.fillStyle = '#2f6fbf'; ctx.fillRect(-1.1, -8.4, 2.2, 1.6); ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-1, -5.5, 0.6, 5); break;
    case 'bowl':
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(-5.2, -3.6); ctx.quadraticCurveTo(0, 3, 5.2, -3.6); ctx.closePath(); ctx.fill();
      ellipse(ctx, 0, -3.6, 5.2, 1.1, 0, '#f2d27a'); circle(ctx, -1.5, -4, 1.1, '#e8832a'); circle(ctx, 1.4, -4.2, 0.9, '#6aa84f');
      ctx.fillStyle = '#e8832a'; ctx.fillRect(-4.4, -2.4, 8.8, 0.8);
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- utilitas mata
function saccade(t, seed, period = 1.7) {
  const T = t / period + seed * 17; const n = Math.floor(T); const f = T - n;
  const k = smooth((f - 0.86) / 0.14);
  const v = (i) => (rnd(i + seed * 100) * 2 - 1);
  return lerp(v(n), v(n + 1), k);
}
function blinkAt(t, seed) {
  const P = 3.4; const T = t + seed * 50;
  const n = Math.floor(T / P);
  let b = 0;
  for (const i of [n - 1, n]) {
    const bt = i * P + rnd(i * 1.3 + seed) * 1.8;
    const d = T - bt;
    if (d >= 0 && d < 0.16) b = Math.max(b, Math.sin((d / 0.16) * Math.PI));
    if (rnd(i * 7.7 + seed) > 0.75) { const d2 = d - 0.28; if (d2 >= 0 && d2 < 0.16) b = Math.max(b, Math.sin((d2 / 0.16) * Math.PI)); }
  }
  return b;
}

// ---------------------------------------------------------------- pabrik karakter
const FEMALE_STYLES = new Set(['long', 'bun', 'bob', 'pony']);
const CASUAL_STYLES = new Set(['cap', 'curly', 'pony', 'bob', 'bun']);

export function createCharacter(member) {
  const L = member.look || {};
  const ch = {
    m: member, id: member.id, seed: hashStr(member.id || member.name || 'x'),
    style: L.style || 'short', acc: new Set(L.acc || []),
  };
  const fem = FEMALE_STYLES.has(ch.style);
  const hijab = ch.acc.has('hijab');
  const skin = L.skin || '#e9bf98';
  const body = L.body || '#3b4250';
  const shirt = L.shirt || '#ffffff';
  const pants = member.id === 'fable' ? shade(body, -0.05) : (lum(body) > 0.45 || ch.style === 'long' ? '#3a4152' : shade(body, -0.28));
  const shoe = CASUAL_STYLES.has(ch.style) ? '#f2f2ef' : '#2b2a2e';
  const basePal = {
    skin, skinFar: shade(skin, -0.1), hair: L.hair || '#2a2a2a',
    jacket: body, jacketFar: shade(body, -0.16), jacketDark: shade(body, -0.14), jacketLight: shade(body, 0.08),
    shirt, pants, pantsFar: shade(pants, -0.18), shoe, sole: shoe === '#f2f2ef' ? '#cfcfca' : '#4a4a4f',
    covered: hijab, mukena: false, hood: hijab ? shade(member.color || '#e8832a', -0.1) : '#fff', hoodLine: 'rgba(0,0,0,0.12)',
  };
  const mukPal = {
    ...basePal, jacket: '#fbfaf6', jacketFar: '#eceae3', jacketDark: '#f0eee7', jacketLight: '#ffffff',
    shirt: '#fbfaf6', pants: '#f6f4ee', pantsFar: '#e6e3db', covered: true, mukena: true,
    hood: '#fdfcf8', hoodLine: 'rgba(120,110,95,0.22)',
  };

  const state = { pose: null, from: null, t0: -1, last: null, lastT: 0 };

  function rigFor(pose, t, o) {
    const fn = P[pose] || P.stand;
    return fn(t, ch, o);
  }

  function draw(ctx, x, y, face, pose, t, opts) {
    const o = opts || {};
    let p = P[pose] ? pose : 'stand';
    if (o.moving && (p === 'stand' || p === 'talk' || p === 'phone' || p === 'drink')) p = 'walk';
    let target = rigFor(p, t, o);
    // emosi & bicara
    const em = o.emotion || 'neutral';
    if (o.talking && ['smile', 'flat', 'closed', 'chew'].includes(target.mouth) && !p.startsWith('pray')) target.mouth = 'talk';
    if (target.mouth === 'smile') {
      if (em === 'happy') { target.mo = 0.85; if (vnoise(t * 0.3 + ch.seed * 3) > 0.4) { target.mouth = 'grin'; target.mo = 0.6; } }
      else if (em === 'tired') { target.mouth = 'flat'; }
      else if (em === 'focused') { target.mouth = 'flat'; target.browTilt = Math.max(target.browTilt, 0.35); }
    }
    if (em === 'tired' && target.eyes === 'open') target.eyes = 'half';

    // transisi halus antar pose
    if (state.pose !== p) {
      state.from = state.last || target; state.t0 = t; state.pose = p;
    }
    if (t < state.t0) state.t0 = t;
    let r = target;
    const k = (t - state.t0) / BLEND;
    if (state.from && k < 1) r = blendRig(state.from, target, easeIO(k));
    state.last = r;

    const prayer = p.startsWith('pray_');
    r.prayMode = prayer;
    const bare = prayer || p === 'wudhu';
    const pal = prayer && fem && !hijab ? mukPal : basePal;

    // sendi
    const sh = shoOf(r);
    const shN = add(sh, rot(r.sp, 1.3, 0.2)), shF = add(sh, rot(r.sp, -2.4, -0.8));
    const hipN = add(r.hip, [1.2, 0.2]), hipF = add(r.hip, [-1.4, -0.6]);
    const legN = ik(hipN, r.fn, TH, SH, -1), legF = ik(hipF, r.ff, TH, SH, -1);
    const armN = ik(shN, r.hn, UA, FA, r.bn), armF = ik(shF, r.hf, UA, FA, r.bf);
    const hc = headOf(r), ha = headAng(r);

    const autoLook = [saccade(t, ch.seed), saccade(t + 40, ch.seed, 2.3) * 0.5];
    const look = mix2(r.look, autoLook, clamp(r.lookAuto, 0, 1));
    const blink = (r.eyes === 'open' || r.eyes === 'half' || r.eyes === 'down') ? blinkAt(t, ch.seed) : 0;
    const st = {
      hc, ha, look, blink, eyes: r.eyes,
      brow: r.brow + (r.mouth === 'talk' ? 0.25 * Math.max(0, vnoise(t * 1.2 + ch.seed)) : 0),
      browTilt: r.browTilt, mr: r, tired: em === 'tired', pose: p,
    };

    ctx.save();
    ctx.translate(x, y); ctx.scale(face, 1);

    // bayangan lantai & sorotan terpilih
    if (o.selected) {
      ctx.save();
      ctx.strokeStyle = ch.m.color || '#e8832a'; ctx.lineWidth = 2; ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 4);
      ctx.beginPath(); ctx.ellipse(r.sit ? 10 : 0, 0, 20, 5.5, 0, 0, TAU); ctx.stroke();
      ctx.globalAlpha = 0.16; ctx.fillStyle = ch.m.color || '#e8832a'; ctx.fill();
      ctx.restore();
    }
    if (r.ground >= 1 && !r.sit) {
      const wdt = r.ground === 2 ? 26 : 15;
      const cxs = r.ground === 2 ? (legN.j[0] + r.hip[0]) / 2 : (r.fn[0] + r.ff[0]) / 2 + 2;
      ellipse(ctx, cxs, 0.3, wdt, 3, 0, 'rgba(30,20,10,0.13)');
    }

    // rambut belakang (di belakang badan)
    ctx.save(); ctx.translate(hc[0], hc[1]); ctx.rotate(ha); drawBackHair(ctx, ch, pal, r, t); ctx.restore();
    // mukena: kain belakang tudung jatuh ke punggung
    if (pal.covered) {
      ctx.save(); ctx.translate(hc[0], hc[1]); ctx.rotate(ha);
      ctx.fillStyle = pal.mukena ? '#f3f1ea' : shade(pal.hood, -0.08);
      ctx.beginPath(); ctx.moveTo(-12.5, -2); ctx.quadraticCurveTo(-15, 12, -12, 20); ctx.lineTo(2, 18); ctx.lineTo(4, 6); ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // sisi jauh
    drawLeg(ctx, hipF, legF, pal, true, r.pf, bare);
    drawArm(ctx, shF, armF, pal, true, r.rolled > 0.5, 0, 0);
    // properti di meja (mangkok)
    if (r.fprop === 'bowl') drawProp(ctx, 'bowl', [33, -58], 0, 0, t, ch);
    // panggul & kaki dekat
    drawLeg(ctx, hipN, legN, pal, false, r.pn, bare);
    if (pal.mukena) { // rok mukena menutup paha
      ctx.save(); ctx.globalAlpha = 0.0; ctx.restore();
    }
    drawTorso(ctx, r, pal, ch.m, ch);
    if (pal.covered) { // kain tudung menjuntai di dada
      ctx.save(); ctx.translate(hc[0], hc[1]); ctx.rotate(ha * 0.5 + r.sp * 0.5);
      ctx.fillStyle = pal.hood; ctx.beginPath();
      ctx.moveTo(-12.6, 1); ctx.quadraticCurveTo(-13.5, 14, -9, 20); ctx.quadraticCurveTo(2, 23.5, 11, 18);
      ctx.quadraticCurveTo(12.5, 10, 10.6, 5); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal.hoodLine; ctx.lineWidth = 0.6; ctx.stroke();
      ctx.restore();
    }
    // leher
    const nk = neckOf(r);
    capsule(ctx, nk, add(nk, rot(ha, 0.4, -5)), 5.6, shade(pal.skin, -0.08));
    if (ch.acc.has('scarf') && !prayer) drawScarf(ctx, r, pal, t, p === 'walk' || p === 'run');
    // kepala
    drawHead(ctx, r, ch, pal, t, st);
    // properti di tangan dekat
    const held = r.prop || (o.hold && !prayer && p !== 'wudhu' ? o.hold : null);
    if (held === 'book') drawProp(ctx, 'book', mix2(armN.e, armF.e, 0.5), 0, r.propK, t, ch);
    drawArm(ctx, shN, { j: armN.j, e: armN.e }, pal, false, r.rolled > 0.5, r.palm, r.point > 0.5);
    if (held && held !== 'book') {
      const kind = held === 'food' && p === 'eat' ? null : held;
      if (kind) {
        drawProp(ctx, kind, armN.e, r.prop ? r.propA : 0, r.prop ? r.propK : (held === 'coffee' ? 1 : 0), t, ch);
        circle(ctx, armN.e[0] - 0.4, armN.e[1] + 0.2, 2.4, pal.skin); // jari menggenggam
      }
    }
    // tetes air wudhu
    if (r.drops > 0.3) {
      ctx.fillStyle = 'rgba(90,170,235,0.85)';
      for (let i = 0; i < 4; i++) {
        const ph = frac(t * 1.6 + i * 0.25 + ch.seed);
        const dx = armN.e[0] + (rnd(i + Math.floor(t * 1.6 + i * 0.25)) - 0.5) * 4;
        const dy = armN.e[1] + 2 + ph * Math.max(4, -armN.e[1] - 6);
        ctx.globalAlpha = (1 - ph) * 0.9;
        ctx.beginPath(); ctx.ellipse(dx, dy, 0.6, 1.1, 0, 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // Zzz (koordinat dunia supaya huruf tidak terbalik)
    if (r.zzz > 0.5) {
      ctx.save();
      ctx.fillStyle = '#5b6b8c'; ctx.textAlign = 'center';
      for (let i = 0; i < 3; i++) {
        const ph = frac(t * 0.42 + i / 3);
        const lx = hc[0] + 4 + ph * 10 + Math.sin(ph * 6 + i) * 1.5;
        const ly = hc[1] - 12 - ph * 22;
        ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.9;
        ctx.font = `700 ${(5 + ph * 5).toFixed(1)}px ui-rounded, "Nunito", system-ui, sans-serif`;
        ctx.fillText('z', x + face * lx, y + ly);
      }
      ctx.restore();
    }
  }

  const topCache = {};
  function headTop(pose) {
    const p = P[pose] ? pose : 'stand';
    if (topCache[p] != null) return topCache[p];
    const r = rigFor(p, 0, {});
    const hc = headOf(r);
    let extra = 1.6;
    if (member.id === 'fable' && !p.startsWith('pray_')) extra = 6.5;
    else if (ch.style === 'bun' || ch.acc.has('beret') || ch.style === 'curly') extra = 3;
    else if (p.startsWith('pray_') && FEMALE_STYLES.has(ch.style)) extra = 3;
    const v = Math.min(hc[1] - HR - extra, r.hip[1] - 8, shoOf(r)[1] - 6);
    topCache[p] = v;
    return v;
  }

  return { draw, headTop, id: member.id };
}

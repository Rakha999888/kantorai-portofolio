// Mountain/volcano backdrop (Canvas 2D). Static layers are pre-rendered; sky, clouds, stars, smoke animate per frame.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const hex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));
function rng(seed) {
  return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function noise1(seed) {
  const r = rng(seed), T = Array.from({ length: 512 }, r);
  return (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return T[i & 511] * (1 - u) + T[(i + 1) & 511] * u; };
}
const fbm = (n, x) => (n(x) + 0.62 * n(x * 2.1) + 0.42 * n(x * 4.3) + 0.26 * n(x * 8.7)) / 2.3;

const KEYS = [[0, '#0a1030', '#1b2550'], [300, '#121a3f', '#2f2d5e'], [360, '#5b6aa8', '#f4a3a0'], [390, '#7fa8e0', '#ffc58f'],
  [450, '#4f9ae6', '#a8d8f5'], [720, '#3b8be0', '#9bd3f6'], [960, '#4d90de', '#b5d8f0'], [1020, '#6f8fd0', '#ffc079'],
  [1080, '#5a5a9a', '#ff8f5a'], [1110, '#262b5c', '#6b4a78'], [1170, '#0a1030', '#1b2550'], [1440, '#0a1030', '#1b2550']]
  .map((k) => [k[0], hex(k[1]), hex(k[2])]);
function skyAt(clock) {
  clock = ((clock % 1440) + 1440) % 1440;
  let i = 0; while (i < KEYS.length - 2 && clock >= KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = (clock - a[0]) / (b[0] - a[0]);
  return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
}

// layers back to front: base color, haze (atmospheric perspective), parallax kx/ky, zoom factor, render res cap
const SPEC = [
  { base: [150, 158, 210], haze: 0.32, kx: 0.012, ky: 0.012, zk: 0.03, r: 1 },
  { base: [112, 126, 186], haze: 0.22, kx: 0.028, ky: 0.022, zk: 0.05, r: 1 },
  { base: [96, 112, 168], haze: 0.14, kx: 0.05, ky: 0.03, zk: 0.07, r: 1.25 },
  { base: [58, 108, 128], haze: 0.07, kx: 0.09, ky: 0.036, zk: 0.1, r: 1.5 },
  { base: [34, 86, 94], haze: 0.0, kx: 0.15, ky: 0.04, zk: 0.13, r: 1.5 },
];
const EXTRA = 80, OUT = 'rgba(42,34,51,';

function ridgeYs(seed, Wc, base, amp, freq, st) {
  const n1 = noise1(seed), n2 = noise1(seed + 7), ys = [];
  for (let x = 0; x <= Wc + st; x += st) {
    const f = fbm(n1, x * freq), r = 1 - Math.abs(2 * fbm(n2, x * freq * 0.8 + 40) - 1);
    ys.push(base - amp * (0.3 * f + 0.7 * Math.pow(r, 1.4)));
  }
  return ys;
}
function sil(c, ys, st, Wc, Hc) {
  c.beginPath(); c.moveTo(0, Hc); ys.forEach((y, i) => c.lineTo(i * st, y)); c.lineTo(Wc, Hc); c.closePath();
}
function outline(c, ys, st, a, wdt) {
  c.beginPath(); ys.forEach((y, i) => (i ? c.lineTo(i * st, y) : c.moveTo(0, y)));
  c.strokeStyle = OUT + a + ')'; c.lineWidth = wdt; c.lineJoin = 'round'; c.stroke();
}
// fill silhouette; left-lit / right-shaded facets per peak; optional snow caps
function ridge(c, ys, st, S, col, o) {
  const top = Math.min(...ys);
  const g = c.createLinearGradient(0, top, 0, S.Hc);
  g.addColorStop(0, rgb(col)); g.addColorStop(1, rgb(mix(col, S.horizon, 0.45)));
  sil(c, ys, st, S.Wc, S.Hc); c.fillStyle = g; c.fill();
  const shade = mix(col, [28, 26, 64], 0.32), lit = mix(col, S.litTone, 0.22);
  const snowC = mix(mix([255, 255, 255], S.horizon, 0.12), [120, 130, 190], S.night * 0.7), snowS = mix(snowC, [140, 152, 214], 0.5);
  c.save(); sil(c, ys, st, S.Wc, S.Hc); c.clip();
  for (let i = 4; i < ys.length - 5; i++) {
    let isPk = ys[i] < o.minPeak;
    for (let k = -4; k <= 4 && isPk; k++) if (k && ys[i + k] < ys[i]) isPk = false;
    if (!isPk) continue;
    let j = i; while (j < ys.length - 1 && ys[j + 1] >= ys[j]) j++;
    if (j - i > 1) {
      c.beginPath(); c.moveTo(i * st, ys[i]); for (let k = i; k <= j; k++) c.lineTo(k * st, ys[k]);
      c.lineTo(i * st, ys[j]); c.closePath();
      const sg = c.createLinearGradient(0, ys[i], 0, ys[j]); sg.addColorStop(0, rgb(shade, 0.7)); sg.addColorStop(1, rgb(shade, 0.12));
      c.fillStyle = sg; c.fill();
    }
    let l = i; while (l > 0 && ys[l - 1] < ys[i] + o.cap && i - l < 40) l--;
    c.beginPath(); c.moveTo(i * st, ys[i]); for (let k = i - 1; k >= Math.max(0, i - 3); k--) c.lineTo(k * st, ys[k] - 0.5);
    c.strokeStyle = rgb(lit, 0.9); c.lineWidth = 2; c.stroke();
    if (o.snow && ys[i] < o.snowY) {
      let r = i; while (r < ys.length - 1 && ys[r + 1] < ys[i] + o.cap && r - i < 40) r++;
      const pts = [[l * st, ys[l]]]; for (let k = l; k <= r; k++) pts.push([k * st, ys[k]]);
      const n = 5; for (let k = 1; k <= n; k++) pts.push([r * st - (r - l) * st * k / (n + 1), ys[i] + o.cap * (k % 2 ? 0.85 : 0.5)]);
      for (const [sc, clipRight] of [[snowC, false], [snowS, true]]) {
        c.save(); c.beginPath(); c.rect(clipRight ? i * st : 0, 0, clipRight ? S.Wc : i * st, S.Hc); c.clip();
        c.beginPath(); pts.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath();
        c.fillStyle = rgb(sc); c.fill(); c.restore();
      }
    }
  }
  c.restore();
  if (o.out) outline(c, ys, st, o.out * (1 - S.night * 0.5), o.lw || 1.5);
}

function pine(c, x, yb, hgt, lit, shade) {
  for (let k = 0; k < 3; k++) {
    const t = yb - hgt + k * hgt * 0.27, b = t + hgt * 0.42, hw = hgt * 0.17 * (1 + k * 0.5);
    c.fillStyle = rgb(lit); c.beginPath(); c.moveTo(x, t); c.lineTo(x - hw, b); c.lineTo(x, b); c.fill();
    c.fillStyle = rgb(shade); c.beginPath(); c.moveTo(x, t); c.lineTo(x + hw, b); c.lineTo(x, b); c.fill();
  }
}

const BUILDERS = [
  (c, S, col) => { // far range with snow
    const ys = ridgeYs(11, S.Wc, S.h * 0.55, S.h * 0.3, 1 / 190, 5);
    ridge(c, ys, 5, S, col, { minPeak: S.h * 0.4, snow: true, snowY: S.h * 0.4, cap: S.h * 0.045, out: 0.12, lw: 1 });
  },
  (c, S, col) => { // mid range with snow
    const ys = ridgeYs(23, S.Wc, S.h * 0.63, S.h * 0.27, 1 / 150, 5);
    ridge(c, ys, 5, S, col, { minPeak: S.h * 0.5, snow: true, snowY: S.h * 0.46, cap: S.h * 0.04, out: 0.2, lw: 1.2 });
  },
  (c, S, col) => { // foothills + volcano
    const ys = ridgeYs(37, S.Wc, S.h * 0.72, S.h * 0.14, 1 / 120, 5);
    const cx = S.Wc * 0.66, R = S.h * 0.66, H = S.h * 0.46, bV = S.h * 0.74, nz = noise1(91), vy = [];
    for (let x = 0; x <= S.Wc + 5; x += 5) {
      const u = Math.abs(x - cx) / R; let y = bV;
      if (u < 1) {
        const sh = Math.pow(1 - Math.min(u, 1), 1.75), uu = Math.max(u, 0.07);
        y = bV - H * (u < 0.07 ? Math.pow(1 - 0.07, 1.75) + (0.07 - u) * -0.2 : sh) + (nz(x / 22) - 0.5) * 9 * uu * 3;
        if (u < 0.07) y += (1 - u / 0.07) * H * 0.035;
      }
      vy.push(y);
    }
    S.crater = { x: cx, y: Math.min(...vy) + H * 0.01 };
    const vcol = mix(col, [150, 120, 140], 0.18);
    sil(c, vy, 5, S.Wc, S.Hc); c.fillStyle = rgb(vcol); c.fill();
    c.save(); sil(c, vy, 5, S.Wc, S.Hc); c.clip();
    c.fillStyle = rgb(mix(vcol, [28, 26, 64], 0.38), 0.75); c.fillRect(cx, 0, S.Wc, S.Hc);
    c.fillStyle = rgb(mix(vcol, S.litTone, 0.3), 0.5);
    c.beginPath(); c.moveTo(cx, S.crater.y); c.lineTo(cx - R * 0.35, bV); c.lineTo(cx - R * 0.15, bV); c.closePath(); c.fill();
    const r2 = rng(5);
    for (let k = 0; k < 14; k++) { // gullies
      const s = k % 2 ? 1 : -1, a = 0.08 + r2() * 0.8, x1 = cx + s * R * (0.02 + a * 0.12), x2 = cx + s * R * a;
      c.fillStyle = rgb([30, 24, 60], s > 0 ? 0.22 : 0.12);
      c.beginPath(); c.moveTo(x1, S.crater.y + H * 0.04); c.lineTo(x2 - 4, bV); c.lineTo(x2 + 5, bV); c.fill();
    }
    c.restore(); outline(c, vy, 5, 0.32 * (1 - S.night * 0.5), 1.6);
    ridge(c, ys, 5, S, mix(col, [62, 104, 130], 0.45), { minPeak: S.h * 0.66, out: 0.26, lw: 1.4 });
  },
  (c, S, col) => { // near blue-green ridges
    const ys = ridgeYs(53, S.Wc, S.h * 0.8, S.h * 0.17, 1 / 100, 4);
    ridge(c, ys, 4, S, col, { minPeak: S.h * 0.76, out: 0.3, lw: 1.6 });
  },
  (c, S, col) => { // misty pine valley
    const r = rng(77), nz = noise1(5), litF = mix(S.litTone, col, 0.8);
    const rows = [[0.87, 14, [20, 50, 0.6], 24, 44, 0.95], [0.965, 10, [16, 15, 0.7], 32, 60, 0.82]];
    rows.forEach(([bf, amp, , h0, h1, dk], ri) => {
      const cc = mix(col, [10, 40, 52], ri ? 0.55 : 0.1), sh = mix(cc, [10, 12, 36], 0.4), lt = mix(cc, litF, 0.18);
      c.fillStyle = rgb(cc); c.fillRect(0, S.h * bf + amp, S.Wc, S.Hc);
      for (let x = -10; x < S.Wc + 10; x += 6 + r() * 7) pine(c, x, S.h * bf + (nz(x / 90 + ri * 30) - 0.5) * amp * 2 + 6, h0 + r() * (h1 - h0), lt, sh);
      if (!ri) {
        const mg = c.createLinearGradient(0, S.h * 0.8, 0, S.h * 0.9);
        mg.addColorStop(0, rgb(S.mist, 0)); mg.addColorStop(1, rgb(S.mist, 0.4 * (1 - S.night * 0.5))); c.fillStyle = mg; c.fillRect(0, S.h * 0.8, S.Wc, S.h * 0.1);
        if (S.night > 0.05) for (let k = 0; k < 5; k++) { // village lights
          const vx = r() * S.Wc, vy = S.h * 0.915;
          for (let d = 0; d < 5; d++) {
            const x = vx + (r() - 0.5) * 50, y = vy + (r() - 0.5) * 8, a = S.night;
            const gl = c.createRadialGradient(x, y, 0, x, y, 7); gl.addColorStop(0, `rgba(255,200,110,${0.55 * a})`); gl.addColorStop(1, 'rgba(255,200,110,0)');
            c.fillStyle = gl; c.fillRect(x - 7, y - 7, 14, 14); c.fillStyle = `rgba(255,225,150,${a})`; c.fillRect(x - 1, y - 1, 2, 2);
          }
        }
      }
    });
  },
];

const CLOUD = [[0, 0, 1], [-0.95, 0.28, 0.7], [0.95, 0.22, 0.75], [0.4, -0.5, 0.8], [-0.4, -0.38, 0.65]];
function cloud(c, x, y, sc, lit, shade, a) {
  const R = 26 * sc; c.globalAlpha = a;
  for (const [col, dy] of [[shade, 0], [lit, -R * 0.14]]) {
    c.fillStyle = rgb(col); c.beginPath();
    for (const [ox, oy, rr] of CLOUD) { c.moveTo(x + ox * R + rr * R * (dy ? 0.9 : 1), y + oy * R * 0.6 + dy); c.arc(x + ox * R, y + oy * R * 0.6 + dy, rr * R * (dy ? 0.9 : 1), 0, 6.3); }
    c.rect(x - 1.3 * R, y + dy + R * 0.2, 2.6 * R, R * 0.5); c.fill();
  }
  c.globalAlpha = 1;
}

export function createBackdrop() {
  const r0 = rng(2024);
  const stars = Array.from({ length: 120 }, () => ({ x: r0(), y: Math.pow(r0(), 1.3) * 0.62, s: 0.6 + r0() * 1.1, p: r0() * 6.3, v: 0.8 + r0() * 2 }));
  const clouds = Array.from({ length: 12 }, (_, i) => ({ x: r0(), y: 0.08 + r0() * 0.34, sc: 0.8 + r0() * 1.1, v: 4 + r0() * 7, low: i >= 7 }));
  clouds.forEach((cl) => { if (cl.low) { cl.y = 0.5 + r0() * 0.16; cl.sc *= 1.3; cl.v *= 0.6; } });
  const L = SPEC.map(() => ({ cv: null, sz: '', key: '' }));
  let S = {}, mist = null, crater = { x: 0, y: 0 };
  const mistBlobs = Array.from({ length: 6 }, () => ({ x: r0(), y: 0.75 + r0() * 0.1, w: 420 + r0() * 400, v: 3 + r0() * 5, a: 0.3 + r0() * 0.25 }));

  function palette(w, h, clock, night) {
    const [, bot] = skyAt(clock), horizon = mix(bot, [200, 210, 235], 0.15);
    const Wc = Math.ceil(w * 1.2 + 480), Hc = h + EXTRA;
    return { w, h, Wc, Hc, night, horizon, mist: mix(mix(bot, [255, 255, 255], 0.55), [26, 36, 80], night * 0.92),
      litTone: mix([255, 236, 200], [140, 160, 225], night) };
  }
  function build(i, dpr) {
    const spec = SPEC[i], l = L[i], res = Math.min(dpr, spec.r);
    const cv = l.cv || (l.cv = document.createElement('canvas'));
    cv.width = Math.ceil(S.Wc * res); cv.height = Math.ceil(S.Hc * res);
    const c = cv.getContext('2d'); c.setTransform(res, 0, 0, res, 0, 0);
    let col = mix(spec.base, S.horizon, spec.haze); col = mix(col, [16, 24, 56], Math.min(0.96, S.night * (0.8 + 0.05 * i)));
    BUILDERS[i](c, S, col);
    if (i === 2) crater = S.crater;
    l.sz = S.sz; l.key = S.key;
  }
  function ensure(w, h, dpr, clock, night) {
    const sz = `${w}x${h}x${dpr}`, key = `${clock / 8 | 0}_${Math.round(night * 20)}`;
    let did = false;
    for (let i = 0; i < L.length; i++) {
      const stale = L[i].sz !== sz;
      if (!stale && (L[i].key === key || did)) continue;
      S = palette(w, h, clock, night); S.sz = sz; S.key = key; build(i, dpr); if (!stale) did = true;
    }
    if (!mist || mist.key !== key + sz) {
      const p = palette(w, h, clock, night), cv = mist ? mist.cv : document.createElement('canvas');
      cv.width = 256; cv.height = 64; const c = cv.getContext('2d'); c.scale(1, 0.25);
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, rgb(p.mist, 0.9)); g.addColorStop(1, rgb(p.mist, 0));
      c.fillStyle = g; c.fillRect(0, 0, 256, 256); mist = { cv, key: key + sz };
    }
  }

  function blit(ctx, i, w, h, o) {
    const sp = SPEC[i], l = L[i], s = clamp(1 + (o.zoom - 1) * sp.zk, 0.9, 1.18);
    const Wc = l.cv.width / Math.min(o.dpr, sp.r), Hc = l.cv.height / Math.min(o.dpr, sp.r);
    const x = w / 2 - Wc * s / 2 - o.camX * sp.kx, y = h * (1 - s) - o.camY * sp.ky;
    ctx.drawImage(l.cv, x, y, Wc * s, Hc * s);
    return { x, y, s };
  }

  return {
    draw(ctx, w, h, opts) {
      const { camX = 0, camY = 0, zoom = 1, clock = 720, night = 0, t = 0 } = opts || {};
      const dpr = (ctx.getTransform && ctx.getTransform().a) || 1, o = { camX, camY, zoom, dpr };
      ensure(w, h, dpr, clock, night);
      const [top, bot] = skyAt(clock), horizonY = h * 0.56;
      ctx.save();
      const g = ctx.createLinearGradient(0, 0, 0, h * 0.7); g.addColorStop(0, rgb(top)); g.addColorStop(1, rgb(bot));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // stars
      const sa = clamp((night - 0.15) / 0.6, 0, 1);
      if (sa > 0) for (const s of stars) {
        const a = sa * (0.55 + 0.45 * Math.sin(t * s.v + s.p));
        ctx.fillStyle = `rgba(255,248,225,${a})`; const sx = s.x * w - camX * 0.004, sy = s.y * h - camY * 0.004;
        ctx.fillRect(sx, sy, s.s, s.s); if (s.s > 1.4) { ctx.fillRect(sx - 1, sy + s.s / 2 - 0.3, s.s + 2, 0.6); ctx.fillRect(sx + s.s / 2 - 0.3, sy - 1, 0.6, s.s + 2); }
      }
      // sun and moon follow the clock
      const cl = ((clock % 1440) + 1440) % 1440, ps = (cl - 360) / 720, pm = (((cl - 1080) % 1440) + 1440) % 1440 / 720;
      const body = (p, rad, col, glow, a, moon) => {
        if (p < -0.08 || p > 1.08 || a <= 0) return;
        const bx = w * (0.1 + 0.8 * p) - camX * 0.005, by = horizonY - Math.sin(Math.PI * clamp(p, 0, 1)) * h * (moon ? 0.4 : 0.46);
        const gr = ctx.createRadialGradient(bx, by, rad * 0.5, bx, by, rad * 5);
        gr.addColorStop(0, rgb(glow, 0.5 * a)); gr.addColorStop(1, rgb(glow, 0)); ctx.fillStyle = gr; ctx.fillRect(bx - rad * 5, by - rad * 5, rad * 10, rad * 10);
        ctx.globalAlpha = a; ctx.fillStyle = rgb(col); ctx.beginPath(); ctx.arc(bx, by, rad, 0, 6.3); ctx.fill();
        if (moon) { ctx.fillStyle = 'rgba(190,200,230,0.8)'; for (const [dx, dy, r] of [[-8, -6, 6], [7, 4, 8], [-3, 12, 4]]) { ctx.beginPath(); ctx.arc(bx + dx, by + dy, r, 0, 6.3); ctx.fill(); } }
        ctx.strokeStyle = OUT + '0.25)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.globalAlpha = 1;
      };
      const low = Math.pow(1 - Math.sin(Math.PI * clamp(ps, 0, 1)), 2);
      body(ps, 34, mix([255, 240, 170], [255, 150, 80], low), mix([255, 230, 150], [255, 140, 90], low), 1 - night, false);
      body(pm, 28, [236, 240, 255], [150, 170, 240], clamp(night * 1.5, 0, 1), true);
      // clouds
      const cLit = mix(mix([255, 255, 255], bot, 0.3), [70, 80, 125], night * 0.85), cSh = mix(cLit, [150, 165, 215], 0.5);
      const drawClouds = (lowOne) => { for (const k of clouds) {
        if (k.low !== lowOne) continue; const span = w + 500;
        const x = (((k.x * span + t * k.v - camX * (lowOne ? 0.05 : 0.02)) % span) + span) % span - 250;
        cloud(ctx, x, k.y * h - camY * (lowOne ? 0.03 : 0.012), k.sc, cLit, cSh, lowOne ? 0.8 - night * 0.3 : 0.95 - night * 0.35); } };
      drawClouds(false);
      blit(ctx, 0, w, h, o); blit(ctx, 1, w, h, o);
      const v = blit(ctx, 2, w, h, o);
      // volcano smoke plume
      const cx = v.x + crater.x * v.s, cy = v.y + crater.y * v.s, sm = mix([226, 220, 236], [70, 76, 120], night * 0.85);
      for (let i = 7; i >= 0; i--) {
        const age = (t * 0.07 + i / 8) % 1, rr = (7 + age * 30) * v.s;
        ctx.fillStyle = rgb(sm, (1 - age) * (age < 0.1 ? age * 10 : 1) * 0.6);
        ctx.beginPath(); ctx.arc(cx + age * age * h * 0.12 + Math.sin(t * 0.5 + i) * 3, cy - age * h * 0.2 * v.s, rr, 0, 6.3); ctx.fill();
      }
      drawClouds(true);
      blit(ctx, 3, w, h, o);
      // valley mist
      const my = h * 0.72 - camY * 0.04, mg = ctx.createLinearGradient(0, my, 0, my + h * 0.2);
      const mc = S.mist || bot; mg.addColorStop(0, rgb(mc, 0)); mg.addColorStop(0.5, rgb(mc, 0.5 * (1 - night * 0.4))); mg.addColorStop(1, rgb(mc, 0));
      ctx.fillStyle = mg; ctx.fillRect(0, my, w, h * 0.2);
      for (const b of mistBlobs) {
        const span = w + b.w, x = (((b.x * span + t * b.v - camX * 0.08) % span) + span) % span - b.w;
        ctx.globalAlpha = b.a * (1 - night * 0.4); ctx.drawImage(mist.cv, x, b.y * h - camY * 0.04, b.w, b.w * 0.25);
      }
      ctx.globalAlpha = 1;
      blit(ctx, 4, w, h, o);
      ctx.restore();
    },
  };
}

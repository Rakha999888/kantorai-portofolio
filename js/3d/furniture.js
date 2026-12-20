// Furnitur & properti 3D kantor AI (Three.js). Semua geometri statis digabung per material
// (vertex color) supaya draw call sedikit; hanya LED rack, TV, dan lampu kopi yang dinamis.
import * as THREE from 'three';

const X = (px) => px / 100 - 7;
const Z = (py) => py / 100 - 4.5;

const OR = '#e8832a', ORD = '#c4661a', WHITE = '#f6f6f3', CHAR = '#2a2d33';
const FACE = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }; // arah hadap (+Z lokal -> dir)
const OPP = { n: 's', s: 'n', e: 'w', w: 'e' };

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Material bersama (vertex color) ----------
const MATS = {
  matte: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
  semi: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }),
  gloss: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
  chrome: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.8, roughness: 0.25 }),
  gold: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.75, roughness: 0.3 }),
  glass: new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, transparent: true, opacity: 0.22, depthWrite: false }),
  frost: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, transparent: true, opacity: 0.6, depthWrite: false }),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
const NOSHADOW = new Set(['glass', 'frost', 'glow']);

// ---------- Geometri util ----------
function roundedBoxGeo(w, h, d, r) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3);
  const p = g.attributes.position, n = g.attributes.normal;
  const H = [w / 2, h / 2, d / 2];
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const v = [0, 0, 0], o = [0, 0, 0], dd = [0, 0, 0];
  for (let i = 0; i < p.count; i++) {
    v[0] = p.getX(i); v[1] = p.getY(i); v[2] = p.getZ(i);
    for (let k = 0; k < 3; k++) {
      const s = Math.sign(v[k]);
      o[k] = s * (H[k] - r);
      dd[k] = Math.abs(v[k]) > H[k] * 0.9 ? s : 0;
    }
    const len = Math.hypot(dd[0], dd[1], dd[2]) || 1;
    for (let k = 0; k < 3; k++) dd[k] /= len;
    p.setXYZ(i, o[0] + dd[0] * r, o[1] + dd[1] * r, o[2] + dd[2] * r);
    n.setXYZ(i, dd[0], dd[1], dd[2]);
  }
  return g;
}

function merge(list, attrs) {
  let vc = 0, ic = 0;
  for (const g of list) { vc += g.attributes.position.count; ic += g.index.count; }
  const out = new THREE.BufferGeometry();
  const arrs = {};
  for (const a of attrs) arrs[a] = new Float32Array(vc * g0size(list[0], a));
  const idx = new Uint32Array(ic);
  let vo = 0, io = 0;
  for (const g of list) {
    for (const a of attrs) arrs[a].set(g.attributes[a].array, vo * g.attributes[a].itemSize);
    const ix = g.index.array;
    for (let i = 0; i < ix.length; i++) idx[io + i] = ix[i] + vo;
    vo += g.attributes.position.count; io += ix.length;
    g.dispose();
  }
  for (const a of attrs) out.setAttribute(a, new THREE.BufferAttribute(arrs[a], g0size(list[0], a)));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
function g0size(g, a) { return g.attributes[a].itemSize; }

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

// ---------- Tekstur layar monitor (atlas 2x2) ----------
function makeAtlas() {
  const c = canvas(1024, 576), ctx = c.getContext('2d');
  const R = rng(11);
  const pal = ['#e8832a', '#61afef', '#98c379', '#c678dd', '#abb2bf', '#e5c07b'];
  // 0: editor kode
  ctx.save(); ctx.fillStyle = '#1e2127'; ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = '#181a1f'; ctx.fillRect(0, 0, 80, 288);
  ctx.fillStyle = '#2c313a'; ctx.fillRect(80, 0, 432, 22);
  for (let r = 0; r < 18; r++) {
    let x = 96 + (R() < 0.4 ? 24 : 0) + (R() < 0.2 ? 24 : 0);
    ctx.fillStyle = '#4b5263'; ctx.fillRect(86, 34 + r * 14, 6, 6);
    for (let k = 0; k < 1 + Math.floor(R() * 4); k++) {
      const w = 18 + R() * 70; ctx.fillStyle = pal[Math.floor(R() * pal.length)]; ctx.fillRect(x, 34 + r * 14, w, 7); x += w + 8;
    }
  }
  ctx.restore();
  // 1: dasbor terang
  ctx.save(); ctx.translate(512, 0); ctx.fillStyle = '#f2f4f7'; ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 512, 34); ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(22, 17, 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#c9ced6'; ctx.fillRect(40, 13, 90, 8);
  for (let i = 0; i < 3; i++) { ctx.fillStyle = '#fff'; rr(ctx, 16 + i * 160, 46, 150, 62, 8); ctx.fill(); ctx.fillStyle = [OR, '#2f80ed', '#27ae60'][i]; ctx.fillRect(28 + i * 160, 60, 60, 12); ctx.fillStyle = '#273043'; ctx.fillRect(28 + i * 160, 80, 100, 14); }
  ctx.fillStyle = '#fff'; rr(ctx, 16, 120, 300, 150, 8); ctx.fill();
  for (let i = 0; i < 9; i++) { const h = 30 + R() * 90; ctx.fillStyle = i % 3 === 0 ? OR : '#9db4d6'; ctx.fillRect(34 + i * 31, 256 - h, 20, h); }
  ctx.fillStyle = '#fff'; rr(ctx, 328, 120, 168, 150, 8); ctx.fill();
  ctx.strokeStyle = OR; ctx.lineWidth = 5; ctx.beginPath(); for (let i = 0; i < 8; i++) { const x = 342 + i * 21, y = 230 - R() * 80; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  ctx.restore();
  // 2: terminal
  ctx.save(); ctx.translate(0, 288); ctx.fillStyle = '#0d1117'; ctx.fillRect(0, 0, 512, 288);
  ctx.font = '16px monospace';
  const lines = ['$ kantor-ai start --agents 12', '[ok] agent-ketua      ready', '[ok] agent-riset      ready', '[ok] agent-desain     ready', '[..] membangun model...', '> train epoch 07/20  loss 0.213', '> train epoch 08/20  loss 0.198', '$ _'];
  lines.forEach((l, i) => { ctx.fillStyle = l.startsWith('[ok]') ? '#3fb950' : l.startsWith('>') ? '#58a6ff' : l.startsWith('[..]') ? OR : '#c9d1d9'; ctx.fillText(l, 14, 30 + i * 24); });
  for (let i = 0; i < 5; i++) { ctx.fillStyle = '#21262d'; ctx.fillRect(14, 232 + i * 0, 484, 1); }
  ctx.fillStyle = OR; ctx.fillRect(14, 250, 300, 8); ctx.fillStyle = '#21262d'; ctx.fillRect(314, 250, 184, 8);
  ctx.restore();
  // 3: desain / slide
  ctx.save(); ctx.translate(512, 288);
  const gr = ctx.createLinearGradient(0, 0, 512, 288); gr.addColorStop(0, '#ffb066'); gr.addColorStop(1, '#e8832a'); ctx.fillStyle = gr; ctx.fillRect(0, 0, 512, 288);
  ctx.fillStyle = 'rgba(255,255,255,.92)'; rr(ctx, 30, 30, 260, 228, 14); ctx.fill();
  ctx.fillStyle = '#2a2d33'; ctx.fillRect(48, 56, 150, 16); ctx.fillStyle = '#b8bcc4'; for (let i = 0; i < 5; i++) ctx.fillRect(48, 92 + i * 18, 200 - (i % 2) * 40, 8);
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(390, 120, 70, 0, 7); ctx.fill(); ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(390, 120, 40, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.7)'; rr(ctx, 320, 210, 160, 36, 10); ctx.fill();
  ctx.restore();
  return tex(c);
}

// ---------- Layar TV dinamis ----------
function drawMeeting(ctx, w, h, t) {
  ctx.fillStyle = '#f4f6fa'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#2a2d33'; ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(28, 23, 10, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.fillText('RAPAT HARIAN  -  Dasbor Kinerja Tim AI', 50, 31);
  const k = ['Tugas selesai', 'Akurasi model', 'Uptime'];
  for (let i = 0; i < 3; i++) {
    const x = 20 + i * 206; ctx.fillStyle = '#fff'; rr(ctx, x, 62, 190, 74, 10); ctx.fill();
    ctx.fillStyle = '#7b8494'; ctx.font = '14px sans-serif'; ctx.fillText(k[i], x + 14, 86);
    ctx.fillStyle = i === 0 ? OR : '#2a2d33'; ctx.font = 'bold 30px sans-serif';
    ctx.fillText(i === 0 ? String(120 + Math.floor((t * 3) % 40)) : i === 1 ? (94 + Math.sin(t) * 1.5).toFixed(1) + '%' : '99.9%', x + 14, 120);
  }
  ctx.fillStyle = '#fff'; rr(ctx, 20, 152, 380, 188, 10); ctx.fill();
  for (let i = 0; i < 10; i++) {
    const v = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 0.8)); const bh = v * 140;
    ctx.fillStyle = i % 3 === 0 ? OR : '#9db4d6'; ctx.fillRect(38 + i * 35, 326 - bh, 24, bh);
  }
  ctx.fillStyle = '#fff'; rr(ctx, 416, 152, 204, 188, 10); ctx.fill();
  ctx.strokeStyle = OR; ctx.lineWidth = 4; ctx.beginPath();
  for (let i = 0; i < 20; i++) { const x = 430 + i * 9.5, y = 250 + Math.sin(t * 2 + i * 0.5) * 40 + Math.sin(i * 1.3) * 20; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
  ctx.stroke();
  ctx.fillStyle = '#2f80ed'; ctx.beginPath(); ctx.arc(520, 190, 5 + 2 * Math.sin(t * 4), 0, 7); ctx.fill();
}
function drawStandby(ctx, w, h) { ctx.fillStyle = '#08090b'; ctx.fillRect(0, 0, w, h); }
function drawTraining(ctx, w, h, t) {
  const s = Math.floor(t / 8) % 3;
  const gr = ctx.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2a2d33'); gr.addColorStop(1, '#3b4049'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = OR; ctx.fillRect(0, 0, 14, h);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 40px sans-serif';
  const titles = ['Pelatihan: Dasar Agen AI', 'Prompt yang Efektif', 'Keamanan & Etika Data'];
  ctx.fillText(titles[s], 50, 80);
  ctx.font = '26px sans-serif'; ctx.fillStyle = '#e6e8ec';
  const pts = [['Memahami peran tiap agen', 'Alur kerja Ketua - Tim', 'Studi kasus harian'], ['Konteks jelas & ringkas', 'Beri contoh, bukan hanya aturan', 'Evaluasi dan iterasi'], ['Jaga data pribadi', 'Audit hasil model', 'Laporkan anomali']];
  pts[s].forEach((p, i) => { ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(60, 140 + i * 56, 7, 0, 7); ctx.fill(); ctx.fillStyle = '#e6e8ec'; ctx.fillText(p, 82, 150 + i * 56); });
  ctx.fillStyle = '#555b66'; ctx.fillRect(50, h - 40, w - 100, 8);
  ctx.fillStyle = OR; ctx.fillRect(50, h - 40, (w - 100) * (((t % 8) / 8) * 0.8 + 0.2 * ((s + 1) / 3)), 8);
  ctx.fillStyle = '#9aa1ad'; ctx.font = '16px sans-serif'; ctx.fillText('Slide ' + (s + 1) + ' / 3', w - 120, h - 52);
}

// ---------- Logo lantai ----------
function makeLogoTexture() {
  const S = 1024, c = canvas(S, S), ctx = c.getContext('2d'), cx = S / 2;
  ctx.translate(cx, cx);
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, long = i % 2 === 0, r1 = 372, r2 = long ? 500 : 440, w = 0.055;
    ctx.fillStyle = long ? OR : ORD; ctx.beginPath();
    ctx.moveTo(Math.cos(a - w) * r1, Math.sin(a - w) * r1); ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2); ctx.lineTo(Math.cos(a + w) * r1, Math.sin(a + w) * r1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(0, 0, 380, 0, 7); ctx.arc(0, 0, 318, 0, 7, true); ctx.fill('evenodd');
  ctx.fillStyle = '#f6f6f3'; ctx.beginPath(); ctx.arc(0, 0, 306, 0, 7); ctx.fill();
  ctx.strokeStyle = ORD; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 0, 290, 0, 7); ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = CHAR; ctx.font = 'bold 92px "Arial Black", Arial, sans-serif';
  ctx.fillText('KANTOR', 0, -36); ctx.fillStyle = OR; ctx.font = 'bold 150px "Arial Black", Arial, sans-serif'; ctx.fillText('AI', 0, 84);
  const t = tex(c); return t;
}

// ---------- Papan kanban ----------
function makeKanbanTexture() {
  const c = canvas(1024, 740), ctx = c.getContext('2d'), R = rng(5);
  ctx.fillStyle = '#fbfbf9'; ctx.fillRect(0, 0, 1024, 740);
  ctx.fillStyle = CHAR; ctx.font = 'bold 42px sans-serif'; ctx.textAlign = 'center';
  const cols = ['TO DO', 'DOING', 'DONE'], cc = ['#c4661a', '#2f80ed', '#27ae60'];
  const sticky = ['#ffd45c', '#ff9f6e', '#8fd3ff', '#b5e48c', '#f6a6c1'];
  for (let i = 0; i < 3; i++) {
    const x0 = 22 + i * 334; ctx.fillStyle = cc[i]; ctx.fillRect(x0, 22, 316, 70); ctx.fillStyle = '#fff'; ctx.fillText(cols[i], x0 + 158, 70);
    ctx.fillStyle = '#e8eaee'; ctx.fillRect(x0 + 316, 110, 2, 610);
    const n = [5, 4, 3][i];
    for (let k = 0; k < n; k++) {
      const x = x0 + 14 + (k % 2) * 150 + R() * 8, y = 120 + Math.floor(k / 2) * 150 + R() * 8;
      ctx.save(); ctx.translate(x + 66, y + 66); ctx.rotate((R() - 0.5) * 0.12);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(-64, -62, 132, 132);
      ctx.fillStyle = sticky[Math.floor(R() * sticky.length)]; ctx.fillRect(-66, -66, 132, 132);
      ctx.fillStyle = 'rgba(40,40,50,.55)'; for (let l = 0; l < 4; l++) ctx.fillRect(-50, -40 + l * 24, 100 - R() * 40, 8);
      ctx.restore();
    }
  }
  return tex(c);
}

// =====================================================================
export function buildFurniture(furn) {
  const group = new THREE.Group();
  group.name = 'furniture';

  // ---- builder ----
  const buckets = {};
  const scrGeos = [];
  const ledGeos = [];
  const M = new THREE.Matrix4(), L = new THREE.Matrix4();
  const Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  let curRy = 0;
  const place = (x, y, z, ry = 0) => { curRy = ry; M.makeRotationY(ry); M.setPosition(x, y, z); };
  const toWorld = (x, y, z) => V.set(x, y, z).applyMatrix4(M).clone();

  function add(bucket, geo, col, x, y, z, o) {
    E.set(o?.rx || 0, o?.ry || 0, o?.rz || 0, 'YXZ'); Q.setFromEuler(E);
    V.set(x, y, z); S.set(o?.sx ?? 1, o?.sy ?? 1, o?.sz ?? 1);
    L.compose(V, Q, S).premultiply(M);
    geo.applyMatrix4(L);
    C.set(col);
    const n = geo.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = C.r; arr[i * 3 + 1] = C.g; arr[i * 3 + 2] = C.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    (buckets[bucket] ||= []).push(geo);
  }
  const box = (b, c, w, h, d, x, y, z, o) => add(b, new THREE.BoxGeometry(w, h, d), c, x, y, z, o);
  const rbox = (b, c, w, h, d, r, x, y, z, o) => add(b, roundedBoxGeo(w, h, d, r), c, x, y, z, o);
  const cyl = (b, c, rt, rb, h, x, y, z, seg = 18, o) => add(b, new THREE.CylinderGeometry(rt, rb, h, seg, 1), c, x, y, z, o);
  const sph = (b, c, r, x, y, z, o, ws = 14, hs = 10) => add(b, new THREE.SphereGeometry(r, ws, hs), c, x, y, z, o);

  function screenQuad(cell, w, h, x, y, z, o) {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv, cx = cell % 2, cy = 1 - Math.floor(cell / 2);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i) * 0.98 + 0.01) * 0.5, (cy + uv.getY(i) * 0.98 + 0.01) * 0.5);
    E.set(0, 0, 0); Q.identity(); V.set(x, y, z); S.set(1, 1, 1);
    L.compose(V, Q, S).premultiply(M); g.applyMatrix4(L);
    scrGeos.push(g);
  }

  const atlas = makeAtlas();
  const scrMat = new THREE.MeshBasicMaterial({ map: atlas });

  // ---- tanaman ----
  const GREENS = ['#2f7d3b', '#3f8f44', '#4b9a46', '#2a6e3a', '#5aa24d'];
  const POTS = ['#f4f4f1', '#9a9ea3', '#c46a3c', '#2b2d31', '#e8832a'];
  function leaf(col, x, y, z, yaw, pitch, len, wid) {
    const g = new THREE.SphereGeometry(1, 6, 4); g.translate(0, 0, 1);
    add('semi', g, col, x, y, z, { ry: yaw, rx: -pitch, sx: wid / 2, sy: wid * 0.09, sz: len / 2 });
  }
  function archLeaf(col, x, y, z, yaw, pitch, len, wid) {
    leaf(col, x, y, z, yaw, pitch, len * 0.55, wid);
    const c = Math.cos(pitch), f = len * 0.5;
    leaf(col, x + Math.sin(yaw) * c * f, y + Math.sin(pitch) * f, z + Math.cos(yaw) * c * f, yaw, pitch - 0.75, len * 0.5, wid * 0.75);
  }
  const shade = (hex, R, amt = 0.07) => new THREE.Color(hex).offsetHSL((R() - 0.5) * 0.03, 0, (R() - 0.5) * amt * 2);

  function buildPlant(type, pr, H, R, potCol, ox = 0, oy = 0, oz = 0) {
    const ph = pr * 1.55;
    cyl('semi', potCol, pr, pr * 0.72, ph, ox, oy + ph / 2, oz, 20);
    cyl('semi', potCol, pr * 1.04, pr * 1.04, 0.014, ox, oy + ph - 0.007, oz, 20);
    cyl('matte', '#3a2a20', pr * 0.93, pr * 0.93, 0.01, ox, oy + ph - 0.006, oz, 16);
    const y0 = oy + ph;
    const gcol = () => shade(GREENS[Math.floor(R() * GREENS.length)], R);
    if (type === 'bushy') {
      const n = Math.round(14 + H * 14);
      for (let i = 0; i < n; i++) {
        const yaw = R() * 6.283, pitch = 0.75 + R() * 0.6, len = H * (0.55 + R() * 0.4);
        archLeaf(gcol(), ox + Math.sin(yaw) * pr * 0.3, y0, oz + Math.cos(yaw) * pr * 0.3, yaw, pitch, len, H * 0.075);
      }
    } else if (type === 'fiddle') {
      const th = H * 0.62;
      cyl('matte', '#7a5a3a', 0.011, 0.02, th, ox, y0 + th / 2, oz, 8);
      const n = 22;
      for (let i = 0; i < n; i++) {
        const t = i / n, y = y0 + th * (0.32 + 0.68 * t), yaw = i * 2.4 + R() * 0.4;
        leaf(gcol(), ox + Math.sin(yaw) * 0.015, y, oz + Math.cos(yaw) * 0.015, yaw, 0.15 + R() * 0.55 - t * 0.2, H * 0.21, H * 0.15);
      }
      for (let i = 0; i < 5; i++) leaf(gcol(), ox, y0 + th, oz, i * 1.3, 1.0 + R() * 0.3, H * 0.2, H * 0.13);
    } else if (type === 'snake') {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const ang = R() * 6.283, rad = R() * pr * 0.5, len = H * (0.5 + R() * 0.5), a = 0.04 + R() * 0.16, phi = ang;
        const g = new THREE.CylinderGeometry(0.004, 0.026, len, 4, 1);
        add('semi', g, i % 4 === 0 ? '#7da64a' : shade('#2c6a3a', R), ox + Math.sin(ang) * rad, y0 + len / 2 - 0.01, oz + Math.cos(ang) * rad,
          { rx: a * Math.cos(phi), rz: -a * Math.sin(phi), ry: R() * 3, sx: 1.4, sz: 0.3 });
      }
    } else { // rubber
      const th = H * 0.42, R2 = H * 0.27, cy = y0 + th + R2 * 0.55;
      cyl('matte', '#6b4a2e', 0.014, 0.022, th + R2 * 0.5, ox, y0 + (th + R2 * 0.5) / 2, oz, 8);
      for (let i = 0; i < 38; i++) {
        const u = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - u * u);
        const dx = s * Math.cos(a), dy = u, dz = s * Math.sin(a);
        leaf(shade('#2d5e34', R, 0.05), ox + dx * R2 * 0.5, cy + dy * R2 * 0.5, oz + dz * R2 * 0.5, Math.atan2(dx, dz), Math.asin(dy), R2 * 0.75, H * 0.13);
      }
    }
  }

  // =================== ITEM BUILDERS ===================
  const rc = (f) => ({ cx: X(f.x + f.w / 2), cz: Z(f.y + f.h / 2), W: f.w / 100, D: f.h / 100 });
  const desks = furn.filter((f) => f.kind === 'desk');
  const execChairs = furn.filter((f) => f.kind === 'chair' && f.exec);
  let monCount = 0;

  function monitor(px, py, dir, desk) {
    // jepit posisi supaya tidak keluar meja
    let mx = X(px), mz = Z(py), kz = 0.2;
    if (desk) {
      const ymin = desk.y / 100 - 4.5, ymax = (desk.y + desk.h) / 100 - 4.5;
      if (dir === 's') { mz = Math.max(mz, ymin + 0.085); kz = Math.min(0.2, ymax - mz - 0.09); }
      else if (dir === 'n') { mz = Math.min(mz, ymax - 0.085); kz = Math.min(0.2, mz - ymin - 0.09); }
    }
    const ang = FACE[dir];
    place(mx, 0.75, mz, ang);
    const i = monCount++;
    rbox('semi', '#1b1c1f', 0.2, 0.012, 0.15, 0.005, 0, 0.006, 0);
    box('chrome', '#9a9ca2', 0.045, 0.16, 0.022, 0, 0.092, -0.03);
    rbox('gloss', '#0f1012', 0.56, 0.34, 0.026, 0.006, 0, 0.28, 0);
    screenQuad(i % 4, 0.536, 0.3, 0, 0.288, 0.0135);
    // keyboard + mouse
    rbox('semi', '#dcdddf', 0.42, 0.014, 0.13, 0.004, 0, 0.007, kz);
    box('matte', '#2f3237', 0.39, 0.006, 0.1, 0, 0.017, kz);
    rbox('semi', '#f2f2f0', 0.06, 0.022, 0.1, 0.01, 0.31, 0.011, kz + 0.02);
    if (i % 2 === 1) { // mug
      cyl('gloss', i % 4 === 1 ? OR : WHITE, 0.04, 0.036, 0.09, -0.4, 0.045, kz - 0.06, 14);
      box('gloss', i % 4 === 1 ? OR : WHITE, 0.03, 0.012, 0.012, -0.445, 0.05, kz - 0.06);
    }
  }

  function deskSide(f) {
    if (f.exec) {
      let best = null, bd = 1e9;
      const ccx = f.x + f.w / 2, ccy = f.y + f.h / 2;
      for (const c of execChairs) { const d = Math.hypot(c.x - ccx, c.y - ccy); if (d < bd) { bd = d; best = c; } }
      if (best && bd < 90) return best.y < ccy ? 'n' : 's';
    }
    return f.monitors?.[0]?.[2] || 's';
  }

  const K = {};
  K.desk = (f) => {
    const { cx, cz, W, D } = rc(f);
    const side = deskSide(f);
    place(cx, 0, cz, FACE[side]); // +Z lokal = sisi pengguna
    rbox('gloss', WHITE, W, 0.04, D, 0.008, 0, 0.73, 0);
    if (f.exec) { box('matte', OR, W - 0.02, 0.02, 0.012, 0, 0.695, D / 2 - 0.006); box('gold', '#d8b25a', 0.2, 0.03, 0.01, 0, 0.78, D / 2 - 0.05, { rx: -0.35 }); }
    box('semi', WHITE, 0.035, 0.71, D - 0.04, -W / 2 + 0.03, 0.355, 0);
    const pw = Math.min(0.4, W * 0.3), pd = D - 0.04, px = W / 2 - pw / 2 - 0.01;
    box('semi', WHITE, pw, 0.66, pd, px, 0.35, 0);
    box('matte', '#8a8d92', pw, 0.02, pd - 0.02, px, 0.01, 0);
    for (let i = 0; i < 3; i++) {
      rbox('semi', '#ecece8', pw - 0.03, 0.195, 0.008, 0.002, px, 0.55 - i * 0.2, pd / 2 + 0.002);
      box('chrome', '#b7b9be', pw * 0.4, 0.012, 0.014, px, 0.62 - i * 0.2, pd / 2 + 0.012);
    }
    box('semi', f.exec ? OR : '#ececea', W - pw - 0.12, 0.3, 0.018, -pw / 2 + 0.01, 0.56, -D / 2 + 0.035);
    if (f.monitors) for (const [mpx, mpy, md] of f.monitors) pendingMon.push([mpx, mpy, f.exec ? side : md, f]);
  };
  const pendingMon = [];

  K.chair = (f) => {
    const ex = !!f.exec;
    place(X(f.x), 0, Z(f.y), FACE[OPP[f.back || 'n']]); // +Z lokal = arah hadap
    const sw = ex ? 0.52 : 0.47, sd = ex ? 0.5 : 0.46;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * 6.283, rr = 0.15;
      box('chrome', '#c9ccd2', 0.04, 0.026, 0.3, Math.sin(a) * rr, 0.07, Math.cos(a) * rr, { ry: a });
      sph('matte', '#1a1b1e', 0.028, Math.sin(a) * 0.29, 0.03, Math.cos(a) * 0.29, undefined, 8, 6);
    }
    cyl('chrome', '#c9ccd2', 0.035, 0.035, 0.05, 0, 0.09, 0, 12);
    cyl('chrome', '#c9ccd2', 0.022, 0.022, 0.3, 0, 0.24, 0, 10);
    cyl('matte', CHAR, 0.034, 0.045, 0.14, 0, 0.3, 0, 10);
    box('matte', CHAR, 0.3, 0.035, 0.28, 0, 0.375, 0);
    rbox('matte', OR, sw, 0.075, sd, 0.03, 0, 0.4325, 0.0);
    const bh = ex ? 0.6 : 0.4, ty = -0.1, py = 0.47, pz = -sd / 2 + 0.01;
    // penyangga punggung + rangka + mesh
    box('matte', CHAR, 0.04, 0.2, 0.03, 0, 0.55, pz - 0.03, { rx: ty * 0.5 });
    const cy = py + 0.06 + bh / 2, cz = pz - 0.04 + Math.sin(ty) * (bh / 2);
    rbox('matte', CHAR, sw - 0.03, bh, 0.034, 0.012, 0, cy, cz, { rx: ty });
    rbox('semi', '#464b55', sw - 0.1, bh - 0.08, 0.014, 0.004, 0, cy, cz + 0.016, { rx: ty });
    if (ex) rbox('matte', OR, 0.3, 0.14, 0.07, 0.03, 0, cy + bh / 2 + 0.06, cz - 0.01, { rx: ty });
    for (const s of [-1, 1]) {
      box('chrome', '#c9ccd2', 0.025, 0.2, 0.025, s * (sw / 2 + 0.01), 0.53, -0.04);
      rbox('matte', CHAR, 0.065, 0.028, 0.28, 0.01, s * (sw / 2 + 0.01), 0.64, 0.02);
    }
  };

  K.sofa = (f) => {
    const { cx, cz, W, D: D0 } = rc(f);
    const dir = f.dir || 's', side = dir === 'e' || dir === 'w';
    const L2 = side ? D0 : W, D = side ? W : D0;
    place(cx, 0, cz, FACE[dir]);
    const backT = Math.min(0.14, D * 0.34), arm = 0.07;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl('chrome', '#b9bcc2', 0.015, 0.012, 0.08, sx * (L2 / 2 - 0.05), 0.04, sz * (D / 2 - 0.05), 8);
    rbox('matte', '#cf6f1f', L2, 0.25, D, 0.035, 0, 0.205, 0);
    const n = Math.max(1, Math.round((L2 - 2 * arm) / 0.55)), cw = (L2 - 2 * arm) / n, sd = D - backT;
    for (let i = 0; i < n; i++) {
      const x = -L2 / 2 + arm + cw * (i + 0.5);
      rbox('matte', OR, cw - 0.008, 0.14, sd - 0.004, 0.035, x, 0.4, -D / 2 + backT + sd / 2);
      rbox('matte', '#f08f3a', cw - 0.02, 0.4, backT - 0.01, 0.04, x, 0.6, -D / 2 + backT / 2 + 0.01, { rx: -0.12 });
    }
    for (const s of [-1, 1]) rbox('matte', '#d7741f', arm, 0.5, D, 0.03, s * (L2 / 2 - arm / 2), 0.33, 0);
    rbox('matte', '#cf6f1f', L2, 0.5, backT * 0.7, 0.03, 0, 0.33, -D / 2 + backT * 0.35);
  };

  K.rtable = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    cyl('gloss', WHITE, 0.5, 0.5, 0.03, 0, 0.405, 0, 28, { sx: W, sz: D });
    cyl('matte', OR, 0.5, 0.5, 0.02, 0, 0.38, 0, 28, { sx: W * 0.96, sz: D * 0.96 });
    cyl('chrome', '#c9ccd2', 0.025, 0.025, 0.36, 0, 0.19, 0, 10);
    cyl('matte', CHAR, 0.5, 0.5, 0.02, 0, 0.01, 0, 20, { sx: W * 0.6, sz: D * 0.6 });
    // dekor: cangkir/buku
    box('matte', '#2a2d33', 0.14, 0.02, 0.1, -W * 0.15, 0.43, 0, { ry: 0.3 });
    box('matte', OR, 0.12, 0.016, 0.09, -W * 0.15, 0.448, 0, { ry: 0.5 });
  };

  K.table = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    const big = f.h > 60;
    rbox('gloss', WHITE, W, 0.05, D, 0.02, 0, 0.725, 0);
    if (big) {
      box('matte', OR, W - 0.3, 0.003, 0.05, 0, 0.7515, 0);
      for (const s of [-1, 1]) { box('semi', WHITE, 0.07, 0.7, D - 0.22, s * (W / 2 - 0.3), 0.35, 0); box('matte', '#8a8d92', 0.16, 0.02, D - 0.14, s * (W / 2 - 0.3), 0.01, 0); }
      box('semi', '#dcdde0', W - 0.6, 0.07, 0.04, 0, 0.62, 0);
      rbox('matte', CHAR, 0.16, 0.01, 0.11, 0.004, 0, 0.7545, 0.0);
      cyl('chrome', '#c9ccd2', 0.03, 0.03, 0.004, 0, 0.757, 0, 14);
      for (const [x, z] of [[-0.55, 0], [0.55, 0], [0, 0.22]]) { cyl('glass', '#cfe8f2', 0.04, 0.04, 0.2, x, 0.855, z, 12); cyl('glass', '#cfe8f2', 0.03, 0.03, 0.04, x, 0.97, z, 12); }
      for (const x of [-0.8, 0.8]) for (const z of [-0.2, 0.2]) { cyl('glass', '#cfe8f2', 0.03, 0.025, 0.09, x, 0.8, z, 10); }
    } else if (D < 0.3) {
      for (const s of [-1, 1]) box('semi', WHITE, 0.03, 0.7, D, s * (W / 2 - 0.1), 0.35, 0);
      box('semi', '#dcdde0', W - 0.2, 0.05, 0.02, 0, 0.64, -D / 2 + 0.02);
    } else {
      for (const s of [-1, 1]) { box('semi', WHITE, 0.05, 0.7, D - 0.1, s * (W / 2 - 0.15), 0.35, 0); box('matte', '#8a8d92', 0.12, 0.02, D - 0.06, s * (W / 2 - 0.15), 0.01, 0); }
      box('semi', '#dcdde0', W - 0.4, 0.07, 0.02, 0, 0.62, -D / 2 + 0.05);
      // papan nama + dokumen di meja besar
      box('matte', '#ffffff', 0.21, 0.01, 0.3, -0.3, 0.755, 0, { ry: 0.2 }); box('matte', '#ffffff', 0.21, 0.01, 0.3, 0.5, 0.755, 0, { ry: -0.1 });
    }
  };

  K.roundtable = (f) => {
    const r = f.r / 100;
    place(X(f.x), 0, Z(f.y), 0);
    cyl('gloss', WHITE, r * 1.15, r * 1.15, 0.03, 0, 0.705, 0, 28);
    cyl('matte', OR, r * 1.15, r * 1.15, 0.012, 0, 0.684, 0, 28);
    cyl('chrome', '#c9ccd2', 0.03, 0.03, 0.68, 0, 0.34, 0, 10);
    cyl('matte', CHAR, 0.17, 0.19, 0.025, 0, 0.0125, 0, 20);
  };

  K.stool = (f) => {
    place(X(f.x), 0, Z(f.y), 0);
    cyl('matte', OR, 0.15, 0.15, 0.06, 0, 0.44, 0, 20);
    cyl('semi', '#d7741f', 0.152, 0.15, 0.015, 0, 0.405, 0, 20);
    cyl('chrome', '#c9ccd2', 0.018, 0.018, 0.38, 0, 0.21, 0, 8);
    add('chrome', new THREE.TorusGeometry(0.11, 0.008, 6, 20), '#c9ccd2', 0, 0.2, 0, { rx: Math.PI / 2 });
    cyl('matte', CHAR, 0.17, 0.18, 0.02, 0, 0.01, 0, 20);
  };

  K.counter = (f) => {
    const { cx, cz, W, D, } = rc(f);
    place(cx, 0, cz, FACE.w);
    const L2 = D, Dp = W; // lokal X = panjang (sumbu Z dunia)
    box('matte', CHAR, L2 - 0.04, 0.08, Dp - 0.08, 0, 0.04, -0.02);
    box('semi', WHITE, L2, 0.78, Dp - 0.02, 0, 0.47, -0.01);
    const n = Math.round(L2 / 0.45), dw = L2 / n;
    for (let i = 0; i < n; i++) {
      const x = -L2 / 2 + dw * (i + 0.5);
      rbox('semi', i % 3 === 1 ? OR : '#f1f1ee', dw - 0.012, 0.7, 0.014, 0.003, x, 0.47, Dp / 2 - 0.004);
      box('chrome', '#c9ccd2', 0.14, 0.012, 0.014, x, 0.79, Dp / 2 + 0.01);
    }
    rbox('gloss', '#d2d6da', L2 + 0.01, 0.04, Dp, 0.006, 0, 0.88, 0);
  };

  K.fridge = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    rbox('semi', '#dfe2e6', W, 1.82, D, 0.02, 0, 0.93, 0);
    box('matte', CHAR, W - 0.02, 0.03, D - 0.04, 0, 0.015, 0);
    box('matte', '#8f949b', W - 0.01, 0.006, 0.004, 0, 1.28, D / 2 + 0.002);
    for (const y of [1.55, 1.0]) box('chrome', '#b8bcc2', 0.014, y > 1.3 ? 0.22 : 0.5, 0.02, -W / 2 + 0.05, y > 1.3 ? 1.5 : 0.95, D / 2 + 0.016);
    box('matte', OR, 0.1, 0.06, 0.004, W / 2 - 0.1, 1.62, D / 2 + 0.003);
  };

  let coffeeLight = null;
  K.coffee = (f) => {
    place(X(f.x), 0.9, Z(f.y), FACE.w);
    rbox('gloss', '#1b1c1f', 0.28, 0.4, 0.26, 0.02, 0, 0.2, 0);
    rbox('chrome', '#c9ccd2', 0.24, 0.12, 0.012, 0.004, 0, 0.27, 0.131);
    box('matte', '#111214', 0.12, 0.05, 0.05, 0, 0.2, 0.11);
    box('chrome', '#c9ccd2', 0.26, 0.012, 0.18, 0, 0.012, 0.1);
    cyl('gloss', WHITE, 0.034, 0.028, 0.08, 0.05, 0.057, 0.1, 12);
    box('matte', '#0b0b0c', 0.22, 0.012, 0.2, 0, 0.405, 0);
    cyl('glass', '#b9d7e6', 0.05, 0.05, 0.2, 0, 0.5, -0.06, 14);
    for (let i = -1; i <= 1; i++) cyl('matte', '#e9e9e6', 0.01, 0.01, 0.01, i * 0.05, 0.31, 0.132, 8, { rx: Math.PI / 2 });
    const mat = new THREE.MeshBasicMaterial({ color: '#ff8a2a' });
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 6), mat);
    m.position.copy(toWorld(0.1, 0.33, 0.134)); group.add(m);
    coffeeLight = mat;
  };

  K.sink = (f) => {
    place(X(f.x), 0.9, Z(f.y), FACE.w);
    box('chrome', '#cfd3d8', 0.46, 0.004, 0.32, 0, 0.002, 0.0);
    box('matte', '#8e949b', 0.38, 0.006, 0.24, 0, 0.004, 0);
    cyl('chrome', '#555a61', 0.018, 0.018, 0.008, 0, 0.006, 0.0, 10);
    cyl('chrome', '#dfe2e6', 0.016, 0.02, 0.26, 0, 0.13, -0.15, 10);
    cyl('chrome', '#dfe2e6', 0.013, 0.013, 0.16, 0, 0.26, -0.07, 10, { rx: Math.PI / 2 });
    cyl('chrome', '#dfe2e6', 0.012, 0.012, 0.04, 0, 0.24, 0.01, 8);
    box('chrome', '#dfe2e6', 0.012, 0.012, 0.06, 0.04, 0.09, -0.15);
    cyl('gloss', OR, 0.025, 0.025, 0.14, 0.15, 0.07, -0.13, 12);
  };

  K.printer = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    box('semi', WHITE, W - 0.02, 0.5, D - 0.02, 0, 0.27, 0);
    box('matte', CHAR, W - 0.02, 0.02, D - 0.02, 0, 0.01, 0);
    rbox('semi', '#e9eaec', W, 0.26, D, 0.02, 0, 0.66, 0);
    box('matte', '#454a53', W - 0.04, 0.02, D - 0.04, 0, 0.8, 0);
    box('matte', OR, W - 0.04, 0.03, 0.006, 0, 0.72, D / 2 + 0.002);
    box('matte', '#15171a', 0.12, 0.05, 0.03, 0.1, 0.82, D / 2 - 0.05, { rx: -0.5 });
    box('matte', '#ffffff', 0.28, 0.01, 0.1, 0, 0.54, D / 2 + 0.05);
    box('matte', '#15171a', 0.2, 0.025, 0.004, 0, 0.62, D / 2 + 0.003);
  };

  K.locker = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, FACE.n);
    const n = Math.round(W / 0.32), w = W / n;
    box('matte', CHAR, W, 0.08, D - 0.02, 0, 0.04, 0);
    for (let i = 0; i < n; i++) {
      const x = -W / 2 + w * (i + 0.5);
      box('semi', OR, w - 0.006, 1.78, D, x, 0.97, 0);
      rbox('semi', '#f0903f', w - 0.02, 1.72, 0.006, 0.002, x, 0.97, D / 2 + 0.003);
      for (let k = 0; k < 3; k++) box('matte', '#2a1a10', w * 0.5, 0.012, 0.004, x, 1.72 - k * 0.04, D / 2 + 0.007);
      box('chrome', '#d6d8dc', 0.014, 0.14, 0.018, x + w * 0.28, 0.95, D / 2 + 0.014);
      box('matte', '#f6f6f3', 0.05, 0.03, 0.004, x, 1.5, D / 2 + 0.007);
    }
    rbox('matte', CHAR, W + 0.01, 0.04, D + 0.01, 0.006, 0, 1.88, 0);
  };

  K.lamp = (f) => {
    place(X(f.x), 0, Z(f.y), 0);
    cyl('matte', CHAR, 0.14, 0.15, 0.025, 0, 0.0125, 0);
    cyl('chrome', '#c9ccd2', 0.009, 0.009, 1.5, 0, 0.77, 0, 8);
    cyl('glow', '#fff1d0', 0.12, 0.17, 0.26, 0, 1.6, 0, 22);
    cyl('matte', CHAR, 0.125, 0.125, 0.012, 0, 1.738, 0, 22);
  };

  K.ac = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, FACE.n);
    rbox('semi', '#f4f5f7', W, 1.74, D, 0.05, 0, 0.9, 0);
    box('matte', CHAR, W - 0.04, 0.03, D - 0.04, 0, 0.015, 0);
    box('matte', '#2b2e33', W * 0.78, 0.12, 0.012, 0, 1.52, D / 2 + 0.002);
    for (let i = 0; i < 4; i++) box('matte', '#c9ccd2', W * 0.74, 0.012, 0.016, 0, 1.47 + i * 0.027, D / 2 + 0.01, { rx: -0.4 });
    box('matte', '#15171a', W * 0.3, 0.05, 0.006, -W * 0.2, 1.3, D / 2 + 0.002);
    box('glow', '#4fc3f7', 0.08, 0.014, 0.004, -W * 0.2, 1.3, D / 2 + 0.006);
    box('matte', '#2b2e33', W * 0.78, 0.5, 0.012, 0, 0.45, D / 2 + 0.002);
    for (let i = 0; i < 12; i++) box('matte', '#e3e5e8', W * 0.74, 0.012, 0.014, 0, 0.23 + i * 0.038, D / 2 + 0.008);
  };

  // ---- rak server ----
  const ledData = [];
  K.rack = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    const n = Math.max(1, Math.round(W / 0.62)), rw = W / n, H = 2.0;
    const R = rng(Math.floor(f.x * 3 + f.y));
    for (let r = 0; r < n; r++) {
      const x0 = -W / 2 + rw * (r + 0.5);
      for (const s of [-1, 1]) box('matte', '#1a1c20', 0.03, H, D, x0 + s * (rw / 2 - 0.015), H / 2 + 0.02, 0);
      box('matte', '#1a1c20', rw, 0.04, D, x0, H + 0.02, 0);
      box('matte', '#1a1c20', rw, 0.06, D, x0, 0.05, 0);
      box('matte', OR, rw - 0.06, 0.012, 0.01, x0, H - 0.04, D / 2 - 0.002);
      box('matte', '#0c0d0f', rw - 0.06, H - 0.1, 0.01, x0, H / 2 + 0.03, -D / 2 + 0.01);
      const fz = D / 2 - 0.035;
      for (let u = 0; u < 21; u++) {
        const y = 0.15 + u * 0.085, type = R();
        if (type < 0.12) { box('matte', '#121316', rw - 0.08, 0.075, 0.012, x0, y, fz); continue; }
        box('semi', type < 0.45 ? '#34373d' : '#292c31', rw - 0.08, 0.075, 0.016, x0, y, fz);
        box('matte', '#0f1012', (rw - 0.08) * 0.5, 0.03, 0.004, x0 - 0.06, y, fz + 0.009);
        box('chrome', '#9a9da3', 0.012, 0.05, 0.02, x0 - (rw - 0.08) / 2 + 0.012, y, fz + 0.004);
        for (let k = 0; k < 3; k++) {
          const g = new THREE.PlaneGeometry(0.014, 0.014);
          V.set(x0 + rw / 2 - 0.085 + k * 0.016, y + 0.012 * (k % 2 ? -1 : 1) * 0, fz + 0.0105);
          L.makeTranslation(V.x, V.y, V.z).premultiply(M); g.applyMatrix4(L);
          const nv = 4, arr = new Float32Array(nv * 3); g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
          ledGeos.push(g);
          ledData.push({ ph: R() * 20, rate: 2 + R() * 8, kind: k === 0 ? 0 : (R() < 0.5 ? 1 : 2), col: k === 2 ? [1, 0.55, 0.12] : k === 1 ? [0.2, 0.75, 1] : [0.2, 1, 0.35] });
        }
      }
      box('glass', '#cfe3ee', rw - 0.05, H - 0.14, 0.006, x0, H / 2 + 0.03, D / 2 + 0.003);
    }
  };

  K.shelf = (f) => {
    const { cx, cz, W, D: D0 } = rc(f);
    const vert = !!f.vertical, L2 = vert ? D0 : W, D = vert ? W : D0;
    const dir = vert ? (cx > 0 ? 'w' : 'e') : (cz < 0 ? 's' : 'n');
    place(cx, 0, cz, FACE[dir]);
    const H = 1.8, R = rng(Math.floor(f.x + f.y * 7));
    for (const s of [-1, 1]) box('semi', WHITE, 0.025, H, D, s * (L2 / 2 - 0.0125), H / 2, 0);
    box('semi', '#e4e5e8', L2 - 0.05, H, 0.01, 0, H / 2, -D / 2 + 0.005);
    box('semi', WHITE, L2, 0.03, D, 0, H - 0.015, 0);
    box('matte', CHAR, L2 - 0.02, 0.06, D - 0.02, 0, 0.03, 0);
    const bc = [OR, '#2a2d33', '#f2f2ee', '#2e86a6', '#1f3a5f', '#b8352e', '#e0b03a', '#7aa874', '#8c5a9c', '#c9ccd2'];
    for (let s = 0; s < 5; s++) {
      const yb = 0.06 + s * 0.35;
      if (s > 0) box('semi', WHITE, L2 - 0.05, 0.025, D - 0.01, 0, yb - 0.0125 + 0.0125, 0);
      let x = -L2 / 2 + 0.04;
      const top = yb + 0.0125 * (s > 0 ? 1 : 0);
      const xEnd = L2 / 2 - 0.04;
      while (x < xEnd - 0.03) {
        const q = R();
        if (q < 0.08) { x += 0.05 + R() * 0.1; continue; }
        if (q < 0.12 && s > 0) { // kotak arsip
          box('matte', '#d9d4c7', 0.12, 0.2, D - 0.04, x + 0.07, top + 0.1, 0.0); x += 0.14; continue;
        }
        const w = 0.02 + R() * 0.03, h = 0.2 + R() * 0.1, d = D - 0.04 - R() * 0.03;
        const lean = (R() < 0.05 ? 0.18 : 0);
        box('matte', bc[Math.floor(R() * bc.length)], w, h, d, x + w / 2, top + h / 2 + 0.002, 0.005, { rz: lean });
        x += w + 0.002;
      }
      if (s === 3 && !vert && L2 > 0.8) buildPlant('bushy', 0.045, 0.28, R, WHITE, 0.3, top + 0.0, 0);
    }
  };

  K.award = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, cz < 0 ? 0 : FACE.n);
    box('semi', WHITE, W, 0.55, D, 0, 0.275, 0);
    for (let i = 0; i < 3; i++) { rbox('semi', '#f1f1ee', W / 3 - 0.012, 0.5, 0.01, 0.002, -W / 3 + i * W / 3, 0.27, D / 2 + 0.002); box('chrome', '#c9ccd2', 0.1, 0.01, 0.012, -W / 3 + i * W / 3, 0.5, D / 2 + 0.01); }
    box('matte', CHAR, W, 0.03, D, 0, 0.565, 0);
    for (const s of [-1, 1]) box('matte', CHAR, 0.02, 0.55, D, s * (W / 2 - 0.01), 0.84, 0);
    box('glass', '#d6ecf5', W - 0.04, 0.55, D - 0.01, 0, 0.84, 0);
    box('glass', '#d6ecf5', W - 0.04, 0.012, D - 0.03, 0, 0.84, 0);
    box('semi', WHITE, W, 0.03, D + 0.01, 0, 1.13, 0);
    box('glow', '#fff2d2', W - 0.06, 0.008, 0.02, 0, 1.105, D / 2 - 0.03);
    const tr = [[-0.38, 0.6, 1], [-0.2, 0.6, 0.8], [0.0, 0.6, 1.25], [0.2, 0.6, 0.85], [0.38, 0.6, 1.05]];
    for (const [x, , s] of tr) { // piala emas
      box('matte', '#2a2d33', 0.08 * s, 0.025, 0.08, x, 0.5725 + 0.0125, 0);
      cyl('gold', '#d8b25a', 0.012 * s, 0.018 * s, 0.07 * s, x, 0.61 + 0.0125 * s, 0, 10);
      cyl('gold', '#e6c36a', 0.04 * s, 0.014 * s, 0.075 * s, x, 0.68 + 0.04 * s, 0, 14);
    }
    for (const x of [-0.3, 0.3]) { box('matte', '#2a2d33', 0.1, 0.12, 0.012, x, 0.95, -D / 2 + 0.015); box('gold', '#d8b25a', 0.07, 0.02, 0.004, x, 0.95, -D / 2 + 0.023); }
  };

  K.beanbag = (f) => {
    const R = f.r / 100 * 1.45;
    place(X(f.x), 0, Z(f.y), (f.x * 7) % 6.28);
    sph('matte', f.color || OR, R, 0, R * 0.68, 0, { sy: 0.7 }, 20, 14);
    sph('matte', f.color || OR, R * 0.62, 0, R * 0.95, -R * 0.55, { sz: 0.7 }, 16, 10);
    box('matte', '#2a2d33', R * 0.6, 0.01, R * 0.2, 0, R * 1.36, R * 0.15);
  };

  K.pingpong = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    rbox('semi', '#1d4f8f', W, 0.03, D, 0.005, 0, 0.71, 0);
    const ln = 0.0035;
    for (const s of [-1, 1]) { box('matte', '#fff', W - 0.01, 0.002, 0.008, 0, 0.7265, s * (D / 2 - 0.01)); box('matte', '#fff', 0.008, 0.002, D - 0.01, s * (W / 2 - 0.01), 0.7265, 0); }
    box('matte', '#fff', W - 0.02, 0.002, 0.004, 0, 0.7265, 0);
    box('frost', '#ffffff', 0.004, 0.13, D + 0.0, 0, 0.79, 0);
    box('matte', '#ffffff', 0.008, 0.012, D + 0.02, 0, 0.858, 0);
    for (const s of [-1, 1]) box('chrome', '#c9ccd2', 0.03, 0.06, 0.03, 0, 0.78, s * (D / 2 + 0.015));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { box('chrome', '#c9ccd2', 0.045, 0.7, 0.045, sx * (W / 2 - 0.1), 0.35, sz * (D / 2 - 0.06)); }
    box('chrome', '#b7bac0', W - 0.2, 0.03, 0.03, 0, 0.3, 0);
    sph('semi', '#ffffff', 0.02, 0.2, 0.745, 0.08, undefined, 10, 8);
    cyl('matte', '#b8352e', 0.07, 0.07, 0.008, -0.35, 0.728, -0.12, 14);
    box('matte', '#c28a57', 0.015, 0.008, 0.07, -0.35, 0.728, -0.19);
  };

  K.reception = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    rbox('gloss', WHITE, W, 1.05, D, 0.16, 0, 0.525, 0);
    rbox('gloss', '#fbfbf9', W + 0.05, 0.045, D + 0.05, 0.02, 0, 1.075, 0);
    box('glow', '#ff9a3a', W - 0.4, 0.035, 0.012, 0, 0.62, D / 2 + 0.002);
    box('matte', OR, W - 0.3, 0.07, 0.01, 0, 0.3, D / 2 - 0.0);
    box('matte', CHAR, W - 0.3, 0.04, D - 0.1, 0, 0.02, 0);
    cyl('chrome', '#d6d8dc', 0.04, 0.045, 0.02, 0.5, 1.108, 0.05, 14);
    sph('chrome', '#d6d8dc', 0.025, 0.5, 1.13, 0.05, { sy: 0.7 }, 12, 8);
    rbox('matte', CHAR, 0.2, 0.012, 0.15, 0.004, -0.4, 1.103, 0.0);
    buildPlant('bushy', 0.05, 0.3, rng(3), '#f4f4f1', W / 2 - 0.35, 1.098, -0.02);
  };

  K.partition = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    box('matte', OR, W - 0.05, 0.22, 0.04, 0, 0.86, 0);
    box('frost', '#eaf3f6', W - 0.05, 0.24, 0.016, 0, 1.09, 0);
    box('chrome', '#c9ccd2', W - 0.03, 0.014, 0.05, 0, 1.217, 0);
    box('chrome', '#c9ccd2', W - 0.03, 0.01, 0.045, 0, 0.973, 0);
    for (const s of [-1, 1]) box('semi', WHITE, 0.035, 1.22, 0.06, s * (W / 2 - 0.0175), 0.61, 0);
  };

  K.pot = (f) => { place(X(f.x), 0.75, Z(f.y), 0); buildPlant('bushy', 0.05, 0.3, rng(Math.floor(f.x + f.y)), f.x % 2 ? WHITE : OR); };

  let plantIdx = 0;
  K.plant = (f) => {
    const r = f.r / 100, i = plantIdx++;
    place(X(f.x), 0, Z(f.y), 0);
    const type = ['fiddle', 'bushy', 'snake', 'rubber'][(i + (f.r > 13 ? 0 : 1)) % 4];
    const H = { fiddle: 1.55, bushy: 1.2, snake: 0.95, rubber: 1.25 }[type] * (0.75 + (f.r / 14) * 0.3);
    buildPlant(type, r * 1.2, H, rng(i * 31 + 7), POTS[i % POTS.length]);
  };

  K.rug = (f) => {
    const { cx, cz, W, D } = rc(f);
    place(cx, 0, cz, 0);
    const base = new THREE.Color(f.color || OR), lite = base.clone().offsetHSL(0, -0.1, 0.12);
    box('matte', '#f0e6da', W, 0.012, D, 0, 0.006, 0);
    box('matte', lite, W - 0.1, 0.0125, D - 0.1, 0, 0.0063, 0);
    box('matte', base, W - 0.18, 0.013, D - 0.18, 0, 0.0065, 0);
  };

  const logoTex = makeLogoTexture();
  K.logo = (f) => {
    const mat = new THREE.MeshStandardMaterial({ map: logoTex, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), mat);
    m.rotation.x = -Math.PI / 2; m.position.set(X(f.x), 0.006, Z(f.y)); m.receiveShadow = true; m.renderOrder = 1; group.add(m);
  };

  const tvs = [];
  K.screen = (f) => {
    const W = f.w / 100 - 0.04, H = W * 9 / 16, cx = X(f.x + f.w / 2), zb = Z(f.y);
    place(cx, 1.4, zb + 0.02, 0);
    rbox('gloss', '#0c0d0f', W + 0.04, H + 0.04, 0.04, 0.008, 0, 0, 0);
    box('matte', '#2a2d33', 0.3, 0.2, 0.02, 0, 0, -0.025);
    const cv = canvas(640, 360), t = tex(cv);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t }));
    mesh.position.set(cx, 1.4, zb + 0.0415); group.add(mesh);
    tvs.push({ id: f.id, ctx: cv.getContext('2d'), tex: t, w: 640, h: 360, state: null });
  };

  K.kanban = (f) => {
    const { cx, cz, D } = rc(f);
    place(cx, 0, cz, FACE.w);
    for (const s of [-1, 1]) { box('chrome', '#c9ccd2', 0.04, 0.03, 0.34, s * 0.5, 0.015, 0); box('chrome', '#c9ccd2', 0.03, 1.0, 0.03, s * 0.5, 0.5, -0.02); }
    rbox('semi', WHITE, 1.28, 0.95, 0.03, 0.01, 0, 1.07, 0);
    box('chrome', '#c9ccd2', 1.3, 0.025, 0.045, 0, 0.585, 0.02);
    for (let i = 0; i < 3; i++) cyl('matte', [OR, '#2f80ed', CHAR][i], 0.009, 0.009, 0.1, -0.1 + i * 0.1, 0.605, 0.03, 8, { rz: Math.PI / 2 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.87), new THREE.MeshStandardMaterial({ map: makeKanbanTexture(), roughness: 0.3 }));
    const p = toWorld(0, 1.07, 0.0165); mesh.position.copy(p); mesh.rotation.y = curRy; mesh.receiveShadow = true; group.add(mesh);
    void D;
  };

  // =================== EKSEKUSI ===================
  for (const f of furn) { const fn = K[f.kind]; if (fn) fn(f); }
  for (const [px, py, dir, d] of pendingMon) monitor(px, py, dir, d);
  // kursi tidak punya fungsi 'desk' lain; chair sudah dihandle

  for (const [name, list] of Object.entries(buckets)) {
    const geo = merge(list, ['position', 'normal', 'uv', 'color']);
    const mesh = new THREE.Mesh(geo, MATS[name]);
    mesh.castShadow = !NOSHADOW.has(name); mesh.receiveShadow = true;
    if (name === 'glass' || name === 'frost') mesh.renderOrder = 2;
    mesh.name = 'furn-' + name; group.add(mesh);
  }
  if (scrGeos.length) {
    const geo = merge(scrGeos, ['position', 'normal', 'uv']);
    const m = new THREE.Mesh(geo, scrMat); m.name = 'furn-monitor-screens'; group.add(m);
  }
  let ledMesh = null, ledCol = null;
  if (ledGeos.length) {
    const geo = merge(ledGeos, ['position', 'normal', 'uv', 'color']);
    ledCol = geo.attributes.color;
    ledMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true }));
    ledMesh.name = 'furn-rack-leds'; group.add(ledMesh);
  }

  // =================== UPDATE ===================
  let lastFast = -1, lastSlow = -1, lastMeeting = null;
  function update(t, meeting) {
    meeting = !!meeting;
    if (Math.abs(t - lastFast) >= 0.1) {
      lastFast = t;
      if (ledCol) {
        const a = ledCol.array;
        for (let i = 0; i < ledData.length; i++) {
          const d = ledData[i];
          let b;
          if (d.kind === 0) b = 0.75 + 0.25 * Math.sin(t * 2 + d.ph);
          else if (d.kind === 1) b = Math.sin(t * d.rate * 0.5 + d.ph) > 0.2 ? 1 : 0.1;
          else { const h = Math.sin(Math.floor(t * d.rate) * 12.9898 + d.ph * 78.233) * 43758.5453; b = (h - Math.floor(h)) > 0.45 ? 1 : 0.1; }
          for (let v = 0; v < 4; v++) { const o = (i * 4 + v) * 3; a[o] = d.col[0] * b; a[o + 1] = d.col[1] * b; a[o + 2] = d.col[2] * b; }
        }
        ledCol.needsUpdate = true;
      }
      if (coffeeLight) { const b = 0.35 + 0.65 * (Math.sin(t * 5) > 0 ? 1 : 0.15); coffeeLight.color.setRGB(1 * b, 0.45 * b, 0.1 * b); }
    }
    if (Math.abs(t - lastSlow) >= 0.2 || meeting !== lastMeeting) {
      lastSlow = t; lastMeeting = meeting;
      for (const tv of tvs) {
        if (tv.id === 'rapat') {
          if (meeting) { drawMeeting(tv.ctx, tv.w, tv.h, t); tv.tex.needsUpdate = true; tv.state = 'on'; }
          else if (tv.state !== 'off') { drawStandby(tv.ctx, tv.w, tv.h); tv.tex.needsUpdate = true; tv.state = 'off'; }
        } else { drawTraining(tv.ctx, tv.w, tv.h, t); tv.tex.needsUpdate = true; }
      }
    }
  }
  update(0, false);

  return { group, update };
}

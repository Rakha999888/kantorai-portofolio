// Karakter 3D tim AI (Three.js). Gaya "figur mainan" yang halus: kepala sedikit besar,
// bentuk membulat, pakaian kantor. Geometri & material dibagi antar karakter (cache modul).
//
// API:
//   const c = createCharacter(member);   // member dari TEAM (data.js)
//   scene.add(c.group);                  // origin di kaki (y = 0), menghadap +Z
//   c.update(dt, t, { moving, seated, working, talking });  // tiap frame
//   c.headHeight                          // y puncak kepala (untuk label)
import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Ukuran rig (satuan lokal; 1 = 1 m pada skala 1)
// ---------------------------------------------------------------------------
const HIP_Y = 0.60;          // tinggi sendi pinggul saat berdiri
const THIGH = 0.27;          // pinggul -> lutut
const SHIN = 0.27;           // lutut -> pergelangan
const ANKLE = 0.06;          // pergelangan -> sol
const TORSO_Y = 0.03;        // torso di atas pinggul
const NECK_Y = 0.30;         // pangkal leher di torso
const HEAD_Y = 0.205;         // pusat kepala di atas pangkal leher
const HEAD_R = 0.16;          // radius modelling; grup kepala diskalakan HS
const HS = 1.12;
const DEPTH = 0.74;          // pipihkan torso di sumbu Z
const SHOULDER = [0.163, 0.262];
const UPPER = 0.19;          // bahu -> siku
const SEAT_TOP = 0.47;       // tinggi dudukan kursi (dunia)
const THIGH_R = 0.066;

const TAU = Math.PI * 2;

// Profil jaket (radius, tinggi) untuk LatheGeometry.
const PROFILE = [
  [0.0, -0.075], [0.146, -0.07], [0.143, -0.035], [0.141, 0.03], [0.143, 0.10],
  [0.149, 0.17], [0.155, 0.225], [0.153, 0.265], [0.133, 0.298], [0.097, 0.318],
  [0.05, 0.331], [0.0, 0.334],
];
function radiusAt(h) {
  for (let i = 1; i < PROFILE.length; i++) {
    const [r0, h0] = PROFILE[i - 1], [r1, h1] = PROFILE[i];
    if (h <= h1) return r0 + (r1 - r0) * Math.max(0, (h - h0) / (h1 - h0));
  }
  return 0;
}
function torsoPoint(h, a, dr = 0) {
  const r = radiusAt(h) + dr;
  return new THREE.Vector3(r * Math.sin(a), h, r * Math.cos(a) * DEPTH);
}

// ---------------------------------------------------------------------------
// Cache geometri & material
// ---------------------------------------------------------------------------
const GEO = new Map();
function geo(key, make) {
  let g = GEO.get(key);
  if (!g) { g = make(); GEO.set(key, g); }
  return g;
}
const MAT = new Map();
function mat(color, rough = 0.6, metal = 0, extra = null) {
  const key = `${new THREE.Color(color).getHexString()}|${rough}|${metal}|${extra ? JSON.stringify(extra) : ''}`;
  let m = MAT.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...(extra || {}) });
    MAT.set(key, m);
  }
  return m;
}

const G = {
  sphere: () => geo('sphere', () => new THREE.SphereGeometry(1, 16, 11)),
  sphereLo: () => geo('sphereLo', () => new THREE.SphereGeometry(1, 11, 7)),
  sphereMicro: () => geo('sphereMicro', () => new THREE.SphereGeometry(1, 6, 4)),
  sphereTiny: () => geo('sphereTiny', () => new THREE.SphereGeometry(1, 8, 6)),
  ico: () => geo('ico', () => new THREE.IcosahedronGeometry(1, 1)),
  head: () => geo('head', () => new THREE.SphereGeometry(HEAD_R, 26, 16)),
  cyl: () => geo('cyl', () => new THREE.CylinderGeometry(1, 1, 1, 8, 1)),
  cylHi: () => geo('cylHi', () => new THREE.CylinderGeometry(1, 1, 1, 16, 1)),
  // kapsul berpusat di origin, panjang total = len + 2r; kita geser agar puncak di pivot
  limb: (r, len) => geo(`limb${r}|${len}`, () => {
    const g = new THREE.CapsuleGeometry(r, len, r < 0.02 ? 2 : 3, r < 0.02 ? 6 : 8);
    g.translate(0, -(len / 2 + r) + r * 0.6, 0);
    return g;
  }),
  jacket: () => geo('jacket', () => {
    const g = new THREE.LatheGeometry(PROFILE.map(([r, h]) => new THREE.Vector2(r, h)), 20);
    g.scale(1, 1, DEPTH);
    return g;
  }),
  torus: (R, r, rs, ts, arc = TAU) => geo(`torus${R}|${r}|${rs}|${ts}|${arc}`,
    () => new THREE.TorusGeometry(R, r, rs, ts, arc)),
  shell: (r, ts, tl, ps = 0, pl = TAU, ws = 22, hs = 9) => geo(`shell${r}|${ts}|${tl}|${ps}|${pl}|${ws}|${hs}`,
    () => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl)),
  cone: () => geo('cone', () => new THREE.ConeGeometry(1, 1, 8, 1)),
  box: () => geo('box', () => new THREE.BoxGeometry(1, 1, 1)),
  // sol sepatu: setengah bola (atas) + cakram
  shoeTop: () => geo('shoeTop', () => new THREE.SphereGeometry(1, 12, 5, 0, TAU, 0, Math.PI / 2)),
  brim: () => geo('brim', () => new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, -Math.PI / 2, Math.PI)),
  // Bidang V kemeja di dada (mengikuti permukaan jaket)
  shirtV: () => geo('shirtV', () => patchGeo(14, 8, (u, v) => {
    const h = 0.125 + v * (0.312 - 0.125);
    const w = 0.52 * Math.pow(v, 0.9);
    return [h, (u * 2 - 1) * w, 0.005];
  })),
  lapel: (side) => geo(`lapel${side}`, () => patchGeo(14, 3, (u, v) => {
    const h = 0.12 + v * (0.305 - 0.12);
    const w0 = 0.52 * Math.pow(Math.max(v - 0.01, 0), 0.9);
    const lw = 0.2 * Math.sin(Math.PI * Math.min(1, v * 1.05)) + 0.02;
    return [h, side * (w0 + u * lw), 0.009 - u * 0.004];
  }, side < 0)),
};

function patchGeo(rows, cols, fn, flip = false) {
  const pos = [];
  const idx = [];
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= cols; j++) {
      const [h, a, dr] = fn(j / cols, i / rows);
      const p = torsoPoint(h, a, dr);
      pos.push(p.x, p.y, p.z);
    }
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const a = i * (cols + 1) + j, b = a + 1, c = a + cols + 1, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------------------
// Util
// ---------------------------------------------------------------------------
function mesh(geometry, material, parent, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = false; // hindari shadow acne pada detail kecil
  parent.add(m);
  return m;
}
const _up = new THREE.Vector3(0, 1, 0);
function rod(parent, a, b, r, material, hi = false) {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  const m = mesh(hi ? G.cylHi() : G.cyl(), material, parent);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(_up, d.normalize());
  m.scale.set(r, len, r);
  return m;
}
function shade(hex, k) { return new THREE.Color(hex).multiplyScalar(k); }
function mix(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }
function lum(hex) { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
function hash(str) { let h = 2166136261; for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
// titik pada permukaan kepala: yaw (kanan-kiri), elevasi (atas-bawah)
function headPt(yaw, el, r = HEAD_R) {
  return new THREE.Vector3(r * Math.cos(el) * Math.sin(yaw), r * Math.sin(el), r * Math.cos(el) * Math.cos(yaw));
}
function onHead(obj, yaw, el, r = HEAD_R) {
  obj.position.copy(headPt(yaw, el, r));
  obj.rotation.set(-el, yaw, 0, 'YXZ');
  return obj;
}
const damp = (k, dt) => 1 - Math.exp(-k * dt);

// Variasi per anggota
const SCALE = { fable: 1.04, opus: 1.02, haiku: 0.97, explore: 0.96, design: 0.98, docs: 0.99 };
const PANTS = ['#2a2f39', '#1f2738', '#33302d', '#272a30'];
const SHOES = [['#1a1a1c', '#2a2a2c', 0.3], ['#4a2e1f', '#2b1a12', 0.35], ['#f3f3f1', '#d8d8d4', 0.55], ['#24262b', '#e9e9e6', 0.5]];
const SHOE_OF = { fable: 0, opus: 1, plan: 3, security: 0, sonnet: 2, dev: 3, design: 2, review: 1, haiku: 3, explore: 2, docs: 1 };
const GLASSES = { opus: '#1e1f23', dev: '#121214', review: '#6b3f22', docs: '#b08a4a' };

// ---------------------------------------------------------------------------
// Rambut
// ---------------------------------------------------------------------------
function buildHair(head, look, hairMat, accentColor) {
  const style = look.style;
  const R = HEAD_R;
  let top = R + 0.012; // tinggi puncak di atas pusat kepala

  const cap = (r = R * 1.07, tl = 1.62, tilt = -0.5, m = hairMat) => {
    const s = mesh(G.shell(r, 0, tl), m, head);
    s.rotation.x = tilt;
    return s;
  };
  const blob = (x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, g = G.sphere()) => {
    const b = mesh(g, hairMat, head, x, y, z, sx, sy, sz);
    b.rotation.set(rx, ry, rz);
    return b;
  };
  // rambut samping/belakang tanpa bagian depan (pembuka wajah ±gap)
  const sides = (r, ts, tl, gap, sy = 1, y = 0) => {
    const s = mesh(G.shell(r, ts, tl, Math.PI / 2 + gap, TAU - 2 * gap, 26, 12), hairMat, head, 0, y, 0, 1, sy, 1);
    return s;
  };

  switch (style) {
    case 'slick': {
      cap(R * 1.06, 1.55, -0.6);
      blob(0, 0.085, 0.0, 0.152, 0.085, 0.158, -0.25);
      blob(0.03, 0.11, 0.07, 0.1, 0.05, 0.08, -0.5, 0.3, -0.15);
      top = R + 0.03;
      break;
    }
    case 'short': {
      cap(R * 1.07, 1.62, -0.5);
      blob(0, 0.105, 0.065, 0.135, 0.06, 0.095, 0.45);
      blob(-0.06, 0.1, 0.1, 0.06, 0.035, 0.05, 0.7, -0.4, 0.3, G.sphereLo());
      blob(0.05, 0.13, 0.02, 0.07, 0.04, 0.06, 0.2, 0.3, -0.2, G.sphereLo());
      top = R + 0.03;
      break;
    }
    case 'buzz': {
      cap(R * 1.025, 1.66, -0.45);
      top = R + 0.006;
      break;
    }
    case 'bun': {
      cap(R * 1.07, 1.6, -0.5);
      mesh(G.shell(R * 1.09, 0, 1.13, Math.PI / 2 - 1.0, 2.0, 16, 7), hairMat, head).rotation.x = -0.12;
      blob(0, 0.17, -0.07, 0.068, 0.064, 0.068);
      const band = mesh(G.torus(0.05, 0.012, 6, 16), mat(accentColor, 0.6), head, 0, 0.145, -0.055);
      band.rotation.x = Math.PI / 2 + 0.5;
      top = 0.235;
      break;
    }
    case 'long': {
      cap(R * 1.07, 1.62, -0.5);
      sides(R * 1.1, 0.12, 2.2, 0.95, 1.22, -0.03);
      blob(0, -0.12, -0.085, 0.15, 0.16, 0.07, 0.15);
      const fr = mesh(G.shell(R * 1.1, 0, 1.17, Math.PI / 2 - 1.0, 1.7, 16, 7), hairMat, head);
      fr.rotation.set(0.05, 0.28, 0.32);
      top = R + 0.025;
      break;
    }
    case 'bob': {
      cap(R * 1.07, 1.6, -0.5);
      sides(R * 1.12, 0.12, 1.8, 0.85, 1.06, -0.005);
      mesh(G.shell(R * 1.1, 0, 1.15, Math.PI / 2 - 1.05, 2.1, 16, 7), hairMat, head);
      top = R + 0.03;
      break;
    }
    case 'curly': {
      cap(R * 1.06, 1.62, -0.5);
      const rnd = mulberry(7);
      for (let i = 0; i < 14; i++) {
        const yaw = rnd() * TAU;
        const el = 0.25 + rnd() * 1.25;
        // jangan menutupi wajah: depan hanya di atas garis dahi
        if (Math.cos(yaw) > 0.45 && el < 0.75) continue;
        const p = headPt(yaw, el, R * 1.08);
        const s = 0.034 + rnd() * 0.016;
        blob(p.x, p.y, p.z, s, s, s, 0, 0, 0, G.sphereTiny());
      }
      blob(0, 0.13, 0.04, 0.13, 0.07, 0.11, 0.3);
      top = R + 0.05;
      break;
    }
    case 'pony': {
      cap(R * 1.07, 1.62, -0.5);
      const fr = mesh(G.shell(R * 1.1, 0, 1.15, Math.PI / 2 - 1.0, 1.7, 16, 7), hairMat, head);
      fr.rotation.set(0.05, -0.28, -0.32);
      const tie = mesh(G.torus(0.032, 0.011, 6, 14), mat(accentColor, 0.5), head, 0, 0.09, -0.155);
      tie.rotation.x = 0.9;
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.085, -0.175);
      head.add(pivot);
      const tail = mesh(G.limb(0.042, 0.13), hairMat, pivot, 0, 0, 0, 1, 1, 0.85);
      tail.rotation.x = -0.35;
      mesh(G.sphereLo(), hairMat, pivot, 0, -0.2, -0.07, 0.032, 0.05, 0.03).rotation.x = -0.35;
      top = R + 0.025;
      head.userData.pony = pivot;
      break;
    }
    case 'cap': {
      cap(R * 1.05, 1.85, -0.35);
      const capMat = mat('#e8832a', 0.55);
      const dome = mesh(G.shell(R * 1.1, 0, Math.PI / 2 + 0.05, 0, TAU, 26, 10), capMat, head, 0, 0.03, 0, 1, 0.82, 1);
      dome.rotation.x = -0.12;
      const brim = mesh(G.brim(), mat('#c96a1c', 0.55), head, 0, 0.045, 0.12, 0.13, 0.012, 0.13);
      brim.rotation.x = 0.18;
      mesh(G.sphereTiny(), capMat, head, 0, 0.175, -0.02, 0.016, 0.012, 0.016);
      // logo kecil putih di depan topi
      const logo = mesh(G.sphereLo(), mat('#ffffff', 0.5), head, 0, 0.11, 0.155, 0.03, 0.022, 0.008);
      logo.rotation.x = -0.6;
      top = R + 0.03;
      break;
    }
    default:
      cap();
  }
  return top;
}

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Karakter
// ---------------------------------------------------------------------------
export function createCharacter(member) {
  const look = member.look || {};
  const id = member.id || 'x';
  const h = hash(id);
  const S = SCALE[id] || 1;
  const accent = member.color || '#e8832a';
  const isBoss = id === 'fable';

  const skin = look.skin || '#e9bf98';
  const hairC = look.hair || '#2a2a2a';
  const bodyC = look.body || '#3b4250';
  const shirtC = look.shirt || '#ffffff';
  const pantsC = isBoss ? '#202328' : PANTS[h % PANTS.length];
  const [shoeC, soleC, shoeR] = SHOES[SHOE_OF[id] ?? (h % SHOES.length)];

  const M = {
    skin: mat(skin, 0.55),
    skinDark: mat(shade(skin, 0.9), 0.6),
    hair: mat(hairC, look.style === 'slick' ? 0.35 : look.style === 'buzz' ? 0.9 : 0.55, 0, { side: THREE.DoubleSide }),
    body: mat(bodyC, 0.62),
    lapel: mat(lum(bodyC) < 0.08 ? mix(bodyC, '#ffffff', 0.1) : shade(bodyC, 0.88), 0.55),
    shirt: mat(shirtC, 0.6),
    pants: mat(pantsC, 0.72),
    shoe: mat(shoeC, shoeR),
    sole: mat(soleC, 0.7),
    eye: mat('#1b1714', 0.15),
    white: mat('#ffffff', 0.2, 0, { emissive: '#ffffff', emissiveIntensity: 0.6 }),
    brow: mat(lum(hairC) > 0.35 ? shade(hairC, 0.6) : hairC, 0.7),
    mouth: mat('#7a3328', 0.5),
    blush: mat('#f08f80', 0.8, 0, { transparent: true, opacity: 0.45, depthWrite: false }),
    button: mat(lum(bodyC) > 0.5 ? '#c9c9c4' : '#15171a', 0.35),
    accent: mat(accent, 0.6),
  };

  // ---- hierarki ----
  const group = new THREE.Group();
  group.name = `char-${id}`;
  const rig = new THREE.Group();
  rig.scale.setScalar(S);
  group.add(rig);

  const hips = new THREE.Group();
  hips.position.y = HIP_Y;
  rig.add(hips);
  mesh(G.sphereLo(), M.pants, hips, 0, 0.02, 0, 0.128, 0.085, 0.092);

  const legs = [];
  for (const side of [1, -1]) {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.07, 0, 0);
    hips.add(thigh);
    mesh(G.limb(THIGH_R, THIGH - 0.06), M.pants, thigh);
    const knee = new THREE.Group();
    knee.position.y = -THIGH;
    thigh.add(knee);
    const shinG = new THREE.Group();
    knee.add(shinG);
    mesh(G.limb(0.057, SHIN - 0.05), M.pants, shinG, 0, 0.01, 0);
    const ankle = new THREE.Group();
    ankle.position.y = -SHIN;
    knee.add(ankle);
    // sepatu
    mesh(G.shoeTop(), M.shoe, ankle, 0, -ANKLE + 0.018, 0.035, 0.064, 0.072, 0.112);
    mesh(G.cylHi(), M.sole, ankle, 0, -ANKLE + 0.01, 0.035, 0.066, 0.02, 0.114);
    legs.push({ thigh, knee, shinG, ankle, side });
  }

  const torso = new THREE.Group();
  torso.position.y = TORSO_Y;
  hips.add(torso);
  mesh(G.jacket(), M.body, torso);
  mesh(G.shirtV(), M.shirt, torso);
  mesh(G.lapel(1), M.lapel, torso);
  mesh(G.lapel(-1), M.lapel, torso);
  for (const bh of [0.085, 0.03]) {
    const p = torsoPoint(bh, 0, 0.004);
    mesh(G.sphereMicro(), M.button, torso, p.x, p.y, p.z, 0.011, 0.011, 0.006);
  }
  // saku dada (warna aksen) untuk ketua
  if (isBoss) {
    const p = torsoPoint(0.2, 0.62, 0.006);
    const sq = mesh(G.sphereLo(), mat(accent, 0.6), torso, p.x, p.y, p.z, 0.026, 0.014, 0.008);
    sq.rotation.y = 0.62;
  }
  // kerah kemeja
  const collar = mesh(G.torus(0.05, 0.016, 6, 16), M.shirt, torso, 0, 0.305, 0.008, 1, 1, 0.92);
  collar.rotation.x = Math.PI / 2 - 0.25;

  // lengan
  const arms = [];
  for (const side of [1, -1]) {
    const sh = new THREE.Group();
    sh.rotation.order = 'YXZ';
    sh.position.set(side * SHOULDER[0], SHOULDER[1], 0);
    torso.add(sh);
    mesh(G.limb(0.047, UPPER - 0.05), M.body, sh);
    const elbow = new THREE.Group();
    elbow.position.y = -UPPER;
    sh.add(elbow);
    mesh(G.limb(0.042, 0.11), M.body, elbow, 0, 0.01, 0);
    mesh(G.cylHi(), M.shirt, elbow, 0, -0.142, 0, 0.039, 0.026, 0.039);
    const hand = mesh(G.sphere(), M.skin, elbow, 0, -0.175, 0.004, 0.038, 0.046, 0.034);
    // ibu jari
    mesh(G.sphereMicro(), M.skin, elbow, -side * 0.026, -0.163, 0.022, 0.014, 0.022, 0.014);
    arms.push({ sh, elbow, hand, side });
  }

  // leher & kepala
  const neck = new THREE.Group();
  neck.position.y = NECK_Y;
  torso.add(neck);
  mesh(G.cyl(), M.skin, neck, 0, 0.03, 0, 0.045, 0.09, 0.045);
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  head.scale.setScalar(HS);
  neck.add(head);
  mesh(G.head(), M.skin, head);

  // telinga
  for (const s of [1, -1]) {
    mesh(G.sphereMicro(), M.skin, head, s * 0.153, -0.012, -0.005, 0.022, 0.036, 0.028);
  }
  // mata
  const eyes = [];
  for (const s of [1, -1]) {
    const eg = onHead(new THREE.Group(), s * 0.36, -0.07, HEAD_R - 0.004);
    head.add(eg);
    mesh(G.sphereTiny(), M.eye, eg, 0, 0, 0, 0.02, 0.028, 0.013);
    mesh(G.sphereMicro(), M.white, eg, 0.006, 0.009, 0.011, 0.0065, 0.0065, 0.004);
    eyes.push(eg);
    // alis
    const br = onHead(new THREE.Group(), s * 0.37, 0.12, HEAD_R + 0.001);
    head.add(br);
    const bm = mesh(G.limb(0.0075, 0.026), M.brow, br, 0, 0, 0, 1, 1, 0.6);
    bm.rotation.z = Math.PI / 2 - s * 0.08;
    // pipi merona
    const bl = onHead(new THREE.Group(), s * 0.62, -0.25, HEAD_R + 0.001);
    head.add(bl);
    mesh(G.sphereTiny(), M.blush, bl, 0, 0, 0, 0.028, 0.017, 0.006);
  }
  // hidung
  const nose = onHead(new THREE.Group(), 0, -0.17, HEAD_R);
  head.add(nose);
  mesh(G.sphereTiny(), M.skinDark, nose, 0, 0, 0, 0.016, 0.014, 0.012);
  // mulut (senyum)
  const mouthG = onHead(new THREE.Group(), 0, -0.36, HEAD_R + 0.001);
  head.add(mouthG);
  const mouth = mesh(G.torus(0.022, 0.0042, 5, 10, Math.PI * 0.62), M.mouth, mouthG);
  mouth.rotation.z = Math.PI * 1.5 - Math.PI * 0.31;

  // rambut
  let top = buildHair(head, look, M.hair, accent);

  // aksesori
  const acc = new Set(look.acc || []);
  if (acc.has('glasses')) {
    const fm = mat(GLASSES[id] || '#1e1f23', 0.35, 0.2);
    const lens = mat('#cfe3f0', 0.05, 0, { transparent: true, opacity: 0.18, depthWrite: false });
    const rimPts = [];
    for (const s of [1, -1]) {
      const g = onHead(new THREE.Group(), s * 0.36, -0.06, HEAD_R + 0.014);
      head.add(g);
      mesh(G.torus(0.033, 0.0048, 3, 14), fm, g);
      mesh(G.cylHi(), lens, g, 0, 0, 0, 0.031, 0.002, 0.031).rotation.x = Math.PI / 2;
      rimPts.push(g.position.clone());
      // gagang
      const a = headPt(s * 0.62, -0.05, HEAD_R + 0.012);
      const b = new THREE.Vector3(s * (HEAD_R + 0.002), -0.01, -0.06);
      rod(head, a, b, 0.0045, fm);
    }
    rod(head, rimPts[0].clone().setX(0.028), rimPts[1].clone().setX(-0.028), 0.004, fm);
  }
  if (acc.has('headset')) {
    const hm = mat('#2b2e35', 0.45);
    const band = mesh(G.torus(HEAD_R * 1.13, 0.009, 6, 24, Math.PI), hm, head, 0, 0.0, -0.01);
    band.rotation.y = 0;
    for (const s of [1, -1]) {
      const cup = mesh(G.cylHi(), hm, head, s * 0.172, -0.005, -0.01, 0.042, 0.03, 0.042);
      cup.rotation.z = Math.PI / 2;
      const pad = mesh(G.cylHi(), mat(accent, 0.5), head, s * 0.19, -0.005, -0.01, 0.03, 0.008, 0.03);
      pad.rotation.z = Math.PI / 2;
    }
    rod(head, new THREE.Vector3(0.18, -0.03, 0.01), new THREE.Vector3(0.085, -0.1, 0.125), 0.005, hm);
    mesh(G.sphereLo(), mat(accent, 0.4), head, 0.08, -0.102, 0.13, 0.014, 0.014, 0.014);
    top = Math.max(top, HEAD_R * 1.13 + 0.009);
  }
  if (acc.has('beret')) {
    const bm = mat('#2f3340', 0.85);
    const b = mesh(G.sphere(), bm, head, 0.025, 0.135, -0.015, 0.16, 0.055, 0.155);
    b.rotation.set(-0.12, 0, -0.28);
    mesh(G.cyl(), bm, head, 0.045, 0.19, -0.02, 0.008, 0.025, 0.008).rotation.z = -0.28;
    top = 0.2;
  }
  if (acc.has('scarf')) {
    const sm = mat(accent, 0.85);
    const ring = mesh(G.torus(0.066, 0.034, 7, 18), sm, torso, 0, 0.3, 0.006, 1, 1, 0.95);
    ring.rotation.x = Math.PI / 2 - 0.18;
    mesh(G.sphereLo(), sm, torso, 0.04, 0.275, 0.1, 0.036, 0.032, 0.028);
    const tail1 = mesh(G.limb(0.03, 0.13), sm, torso, 0.045, 0.27, 0.112, 1, 1, 0.42);
    tail1.rotation.set(-0.12, 0, 0.1);
    const tail2 = mesh(G.limb(0.027, 0.09), sm, torso, 0.03, 0.265, 0.118, 1, 1, 0.42);
    tail2.rotation.set(-0.1, 0, -0.22);
  }
  if (acc.has('lanyard')) {
    const lm = mat(accent, 0.6);
    for (const s of [1, -1]) {
      const a = new THREE.Vector3(s * 0.05, 0.3, 0.045);
      const m = torsoPoint(0.215, s * 0.2, 0.01);
      const c = torsoPoint(0.115, s * 0.03, 0.012);
      rod(torso, a, m, 0.0055, lm);
      rod(torso, m, c, 0.0055, lm);
    }
    const p = torsoPoint(0.075, 0, 0.018);
    mesh(G.box(), mat('#ffffff', 0.45), torso, p.x, p.y, p.z, 0.05, 0.068, 0.006);
    mesh(G.box(), lm, torso, p.x, p.y + 0.022, p.z + 0.0035, 0.05, 0.018, 0.002);
    mesh(G.box(), mat('#9aa3ad', 0.6), torso, p.x - 0.008, p.y - 0.01, p.z + 0.0035, 0.024, 0.005, 0.002);
  }
  if (isBoss) {
    const gold = mat('#f2b632', 0.28, 0.75, { emissive: '#5a3a00', emissiveIntensity: 0.35 });
    const gem = mat('#e8832a', 0.2, 0.1, { emissive: '#7a2c00', emissiveIntensity: 0.4 });
    const crown = new THREE.Group();
    crown.position.set(0.012, HEAD_R + 0.012, -0.01);
    crown.rotation.set(-0.08, 0, -0.14);
    head.add(crown);
    mesh(G.cylHi(), gold, crown, 0, 0.02, 0, 0.068, 0.04, 0.068);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const x = Math.sin(a) * 0.058, z = Math.cos(a) * 0.058;
      mesh(G.cone(), gold, crown, x, 0.06, z, 0.02, 0.045, 0.02);
      mesh(G.sphereMicro(), gold, crown, x, 0.087, z, 0.009, 0.009, 0.009);
    }
    mesh(G.sphereLo(), gem, crown, 0, 0.022, 0.07, 0.013, 0.013, 0.007);
    top = HEAD_R + 0.012 + 0.096;
  }

  // ---- beri headHeight ----
  const headCenter = HIP_Y + TORSO_Y + NECK_Y + HEAD_Y;
  const headHeight = (headCenter + top * HS) * S;

  // ---- animasi ----
  const st = { move: 0, sit: 0, work: 0, talk: 0, phase: 0, idleOff: (h % 1000) / 100, mouthOpen: 0 };
  const seatHip = (SEAT_TOP + THIGH_R) / S;      // pinggul (lokal) saat duduk
  const sitStretch = (seatHip - ANKLE) / SHIN;   // regangkan tulang kering agar kaki menapak
  const pony = head.userData.pony || null;

  function update(dt, t, pose = {}) {
    dt = Math.min(Math.max(dt || 0, 0), 0.1);
    const moving = !!pose.moving;
    const seated = !!pose.seated && !moving;
    const k = damp(7, dt);
    st.move += ((moving ? 1 : 0) - st.move) * k;
    st.sit += ((seated ? 1 : 0) - st.sit) * damp(5, dt);
    st.work += ((pose.working ? 1 : 0) - st.work) * k;
    st.talk += ((pose.talking ? 1 : 0) - st.talk) * k;
    if (st.move > 0.002) st.phase = (st.phase + dt * TAU * 1.0 * (0.4 + 0.6 * st.move)) % TAU;

    const wM = st.move, wS = st.sit, wW = st.work, wT = st.talk;
    const wI = (1 - wM);
    const T = t + st.idleOff;
    const ph = st.phase;
    const sp = Math.sin(ph), cp = Math.cos(ph);

    // ---------------- berdiri / jalan ----------------
    const breath = Math.sin(T * 1.7);
    let hipY = HIP_Y + wM * (0.018 * Math.cos(2 * ph) - 0.008) + wI * 0.002 * breath;
    let hipZ = 0;
    let hipRoll = wI * 0.018 * Math.sin(T * 0.6) + wM * 0.03 * sp;
    let tPitch = wM * 0.06 + wI * 0.01 * breath;
    let tYaw = wM * 0.1 * sp;
    const legA = [], kneeA = [], ankA = [];
    for (const L of legs) {
      const s = L.side; // 1 = kiri (x+)
      const sw = s * sp; // kiri maju saat sin > 0
      legA.push(-0.48 * sw * wM + wI * s * 0.01 * Math.sin(T * 0.6));
      const swing = s * cp; // fase ayun
      kneeA.push(wM * (0.08 + 0.7 * Math.max(0, swing)));
      ankA.push(0);
    }
    const shA = [], shYaw = [], shRoll = [], elA = [];
    // gerakan bicara (tangan menjelaskan) saat berdiri
    const talkG = wT * (1 - wM);
    for (const A of arms) {
      const s = A.side;
      let p = 0.45 * s * sp * wM + wI * 0.03 * Math.sin(T * 1.7 + s);
      let e = -0.15 - wM * (0.2 + 0.2 * Math.max(0, -s * sp));
      // kerja berdiri: tangan ke depan (konsol)
      p += wW * wI * -0.75;
      e += wW * wI * (-0.7 + 0.08 * Math.sin(t * 13 + s * 1.7));
      // bicara: tangan kanan gestur
      if (s < 0) { p += talkG * (1 - wW) * (-0.35 + 0.12 * Math.sin(t * 3.1)); e += talkG * (1 - wW) * (-0.9 + 0.15 * Math.sin(t * 4.3)); }
      shA.push(p);
      shYaw.push(-s * wW * wI * 0.25);
      shRoll.push(s * (0.07 + 0.02 * wM));
      elA.push(e);
    }

    // ---------------- duduk ----------------
    if (wS > 0.001) {
      const typ = wW;
      const sHip = seatHip, sZ = -0.04;
      hipY += (sHip - hipY) * wS;
      hipZ += (sZ - hipZ) * wS;
      hipRoll *= 1 - wS;
      tPitch += ((0.08 + 0.06 * typ + 0.008 * breath) - tPitch) * wS;
      tYaw *= 1 - wS;
      for (let i = 0; i < 2; i++) {
        const sideSpread = legs[i].side * 0.06;
        legA[i] += (-Math.PI / 2 - legA[i]) * wS;
        kneeA[i] += (Math.PI / 2 - kneeA[i]) * wS;
        legs[i].thigh.rotation.z = sideSpread * wS;
      }
      for (let i = 0; i < 2; i++) {
        const s = arms[i].side;
        const tap = Math.sin(t * 15 + s * 1.3 + st.idleOff);
        const sitP = typ * (-1.28 + 0.03 * tap) + (1 - typ) * -0.32;
        const sitE = typ * (-0.42 + 0.07 * Math.max(0, tap)) + (1 - typ) * -1.05;
        shA[i] += (sitP - shA[i]) * wS;
        elA[i] += (sitE - elA[i]) * wS;
        shYaw[i] += (-s * (typ * 0.32 + (1 - typ) * 0.22) - shYaw[i]) * wS;
        shRoll[i] += (s * 0.12 - shRoll[i]) * wS;
      }
    } else {
      for (const L of legs) L.thigh.rotation.z = 0;
    }

    // ---------------- terapkan ----------------
    hips.position.y = hipY;
    hips.position.z = hipZ;
    hips.rotation.z = hipRoll;
    hips.rotation.y = -tYaw * 0.4;
    torso.rotation.x = tPitch;
    torso.rotation.y = tYaw;
    torso.rotation.z = -hipRoll * 0.8;
    torso.position.y = TORSO_Y + 0.002 * breath * (1 - wM);

    const stretch = 1 + (sitStretch - 1) * wS;
    for (let i = 0; i < 2; i++) {
      const L = legs[i];
      L.thigh.rotation.x = legA[i];
      L.knee.rotation.x = kneeA[i];
      L.shinG.scale.y = stretch;
      L.ankle.position.y = -SHIN * stretch;
      // jaga telapak tetap datar
      L.ankle.rotation.x = -(legA[i] + kneeA[i]) * (1 - wS) * 0.8;
    }
    for (let i = 0; i < 2; i++) {
      const A = arms[i];
      A.sh.rotation.x = shA[i];
      A.sh.rotation.y = shYaw[i];
      A.sh.rotation.z = shRoll[i];
      A.elbow.rotation.x = elA[i];
    }

    // kepala: lihat-lihat saat idle, mengangguk saat bicara, menunduk sedikit saat mengetik
    const look = (1 - wM) * (1 - wW * 0.8);
    const nod = wT * (0.07 * Math.sin(t * 6.5) + 0.03);
    neck.rotation.x = nod + wW * 0.06 - tPitch * 0.6 + wM * 0.02;
    neck.rotation.y = look * 0.28 * Math.sin(T * 0.31) * Math.sin(T * 0.13 + 1) + wT * 0.06 * Math.sin(t * 2.1);
    neck.rotation.z = look * 0.04 * Math.sin(T * 0.47) - hipRoll * 0.3;

    // mulut bergerak saat bicara
    const mo = wT * (0.5 + 0.5 * Math.sin(t * 17)) * (0.6 + 0.4 * Math.sin(t * 5.3));
    mouthG.scale.set(1, 1 + mo * 1.6, 1);

    // kedip
    const bt = (T * 1.0) % 4.3;
    const blink = bt < 0.13 ? 0.12 : 1;
    eyes[0].scale.y = blink;
    eyes[1].scale.y = blink;

    if (pony) {
      pony.rotation.x = 0.15 + wM * 0.12 * Math.cos(2 * ph) + 0.03 * Math.sin(T * 1.3);
      pony.rotation.z = wM * 0.15 * sp;
    }
  }

  // tanpa animasi pertama -> pose berdiri
  update(0, 0, {});

  return { group, headHeight, update };
}

// Untuk debugging / statistik
export function characterTriangles(group) {
  let n = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      const g = o.geometry;
      n += (g.index ? g.index.count : g.attributes.position.count) / 3;
    }
  });
  return n;
}

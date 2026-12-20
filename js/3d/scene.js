// Scene 3D: renderer, kamera, cahaya, lantai, dinding, jendela, dan lampu plafon.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { walls, furn, lightStrips } from '../world.js';
import { ROOMS } from '../data.js';
import { buildFurniture } from './furniture.js';

export const X = (px) => px / 100 - 7;
export const Z = (py) => py / 100 - 4.5;
export const toPx = (x, z) => ({ x: (x + 7) * 100, y: (z + 4.5) * 100 });

// ---------- Tekstur lantai (digambar sekali, resolusi tinggi) ----------
function tex(w, h, draw, repeat = null) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
function noise(ctx, w, h, a, n = 9000) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }
}

const FLOORS = {
  epoxy: () => tex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#8a9098'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      const g = ctx.createRadialGradient(Math.random() * w, Math.random() * h, 0, Math.random() * w, Math.random() * h, 260);
      g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
    noise(ctx, w, h, 0.035, 30000);
  }, [3, 3]),
  wood: () => tex(1024, 1024, (ctx, w, h) => {
    const plankH = 64;
    for (let y = 0, r = 0; y < h; y += plankH, r++) {
      for (let x = -((r * 173) % 400); x < w; x += 400) {
        const l = 52 + Math.random() * 10;
        ctx.fillStyle = `hsl(32, 32%, ${l}%)`; ctx.fillRect(x, y, 400, plankH);
        ctx.strokeStyle = 'rgba(90,60,35,0.12)';
        for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.moveTo(x, y + 8 + k * 9 + Math.random() * 4); ctx.bezierCurveTo(x + 120, y + Math.random() * plankH, x + 260, y + Math.random() * plankH, x + 400, y + 8 + k * 9); ctx.stroke(); }
        ctx.fillStyle = 'rgba(60,40,25,0.35)'; ctx.fillRect(x, y, 2, plankH);
      }
      ctx.fillStyle = 'rgba(60,40,25,0.35)'; ctx.fillRect(0, y, w, 2);
    }
  }, [2, 2]),
  tiles: () => tex(512, 512, (ctx, w, h) => {
    const s = 128;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      ctx.fillStyle = ((x + y) / s) % 2 ? '#ebe8e2' : '#d8d3ca'; ctx.fillRect(x, y, s, s);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += s) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    noise(ctx, w, h, 0.03, 4000);
  }, [5, 5]),
  server: () => tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#596069'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 3;
    for (let i = 0; i <= w; i += 128) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    for (let y = 20; y < h; y += 128) for (let x = 20; x < w; x += 128) for (let k = 0; k < 4; k++) ctx.fillRect(x + k * 24, y + 40, 10, 10);
  }, [6, 5]),
  carpet: (base) => tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 0.06, 40000);
  }, [4, 4]),
  marble: () => tex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#ecebe8'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(120,120,125,0.18)';
    for (let i = 0; i < 26; i++) {
      ctx.lineWidth = 0.5 + Math.random() * 2;
      ctx.beginPath(); let x = Math.random() * w, y = 0; ctx.moveTo(x, y);
      while (y < h) { x += (Math.random() - 0.5) * 90; y += 40 + Math.random() * 50; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.08)'; ctx.lineWidth = 2;
    for (let i = 0; i <= w; i += 256) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, h); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(w, i); ctx.stroke(); }
  }, [1.5, 1.5]),
  grey: () => tex(512, 512, (ctx, w, h) => { ctx.fillStyle = '#9ca2aa'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 0.03, 8000); }, [3, 3]),
};
const ROOM_FLOOR = {
  ketua: ['wood', 0.55], rapat: ['carpet:#8c939b', 0.95], fokus: ['carpet:#858c95', 0.95], server: ['server', 0.6],
  lounge: ['carpet:#a39c93', 0.95], lobby: ['marble', 0.25], kerja: ['epoxy', 0.28], pantry: ['tiles', 0.35],
  training: ['carpet:#958f87', 0.95],
};

function labelTexture(text, icon) {
  return tex(1024, 160, (ctx, w, h) => {
    ctx.font = '700 72px Inter, system-ui, sans-serif';
    const t = `${icon}  ${text.toUpperCase()}`;
    const tw = Math.min(w - 20, ctx.measureText(t).width + 80);
    ctx.fillStyle = 'rgba(25,27,31,0.55)';
    ctx.beginPath(); ctx.roundRect(4, 20, tw, 120, 60); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
    ctx.fillText(t, 44, 82);
  });
}

function skyTexture() {
  return tex(2048, 1024, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#8fc6ec'); g.addColorStop(0.55, '#cfe7f5'); g.addColorStop(1, '#eef3f2');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    // gedung-gedung kota di kejauhan
    for (let layer = 0; layer < 3; layer++) {
      const base = h * (0.62 + layer * 0.12);
      ctx.fillStyle = ['#b8cad8', '#9fb2c2', '#7f93a5'][layer];
      for (let x = -20; x < w;) {
        const bw = 60 + Math.random() * 120, bh = 120 + Math.random() * (360 - layer * 80);
        ctx.fillRect(x, base - bh, bw, bh + 400);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (let wy = base - bh + 14; wy < base; wy += 22) for (let wx = x + 8; wx < x + bw - 8; wx += 16) if (Math.random() < 0.6) ctx.fillRect(wx, wy, 8, 10);
        ctx.fillStyle = ['#b8cad8', '#9fb2c2', '#7f93a5'][layer];
        x += bw + 6 + Math.random() * 20;
      }
    }
    // pepohonan
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = ['#5c9a5a', '#4b8a4b', '#6daa64'][i % 3];
      ctx.beginPath(); ctx.arc(Math.random() * w, h - 40 + Math.random() * 30, 30 + Math.random() * 30, 0, Math.PI * 2); ctx.fill();
    }
  });
}

export function createScene(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  container.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#1a1c20');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;

  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
  camera.position.set(0, 13, 7.6);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0, -0.35);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = 3;
  controls.maxDistance = 24;
  controls.maxPolarAngle = 1.32;
  controls.screenSpacePanning = false;
  controls.update();

  // ---------- Cahaya ----------
  scene.add(new THREE.HemisphereLight('#ffffff', '#7d838b', 1.1));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
  sun.position.set(-12, 11, 4);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 1, far: 40 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.6);
  fill.position.set(8, 10, 10);
  scene.add(fill);

  const world = new THREE.Group();
  scene.add(world);

  // ---------- Lantai ----------
  const base = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ color: '#2a2d33', roughness: 1 }));
  base.rotation.x = -Math.PI / 2; base.position.y = -0.02; base.receiveShadow = true;
  world.add(base);
  const texCache = {};
  for (const r of ROOMS) {
    const [kind, rough] = ROOM_FLOOR[r.id];
    let map = texCache[kind];
    if (!map) {
      map = kind.startsWith('carpet:') ? FLOORS.carpet(kind.split(':')[1]) : FLOORS[kind]();
      texCache[kind] = map;
    }
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(r.w / 100, r.h / 100),
      new THREE.MeshStandardMaterial({ map, roughness: rough, metalness: 0 }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(X(r.x + r.w / 2), 0, Z(r.y + r.h / 2));
    m.receiveShadow = true;
    m.userData.room = r;
    world.add(m);
    // label ruangan di lantai
    const lt = labelTexture(r.name, r.icon);
    const lbl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.3), new THREE.MeshBasicMaterial({ map: lt, transparent: true, depthWrite: false }));
    lbl.rotation.x = -Math.PI / 2;
    let lx = r.x + 105, ly = r.y + r.h - 20;
    if (r.id === 'kerja') { lx = r.x + 120; ly = r.y + 22; }
    if (r.id === 'training') ly = r.y + 30;
    if (r.id === 'lobby') { lx = r.x + 120; ly = r.y + r.h - 18; }
    if (r.id === 'lounge') { lx = r.x + 120; ly = r.y + r.h - 22; }
    lbl.position.set(X(lx), 0.006, Z(ly));
    lbl.renderOrder = 1;
    world.add(lbl);
  }

  // ---------- Dinding ----------
  const wallMat = new THREE.MeshStandardMaterial({ color: '#e4e4e2', roughness: 0.85 });
  const wallTopMat = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.6 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#cfe8f3', roughness: 0.05, metalness: 0, transmission: 0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#d9dde2', roughness: 0.3, metalness: 0.6 });
  const frostMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const addBox = (mat, cx, cy, cz, sx, sy, sz, shadow = true) => {
    const m = new THREE.Mesh(box, mat);
    m.position.set(cx, cy, cz); m.scale.set(sx, sy, sz);
    m.castShadow = shadow; m.receiveShadow = true;
    world.add(m); return m;
  };
  for (const w of walls) {
    const cx = X(w.x + w.w / 2), cz = Z(w.y + w.h / 2), sx = w.w / 100, sz = w.h / 100;
    const outerBack = w.y <= 6 && w.h <= 10;
    const outerRight = w.x >= 1384;
    const outerFront = w.y >= 884;
    if (w.type === 'window') {
      // dinding kaca penuh dengan rangka
      addBox(frameMat, cx, 0.03, cz, sx + 0.04, 0.06, sz);
      addBox(frameMat, cx, 2.8, cz, sx + 0.04, 0.08, sz);
      const g = new THREE.Mesh(box, glassMat); g.position.set(cx, 1.4, cz); g.scale.set(0.02, 2.8, sz); world.add(g);
      for (let zz = w.y; zz <= w.y + w.h; zz += 75) addBox(frameMat, cx, 1.4, Z(zz), 0.08, 2.8, 0.05);
      continue;
    }
    if (w.type === 'glass') {
      const hgt = 2.3;
      const g = new THREE.Mesh(box, glassMat); g.position.set(cx, hgt / 2, cz); g.scale.set(Math.max(sx, 0.02), hgt, Math.max(sz, 0.02)); g.renderOrder = 2; world.add(g);
      const horiz = sx > sz;
      // pita frosted di tengah + rangka atas/bawah
      const fb = new THREE.Mesh(box, frostMat); fb.position.set(cx, 1.05, cz); fb.scale.set(horiz ? sx : 0.025, 0.12, horiz ? 0.025 : sz); fb.renderOrder = 3; world.add(fb);
      addBox(frameMat, cx, 0.03, cz, horiz ? sx : 0.06, 0.06, horiz ? 0.06 : sz, false);
      addBox(frameMat, cx, hgt, cz, horiz ? sx : 0.06, 0.05, horiz ? 0.06 : sz, false);
      const len = horiz ? sx : sz;
      const n = Math.max(1, Math.round(len / 1.2));
      for (let i = 0; i <= n; i++) {
        const t = -len / 2 + (len * i) / n;
        addBox(frameMat, horiz ? cx + t : cx, hgt / 2, horiz ? cz : cz + t, 0.04, hgt, 0.04, false);
      }
      continue;
    }
    // dinding solid: dinding luar belakang & kanan tinggi, sisanya setengah (gaya potongan)
    const hgt = outerBack || outerRight ? 2.8 : outerFront ? 0.35 : 1.15;
    addBox(wallMat, cx, hgt / 2, cz, sx, hgt, sz);
    addBox(wallTopMat, cx, hgt + 0.01, cz, sx + 0.005, 0.02, sz + 0.005, false);
  }
  // Pintu kaca utama di lobi
  const door = new THREE.Mesh(box, glassMat); door.position.set(X(160), 0.18, Z(889)); door.scale.set(1, 0.35, 0.03); world.add(door);

  // Lukisan di dinding belakang (seperti di foto referensi)
  const artColors = [['#e8832a', '#2f3b52'], ['#f2c14e', '#ffffff'], ['#c2410c', '#9fb2c2'], ['#2f3b52', '#e8832a']];
  const artAt = [[60, 1.75], [250, 1.75], [740, 1.8], [900, 1.8], [1180, 1.8]];
  artAt.forEach(([px, y], i) => {
    const [a, b] = artColors[i % artColors.length];
    const t = tex(256, 320, (ctx, w, h) => {
      ctx.fillStyle = '#fafafa'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f0efe9'; ctx.fillRect(20, 20, w - 40, h - 40);
      for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? a : b; ctx.beginPath(); ctx.arc(40 + Math.random() * (w - 80), 50 + Math.random() * (h - 100), 20 + Math.random() * 50, 0, Math.PI * 2); ctx.fill(); }
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.62), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    p.position.set(X(px), y, Z(16) + 0.006);
    world.add(p);
  });

  // ---------- Lampu panjang di plafon ----------
  const stripMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fffaf0', emissiveIntensity: 2.2 });
  const housingMat = new THREE.MeshStandardMaterial({ color: '#cfd3d8', roughness: 0.4, metalness: 0.5 });
  const cableMat = new THREE.MeshBasicMaterial({ color: '#555' });
  const ceiling = new THREE.Group();
  world.add(ceiling);
  for (const s of lightStrips) {
    const len = (s.x2 - s.x1) / 100, cx = X((s.x1 + s.x2) / 2), cz = Z(s.y);
    const housing = new THREE.Mesh(box, housingMat); housing.position.set(cx, 2.98, cz); housing.scale.set(len, 0.05, 0.1); ceiling.add(housing);
    const strip = new THREE.Mesh(box, stripMat); strip.position.set(cx, 2.95, cz); strip.scale.set(len - 0.04, 0.012, 0.07); ceiling.add(strip);
    for (const dx of [-len / 2 + 0.2, len / 2 - 0.2]) {
      const c = new THREE.Mesh(box, cableMat); c.position.set(cx + dx, 3.4, cz); c.scale.set(0.008, 0.85, 0.008); ceiling.add(c);
    }
    // genangan cahaya di lantai
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.4), new THREE.MeshBasicMaterial({
      map: tex(64, 128, (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,250,235,0)'); g.addColorStop(0.5, 'rgba(255,250,235,0.16)'); g.addColorStop(1, 'rgba(255,250,235,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); }),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(cx, 0.004, cz); world.add(pool);
  }

  // ---------- Pemandangan luar jendela ----------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: skyTexture() }));
  sky.position.set(X(6) - 7, 4.5, 0); sky.rotation.y = Math.PI / 2;
  world.add(sky);
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(7, 26), new THREE.MeshStandardMaterial({ color: '#7fae6b', roughness: 1 }));
  lawn.rotation.x = -Math.PI / 2; lawn.position.set(X(6) - 3.5, -0.01, 0); lawn.receiveShadow = true;
  world.add(lawn);

  // ---------- Furnitur ----------
  const fur = buildFurniture(furn);
  world.add(fur.group);

  // Sorotan ruangan (hover / klik fasilitas)
  const hl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#e8832a', transparent: true, opacity: 0.16, depthWrite: false }));
  hl.rotation.x = -Math.PI / 2; hl.position.y = 0.01; hl.visible = false; hl.renderOrder = 4;
  world.add(hl);
  const hlEdge = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)]),
    new THREE.LineBasicMaterial({ color: '#e8832a' }),
  );
  hlEdge.position.y = 0.015; hlEdge.visible = false;
  world.add(hlEdge);
  function highlight(room) {
    hl.visible = hlEdge.visible = !!room;
    if (!room) return;
    hl.position.x = hlEdge.position.x = X(room.x + room.w / 2);
    hl.position.z = hlEdge.position.z = Z(room.y + room.h / 2);
    hl.scale.set(room.w / 100, room.h / 100, 1);
    hlEdge.scale.set(room.w / 100, 1, room.h / 100);
  }

  function resize() {
    const r = container.getBoundingClientRect();
    renderer.setSize(r.width, r.height);
    camera.aspect = r.width / r.height;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(container);
  resize();

  // Batasi kamera supaya tetap di sekitar kantor
  controls.addEventListener('change', () => {
    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -7, 7);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -4.5, 4.5);
    controls.target.y = 0;
  });

  return { renderer, scene, camera, controls, world, furniture: fur, highlight, ceiling };
}

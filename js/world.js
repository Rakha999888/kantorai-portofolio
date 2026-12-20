// Denah kantor: dinding, furnitur, kursi, titik tujuan, dan grid jalan.
export const W = 1400;
export const H = 900;
export const CELL = 10;
export const GW = W / CELL;
export const GH = H / CELL;

export const PAL = {
  floor: '#868c94',
  floorDark: '#767c84',
  wall: '#dcdde0',
  wallTop: '#f3f3f4',
  wallEdge: '#a9acb1',
  orange: '#e8832a',
  orangeDark: '#c4661a',
  white: '#f8f8f6',
  desk: '#f6f6f3',
  deskEdge: '#cfd0cc',
  charcoal: '#2a2d33',
  glass: 'rgba(190,225,240,0.45)',
};

// ---------- Dinding ----------
export const walls = [];
const R = (x, y, w, h, type = 'wall') => walls.push({ x, y, w, h, type });
function hwall(x1, x2, y, type, gaps = [], t = 10) {
  let cur = x1;
  for (const [a, b] of gaps) { if (a > cur) R(cur, y, a - cur, t, type); cur = b; }
  if (x2 > cur) R(cur, y, x2 - cur, t, type);
}
function vwall(y1, y2, x, type, gaps = [], t = 8) {
  let cur = y1;
  for (const [a, b] of gaps) { if (a > cur) R(x, cur, t, a - cur, type); cur = b; }
  if (y2 > cur) R(x, cur, t, y2 - cur, type);
}

// Dinding luar
R(6, 6, 1388, 10);
R(1384, 6, 10, 888);
hwall(6, 1394, 884, 'wall', [[110, 210]]);
R(6, 6, 10, 888, 'window');
// Baris ruangan atas
hwall(16, 330, 260, 'glass', [[150, 210]]);
vwall(16, 270, 330, 'wall');
hwall(338, 700, 260, 'glass', [[490, 550]]);
vwall(16, 270, 700, 'wall');
hwall(708, 1060, 260, 'glass', [[745, 790], [862, 907], [979, 1024]]);
vwall(16, 260, 825, 'glass', [], 6);
vwall(16, 260, 942, 'glass', [], 6);
vwall(16, 270, 1060, 'wall', [], 10);
hwall(1070, 1384, 260, 'wall', [[1190, 1250]]);
// Kolom kanan
vwall(270, 884, 1100, 'wall', [[380, 440], [700, 760]], 10);
hwall(1110, 1384, 560, 'wall');
// Kolom kiri
vwall(270, 588, 290, 'glass', [[400, 460]]);
hwall(16, 298, 580, 'wall', [], 8);

// ---------- Furnitur ----------
export const furn = [];
const F = (o) => { furn.push(o); return o; };

// Kursi & titik duduk
export const seats = {};
export const meetingSeats = [];

function chair(x, y, back = 'n', exec = false) {
  F({ kind: 'chair', x, y, back, exec });
  return { x, y, back };
}

// Ruang Ketua
F({ kind: 'shelf', x: 40, y: 20, w: 100, h: 16, solid: true });
F({ kind: 'award', x: 210, y: 20, w: 100, h: 16, solid: true });
F({ kind: 'desk', x: 95, y: 92, w: 170, h: 44, solid: true, monitors: [[180, 100, 's']], exec: true });
seats.ketua = chair(180, 70, 'n', true);
chair(150, 162, 's');
chair(210, 162, 's');
F({ kind: 'sofa', x: 22, y: 165, w: 32, h: 80, solid: true, dir: 'e' });
F({ kind: 'rtable', x: 66, y: 188, w: 36, h: 34, solid: true });
F({ kind: 'plant', x: 305, y: 45, r: 15, solid: true });
F({ kind: 'plant', x: 305, y: 235, r: 13, solid: true });
export const spots = {
  briefing: [{ x: 168, y: 205 }, { x: 196, y: 210 }, { x: 140, y: 215 }],
  ketuaStand: { x: 240, y: 70 },
};

// Ruang Rapat
F({ kind: 'screen', x: 460, y: 18, w: 120, h: 8, solid: true, id: 'rapat' });
F({ kind: 'table', x: 410, y: 95, w: 220, h: 78, solid: true });
for (const x of [445, 495, 545, 595]) meetingSeats.push(chair(x, 78, 'n'));
for (const x of [445, 495, 545, 595]) meetingSeats.push(chair(x, 190, 's'));
meetingSeats.push(chair(392, 134, 'w'));
meetingSeats.push(chair(648, 134, 'e'));
spots.presenter = { x: 520, y: 60 };
F({ kind: 'plant', x: 358, y: 38, r: 13, solid: true });
F({ kind: 'plant', x: 680, y: 238, r: 12, solid: true });

// Ruang Fokus (3 bilik)
export const podSeats = [];
for (const [x1, x2] of [[708, 825], [831, 942], [948, 1060]]) {
  const cx = (x1 + x2) / 2;
  F({ kind: 'desk', x: cx - 38, y: 24, w: 76, h: 30, solid: true, monitors: [[cx, 30, 's']] });
  podSeats.push(chair(cx, 74, 'n'));
  F({ kind: 'plant', x: x2 - 18, y: 236, r: 9, solid: true });
  F({ kind: 'lamp', x: x1 + 16, y: 40 });
}

// Ruang Server
for (const y of [34, 92, 150]) F({ kind: 'rack', x: 1090, y, w: 196, h: 26, solid: true });
F({ kind: 'desk', x: 1306, y: 60, w: 70, h: 36, solid: true, monitors: [[1328, 66, 's'], [1356, 66, 's']] });
seats.server = chair(1342, 116, 's');
F({ kind: 'ac', x: 1310, y: 210, w: 66, h: 40, solid: true });

// Pantry
F({ kind: 'counter', x: 1342, y: 282, w: 36, h: 210, solid: true });
F({ kind: 'fridge', x: 1290, y: 278, w: 42, h: 32, solid: true });
F({ kind: 'coffee', x: 1352, y: 360 });
F({ kind: 'sink', x: 1352, y: 440 });
for (const [x, y] of [[1180, 340], [1180, 480], [1270, 490]]) {
  F({ kind: 'roundtable', x, y, r: 20, solid: true });
  for (const a of [0, Math.PI]) F({ kind: 'stool', x: x + Math.cos(a) * 32, y: y + Math.sin(a) * 32 });
}
spots.coffee = [{ x: 1318, y: 372 }, { x: 1318, y: 405 }];
spots.pantry = [{ x: 1148, y: 340 }, { x: 1212, y: 340 }, { x: 1148, y: 480 }, { x: 1238, y: 490 }, { x: 1302, y: 490 }];

// Perpustakaan & Training
F({ kind: 'screen', x: 1170, y: 572, w: 150, h: 8, solid: true, id: 'training' });
F({ kind: 'shelf', x: 1352, y: 600, w: 26, h: 270, solid: true, vertical: true });
F({ kind: 'shelf', x: 1130, y: 862, w: 200, h: 18, solid: true });
export const trainSeats = [];
for (const y of [630, 700, 770]) {
  F({ kind: 'table', x: 1150, y, w: 160, h: 16, solid: true });
  for (const x of [1180, 1230, 1280]) trainSeats.push(chair(x, y + 34, 's'));
}

// Lounge
F({ kind: 'rug', x: 40, y: 300, w: 180, h: 130, color: '#d9772a' });
F({ kind: 'sofa', x: 22, y: 288, w: 30, h: 130, solid: true, dir: 'e' });
F({ kind: 'sofa', x: 52, y: 288, w: 120, h: 30, solid: true, dir: 's' });
F({ kind: 'rtable', x: 85, y: 345, w: 60, h: 38, solid: true });
F({ kind: 'beanbag', x: 225, y: 330, r: 15, solid: true, color: '#e8832a' });
F({ kind: 'beanbag', x: 250, y: 375, r: 15, solid: true, color: '#9ca3af' });
F({ kind: 'pingpong', x: 105, y: 478, w: 110, h: 58, solid: true });
F({ kind: 'plant', x: 268, y: 290, r: 13, solid: true });
F({ kind: 'plant', x: 34, y: 558, r: 13, solid: true });
spots.lounge = [{ x: 70, y: 410 }, { x: 160, y: 335 }, { x: 205, y: 395 }];
spots.pingpong = [{ x: 88, y: 507 }, { x: 232, y: 507 }];

// Lobi
F({ kind: 'logo', x: 160, y: 790 });
F({ kind: 'reception', x: 85, y: 640, w: 160, h: 34, solid: true });
seats.lobby = chair(165, 620, 'n');
F({ kind: 'sofa', x: 250, y: 720, w: 30, h: 100, solid: true, dir: 'w' });
F({ kind: 'plant', x: 34, y: 860, r: 14, solid: true });
F({ kind: 'plant', x: 270, y: 862, r: 13, solid: true });
F({ kind: 'plant', x: 34, y: 610, r: 12, solid: true });
spots.entrance = { x: 160, y: 875 };
spots.lobbyWait = [{ x: 228, y: 740 }, { x: 228, y: 790 }];

// Area kerja terbuka: 6 klaster x 4 kursi
const wsSeats = [];
for (const cy of [400, 620]) {
  for (const cx of [440, 660, 880]) {
    F({ kind: 'desk', x: cx - 80, y: cy - 40, w: 160, h: 36, solid: true,
        monitors: [[cx - 40, cy - 12, 'n'], [cx + 40, cy - 12, 'n']] });
    F({ kind: 'partition', x: cx - 82, y: cy - 4, w: 164, h: 8, solid: true });
    F({ kind: 'desk', x: cx - 80, y: cy + 4, w: 160, h: 36, solid: true,
        monitors: [[cx - 40, cy + 12, 's'], [cx + 40, cy + 12, 's']] });
    F({ kind: 'pot', x: cx, y: cy - 22 });
    wsSeats.push(chair(cx - 40, cy - 58, 'n'));
    wsSeats.push(chair(cx + 40, cy - 58, 'n'));
    wsSeats.push(chair(cx - 40, cy + 58, 's'));
    wsSeats.push(chair(cx + 40, cy + 58, 's'));
  }
}
wsSeats.forEach((s, i) => { seats['ws' + i] = s; });
F({ kind: 'kanban', x: 1050, y: 470, w: 34, h: 130, solid: true });
F({ kind: 'printer', x: 1046, y: 290, w: 40, h: 30, solid: true });
F({ kind: 'locker', x: 700, y: 852, w: 220, h: 26, solid: true });
F({ kind: 'table', x: 400, y: 780, w: 200, h: 44, solid: true });
for (const x of [430, 480, 520, 570]) { chair(x, 764, 'n'); chair(x, 840, 's'); }
for (const [x, y, r] of [[318, 290, 14], [318, 862, 14], [1080, 862, 14], [990, 862, 12], [1080, 700, 11]]) {
  F({ kind: 'plant', x, y, r, solid: true });
}
spots.kanban = [{ x: 1028, y: 500 }, { x: 1028, y: 560 }];
spots.printer = { x: 1066, y: 340 };

// Lampu panjang di langit-langit (dipantulkan ke lantai)
export const lightStrips = [
  { x1: 330, x2: 1070, y: 300 }, { x1: 330, x2: 1070, y: 510 }, { x1: 330, x2: 1070, y: 730 },
  { x1: 360, x2: 680, y: 140 }, { x1: 40, x2: 270, y: 450 }, { x1: 1130, x2: 1360, y: 420 },
];

// ---------- Grid jalan ----------
export const grid = new Uint8Array(GW * GH);
(function buildGrid() {
  const PAD = 7;
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const px = gx * CELL + CELL / 2, py = gy * CELL + CELL / 2;
      let blocked = false;
      for (const w of walls) {
        if (px > w.x - PAD && px < w.x + w.w + PAD && py > w.y - PAD && py < w.y + w.h + PAD) { blocked = true; break; }
      }
      if (!blocked) {
        for (const f of furn) {
          if (!f.solid) continue;
          if (f.r !== undefined && f.w === undefined) {
            if (Math.hypot(px - f.x, py - f.y) < f.r + PAD) { blocked = true; break; }
          } else if (px > f.x - PAD && px < f.x + f.w + PAD && py > f.y - PAD && py < f.y + f.h + PAD) {
            blocked = true; break;
          }
        }
      }
      grid[gy * GW + gx] = blocked ? 1 : 0;
    }
  }
})();

const free = (gx, gy) => gx >= 0 && gy >= 0 && gx < GW && gy < GH && grid[gy * GW + gx] === 0;

function nearestFree(gx, gy) {
  if (free(gx, gy)) return [gx, gy];
  for (let r = 1; r < 12; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && free(gx + dx, gy + dy)) return [gx + dx, gy + dy];
    }
  }
  return [gx, gy];
}

// A* 8 arah tanpa memotong sudut
export function findPath(x0, y0, x1, y1) {
  const [sx, sy] = nearestFree(Math.floor(x0 / CELL), Math.floor(y0 / CELL));
  const [tx, ty] = nearestFree(Math.floor(x1 / CELL), Math.floor(y1 / CELL));
  const N = GW * GH;
  const g = new Float32Array(N).fill(Infinity);
  const came = new Int32Array(N).fill(-1);
  const closed = new Uint8Array(N);
  const start = sy * GW + sx, goal = ty * GW + tx;
  const heap = [];
  const push = (i, f) => {
    heap.push([f, i]);
    let k = heap.length - 1;
    while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last; let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top;
  };
  const h = (i) => { const dx = Math.abs(i % GW - tx), dy = Math.abs(((i / GW) | 0) - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
  g[start] = 0; push(start, h(start));
  while (heap.length) {
    const [, cur] = pop();
    if (cur === goal) break;
    if (closed[cur]) continue;
    closed[cur] = 1;
    const cx = cur % GW, cy = (cur / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue;
      const ni = ny * GW + nx;
      const ng = g[cur] + (dx && dy ? 1.414 : 1);
      if (ng < g[ni]) { g[ni] = ng; came[ni] = cur; push(ni, ng + h(ni)); }
    }
  }
  const pts = [];
  if (start !== goal && came[goal] === -1) return [{ x: x1, y: y1 }];
  for (let i = goal; i !== -1 && i !== start; i = came[i]) {
    pts.push({ x: (i % GW) * CELL + CELL / 2, y: ((i / GW) | 0) * CELL + CELL / 2 });
  }
  pts.reverse();
  // Rapikan: buang titik yang segaris
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = out[out.length - 1], b = pts[i], c = pts[i + 1];
    if (a && c && (b.x - a.x) * (c.y - b.y) === (b.y - a.y) * (c.x - b.x)) continue;
    out.push(b);
  }
  out.push({ x: x1, y: y1 });
  return out;
}

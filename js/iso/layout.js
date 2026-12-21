// Peta kampus Kantor AI, tampak isometrik (ala game strategi/open world).
// Koordinat grid: gx ke timur (layar: kanan-bawah), gy ke selatan (layar: kiri-bawah).
// Utara = -gy (layar: kanan-atas), Barat = -gx (layar: kiri-atas). Kiblat = barat (arah 'nw').

export const GRID = { w: 40, h: 40 };
export const TILE = { w: 64, h: 32 };          // ukuran ubin di layar pada zoom 1
export const SIZES = {
  characterHeight: 56,  // tinggi karakter berdiri (px layar)
  chairSeat: 14,        // tinggi dudukan kursi dari tanah (px layar)
  deskTop: 22,          // tinggi permukaan meja (px layar)
  wallHeight: 18,       // dinding rendah ala benteng
};

// Proyeksi grid -> layar (titik pusat ubin, di permukaan tanah)
export const toScreen = (gx, gy) => ({ x: (gx - gy) * TILE.w / 2, y: (gx + gy) * TILE.h / 2 });
export const toGrid = (sx, sy) => ({ gx: sy / TILE.h + sx / TILE.w, gy: sy / TILE.h - sx / TILE.w });

// Arah hadap: 'se' (+gx), 'sw' (+gy), 'nw' (-gx), 'ne' (-gy)
export const DIRS = { se: [1, 0], sw: [0, 1], nw: [-1, 0], ne: [0, -1] };

// ---------- Zona ----------
// x1,y1 inklusif; x2,y2 eksklusif. floor = jenis lantai.
export const ZONES = [
  { id: 'kantor', name: 'Kantor Utama', icon: '💻', x1: 5, y1: 5, x2: 17, y2: 15, floor: 'wood', walls: true,
    doors: [[10, 14], [11, 14], [16, 9], [16, 10]], desc: 'Meja kerja putih dengan kursi oranye, meja besar Budi, papan kanban, dan dispenser air.' },
  { id: 'rapat', name: 'Ruang Rapat', icon: '📊', x1: 5, y1: 17, x2: 13, y2: 24, floor: 'carpet', walls: true,
    doors: [[8, 17], [9, 17]], desc: 'Meja rapat panjang dan layar presentasi untuk briefing pagi.' },
  { id: 'toilet', name: 'Toilet', icon: '🚻', x1: 18, y1: 2, x2: 23, y2: 7, floor: 'tile', walls: true,
    doors: [[20, 6]], desc: 'Toilet bersih dengan wastafel.' },
  { id: 'mushola', name: 'Mushola', icon: '🕌', x1: 24, y1: 5, x2: 34, y2: 13, floor: 'prayer', walls: true,
    doors: [[30, 12], [31, 12]], desc: 'Karpet sajadah menghadap kiblat (barat), mihrab, rak Al-Qur\'an, dan jam waktu sholat.' },
  { id: 'wudhu', name: 'Tempat Wudhu', icon: '💧', x1: 24, y1: 13, x2: 29, y2: 15, floor: 'tile', walls: false,
    desc: 'Deretan keran wudhu di sisi mushola.' },
  { id: 'kantin', name: 'Kantin & Pantry', icon: '🍱', x1: 24, y1: 18, x2: 34, y2: 27, floor: 'tile', walls: true,
    doors: [[27, 18], [28, 18], [24, 21], [24, 22]], desc: 'Prasmanan, mesin kopi, kulkas, dan meja makan bersama.' },
  { id: 'plaza', name: 'Plaza & Menara Jam', icon: '🕰️', x1: 17, y1: 15, x2: 23, y2: 21, floor: 'plaza', walls: false,
    desc: 'Air mancur, menara jam, dan tiang bendera di tengah kampus.' },
  { id: 'taman', name: 'Taman & Gazebo', icon: '🌳', x1: 13, y1: 21, x2: 23, y2: 31, floor: 'grass', walls: false,
    desc: 'Kolam ikan, bangku taman, dan gazebo untuk santai.' },
  { id: 'lapangan', name: 'Lapangan Olahraga', icon: '🏸', x1: 4, y1: 26, x2: 13, y2: 35, floor: 'court', walls: false,
    desc: 'Lapangan bulu tangkis untuk olahraga sore.' },
  { id: 'parkir', name: 'Parkiran', icon: '🚗', x1: 26, y1: 29, x2: 37, y2: 37, floor: 'asphalt', walls: false,
    desc: 'Parkir mobil dan motor karyawan.' },
  { id: 'gerbang', name: 'Gerbang & Pos Satpam', icon: '🛂', x1: 17, y1: 34, x2: 25, y2: 38, floor: 'plaza', walls: false,
    desc: 'Pintu masuk kampus dan mesin absensi sidik jari.' },
];

// ---------- Jalan setapak ----------
export const PATHS = [
  [19, 6, 21, 40],    // jalan utama utara-selatan (x 19..20)
  [3, 15, 36, 17],    // jalan timur-barat (y 15..16)
  [17, 9, 19, 11],    // dari pintu timur kantor
  [30, 13, 32, 15],   // dari pintu mushola
  [27, 17, 29, 18],   // ke pintu kantin
  [21, 22, 24, 23],   // ke pintu barat kantin
  [8, 16, 10, 17],    // ke pintu ruang rapat
  [10, 15, 12, 16],   // dari pintu selatan kantor
  [13, 29, 19, 31],   // taman ke lapangan
  [21, 32, 26, 34],   // ke parkiran
];

// ---------- Furnitur & objek ----------
// kind, gx, gy (pojok ubin terkecil), w, h (jumlah ubin), dir (arah hadap jika relevan), solid
export const OBJECTS = [];
const O = (kind, gx, gy, w = 1, h = 1, extra = {}) => { const o = { kind, gx, gy, w, h, solid: true, ...extra }; OBJECTS.push(o); return o; };

// Kantor Utama
export const DESKS = {};
const staffDesk = (id, gx, gy) => {
  O('desk', gx, gy, 1, 1, { dir: 'nw' });      // monitor menghadap kursi di sisi barat
  // kursi didorong mendekat ke meja supaya tangan sampai ke keyboard;
  // overDepth = kedalaman tepat di depan meja (tangan digambar ulang di atas meja)
  O('chair', gx - 0.66, gy, 1, 1, { dir: 'se', solid: false });
  DESKS[id] = { gx: gx - 0.15, gy: gy + 0.5, dir: 'se', overDepth: gx + gy + 1.01 };
};
staffDesk('d1', 9, 7);
staffDesk('d2', 9, 10);
staffDesk('d3', 13, 7);
staffDesk('d4', 13, 10);
O('bigdesk', 14, 12, 2, 2, { dir: 'nw' });     // meja Lead of Team
// kursi eksekutif di tengah sisi barat meja besar, didorong mendekat ke meja
O('chair', 13.38, 12.35, 1, 1, { dir: 'se', solid: false, exec: true });
DESKS.lead = { gx: 13.9, gy: 12.85, dir: 'se', overDepth: 14 + 12 + 3 + 0.01 };
O('kanban', 6, 6, 2, 1, { dir: 'sw' });
O('dispenser', 15, 6, 1, 1);
O('printer', 6, 13, 1, 1);
O('bookshelf', 11, 6, 1, 1, { dir: 'sw' });
O('plant', 6, 9, 1, 1); O('plant', 15, 9, 1, 1); O('plant', 6, 11, 1, 1);
O('sofa', 7, 13, 2, 1, { dir: 'ne' });

// Ruang Rapat
O('meetingtable', 8, 19, 2, 3);
O('tv', 8, 18, 2, 1, { dir: 'sw', wall: true, solid: false });
export const MEETING_SEATS = [
  { gx: 7.5, gy: 19.5, dir: 'se' }, { gx: 7.5, gy: 21.5, dir: 'se' },
  { gx: 10.5, gy: 19.5, dir: 'nw' }, { gx: 10.5, gy: 21.5, dir: 'nw' },
];
MEETING_SEATS.forEach((s) => O('chair', Math.floor(s.gx), Math.floor(s.gy), 1, 1, { dir: s.dir, solid: false }));
export const PRESENTER = { gx: 8.9, gy: 18.6, dir: 'sw' };
O('plant', 6, 22, 1, 1); O('plant', 11, 18, 1, 1);

// Toilet
O('toiletstall', 18, 3, 2, 2); O('toiletstall', 21, 3, 2, 2); O('sink', 20, 3, 1, 1, { dir: 'sw' });

// Mushola (kiblat ke barat / 'nw')
O('mihrab', 25, 8, 1, 2, { dir: 'se', wall: true });
O('quranshelf', 25, 6, 1, 1);
O('prayerclock', 29, 6, 2, 1, { wall: true, solid: false });
O('lamp', 31, 9, 1, 1, { solid: false });
export const IMAM = { gx: 26.5, gy: 9, dir: 'nw' };
export const MAKMUM = [ { gx: 28, gy: 7.5 }, { gx: 28, gy: 8.5 }, { gx: 28, gy: 9.5 }, { gx: 28, gy: 10.5 } ].map((p) => ({ ...p, dir: 'nw' }));
export const WUDHU = [24.5, 25.5, 26.5, 27.5].map((gx) => ({ gx, gy: 13.6, dir: 'ne' }));
WUDHU.forEach((w) => O('tap', Math.floor(w.gx), 13, 1, 1, { solid: false, dir: 'ne' }));
O('slipperrack', 28, 13, 1, 1);

// Kantin
O('counter', 32, 19, 1, 5, { dir: 'nw' });
O('coffeemachine', 32, 25, 1, 1, { dir: 'nw' });
O('fridge', 32, 24, 1, 1, { dir: 'nw' });
export const BUFFET = [{ gx: 31.4, gy: 20.5, dir: 'se' }, { gx: 31.4, gy: 22.5, dir: 'se' }];
export const COFFEE = [{ gx: 31.4, gy: 25.5, dir: 'se' }];
export const DINING = [];
for (const [tx, ty] of [[27, 21], [29, 24]]) {
  O('roundtable', tx, ty, 1, 1);
  const seats = [{ gx: tx - 0.5, gy: ty + 0.5, dir: 'se' }, { gx: tx + 1.5, gy: ty + 0.5, dir: 'nw' }, { gx: tx + 0.5, gy: ty - 0.5, dir: 'sw' }, { gx: tx + 0.5, gy: ty + 1.5, dir: 'ne' }];
  seats.forEach((s) => { O('stool', Math.floor(s.gx), Math.floor(s.gy), 1, 1, { solid: false }); DINING.push(s); });
}
O('plant', 25, 25, 1, 1); O('vending', 25, 19, 1, 1, { dir: 'se' });

// Plaza
O('fountain', 19, 17, 2, 2);
O('clocktower', 21, 15, 1, 1);
O('flagpole', 17, 19, 1, 1);
O('bench', 22, 19, 1, 1, { dir: 'nw' });
O('lamppost', 17, 15, 1, 1); O('lamppost', 22, 17, 1, 1);

// Taman
O('pond', 15, 24, 3, 3);
O('gazebo', 19, 25, 3, 3, { solid: true }); // pagar, bangku, dan meja tidak bisa ditembus
// masuk dari sisi depan yang terbuka (via), lalu duduk di bangku
export const GAZEBO = [{ gx: 19.7, gy: 26.2, dir: 'se', via: { gx: 19.6, gy: 28.5 } }, { gx: 21.3, gy: 26.8, dir: 'nw', via: { gx: 22.5, gy: 26.9 } }];
export const BENCHES = [{ gx: 14.5, gy: 22.6, dir: 'se' }, { gx: 18.5, gy: 29.4, dir: 'ne' }];
O('bench', 14, 22, 1, 1, { dir: 'se', solid: false });
O('bench', 18, 29, 1, 1, { dir: 'ne', solid: false });
for (const [x, y] of [[13, 21], [22, 22], [13, 27], [16, 28], [22, 29], [15, 32]]) O('tree', x, y, 1, 1);
for (const [x, y] of [[17, 22], [21, 23], [15, 27]]) O('flowerbed', x, y, 1, 1, { solid: false });

// Lapangan
O('court', 5, 27, 7, 5, { solid: false, depth: -100 }); // lapangan rata, selalu di bawah pemain
O('net', 8, 27, 1, 5, { solid: true, depth: 37.5 }); // di antara kedua pemain
export const COURT = [{ gx: 6.5, gy: 29.5, dir: 'se' }, { gx: 10.5, gy: 29.5, dir: 'nw' }];
O('bench', 6, 33, 1, 1, { dir: 'ne', solid: false });

// Parkir & gerbang
for (const [x, y, k] of [[27, 30, 'car'], [29, 30, 'car'], [31, 30, 'car'], [33, 33, 'car'], [27, 34, 'motorbike'], [28, 34, 'motorbike'], [29, 34, 'motorbike']]) O(k, x, y, k === 'car' ? 1 : 1, k === 'car' ? 2 : 1, { dir: 'ne' });
O('gate', 18, 37, 4, 1, { solid: false });
O('guardpost', 22, 35, 2, 2);
O('absen', 21, 35, 1, 1, { dir: 'sw' });
export const ABSEN = { gx: 21.5, gy: 36.4, dir: 'ne' };
export const ENTRANCE = { gx: 19.5, gy: 39.4 };

// Pohon & semak di tepi peta
for (let i = 0; i < 40; i += 2) {
  for (const [x, y] of [[i, 0], [0, i], [39, i], [i, 39]]) {
    if (y === 39 && x >= 17 && x <= 23) continue; // jalan masuk
    if (x === 39 && y >= 37) continue;
    O(i % 4 === 0 ? 'tree' : 'bush', x, y, 1, 1);
  }
}
for (const [x, y] of [[2, 5], [3, 12], [2, 20], [36, 8], [37, 14], [36, 22], [2, 36], [15, 3], [24, 3], [35, 27]]) O('tree', x, y, 1, 1);
O('lamppost', 18, 33, 1, 1); O('lamppost', 23, 26, 1, 1); O('lamppost', 23, 11, 1, 1);

// ---------- Titik aktivitas lain ----------
export const SPOTS = {
  toilet: { gx: 19, gy: 5.3, dir: 'ne' },
  sink: { gx: 20.5, gy: 4.4, dir: 'ne' },
  dispenser: { gx: 15.5, gy: 7.4, dir: 'ne' },
  printer: { gx: 6.5, gy: 12.4, dir: 'sw' },
  kanban: { gx: 6.8, gy: 7.4, dir: 'ne' },
  window: { gx: 17.8, gy: 13 },
  plaza: [{ gx: 18.4, gy: 19.6, dir: 'ne' }, { gx: 21.6, gy: 18.4, dir: 'nw' }],
  pond: { gx: 15.5, gy: 27.6, dir: 'ne' },
};

// ---------- Ubin yang tidak bisa dilewati ----------
export const blocked = new Uint8Array(GRID.w * GRID.h);
export const isWall = new Uint8Array(GRID.w * GRID.h);
(function build() {
  for (const z of ZONES) {
    if (!z.walls) continue;
    for (let x = z.x1; x < z.x2; x++) for (let y = z.y1; y < z.y2; y++) {
      const edge = x === z.x1 || y === z.y1 || x === z.x2 - 1 || y === z.y2 - 1;
      if (!edge) continue;
      if ((z.doors || []).some(([dx, dy]) => dx === x && dy === y)) continue;
      isWall[y * GRID.w + x] = 1;
      blocked[y * GRID.w + x] = 1;
    }
  }
  for (const o of OBJECTS) {
    if (!o.solid) continue;
    for (let x = o.gx; x < o.gx + o.w; x++) for (let y = o.gy; y < o.gy + o.h; y++) {
      if (x >= 0 && y >= 0 && x < GRID.w && y < GRID.h) blocked[y * GRID.w + x] = 1;
    }
  }
})();

export function floorAt(gx, gy) {
  const z = ZONES.find((zz) => gx >= zz.x1 && gx < zz.x2 && gy >= zz.y1 && gy < zz.y2);
  if (z) return z.floor;
  if (PATHS.some(([x1, y1, x2, y2]) => gx >= x1 && gx < x2 && gy >= y1 && gy < y2)) return 'path';
  if (gy >= 38) return 'road';
  return 'grass';
}
export const zoneAt = (gx, gy) => ZONES.find((z) => gx >= z.x1 && gx < z.x2 && gy >= z.y1 && gy < z.y2) || null;

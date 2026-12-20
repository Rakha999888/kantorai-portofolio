// Denah gedung Kantor AI tampak samping (potongan melintang), 4 lantai.
// Satuan "dunia": lebar 1600, tinggi 1060. Sumbu y ke bawah (seperti canvas).

export const W = 1600;
export const H = 1060;

export const BUILDING = { x1: 60, x2: 1540, roofY: 40 };
export const SLAB = 12;          // tebal pelat lantai
export const INTERIOR_H = 228;   // tinggi ruang (dari lantai ke plafon)

// floorY = garis lantai tempat kaki karakter berpijak
export const FLOORS = [
  { level: 0, name: 'Lantai Dasar', floorY: 1000 },
  { level: 1, name: 'Lantai 1', floorY: 760 },
  { level: 2, name: 'Lantai 2', floorY: 520 },
  { level: 3, name: 'Lantai 3', floorY: 280 },
];
export const ceilingY = (level) => FLOORS[level].floorY - INTERIOR_H;

// Ukuran standar (dari garis lantai, ke atas)
export const SIZES = {
  characterHeight: 100, // tinggi karakter berdiri (kaki sampai ujung kepala)
  chairSeat: 40,        // tinggi dudukan kursi
  deskTop: 58,          // tinggi permukaan meja
  tableTop: 54,         // meja makan / meja rapat
  sofaSeat: 34,
};

// Inti gedung: tangga + lift di tengah, ada di semua lantai
export const CORE = { x1: 740, x2: 860, stairBottomX: 752, stairTopX: 848 };

// Ruangan per lantai: x1..x2
export const ROOMS = [
  // Lantai 3
  { id: 'ketua', level: 3, x1: 60, x2: 410, name: 'Ruang Ketua', icon: '👑', desc: 'Kantor Fable 5.2: meja eksekutif, sofa tamu, lemari penghargaan.' },
  { id: 'rapat', level: 3, x1: 410, x2: 740, name: 'Ruang Rapat', icon: '📊', desc: 'Meja rapat panjang dan layar presentasi untuk briefing pagi.' },
  { id: 'mushola', level: 3, x1: 860, x2: 1250, name: 'Mushola', icon: '🕌', desc: 'Karpet sajadah menghadap kiblat, mimbar kecil, rak Al-Qur\'an, dan jam waktu sholat.' },
  { id: 'wudhu', level: 3, x1: 1250, x2: 1400, name: 'Tempat Wudhu', icon: '💧', desc: 'Keran wudhu berjajar dan bangku untuk melepas sepatu.' },
  { id: 'toilet3', level: 3, x1: 1400, x2: 1540, name: 'Toilet', icon: '🚻', desc: 'Toilet dan wastafel.' },
  // Lantai 2
  { id: 'kerjaA', level: 2, x1: 60, x2: 740, name: 'Area Kerja A', icon: '💻', desc: 'Meja putih dengan kursi oranye, monitor ganda, dan lampu panjang.' },
  { id: 'kerjaB', level: 2, x1: 860, x2: 1540, name: 'Area Kerja B', icon: '🖥️', desc: 'Meja kerja tim Engineering dan papan kanban.' },
  // Lantai 1
  { id: 'perpus', level: 1, x1: 60, x2: 400, name: 'Perpustakaan', icon: '📚', desc: 'Rak buku tinggi dan kursi baca.' },
  { id: 'lounge', level: 1, x1: 400, x2: 740, name: 'Lounge', icon: '🛋️', desc: 'Sofa oranye, bean bag, dan meja pingpong.' },
  { id: 'kantin', level: 1, x1: 860, x2: 1540, name: 'Kantin & Pantry', icon: '🍱', desc: 'Konter makanan, mesin kopi, kulkas, dan meja makan bersama.' },
  // Lantai dasar
  { id: 'lobi', level: 0, x1: 60, x2: 520, name: 'Lobi & Resepsionis', icon: '🛎️', desc: 'Pintu masuk, meja resepsionis, mesin absensi, dan sofa tamu.' },
  { id: 'server', level: 0, x1: 520, x2: 740, name: 'Ruang Server', icon: '🗄️', desc: 'Rak server berpendingin dan konsol monitoring.' },
  { id: 'gym', level: 0, x1: 860, x2: 1220, name: 'Pojok Olahraga', icon: '🏋️', desc: 'Treadmill, sepeda statis, dan matras peregangan.' },
  { id: 'klinik', level: 0, x1: 1220, x2: 1380, name: 'Ruang Kesehatan', icon: '🩺', desc: 'Kasur periksa dan kotak P3K.' },
  { id: 'toilet0', level: 0, x1: 1380, x2: 1540, name: 'Toilet', icon: '🚻', desc: 'Toilet dan wastafel.' },
];

// Meja kerja: chairX = posisi kursi (tempat karakter duduk), face = arah hadap (1 = kanan, -1 = kiri).
// Meja berada di sisi hadap kursi, tepi meja ~28 unit dari pusat kursi.
export const DESKS = [
  // Lantai 2, Area Kerja A (hadap kanan)
  { id: 'd0', level: 2, chairX: 120, face: 1 },
  { id: 'd1', level: 2, chairX: 270, face: 1 },
  { id: 'd2', level: 2, chairX: 420, face: 1 },
  { id: 'd3', level: 2, chairX: 570, face: 1 },
  // Lantai 2, Area Kerja B (hadap kanan)
  { id: 'd4', level: 2, chairX: 920, face: 1 },
  { id: 'd5', level: 2, chairX: 1070, face: 1 },
  { id: 'd6', level: 2, chairX: 1220, face: 1 },
  { id: 'd7', level: 2, chairX: 1370, face: 1 },
  // Kursi khusus
  { id: 'ketua', level: 3, chairX: 250, face: -1, exec: true },   // meja ketua di kiri kursi
  { id: 'server', level: 0, chairX: 640, face: 1 },               // konsol server
  { id: 'resepsionis', level: 0, chairX: 300, face: -1 },         // menghadap pintu masuk (kiri)
];

// Titik-titik aktivitas: { level, x, face?, pose? }
// pose = pose karakter saat berada di titik itu (lihat daftar pose di characters).
export const SPOTS = {
  entrance: { level: 0, x: 70 },
  absen: { level: 0, x: 150, face: -1, pose: 'stand' },                  // mesin absensi sidik jari di dinding
  lobbySofa: [{ level: 0, x: 420, face: -1, pose: 'sit' }, { level: 0, x: 470, face: -1, pose: 'sit' }],
  rapatSeats: [430, 480, 530, 580, 630, 680].map((x, i) => ({ level: 3, x, face: i < 3 ? 1 : -1, pose: 'sit' })),
  rapatStand: [{ level: 3, x: 455, face: 1 }, { level: 3, x: 505, face: 1 }, { level: 3, x: 555, face: 1 }, { level: 3, x: 605, face: -1 }, { level: 3, x: 655, face: -1 }],
  presenter: { level: 3, x: 715, face: -1, pose: 'present' },           // di depan layar (layar di dinding kanan ruang rapat)
  ketuaGuest: [{ level: 3, x: 140, face: 1, pose: 'stand' }, { level: 3, x: 175, face: 1, pose: 'stand' }],
  // Mushola: kiblat ke kanan? Kiblat dari Jakarta ke barat laut; di gambar, mihrab ada di sisi kiri mushola (x kecil).
  imam: { level: 3, x: 905, face: -1 },
  shaf: [950, 990, 1030, 1070, 1110, 1150, 1190, 970, 1010, 1050, 1090].map((x) => ({ level: 3, x, face: -1 })),
  wudhu: [1275, 1305, 1335, 1365].map((x) => ({ level: 3, x, face: 1, pose: 'wudhu' })),
  toilet3: { level: 3, x: 1470 },
  toilet0: { level: 0, x: 1460 },
  coffee: [{ level: 1, x: 1490, face: 1, pose: 'stand' }, { level: 1, x: 1450, face: 1, pose: 'stand' }],
  buffet: [{ level: 1, x: 930, face: -1, pose: 'stand' }, { level: 1, x: 970, face: -1, pose: 'stand' }],
  // Meja makan kantin: 3 meja, 4 kursi masing-masing (2 kiri hadap kanan, 2 kanan hadap kiri)
  dining: [1060, 1220, 1380].flatMap((cx) => [
    { level: 1, x: cx - 42, face: 1, pose: 'sit' }, { level: 1, x: cx - 70, face: 1, pose: 'sit' },
    { level: 1, x: cx + 42, face: -1, pose: 'sit' }, { level: 1, x: cx + 70, face: -1, pose: 'sit' },
  ]),
  lounge: [{ level: 1, x: 445, face: 1, pose: 'sit' }, { level: 1, x: 495, face: 1, pose: 'sit' }],
  pingpong: [{ level: 1, x: 560, face: 1, pose: 'pingpong' }, { level: 1, x: 705, face: -1, pose: 'pingpong' }],
  perpus: [{ level: 1, x: 180, face: 1, pose: 'read' }, { level: 1, x: 300, face: -1, pose: 'read' }, { level: 1, x: 110, face: 1, pose: 'stand' }],
  gym: [{ level: 0, x: 930, face: 1, pose: 'run' }, { level: 0, x: 1040, face: 1, pose: 'cycle' }, { level: 0, x: 1150, face: 1, pose: 'stretch' }],
  klinik: { level: 0, x: 1300, face: 1, pose: 'stand' },
  kanban: { level: 2, x: 1500, face: 1, pose: 'stand' },
  printer: { level: 2, x: 690, face: 1, pose: 'stand' },
  window: [{ level: 2, x: 80, face: -1, pose: 'stand' }, { level: 1, x: 1520, face: 1, pose: 'stand' }],
};

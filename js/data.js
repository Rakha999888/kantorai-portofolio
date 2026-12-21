// Data tim, ruangan, dan daftar tugas Kantor Rakha.
// Semua koordinat memakai satuan "dunia" 1400 x 900.

export const TEAM = [
  {
    id: 'budi', name: 'Budi', model: 'Manusia · Lead of Team', role: 'Lead of Team',
    lead: null, color: '#e8832a', desk: 'lead', imam: true,
    look: { body: '#1f3a5f', shirt: '#ffffff', skin: '#c68e66', hair: '#141414', style: 'short', acc: ['lanyard'] },
    bio: 'Pemimpin tim. Membagi tugas ke empat rekan AI-nya, memimpin briefing pagi, dan menjadi imam sholat berjamaah.',
    skills: ['Kepemimpinan', 'Delegasi', 'Perencanaan', 'Komunikasi'],
  },
  {
    id: 'fable', name: 'Fable 5.2', model: 'claude-fable-5-2', role: 'Product & Strategi',
    lead: 'budi', color: '#c2410c', desk: 'd1',
    look: { body: '#24272d', shirt: '#f4f4f2', skin: '#e9bf98', hair: '#1c1c1e', style: 'slick', acc: ['scarf'] },
    bio: 'Menyusun strategi produk dan prioritas tim. Paling suka diskusi di papan kanban.',
    skills: ['Strategi', 'Riset produk', 'Prioritas'],
  },
  {
    id: 'opus', name: 'Opus 5.5', model: 'claude-opus-5-5', role: 'Arsitek & Engineer Senior',
    lead: 'budi', color: '#b45309', desk: 'd2',
    look: { body: '#3b4250', shirt: '#ffffff', skin: '#d9a77f', hair: '#3a2a1e', style: 'short', acc: ['glasses'] },
    bio: 'Merancang sistem besar dan mengerjakan bagian kode yang paling sulit.',
    skills: ['Arsitektur', 'Penalaran mendalam', 'Code review'],
  },
  {
    id: 'sonnet', name: 'Sonnet 5.5', model: 'claude-sonnet-5-5', role: 'Engineer & Designer',
    lead: 'budi', color: '#ea580c', desk: 'd3',
    look: { body: '#e8832a', shirt: '#ffffff', skin: '#f0c8a0', hair: '#7a4a2a', style: 'long', acc: ['lanyard'] },
    bio: 'Cepat dan serba bisa: membangun fitur dan merapikan tampilan aplikasi.',
    skills: ['Coding', 'UI design', 'Testing'],
  },
  {
    id: 'haiku', name: 'Haiku 5.5', model: 'claude-haiku-5-5', role: 'Riset & Operasional',
    lead: 'budi', color: '#f59e0b', desk: 'd4',
    look: { body: '#ffffff', shirt: '#e8832a', skin: '#f2cfae', hair: '#2a1d14', style: 'pony', acc: ['headset'] },
    bio: 'Paling gesit: riset kilat, membalas email klien, dan mengurus keperluan kantor.',
    skills: ['Riset cepat', 'Operasional', 'Dokumentasi'],
  },
];

export const ROOMS = [
  { id: 'ketua', name: 'Ruang Ketua', x: 16, y: 16, w: 314, h: 244, icon: '👑',
    desc: 'Kantor kaca Fable 5.2. Tempat briefing tugas, dilengkapi meja eksekutif, sofa tamu, dan rak penghargaan.' },
  { id: 'rapat', name: 'Ruang Rapat', x: 338, y: 16, w: 362, h: 244, icon: '📊',
    desc: 'Ruang rapat kaca untuk 10 orang dengan layar presentasi besar. Dipakai untuk rapat harian seluruh tim.' },
  { id: 'fokus', name: 'Ruang Fokus', x: 708, y: 16, w: 352, h: 244, icon: '🎧',
    desc: 'Tiga bilik kedap suara untuk kerja mendalam tanpa gangguan.' },
  { id: 'server', name: 'Ruang Server', x: 1070, y: 16, w: 314, h: 244, icon: '🖥️',
    desc: 'Rak server berpendingin dan konsol monitoring. Dijaga Guardian 24 jam.' },
  { id: 'lounge', name: 'Lounge', x: 16, y: 270, w: 274, h: 310, icon: '🛋️',
    desc: 'Sofa oranye, bean bag, dan meja pingpong untuk istirahat sejenak.' },
  { id: 'lobby', name: 'Lobi & Resepsionis', x: 16, y: 588, w: 282, h: 296, icon: '🛎️',
    desc: 'Pintu masuk utama. Haiku 5.5 menyambut tamu di meja resepsionis.' },
  { id: 'kerja', name: 'Area Kerja Terbuka', x: 298, y: 270, w: 802, h: 614, icon: '💻',
    desc: 'Klaster meja putih dengan kursi oranye, monitor ganda, dan lampu panjang di langit-langit, persis suasana kantor modern.' },
  { id: 'pantry', name: 'Pantry & Kafe', x: 1110, y: 270, w: 274, h: 290, icon: '☕',
    desc: 'Mesin kopi, kulkas, wastafel, dan meja bundar untuk ngopi bareng.' },
  { id: 'training', name: 'Perpustakaan & Training', x: 1110, y: 570, w: 274, h: 314, icon: '📚',
    desc: 'Rak buku, layar proyektor, dan meja belajar untuk sesi pelatihan model.' },
];

// Tugas contoh. "by" = anggota yang paling cocok mengerjakan.
export const TASKS = [
  { t: 'Rancang arsitektur microservice', by: 'opus' },
  { t: 'Tinjau keputusan teknis database', by: 'opus' },
  { t: 'Susun roadmap kuartal depan', by: 'plan' },
  { t: 'Petakan risiko fitur pembayaran', by: 'plan' },
  { t: 'Buat rencana migrasi ke cloud', by: 'plan' },
  { t: 'Audit keamanan endpoint login', by: 'security' },
  { t: 'Pasang monitoring server baru', by: 'security' },
  { t: 'Perbarui sertifikat SSL', by: 'security' },
  { t: 'Bangun halaman dashboard', by: 'sonnet' },
  { t: 'Refactor modul notifikasi', by: 'sonnet' },
  { t: 'Bangun API pendaftaran', by: 'dev' },
  { t: 'Integrasi pembayaran digital', by: 'dev' },
  { t: 'Optimasi query database', by: 'dev' },
  { t: 'Buat fitur chat real-time', by: 'dev' },
  { t: 'Desain ulang halaman portofolio', by: 'design' },
  { t: 'Rapikan design system warna oranye', by: 'design' },
  { t: 'Audit aksesibilitas aplikasi', by: 'design' },
  { t: 'Tulis unit test modul login', by: 'review' },
  { t: 'Review pull request fitur chat', by: 'review' },
  { t: 'Perbaiki bug tombol ekspor', by: 'review' },
  { t: 'Jawab email klien baru', by: 'haiku' },
  { t: 'Sambut tamu dari investor', by: 'haiku' },
  { t: 'Riset tren AI terbaru', by: 'explore' },
  { t: 'Petakan struktur repo lama', by: 'explore' },
  { t: 'Bandingkan 5 library grafik', by: 'explore' },
  { t: 'Tulis README proyek', by: 'docs' },
  { t: 'Catat notulen rapat harian', by: 'docs' },
  { t: 'Buat panduan onboarding', by: 'docs' },
];

// Kata kunci untuk tugas yang diketik pengguna.
export const KEYWORDS = [
  { by: 'design', words: ['desain', 'design', 'ui', 'ux', 'warna', 'logo', 'tampilan'] },
  { by: 'review', words: ['bug', 'test', 'uji', 'review', 'perbaiki', 'error', 'qa'] },
  { by: 'security', words: ['keamanan', 'security', 'server', 'ssl', 'hack', 'backup'] },
  { by: 'plan', words: ['rencana', 'roadmap', 'plan', 'strategi', 'jadwal'] },
  { by: 'explore', words: ['riset', 'cari', 'research', 'bandingkan', 'survei'] },
  { by: 'docs', words: ['dokumen', 'readme', 'tulis', 'catat', 'notulen', 'laporan'] },
  { by: 'haiku', words: ['email', 'tamu', 'klien', 'balas', 'telepon'] },
  { by: 'opus', words: ['arsitektur', 'sistem', 'analisis', 'kompleks'] },
];

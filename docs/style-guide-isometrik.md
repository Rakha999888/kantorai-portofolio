# Style Guide Isometrik — Kantor AI

Panduan gaya bersama untuk semua model (Sonnet: dunia, Opus: karakter, model HUD: jam, Opus 5.5: integrasi). Target: kampus isometrik open-world bergaya game strategi mobile (cerah, chunky, cartoony 2.5D). Render: Canvas 2D murni, tanpa gambar eksternal, tanpa library. Tile: 64x32 px (2:1).

Catatan orisinalitas: kita mengambil *genre dan teknik umum* saja. Jangan menyalin aset, nama, karakter, atau logo Supercell.

---

## 1. Ringkasan gaya

- **Chunky dan bersih**: bentuk besar, sedikit detail kecil, kontur tegas. Pembacaan (readability) lebih penting daripada realisme.
- **Satu sumber cahaya dari kiri-atas**: sisi kiri lebih gelap sedikit, sisi kanan paling gelap, permukaan atas paling terang.
- **Setiap objek punya bayangan kontak** (contact shadow) elips lembut di bawahnya agar menempel di tanah.
- **Warna jenuh tapi hangat**: hijau rumput cerah, kayu madu, batu krem, atap oranye-merah. Aksen brand #e8832a dipakai untuk hal yang bisa diklik.
- **Gradien halus di permukaan atas** (top face), bukan flat total. Tepi kiri-atas diberi highlight tipis.
- **Fungsi sebelum dekorasi**: bangunan dan karakter harus langsung terbaca fungsinya ("apa gunanya ini?") hanya dari siluetnya.
- **UI tebal dan bundar**: panel rounded, tombol pill/bulat dengan bayangan bawah (kesan tombol 3D), font heavy.
- **Waktu hidup**: langit tidak ada, jadi suasana pagi/siang/malam datang dari tint overlay, bayangan, dan lampu.

---

## 2. Palet warna (hex)

Format: nama — top (base) / left face (-15%) / right face (-30%)

### Dunia
| Material | Top (base) | Left face | Right face | Catatan |
|---|---|---|---|---|
| Grass terang | #7CC65A | #69A84D | #578B3F | dominan |
| Grass gelap | #5FA83E | #518F35 | #43762B | variasi / pinggir |
| Grass highlight | #A6DF7A | — | — | bercak terang, max 10% area |
| Path / paving batu | #D9C49A | #B8A783 | #98896C | jalan setapak |
| Wood floor (kayu) | #B07A46 | #96683C | #7B5531 | lantai kantor, garis papan 1 px #8C5C34 |
| Carpet (karpet) | #3E7CB1 | #356996 | #2B577C | ruang meeting, biru tenang |
| Tile (keramik) | #E9EEF2 | #C6CACE | #A3A7A9 | toilet, pantry, lobby |
| Water (air) | #4FB8E8 | #439CC5 | #3781A2 | kolam/danau, + highlight #BDEBFF |
| Wall plaster (dinding) | #F4EBDD | #CFC8BC | #ABA59B | dinding kantor |
| Wall stone (batu) | #B9B2A6 | #9D978D | #827D74 | fondasi, pagar |
| Roof (atap) | #C4553A | #A74831 | #893B29 | genting terakota |
| Accent / brand | #E8832A | #C56F24 | #A25C1D | tombol, badge, notifikasi |

### Bayangan, outline, UI
- **Contact shadow**: `rgba(20, 28, 40, 0.30)` (alpha 0.25–0.35), elips lebar ≈ 0.9x lebar footprint.
- **Cast shadow** (bayangan jatuh): `rgba(20, 28, 40, 0.18)`, arah 1 garis horizontal kiri/kanan.
- **Outline**: `#2A2233` (ungu-navy gelap) pada alpha 0.35 untuk dunia; karakter pakai alpha 0.9 (lebih tebal).
- **Highlight rim** (tepi kiri-atas): `rgba(255, 255, 255, 0.45)`, lebar 1 px.
- **Panel UI** (HUD): fill `#FFF8EC` (krem), border `#5B3A1E` 3 px, inner shadow `rgba(91,58,30,0.25)`.
- **Panel gelap** (popup): `#2E2A44` dengan teks `#FFF8EC`.
- **Teks utama**: `#3B2A1A` di atas krem; `#FFFFFF` dengan stroke `#2A2233` 3 px di atas warna.
- **Status**: hijau `#5CC26B`, merah `#E5484D`, kuning `#F5C542`, biru info `#4FA8E8`.

### Aturan face shading (wajib)
- Top face = base.
- Left face = base x 0.85 (darken ~15%).
- Right face = base x 0.70 (darken ~30%).
- Cahaya datang dari kiri-atas. Jangan membalik arah ini di objek mana pun.
- Gradien top face: dari base +6% brightness di sudut kiri-atas ke base -4% di sudut kanan-bawah.

---

## 3. Aturan menggambar objek isometrik

### Proyeksi
- Konversi grid ke layar: `sx = (gx - gy) * 32`, `sy = (gx + gy) * 16` (tile 64x32, half-width 32, half-height 16).
- Tinggi objek dalam px pada zoom 1 (kira-kira, dari dasar tile):

| Objek | Tinggi (px) |
|---|---|
| Meja kerja | ~22 |
| Kursi | ~18–24 |
| Dinding kantor (rendah, interior tetap terlihat) | ~18 |
| Dinding pembatas tinggi (jarang) | ~28 |
| Lemari / rak | ~30 |
| Bangunan (atap kira-kira) | ~40–60 |
| Pohon | ~70 |
| Lampu taman | ~44 |
| Karakter (total) | ~56 |

- **Dinding rendah**: interior tetap terbaca. Hindari dinding di tepi depan yang menutupi isi ruangan.
- Sorting depth: urutkan berdasarkan `gx + gy` (lalu layer). Objek di belakang digambar dulu.

### Outline dan tepi
- Tebal outline di zoom 1: **1.5 px**, warna `#2A2233` alpha 0.35.
- Outline lebih tebal (2 px, alpha 0.6) untuk objek interaktif atau yang bisa diklik.
- Hindari garis konstruksi di dalam bentuk. Ganti dengan perbedaan nilai warna.
- Di titik sentuh dengan tanah, outline sedikit lebih tipis atau hilang agar terkesan menempel.

### Bayangan dan kontak
- **Setiap objek** wajib punya contact shadow elips di dasarnya.
- Gambar elips dengan `ctx.ellipse(cx, cy, w/2, h/2, 0, 0, 2π)`, rasio 2:1, gradasi radial ke alpha 0.
- Cast shadow: proyeksikan tepi bawah objek ke arah kanan (sejajar horizontal), panjang sama.

### Bentuk dan proporsi
- Proporsi **gemuk dan membulat**: sudut tumpul (radius 2–4 px), tinggi dan lebar setara.
- Detail kecil disederhanakan: papan kayu 3–4 garis, ubin 2x2 kotak, bukan 20 garis.
- Gunakan gradien tipis di top face, dan highlight 1 px di tepi kiri-atas.

---

## 4. Karakter (3D-look 2D, chibi)

- **Proporsi chibi**: total tinggi ~56 px; kepala ~40% (≈22 px); badan ~34 px.
- **Outline tebal**: 2 px, `#2A2233` alpha 0.9.
- **Mata besar dan ekspresif**: 2 mata, masing-masing ~5x6 px, dengan 1 kilau putih 1x1.
- **4 arah hadap**: `se` dan `sw` menghadap depan (wajah terlihat); `ne` dan `nw` menghadap belakang (rambut/punggung).
- **Mirror**: `sw` = mirror `se`; `nw` = mirror `ne` (flip horizontal, jangan gambar ulang).
- **Walk bob**: naik-turun 1–2 px per langkah, frame cycle 4 (kaki kiri/kanan bergantian).
- **Idle squash/stretch**: skala y 0.97 ↔ 1.03 setiap 1.2 detik, kaki tetap di tanah (pivot di telapak).
- **Name tag** di atas kepala: pill `#FFF8EC`, teks `#3B2A1A`, font 10–11 px heavy, jarak 6 px di atas kepala.
- **Bayangan karakter**: contact shadow elips 16x8 px, alpha 0.3.

---

## 5. UI HUD

- **Top bar**: panel rounded (radius 14 px), fill `#FFF8EC`, border `#5B3A1E` 3 px, tinggi 56–64 px, tanpa blur.
- **Jam (clock badge)**: lingkaran besar diameter 64 px, border `#5B3A1E` 4 px, berisi jam analog (jarum `#3B2A1A`, angka hanya 12/3/6/9) dan teks digital di bawahnya (`HH:MM`, font heavy 14 px). Warna badge ikut waktu hari (lihat bagian 6).
- **Tombol**: bulat (circle) atau pill. Ukuran minimum 48x48 px untuk sentuh. Bayangan bawah 4 px (`#B3471F` untuk aksen, `#8A6A4A` untuk netral) sebagai kesan 3D.
- **Tombol ditekan**: geser turun 3 px, hilangkan bayangan bawah.
- **Resource bar**: pill, isi berwarna, ikon bulat di kiri, angka tebal di kanan.
- **Kamera**: drag (pan) dengan 1 jari/mouse; pinch atau wheel untuk zoom (rentang 0.6–1.6); batas peta.
- **Font**: utama `Baloo 2` (weight 800) dari Google Fonts; cadangan `Nunito` 800; fallback `Inter` 800, lalu `system-ui`, `sans-serif`.
- Ukuran teks: judul 22 px, label 14 px, badge 11 px. Minimal 11 px.

---

## 6. Siklus siang-malam (day/night)

Overlay digambar di atas dunia (sebelum UI). Gunakan `ctx.globalCompositeOperation` yang disebut, lalu `fillRect` seluruh canvas.

| Waktu | Rentang | Warna overlay (RGBA) | Blend | Catatan |
|---|---|---|---|---|
| Pagi | 06:00–09:00 | `rgba(255, 214, 160, 0.18)` | `multiply` | hangat, lampu padam |
| Siang | 09:00–15:00 | `rgba(255, 250, 235, 0.00)` | `source-over` | tanpa tint |
| Sore | 15:00–17:30 | `rgba(255, 180, 90, 0.20)` | `multiply` | emas |
| Senja | 17:30–18:30 | `rgba(255, 120, 70, 0.28)` | `overlay` | oranye-ungu, lampu mulai menyala |
| Malam | 18:30–05:00 | `rgba(30, 40, 90, 0.48)` | `multiply` | biru gelap, lampu menyala penuh |

- Interpolasi linier antar titik waktu (transisi 30 menit), jangan lompat.
- **Lamp glow** (malam dan senja): radial gradient `rgba(255, 200, 110, 0.65)` ke `rgba(255, 200, 110, 0)` berdiameter 120 px, `globalCompositeOperation = 'lighter'`.
- Jendela gedung menyala `#FFE08A` pada malam hari.
- Bayangan cast dipanjangkan saat sore/senja (2x) dan dipendekkan siang (0.6x).
- Jam HUD berubah warna badge sesuai tabel di atas.

---

## 7. Aturan ringkas untuk semua model

1. Cahaya dari kiri-atas: top terang, kiri -15%, kanan -30%.
2. Setiap objek punya contact shadow elips.
3. Outline 1.5 px `#2A2233` alpha 0.35 (karakter 2 px alpha 0.9).
4. Tinggi objek sesuai tabel bagian 3; dinding rendah.
5. Sorting: `gx + gy`, lalu layer.
6. Karakter chibi 56 px, kepala 40%, 4 arah dengan mirror.
7. Warna dari palet bagian 2, jangan membuat hex baru tanpa alasan.
8. Aksen brand `#E8832A` hanya untuk elemen yang bisa diklik atau penting.
9. UI: panel krem `#FFF8EC`, border `#5B3A1E`, tombol pill/bulat dengan bayangan bawah, font Baloo 2 800.
10. Day/night lewat overlay bagian 6 dan lamp glow malam.

---

## 8. Sumber (URL yang benar-benar dibuka)

- Supercell, "FPO Clash of Clans design values": https://supercell.com/en/games/clashofclans/blog/news/fpo-clash-of-clans-design-values/ (dibuka; hanya berisi nilai desain gameplay, tidak ada detail visual)
- Pixel Parmesan, "Fundamentals of Isometric Pixel Art": https://pixelparmesan.com/fundamentals-of-isometric-pixel-art/ (dibuka; sumber utama untuk 2:1, arah bayangan, dan aturan outline/tepi)
- Game Developer, "Looking back on 10 years of Clash of Clans": https://www.gamedeveloper.com/game-platforms/looking-back-on-10-years-of-clash-of-clans (dibuka; prinsip readability fungsi unit dan bangunan)

Catatan: hasil pencarian untuk day/night isometrik dan UI strategi mobile tidak dibuka satu per satu. Nilai warna dan tabel day/night di atas adalah aturan desain kita sendiri, bukan hasil kutipan dari sumber tersebut.

# Kantor AI 🏢

Gedung Kantor AI 4 lantai (tampak potongan samping) tempat tim model Claude menjalani hari kerja yang hidup: datang dan absen, briefing, kerja, ngopi, **sholat berjamaah**, makan siang, rapat, olahraga, sampai pulang. Semuanya mengikuti jam WIB dan jadwal sholat Jakarta yang dihitung otomatis setiap hari.

Dibuat dengan Canvas 2D biasa (tanpa Three.js, tanpa library).

![Gedung Kantor AI](docs/preview.png)
![Sholat Dzuhur berjamaah](docs/sholat.png)
![Makan siang di kantin](docs/makan-siang.png)

## Jadwal harian (WIB)

| Jam | Kegiatan |
|---|---|
| 07:25–08:00 | Datang, absen sidik jari, sebagian ngopi pagi di pantry |
| 08:15 | Briefing pagi di Ruang Rapat dipimpin Fable 5.2 |
| 08:35 | Kerja fokus (dengan kebiasaan kecil: peregangan, minum, ke toilet, cek HP, telepon klien, ngobrol, printer, kanban) |
| 10:00 | Coffee break di pantry |
| Dzuhur − 12 menit | Wudhu, lalu sholat Dzuhur berjamaah (imam Fable 5.2), dzikir |
| ±12:15 | Makan siang di kantin, lalu pingpong, lounge, perpustakaan, atau tidur siang sebentar |
| 13:00 | Kerja sesi siang (karakter sedikit mengantuk) |
| 14:00 | Rapat ketua tim |
| Ashar − 10 menit | Wudhu, lalu sholat Ashar berjamaah |
| 16:20 | Ngopi & ngemil sore |
| 16:45 | Wrap-up, ketua divisi lapor ke Ketua |
| 17:00 | Pulang (dua orang olahraga dulu di Pojok Olahraga) |
| Maghrib − 12 menit | Tim lembur sholat Maghrib, lalu pulang |

Waktu sholat dihitung untuk Jakarta dengan metode Kemenag RI (Subuh 20°, Isya 18°, Ashar Syafi'i, ihtiyath 2 menit). Jadwal disusun dari riset di [docs/riset-kebiasaan-kantor.md](docs/riset-kebiasaan-kantor.md). Setelah semua pulang, malam dipercepat sampai pagi berikutnya.

## Gedung

| Lantai | Ruangan |
|---|---|
| 3 | Ruang Ketua, Ruang Rapat, Mushola, Tempat Wudhu, Toilet |
| 2 | Area Kerja A & B |
| 1 | Perpustakaan, Lounge (pingpong), Kantin & Pantry |
| Dasar | Lobi & Resepsionis (mesin absensi), Ruang Server, Pojok Olahraga, Ruang Kesehatan, Toilet |

Langit berubah sesuai jam (pagi, siang, senja, malam) dan lampu gedung menyala saat gelap.

## Tim

Fable 5.2 (Ketua) memimpin tiga divisi: **Arsitektur** (Opus 5.5, Planner, Guardian), **Engineering** (Sonnet 5.5, Builder, Designer, Reviewer), dan **Operasional** (Haiku 5.5, Scout, Scribe).

## Dibangun oleh tim model

| Bagian | Dikerjakan oleh |
|---|---|
| Riset kebiasaan karyawan & aturan kerja (`docs/riset-kebiasaan-kantor.md`) | Haiku |
| Gedung, ruangan, langit, dan animasi lingkungan (`js/building/building.js`) | Sonnet |
| Karakter dan 23 gerakan, termasuk wudhu & sholat (`js/building/characters.js`) | Opus |
| Label nama & balon chat (`js/building/overlay.js`) | Haiku |
| Denah, jadwal, waktu sholat, simulasi, dan UI (`js/office.js`, `js/building/layout.js`, `js/building/prayer.js`) | Opus 5.5 (ketua proyek) |

## Kontrol

Scroll untuk zoom, seret untuk geser, klik dua kali untuk melihat seluruh gedung. Klik karakter untuk melihat profil dan mengikutinya. Tombol lantai untuk lompat ke lantai tertentu, tombol "Agenda berikutnya" untuk mempercepat waktu, dan kolom "Kirim ke Ketua" untuk memberi tugas.

## Menjalankan

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

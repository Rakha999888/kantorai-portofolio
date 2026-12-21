# Kantor AI 🏢

Kampus kantor **open world tampak atas (isometrik)** bergaya game strategi mobile. Lima karyawan menjalani hari kerja yang hidup mengikuti jam WIB: datang dan absen di gerbang, briefing, kerja, ngopi, **sholat berjamaah**, makan siang, main bulu tangkis, rapat, sampai pulang. Dibuat dengan Canvas 2D biasa, tanpa library.

![Kampus Kantor AI](docs/preview.png)
![Kantor Utama](docs/kantor.png)
![Sholat Dzuhur berjamaah](docs/sholat.png)
![Makan siang di kantin](docs/kantin.png)

## Tim (5 orang)

| Nama | Peran |
|---|---|
| **Budi** | Lead of Team: membagi tugas, memimpin briefing & rapat, imam sholat |
| Fable 5.2 | Product & Strategi |
| Opus 5.5 | Arsitek & Engineer Senior |
| Sonnet 5.5 | Engineer & Designer |
| Haiku 5.5 | Riset & Operasional |

## Jam & jadwal (WIB)

Jam besar (analog + digital) selalu tampil di pojok kiri atas, lengkap dengan tanggal, agenda saat ini, dan hitung mundur ke waktu sholat berikutnya. Menara jam di plaza juga menunjukkan waktu yang sama.

| Jam | Kegiatan |
|---|---|
| 07:28–07:56 | Datang, absen sidik jari di gerbang, sebagian ngopi pagi |
| 08:12 | Briefing pagi dipimpin Budi |
| 08:35 | Kerja fokus (peregangan, minum, toilet, telepon, ngobrol, printer, kanban, cek HP) |
| 10:00 | Coffee break di kantin |
| Dzuhur − 12 menit | Wudhu, lalu sholat Dzuhur berjamaah (imam Budi) |
| ±12:15 | Makan siang, lalu bulu tangkis, gazebo, baca di taman, atau tidur siang |
| 14:00 | Rapat progres tim |
| Ashar − 10 menit | Wudhu, lalu sholat Ashar berjamaah |
| 16:20 | Ngopi & ngemil sore |
| 16:45 | Wrap-up, laporan harian ke Budi |
| 17:00 | Pulang (dua orang main bulu tangkis dulu) |
| Maghrib − 12 menit | Yang lembur sholat Maghrib, lalu pulang |

Waktu sholat dihitung untuk Jakarta setiap hari dengan metode Kemenag RI (Subuh 20°, Isya 18°, Ashar Syafi'i, ihtiyath 2 menit). Siang dan malam berganti mengikuti jam, dan lampu taman menyala saat gelap.

## Area kampus

Kantor Utama · Ruang Rapat · Mushola & Tempat Wudhu · Kantin & Pantry · Plaza & Menara Jam · Taman, Kolam & Gazebo · Lapangan Bulu Tangkis · Toilet · Parkiran · Gerbang & Pos Satpam.

## Dibangun oleh tim model

| Bagian | Dikerjakan oleh |
|---|---|
| Riset desain isometrik & panduan gaya (`docs/style-guide-isometrik.md`) | Haiku |
| Riset kebiasaan karyawan kantor (`docs/riset-kebiasaan-kantor.md`) | Haiku |
| Peta, bangunan, dekorasi, siang-malam (`js/iso/world.js`) | Sonnet |
| Karakter isometrik 4 arah & 21 gerakan (`js/iso/characters.js`) | Opus |
| Jam HUD (`js/iso/clock.js`) dan label nama/balon chat (`js/core/overlay.js`) | Haiku |
| Denah, jadwal, waktu sholat, simulasi, kamera & UI (`js/iso/layout.js`, `js/core/prayer.js`, `js/game.js`) | Opus 5.5 (koordinator) |

## Kontrol

Seret untuk menjelajah, scroll atau cubit untuk zoom, klik dua kali untuk melihat seluruh kampus. Klik karakter untuk melihat profil dan mengikutinya. Tombol area untuk lompat ke lokasi, "Agenda berikutnya" untuk mempercepat waktu, dan kolom "Kirim ke Budi" untuk memberi tugas.

## Menjalankan

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

# Kantor AI 🏢

Kantor AI interaktif tempat tim model Claude bekerja bersama, dengan nuansa kantor modern: lantai epoxy abu-abu, meja putih, kursi oranye, jendela kaca besar, tanaman, dan lampu panjang di langit-langit.

![Kantor AI](docs/preview.png)

## Tim

| Divisi | Anggota | Model | Peran |
|---|---|---|---|
| Pimpinan | **Fable 5.2** 👑 | claude-fable-5-2 | Ketua, membagi semua tugas dan memimpin rapat |
| Arsitektur | Opus 5.5 | claude-opus-5-5 | Wakil Ketua, Arsitek Utama |
| | Planner | Opus 5.5 · agen Plan | Perencana Strategi |
| | Guardian | Opus 5.5 · security-review | Keamanan & Server |
| Engineering | Sonnet 5.5 | claude-sonnet-5-5 | Ketua Tim Engineering |
| | Builder | Sonnet 5.5 · general-purpose | Full-stack Engineer |
| | Designer | Sonnet 5.5 · design | UI/UX Designer |
| | Reviewer | Sonnet 5.5 · code-review | QA & Code Review |
| Operasional | Haiku 5.5 | claude-haiku-5-5 | Ketua Tim Operasional, Resepsionis |
| | Scout | Haiku 5.5 · Explore | Peneliti Cepat |
| | Scribe | Haiku 5.5 | Dokumentasi & Notulen |

## Cara kerja kantor

1. **Fable 5.2** memilih tugas dan memanggil ketua divisi ke Ruang Ketua untuk briefing.
2. Ketua divisi kembali ke mejanya lalu mendelegasikan tugas ke anggotanya.
3. Anggota mengerjakan tugas di meja (ada progress bar). Hasil kerja Engineering dikirim ke **Reviewer**.
4. Setiap beberapa saat Ketua memanggil semua orang ke **rapat harian** di Ruang Rapat.
5. Di sela pekerjaan, tim ngopi di pantry, main pingpong di lounge, belajar di perpustakaan, atau kerja di ruang fokus.

Kamu juga bisa mengetik tugas sendiri di kolom **"Kirim ke Ketua"**. Ketua akan meneruskannya ke anggota yang paling cocok berdasarkan kata kunci (desain, bug, riset, dokumen, keamanan, dan lain-lain).

## Fasilitas

Ruang Ketua · Ruang Rapat kaca · 3 bilik Ruang Fokus · Ruang Server · Area Kerja Terbuka (24 kursi) · Pantry & Kafe · Lounge dengan pingpong · Perpustakaan & Training · Lobi & Resepsionis.

## Menjalankan

Tidak perlu build. Karena memakai ES module, jalankan lewat server lokal:

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

Atau aktifkan GitHub Pages (Settings → Pages → branch `main`, folder `/`).

## Struktur

```
index.html      Halaman utama
style.css       Tampilan UI
js/data.js      Data tim, ruangan, dan daftar tugas
js/world.js     Denah, furnitur, dan pathfinding A*
js/render.js    Menggambar kantor dan karakter di canvas
js/main.js      Simulasi kerja tim dan UI
```

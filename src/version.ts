export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const APP_VERSION = '1.7';

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '1.7',
    date: '16 Desember 2026',
    changes: [
      'Penyatuan tema gelap menyeluruh dari satu sumber token (src/theme/tokens.ts & variabel CSS): latar #111111, kartu #1A1A1A, panel #222222, garis #2E2E2E, aksen utama lime #C6FF4A, bahaya #FF5A4F, dan peringatan amber #FFB020.',
      'Komponen UI bersama baru (src/components/ui): Button, Chip, Card, SectionHeader, Toggle, Input, ProgressBar, dan Badge dengan radius tombol penuh, radius kartu besar, skala 4/8px, DM Sans untuk UI, dan JetBrains Mono untuk angka.',
      'Hierarki visual satu tombol utama lime per layar tanpa warna oranye, biru, atau hijau kedua pada tombol maupun progress bar; biru hanya dipakai untuk titik posisi GPS "Anda" dan lingkaran akurasinya.',
      'Peta Radar Spot dan Heatmap Order kini memakai tampilan gelap secara default lengkap dengan tombol pengalih "Peta Gelap / Peta Terang".',
    ],
  },
  {
    version: '1.6',
    date: '16 Desember 2026',
    changes: [
      'Sistem label & target dinamis baru: CUAN! (hijau neon), STANDAR SNI (kuning amber), dan SAMPAH! (merah) dengan migrasi otomatis dari data lama EMAS/BAGUS/SAMPAH.',
      'Pengaturan target realistis di Pengaturan: Target bersih bulanan (Rp4.000.000), hari kerja (26), jam on-bid harian (5 jam), bensin harian (Rp35.000), dan faktor CUAN! (1.25) dengan hitungan otomatis target kotor harian & T (Rp/jam on-bid), plus opsi "Atur batas manual".',
      'Tombol MULAI ON-BID / BERHENTI di Beranda untuk mencatat sesi kerja harian, deteksi sesi > 12 jam, serta Kartu Pace Harian (pendapatan kotor vs target, Rp/jam on-bid vs T, status jalur, butuh Rp/jam sisa, perkiraan sisa order, dan estimasi bersih).',
      'Dukungan edit jam on-bid manual per hari di Histori (atau perkiraan otomatis dari rentang jam trip) serta grafik Rp/jam on-bid per hari dengan garis T dan metrik produktivitas on-bid di Statistik.',
      'Integrasi label dan perhitungan T/pace terbaru ke Nilai Order, Chat Asisten, Ekspor CSV, serta Cadangkan & Pulihkan.',
    ],
  },
  {
    version: '1.5.2',
    date: '15 Desember 2026',
    changes: [
      'Memindahkan seluruh panggilan Gemini API (Impor Screenshot, Nilai Order, dan Chat Asisten) ke backend server (/api/gemini/*) sehingga semua fitur AI langsung siap pakai tanpa perlu memasukkan API key di browser.',
      'Menghapus pengaturan dan prompt Gemini API Key sisi klien serta tetap mempertahankan pengaturan "Nama Model Gemini" agar mudah disesuaikan.',
    ],
  },
  {
    version: '1.5.1',
    date: '15 Desember 2026',
    changes: [
      'Mengganti model default Gemini di seluruh fitur (Impor Screenshot, Nilai Order, dan Chat Asisten) dari gemini-2.5-flash ke gemini-3.5-flash-lite.',
      'Menambahkan kolom "Nama Model Gemini" di Pengaturan (tersimpan di localStorage, default gemini-3.5-flash-lite) agar mudah diganti tanpa ubah kode.',
      'Menyesuaikan konfigurasi API Gemini: thinking level minimal untuk screenshot, tanpa thinking_budget, penalty, atau sampling kustom, serta menjamin riwayat chat tidak berakhir dengan pesan model.',
      'Memperbaiki tampilan error 404 / NOT_FOUND menjadi pesan ramah merah dengan tombol pintas ke Pengaturan tanpa menampilkan JSON mentah atau ikon centang hijau.',
    ],
  },
  {
    version: '1.5',
    date: '14 Desember 2026',
    changes: [
      'Peta Radar Spot & Heatmap Order bermigrasi penuh ke OpenStreetMap gratis via Leaflet (tanpa API key peta).',
      'Dukungan layer Standar OSM & Satelit, pencarian area Bogor & Ciomas via Nominatim (tombol Cari, jeda >= 1 detik, cache lokal), tombol "Cek Lalu Lintas" & rute Google Maps, serta pesan ramah saat offline.',
      'Fitur baru Tahap 5 "Chat Asisten" di menu Beranda: tanya data pribadi driver (performa 30 hari, resto terbaik/lama, target harian, gabungan vs tunggal, jam ramai) via Gemini Flash.',
      'Dilengkapi 5 chip pertanyaan cepat, pratinjau transparan JSON konteks ("Lihat data yang dikirim"), riwayat lokal maksimal 50 pesan (terpisah dari Cadangkan), jeda 2 detik, batas 30 detik, dan penanganan error ramah.',
    ],
  },
  {
    version: '1.4',
    date: '14 Desember 2026',
    changes: [
      'Halaman Statistik aktif lengkap dengan filter periode (Hari ini, 7 hari, 30 hari, Semua).',
      'Ringkasan pendapatan, jumlah trip/order, jam aktif, serta perbandingan Rp/jam aktif vs Rp/jam termasuk jeda (beserta catatan trip tanpa durasi).',
      'Daftar Per Resto (minimal 2 trip, tag SERING LAMA jika rata-rata tunggu >= 10 mnt), grafik batang Rp/jam per 2 jam & per hari (Sen-Min), dan perbandingan Gabungan vs Tunggal.',
      'Akurasi penilaian (rata-rata selisih menit, persen meleset <= 5 mnt, distribusi EMAS/BAGUS/SAMPAH & % AMBIL), Temuan Otomatis maksimal 4 poin, serta penjaga data sedikit (< 5 trip berdurasi).',
      'Ekspor CSV di Utilitas kini memuat kolom lengkap Trip dan Penilaian Popup dengan tanggal dan jam terpisah.',
    ],
  },
  {
    version: '1.3',
    date: '14 Desember 2026',
    changes: [
      'Fitur baru "Cadangkan & Pulihkan" di Pengaturan: ekspor seluruh data aplikasi (order, trip, penilaian popup, pengaturan tanpa Gemini API Key) ke satu file JSON.',
      'Pratinjau ringkasan sebelum memulihkan data (jumlah trip, jumlah order, tanggal terlama & terbaru) dengan pilihan "Gabungkan" (lewati duplikat) atau "Timpa semua".',
      'Pengingat ringan di Beranda apabila sudah lebih dari 7 hari sejak cadangan terakhir.',
    ],
  },
  {
    version: '1.2',
    date: '14 Desember 2026',
    changes: [
      'Fitur baru "Nilai Order" di Beranda: baca popup order baru via Gemini Flash (kompresi cepat <= 700px) lengkap dengan penanda waktu proses.',
      'Penilaian deterministik otomatis: estimasi durasi dari riwayat resto/histori/default, Rp/jam, BBM & tarif bersih, label EMAS/BAGUS/SAMPAH, skor 0–100, alasan singkat, dan tingkat keyakinan.',
      'Dukungan mode "Order baru" dan "Tambahan di resto" (menilai nilai marginal tambahan order di resto yang sama) serta layar Koreksi sebelum hitung ulang.',
      'Pencatatan keputusan AMBIL/SKIP di Beranda, pembaruan ringkasan EMAS/BAGUS/DITERIMA/ORDER dari penilaian popup hari ini, serta pembelajaran durasi aktual di Histori saat Rincian diimpor.',
      'Penambahan pengaturan durasi default order tunggal (25 mnt), gabungan (40 mnt), dan tambahan di resto (12 mnt).',
    ],
  },
  {
    version: '1.1.1',
    date: '14 Desember 2026',
    changes: [
      'Mengganti model pembacaan screenshot ke gemini-2.5-flash agar kompatibel dengan Gemini API key standar.',
      'Memusatkan konfigurasi nama model di satu konstanta GEMINI_VISION_MODEL pada geminiScreenshotService.ts agar mudah diganti.',
    ],
  },
  {
    version: '1.1',
    date: '14 Desember 2026',
    changes: [
      'Fitur baru Impor Screenshot ShopeeFood (maksimal 6 gambar sekaligus) langsung dari Beranda menggunakan Gemini Vision JSON terstruktur.',
      'Deteksi otomatis layar Rincian Pesanan (termasuk pesanan gabungan & order COD) maupun daftar kartu Riwayat Pesanan.',
      'Layar konfirmasi interaktif sebelum simpan: edit resto, tarif, tip, jam, status gabungan/COD, pemilih tanggal + tombol cepat Kemarin, serta anti-duplikat & penggabungan otomatis Rincian ke Riwayat.',
      'Halaman Histori aktif: daftar trip dikelompokkan per tanggal lengkap dengan durasi, Rp/jam, label EMAS/BAGUS/SAMPAH atau belum ada durasi, badge GABUNGAN & COD, serta tombol hapus.',
      'Pembaruan default batas Rp/jam (BAGUS Rp20.000, EMAS Rp24.000) dengan migrasi otomatis dari default lama dan penambahan kolom cadangan Gemini API Key di Pengaturan.',
    ],
  },
  {
    version: '1.0',
    date: '13 Desember 2026',
    changes: [
      'Fondasi tampilan gelap mobile-first (#111111, kartu #1A1A1A, aksen hijau neon #C6FF4A) dengan dukungan safe-area perangkat.',
      'Sistem versi aplikasi v1.0 beserta panel riwayat pembaruan (Changelog) di header atas.',
      'Halaman Beranda baru dengan kartu PENDAPATAN HARI INI, ring progres target, grafik garis pendapatan per jam, ringkasan EMAS/BAGUS/DITERIMA/ORDER, dan menu grid.',
      'Halaman Pengaturan tersimpan di localStorage (harga BBM/L, konsumsi km/L, target harian, batas Rp/jam BAGUS & EMAS, dan nilai Rupiah per poin).',
      'Model data order terstruktur beserta migrasi otomatis agar catatan order lama tetap terbaca utuh.',
    ],
  },
];

export interface ChangelogEntry {
  version: string;
  date: string;
  changes: string[];
}

export const APP_VERSION = '1.1';

export const CHANGELOG: ChangelogEntry[] = [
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

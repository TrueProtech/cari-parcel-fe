import type { Messages } from '@/i18n/lang';
import type { report as en } from '@/i18n/locales/en/report';

export const report: Messages<typeof en> = {
  title: 'Laporan Jualan Harian',
  config: 'Tetapan Laporan',
  location: 'Lokasi',
  allLocations: 'Semua Lokasi',
  type: 'Jenis Laporan',
  types: { daily: 'Harian', monthly: 'Bulanan', yearly: 'Tahunan' },
  period: 'Tempoh',
  generate: 'Jana Laporan',
  summary: 'Ringkasan',
  kpi: {
    in: 'Jumlah Masuk (Diterima)',
    inHint: 'Bungkusan yang diambil oleh penerima dalam tempoh ini, dikira seperti laporan lama.',
    out: 'Jumlah Keluar (Selesai)',
    outHint: 'Bungkusan yang diambil oleh penerima dalam tempoh ini.',
    sales: 'Jumlah Jualan (Jumlah Dibayar)',
    salesHint: 'Bayaran penerima bagi bungkusan yang diambil dalam tempoh ini.',
    fee: 'Caj Sistem',
    feeHint: 'Caj platform bagi bungkusan yang didaftar masuk dalam tempoh ini.',
    na: 'T/A',
    checkedIn: '{{count}} didaftar masuk',
    rate: ' × RM{{rate}}',
  },
  loc: { title: 'Pecahan Lokasi', type: 'Jenis Lokasi', in: 'Masuk', out: 'Keluar', sales: 'Jualan (RM)' },
  pic: {
    title: 'Diproses Oleh (Pegawai Bertugas)',
    name: 'Pegawai Bertugas',
    parcels: 'Jumlah Bungkusan',
    amount: 'Jumlah Amaun (RM)',
    total: 'Jumlah',
  },
  tx: { title: 'Butiran Transaksi', search: 'Cari', searchAria: 'Cari transaksi' },
};

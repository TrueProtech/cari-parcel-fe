import type { Messages } from '@/i18n/lang';
import type { parcels as en } from '@/i18n/locales/en/parcels';

export const parcels: Messages<typeof en> = {
  title: 'Senarai Bungkusan',
  filter: { label: 'Tapis bungkusan', date: 'Tarikh Ditambah', status: 'Status', all: 'Semua Status' },
  hint: '<b>Petunjuk:</b> Unit bertanda <red>Merah</red> telah berstatus <b>Untuk diambil</b> lebih daripada {{days}} hari.',
  card: 'Bungkusan',
  search: 'Cari no. penjejakan atau no. matrik',
  action: 'Tindakan',
  delete: 'Padam',
  deleteAria: 'Padam bungkusan {{tracking}}',
  deleted: 'Bungkusan dipadam',
  deletedBody: 'Rekod bungkusan telah dibuang.',
  confirmDelete: "Anda akan memadam bungkusan '<b>{{tracking}}</b>'. Tindakan ini tidak boleh dibatalkan.",
};

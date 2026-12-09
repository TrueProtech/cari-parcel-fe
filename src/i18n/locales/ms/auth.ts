import type { Messages } from '@/i18n/lang';
import type { auth as en } from '@/i18n/locales/en/auth';

export const auth: Messages<typeof en> = {
  system: 'Sistem Pengurusan Bungkusan',
  welcome: 'Selamat Kembali !',
  subtitle: 'Log masuk untuk teruskan ke Sistem Pengurusan Bungkusan.',
  username: 'Nama pengguna',
  usernamePlaceholder: 'Masukkan nama pengguna',
  password: 'Kata laluan',
  passwordPlaceholder: 'Masukkan kata laluan',
  showPassword: 'Tunjuk kata laluan',
  hidePassword: 'Sembunyi kata laluan',
  logIn: 'Log Masuk',
  loggingIn: 'Sedang log masuk…',
  lookingForParcel: 'Mencari bungkusan anda?',
  trackParcel: 'Semak bungkusan anda',
  footer: '© {{year}} Sistem Pengurusan Bungkusan. Dihasilkan dengan <heart>♥</heart> oleh Xvancedev',
};

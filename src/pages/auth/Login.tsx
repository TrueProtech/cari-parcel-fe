import { useState, type FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { ApiError, USE_MOCK } from '@/api';
import { homeFor, useAuth } from '@/app/auth';
import { LanguageToggle } from '@/i18n/LanguageToggle';
import './login.css';

/** Floating outlined parcels behind the card: [left%, top%, size, opacity, rotate, drift variant]. */
const PARCELS: [number, number, number, number, number, 1 | 2][] = [
  [4.2, 7.8, 180, 0.18, -8, 1], [81.9, 4.4, 220, 0.14, 10, 2], [8.3, 71.1, 240, 0.14, 6, 2], [84.0, 71.1, 170, 0.2, -12, 1],
  [43.1, 3.3, 90, 0.16, 0, 1], [45.8, 87.8, 80, 0.18, 12, 2], [2.1, 42.2, 70, 0.2, -4, 2], [93.1, 42.2, 80, 0.18, 8, 1],
];

export default function Login() {
  const { user, ready, login } = useAuth();
  const { t } = useTranslation(['auth', 'common']);
  const navigate = useNavigate();
  // Back to the page that sent us here (e.g. a payment return), else the role's home.
  const from = (useLocation().state as { from?: string } | null)?.from;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (ready && user) return <Navigate to={from ?? homeFor(user)} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const u = await login(username, password);
      navigate(from ?? homeFor(u), { replace: true });
    } catch (err) {
      // Show the server's message. No client-side rules.
      const msg = err instanceof ApiError ? Object.values(err.fieldErrors)[0] ?? err.message : t('common:toast.tryAgain');
      setError(msg);
      setBusy(false);
    }
  };

  return (
    <div className={`lg${error ? ' is-error' : ''}`}>
      <div className="lg-bg" aria-hidden="true">
        <div className="lg-dots" />
        <div className="lg-halo" />
        {PARCELS.map(([l, top, s, o, r, v], i) => (
          <svg key={i} className={v === 1 ? 'drift' : 'drift2'} style={{ left: `${l}%`, top: `${top}%`, opacity: o, transform: `rotate(${r}deg)` }} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#160CE6" strokeWidth=".7" strokeLinejoin="round">
            <path d="M21 8l-9-5-9 5 9 5 9-5z" />
            <path d="M3 8v8l9 5 9-5V8" />
            <path d="M12 13v8" />
            <path d="M7.5 5.5l9 5" />
          </svg>
        ))}
      </div>

      <LanguageToggle className="lg-lang" />

      <main className="lcard">
        <section aria-label="CariParcel" className="lpanel">
          <div className="lp-orbit" aria-hidden="true"><span /><span /></div>
          <div className="lp-orbit-r" aria-hidden="true"><span /></div>
          <div className="lp-grid" aria-hidden="true" />
          <img className="lp-wm rise" style={{ animationDelay: '.1s' }} src="/logos/cariparcel-wordmark.png" alt="CariParcel" />
          <div className="lmark" aria-hidden="true">
            <div className="lm-glow" />
            <div className="lm-shadow" />
            <div className="lm-logo">
              <div className="lm-float">
                <img src="/logos/cariparcel-logo-3d.png" alt="" />
                <div className="lm-shine-mask"><div className="lm-shine" /></div>
              </div>
            </div>
          </div>
          <div className="lp-cap rise" style={{ animationDelay: '.9s' }}>
            <span>{t('common:shell.subtitleAdmin')}</span>
            <span>{t('system')}</span>
          </div>
        </section>

        <section aria-labelledby="login-title" className="lform">
          <form aria-labelledby="login-title" onSubmit={submit}>
            <h1 id="login-title" className="ltitle rise" style={{ animationDelay: '.35s' }}>{t('welcome')}</h1>
            <p className="lsub rise" style={{ animationDelay: '.42s' }}>{t('subtitle')}</p>
            {error && (
              <div className="lerr" role="alert">
                <Icon name="info" size={16} strokeWidth={2} />
                <span>{error}</span>
              </div>
            )}
            <label className="lfield rise" style={{ animationDelay: '.5s' }}>
              {t('username')}
              <input type="text" name="username" autoComplete="username" placeholder={t('usernamePlaceholder')} value={username} onChange={(e) => setUsername(e.target.value)} aria-invalid={!!error || undefined} />
            </label>
            <label className="lfield rise" style={{ animationDelay: '.58s' }}>
              {t('password')}
              <span className="lpw">
                <input type={showPw ? 'text' : 'password'} name="password" autoComplete="current-password" placeholder={t('passwordPlaceholder')} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error || undefined} />
                <button type="button" className="eye" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? t('hidePassword') : t('showPassword')} aria-pressed={showPw}>
                  <Icon name={showPw ? 'eyeOff' : 'eye'} size={18} strokeWidth={1.8} />
                </button>
              </span>
            </label>
            <button type="submit" className="lbtn rise" style={{ animationDelay: '.66s' }} disabled={busy} aria-busy={busy}>
              {busy ? (
                <>
                  <svg className="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" /></svg>
                  {t('loggingIn')}
                </>
              ) : (
                <>
                  {t('logIn')}
                  <svg className="arr" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
                </>
              )}
            </button>
            <p className="lpublic rise" style={{ animationDelay: '.72s' }}>
              {t('lookingForParcel')} <Link to="/track">{t('trackParcel')}<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>
            </p>
            {USE_MOCK && import.meta.env.DEV && (
              <p className="lhint">Mock login: admin / password · superadmin / password</p>
            )}
          </form>
        </section>
      </main>

      <footer className="lfoot rise" style={{ animationDelay: '.8s' }}>
        <Trans t={t} i18nKey="footer" values={{ year: new Date().getFullYear() }} components={{ heart: <span /> }} />
      </footer>
    </div>
  );
}

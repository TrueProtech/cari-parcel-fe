import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import { api, USE_MOCK, type PublicParcel } from '@/api';
import { LanguageToggle } from '@/i18n/LanguageToggle';
import './tracker.css';

type State = { kind: 'idle' } | { kind: 'loading' } | { kind: 'results'; items: PublicParcel[] } | { kind: 'empty' } | { kind: 'error' };

const PARCEL_PATHS = (
  <>
    <path d="M21 8l-9-5-9 5 9 5 9-5z" />
    <path d="M3 8v8l9 5 9-5V8" />
    <path d="M12 13v8" />
  </>
);

/** Hero decoration: [left%, top%, size, opacity, rotate, drift]. */
const DECO: [number, number, number, number, number, 1 | 2][] = [
  [4, 18, 150, 0.22, -8, 1], [84, 8, 170, 0.18, 10, 2], [16, 58, 90, 0.2, 6, 2], [74, 52, 110, 0.2, -12, 1], [36, 6, 60, 0.18, 0, 1],
  [60, 70, 56, 0.2, 12, 2], [94, 58, 64, 0.16, 8, 1],
];

export default function Tracker() {
  const { t } = useTranslation('tracker');
  const [matric, setMatric] = useState('');
  const [tracking, setTracking] = useState('');
  const [state, setState] = useState<State>({ kind: 'idle' });
  const busy = state.kind === 'loading';
  const ready = matric.trim() !== '' && tracking.trim() !== '';

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setState({ kind: 'loading' });
    try {
      const nums = tracking.split(',').map((n) => n.trim()).filter(Boolean);
      const items = await api.trackParcels(nums, matric);
      setState(items.length ? { kind: 'results', items } : { kind: 'empty' });
    } catch {
      setState({ kind: 'error' });
    }
  };

  // Dev-only: a real mock pair to try (sample data never ships, §10).
  // Picks a student with both a Collection and a Completed parcel so both card types show.
  const [sample, setSample] = useState<{ matric: string; tracking: string } | null>(null);
  useEffect(() => {
    if (!(USE_MOCK && import.meta.env.DEV)) return;
    import('@/api/mock/db').then(({ db }) => {
      const a = db.parcels.find((p) => p.status === 'Collection' && db.parcels.some((q) => q.status === 'Completed' && q.matricNum === p.matricNum));
      const b = a && db.parcels.find((p) => p.status === 'Completed' && p.matricNum === a.matricNum);
      if (a) setSample({ matric: a.matricNum ?? '', tracking: [a.trackingNum, b?.trackingNum].filter(Boolean).join(', ') });
    });
  }, []);

  return (
    <div className="tr">
      <div className="tr-hero">
        <div className="tr-deco" aria-hidden="true">
          <div className="tr-dots" />
          <div className="tr-glow" />
          {DECO.map(([l, top, s, o, r, v], i) => (
            <svg key={i} className={v === 1 ? 'drift' : 'drift2'} style={{ left: `${l}%`, top: `${top}%`, opacity: o, transform: `rotate(${r}deg)` }} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth=".7" strokeLinejoin="round">
              {PARCEL_PATHS}
              <path d="M7.5 5.5l9 5" />
            </svg>
          ))}
        </div>
        <div className="tr-brand">
          <span><img src="/logos/cariparcel-mark.png" alt="" /></span>
          <img src="/logos/cariparcel-wordmark.png" alt="CariParcel" />
          <LanguageToggle className="tr-lang" />
        </div>
        <div className="tr-title">
          <h1 className="tr-h1">{t('title')}</h1>
          <p>{t('intro')}</p>
        </div>
      </div>

      <form aria-label={t('formLabel')} className="tr-form" onSubmit={check}>
        <div className="tr-row">
          <label>
            {t('matric')}
            <input type="text" placeholder={t('matricPlaceholder')} value={matric} onChange={(e) => setMatric(e.target.value)} autoComplete="off" />
          </label>
          <label>
            {t('tracking')}
            <input type="text" placeholder={t('trackingPlaceholder')} value={tracking} onChange={(e) => setTracking(e.target.value)} autoComplete="off" />
          </label>
          <button type="submit" className="tr-btn" disabled={!ready && !busy} aria-busy={busy}>
            {busy && (
              <svg className="spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9" /></svg>
            )}
            {t('check')}
          </button>
        </div>
        <p className="tr-help">{t('help')}</p>
        {sample && (
          <p className="tr-try">
            Mock data:{' '}
            <button
              type="button"
              onClick={() => {
                setMatric(sample.matric);
                setTracking(sample.tracking);
              }}
            >
              fill a sample
            </button>
          </p>
        )}
      </form>

      <div aria-live="polite" className="tr-list">
        {state.kind === 'idle' && (
          <StateBox icon={PARCEL_PATHS} bob title={t('idleTitle')} text={t('idleText')} />
        )}
        {state.kind === 'loading' && <Loading />}
        {state.kind === 'empty' && (
          <StateBox
            icon={<><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5M8.5 8.5l5 5M13.5 8.5l-5 5" /></>}
            title={t('emptyTitle')}
            text={t('emptyText')}
          />
        )}
        {state.kind === 'error' && (
          <StateBox icon={PARCEL_PATHS} title={t('errorTitle')} text={t('errorText')} />
        )}
        {state.kind === 'results' && (
          <>
            <div className="tr-count fade">{t('found', { count: state.items.length })}</div>
            {state.items.map((p, i) => (
              <ResultCard key={p.trackingNum} p={p} delay={i * 0.12} />
            ))}
          </>
        )}
      </div>

      <footer className="tr-foot">{t('footer', { year: new Date().getFullYear() })}</footer>
    </div>
  );
}

function StateBox({ icon, title, text, bob }: { icon: React.ReactNode; title: string; text: string; bob?: boolean }) {
  return (
    <div className="tr-state rise">
      <span className={bob ? 'bob' : undefined} aria-hidden="true">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{icon}</svg>
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
    </div>
  );
}

function Loading() {
  const { t } = useTranslation('tracker');
  const card = (qr: boolean) => (
    <div className="tr-card fade">
      <div className="tr-main" style={{ gap: 12 }}>
        <div className="sk" style={{ width: 60, height: 10 }} />
        <div className="sk" style={{ width: 220, height: 18 }} />
        {[90, 140].map((w, i) => (
          <div key={w} style={{ display: 'flex', gap: 12, marginTop: i ? 0 : 6 }}>
            <div className="sk" style={{ width: 12, height: 12, borderRadius: 999 }} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="sk" style={{ width: w, height: 12 }} />
              <div className="sk" style={{ width: i ? 200 : 240, height: 10 }} />
            </div>
          </div>
        ))}
      </div>
      {qr && <div className="sk" style={{ width: 112, height: 112, flexShrink: 0 }} />}
    </div>
  );
  return (
    <>
      <span className="sr-only">{t('checking')}</span>
      <div className="sk" style={{ width: 130, height: 12 }} />
      {card(true)}
      {card(false)}
    </>
  );
}

function ResultCard({ p, delay }: { p: PublicParcel; delay: number }) {
  const { t } = useTranslation(['tracker', 'common']);
  const collection = p.status === 'Collection';
  return (
    <article className="tr-card rise" style={{ animationDelay: `${delay}s` }}>
      <div className="tr-main">
        <div className="tr-top">
          <div>
            <small>{t('trackingLabel')}</small>
            <h2>{p.trackingNum}</h2>
          </div>
          <span className={`tr-pill ${collection ? 'amber' : 'green'}`}>{t(`common:status.parcel.${p.status}`, { defaultValue: p.status })}</span>
        </div>
        <ol className="tr-tl">
          <li>
            <span className="rail"><span className="dot" /><span className="line" /></span>
            <span><b>{t('added')}</b><small className="num">{p.dateAdded} · {p.location}</small></span>
          </li>
          <li>
            <span className="rail"><span className={`dot ${collection ? 'wait' : 'green'}`} /></span>
            {collection ? (
              <span><b>{t('awaiting')}</b><small>{p.organization} · {p.matricNum}</small></span>
            ) : (
              <span><b>{t('received')}</b><small className="num">{p.dateProcessed} · {p.organization} · {p.matricNum}</small></span>
            )}
          </li>
        </ol>
      </div>
      {collection && <Qr value={`${p.trackingNum}:${p.matricNum}`} />}
    </article>
  );
}

/** QR for Collection parcels: "tracking:matric" (§6). */
function Qr({ value }: { value: string }) {
  const { t } = useTranslation('tracker');
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(value, { margin: 0, width: 224, color: { dark: '#141418', light: '#FFFFFF' } }).then(setSrc).catch(() => setSrc(''));
  }, [value]);
  return (
    <div className="tr-qr">
      {src ? <img src={src} alt={t('qrAlt', { value })} /> : <div className="sk" style={{ width: 112, height: 112 }} />}
      <b>{value}</b>
      <small>{t('qrHint')}</small>
    </div>
  );
}

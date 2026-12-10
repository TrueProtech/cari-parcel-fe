import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { useTranslation } from 'react-i18next';
import { ToastCtx as Ctx, type ToastApi } from './toastContext';

type Kind = 'ok' | 'err';
interface ToastItem {
  id: number;
  kind: Kind;
  title: string;
  message?: string;
}

const DURATION = 4500;
const MAX = 3;

/** Top-right toasts with a countdown bar; auto-dismiss after 4.5s, paused on hover (§5). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => setItems((xs) => xs.filter((t) => t.id !== id)), []);
  const push = useCallback((kind: Kind, title: string, message?: string) => {
    const id = ++seq.current;
    // Newest wins; the oldest drop off past MAX.
    setItems((xs) => [...xs, { id, kind, title, message }].slice(-MAX));
  }, []);

  const api: ToastApi = {
    success: (title, message) => push('ok', title, message),
    error: (title, message) => push('err', title ?? '', message),
  };

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" aria-live="polite">
        {items.map((t) => (
          <Toast key={t.id} item={t} onDone={() => remove(t.id)} />
        ))}
      </div>
    </Ctx.Provider>
  );
}

function Toast({ item, onDone }: { item: ToastItem; onDone: () => void }) {
  const { t } = useTranslation();
  // The CSS bar animation is the timer: it pauses on hover, and its end dismisses the toast.
  return (
    <div className={`toast ${item.kind}`} role={item.kind === 'err' ? 'alert' : 'status'}>
      <span className="ic" aria-hidden="true">
        <Icon name={item.kind === 'ok' ? 'check' : 'info'} size={16} strokeWidth={2.2} />
      </span>
      <div>
        <b>{item.title}</b>
        {item.message && <p>{item.message}</p>}
      </div>
      <button type="button" className="x" aria-label={t('actions.dismiss')} onClick={onDone}>
        <Icon name="close" size={14} strokeWidth={2} />
      </button>
      <span className="bar" style={{ animationDuration: `${DURATION}ms` }} onAnimationEnd={onDone} />
    </div>
  );
}

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';

type Kind = 'ok' | 'err';
interface ToastItem {
  id: number;
  kind: Kind;
  title: string;
  message?: string;
}

interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title?: string, message?: string) => void;
}

const Ctx = createContext<ToastApi | null>(null);
const DURATION = 4500;

/** Top-right toasts with a countdown bar; auto-dismiss after 4.5s, paused on hover (§5). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const remove = useCallback((id: number) => setItems((xs) => xs.filter((t) => t.id !== id)), []);
  const push = useCallback((kind: Kind, title: string, message?: string) => {
    const id = ++seq.current;
    setItems((xs) => [...xs, { id, kind, title, message }]);
  }, []);

  const api: ToastApi = {
    success: (title, message) => push('ok', title, message),
    error: (title = "Couldn't save changes", message = 'Something went wrong. Please try again.') => push('err', title, message),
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
      <button type="button" className="x" aria-label="Dismiss" onClick={onDone}>
        <Icon name="close" size={14} strokeWidth={2} />
      </button>
      <span className="bar" style={{ animationDuration: `${DURATION}ms` }} onAnimationEnd={onDone} />
    </div>
  );
}

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

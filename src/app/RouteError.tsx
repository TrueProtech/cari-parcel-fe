import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { Icon } from '@/components/Icon';

function ErrorScreen({ code, title, message, detail, children, home = true }: { code: string; title: string; message: string; detail?: ReactNode; children?: ReactNode; home?: boolean }) {
  const { t } = useTranslation();
  return (
    <main className="error-page">
      <div className="error-card">
        <span className="error-ic" aria-hidden="true">
          <Icon name="alert" size={28} strokeWidth={1.8} />
        </span>
        <p className="error-code">{code}</p>
        <h1>{title}</h1>
        <p>{message}</p>
        {detail}
        <div className="error-actions">
          {children}
          {home && (
            <Link to="/" className="btn btn-primary">
              {t('errors.goHome')}
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return <ErrorScreen code="404" title={t('errors.notFoundTitle')} message={t('errors.notFoundBody')} />;
}

/** Shown to everyone but the billing owner while the location is suspended. */
export function Suspended({ message, onSignOut }: { message: string; onSignOut: () => void }) {
  const { t } = useTranslation();
  return (
    <ErrorScreen code={t('errors.suspendedCode')} title={t('errors.suspendedTitle')} message={message} home={false}>
      <button type="button" className="btn btn-primary" onClick={onSignOut}>
        {t('errors.signOut')}
      </button>
    </ErrorScreen>
  );
}

/** Router errorElement: catches render and lazy-load errors in any route. */
export function RouteError() {
  const err = useRouteError();
  const { t } = useTranslation();
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFound />;

  console.error(err);
  const msg = err instanceof Error ? err.message : String(err);
  // A new deploy renames the page chunks; a reload fetches the current ones.
  const staleChunk = /dynamically imported module|module script failed/i.test(msg);

  return (
    <ErrorScreen
      code={isRouteErrorResponse(err) ? String(err.status) : t('errors.code')}
      title={staleChunk ? t('errors.newVersionTitle') : t('errors.genericTitle')}
      message={staleChunk ? t('errors.newVersionBody') : t('errors.genericBody')}
      detail={import.meta.env.DEV && <pre className="error-detail">{err instanceof Error ? err.stack : msg}</pre>}
    >
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        {t('errors.reload')}
      </button>
    </ErrorScreen>
  );
}

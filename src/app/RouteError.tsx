import type { ReactNode } from 'react';
import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom';
import { Icon } from '@/components/Icon';

function ErrorScreen({ code, title, message, detail, children, home = true }: { code: string; title: string; message: string; detail?: ReactNode; children?: ReactNode; home?: boolean }) {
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
              Go to home
            </Link>
          )}
        </div>
      </div>
    </main>
  );
}

export function NotFound() {
  return <ErrorScreen code="404" title="Page not found" message="The page you're looking for doesn't exist or has been moved." />;
}

/** Shown to everyone but the billing owner while the location is suspended. */
export function Suspended({ message, onSignOut }: { message: string; onSignOut: () => void }) {
  return (
    <ErrorScreen code="Suspended" title="Account suspended" message={message} home={false}>
      <button type="button" className="btn btn-primary" onClick={onSignOut}>
        Sign out
      </button>
    </ErrorScreen>
  );
}

/** Router errorElement: catches render and lazy-load errors in any route. */
export function RouteError() {
  const err = useRouteError();
  if (isRouteErrorResponse(err) && err.status === 404) return <NotFound />;

  console.error(err);
  const msg = err instanceof Error ? err.message : String(err);
  // A new deploy renames the page chunks; a reload fetches the current ones.
  const staleChunk = /dynamically imported module|module script failed/i.test(msg);

  return (
    <ErrorScreen
      code={isRouteErrorResponse(err) ? String(err.status) : 'Error'}
      title={staleChunk ? 'A new version is available' : 'Something went wrong'}
      message={staleChunk ? 'Reload the page to get the latest version.' : 'An unexpected error occurred. Try reloading the page.'}
      detail={import.meta.env.DEV && <pre className="error-detail">{err instanceof Error ? err.stack : msg}</pre>}
    >
      <button type="button" className="btn" onClick={() => window.location.reload()}>
        Reload page
      </button>
    </ErrorScreen>
  );
}

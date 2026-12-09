import { createContext, useContext, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, SidePanelIcon } from '@/components/Icon';
import { useTheme } from '@/theme/themeContext';
import type { NavItem } from '@/app/nav';
import { BillIcon } from '@/components/billing/BillIcon';
import { Pill } from '@/components/ui/Pill';
import { ChangePasswordModal } from './ChangePasswordModal';
import './shell.css';

const NavIcon = ({ name }: { name: NavItem['icon'] }) =>
  name === 'receipt' ? <BillIcon name="receipt" size={18} strokeWidth={1.7} /> : <Icon name={name} />;

interface ShellCtx {
  menuOpen: boolean;
  toggleMenu: () => void;
}
const ShellContext = createContext<ShellCtx>({ menuOpen: false, toggleMenu: () => {} });
export const useShell = () => useContext(ShellContext);

const TABLET = '(max-width: 1024px) and (min-width: 761px)';

export interface AppShellProps {
  nav: NavItem[];
  subtitle: string; // "Parcel Management KM" | "Super Admin"
  user: { name: string; initials: string; caption?: string };
  homeTo: string;
  onLogout: () => void;
  /** Called on a nav click; call e.preventDefault() to stay put. */
  onNavClick?: (item: NavItem, e: MouseEvent) => void;
}

export function AppShell({ nav, subtitle, user, homeTo, onLogout, onNavClick }: AppShellProps) {
  const { theme, toggle } = useTheme();
  const location = useLocation();
  // Desktop starts expanded; tablet starts as the 72px icon rail (§4).
  const [collapsed, setCollapsed] = useState(() => window.matchMedia(TABLET).matches);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  // Entering tablet width collapses to the icon rail; leaving it restores the expanded sidebar (§4).
  useEffect(() => {
    const mq = window.matchMedia(TABLET);
    const onChange = (e: MediaQueryListEvent) => setCollapsed(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Close the phone menu on navigation, Esc and outside click.
  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.side, .hamb')) setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [menuOpen]);

  const sideLabel = collapsed ? 'Expand sidebar' : 'Collapse sidebar';

  return (
    <ShellContext.Provider value={{ menuOpen, toggleMenu: () => setMenuOpen((o) => !o) }}>
      <div className="app">
        <aside className={`side${collapsed ? ' collapsed' : ''}${menuOpen ? ' menu-open' : ''}`}>
          <div className="brand-row">
            <NavLink to={homeTo} className="brand">
              <span className="brand-mark">
                <img src="/logos/cariparcel-mark.png" alt="CariParcel" />
              </span>
              <span className="lbl brand-text">
                <img className="wm" src="/logos/cariparcel-wordmark.png" alt="" />
                <span>{subtitle}</span>
              </span>
            </NavLink>
            <button
              type="button"
              className="side-btn"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={sideLabel}
              aria-expanded={!collapsed}
              title={sideLabel}
            >
              <SidePanelIcon collapsed={collapsed} />
            </button>
          </div>

          <nav aria-label="Main" className="side-nav">
            {nav.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === homeTo} className="nav-a" title={item.label} onClick={(e) => onNavClick?.(item, e)}>
                <NavIcon name={item.icon} />
                <span className="lbl">{item.label}{item.badge && <> <Pill tone="amber">{item.badge}</Pill></>}</span>
              </NavLink>
            ))}
          </nav>

          <div className="side-section">
            <button type="button" role="switch" aria-checked={theme === 'dark'} onClick={toggle} className="nav-a" title="Dark mode">
              <Icon name="moon" />
              <span className="lbl grow">Dark mode</span>
              <span className="lbl switch" aria-hidden="true">
                <span />
              </span>
            </button>
          </div>

          <div className="side-section side-bottom">
            <div className="user-row">
              <span className="avatar" title={user.name}>
                {user.initials}
              </span>
              <span className="lbl user-text">
                <b>{user.name}</b>
                {user.caption && <span>{user.caption}</span>}
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Change password"
                title="Change password"
                onClick={() => {
                  setMenuOpen(false);
                  setPwOpen(true);
                }}
              >
                <Icon name="key" />
              </button>
              <button type="button" className="icon-btn" aria-label="Logout" title="Logout" onClick={onLogout}>
                <Icon name="logout" />
              </button>
            </div>
          </div>
        </aside>

        <main className="main">
          <Outlet />
          <footer className="foot">
            <span>{new Date().getFullYear()} © Xvancedev.</span>
            <span>Parcel System by Xvancedev</span>
          </footer>
        </main>
      </div>
      <ChangePasswordModal open={pwOpen} name={user.name} onClose={() => setPwOpen(false)} />
    </ShellContext.Provider>
  );
}

export type Crumb = { label: string; to?: string };

/** Title on the left (with a clickable breadcrumb on sub-pages), actions/filters on the right (§5). */
export function PageHeader({ crumbs, title, sub, children }: { crumbs?: Crumb[]; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  const { menuOpen, toggleMenu } = useShell();
  const label = menuOpen ? 'Close menu' : 'Open menu';
  return (
    <header className="page-head">
      <div className="page-title">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="crumb">
            {crumbs.map((c, i) => (
              <span key={i} className="crumb-part">
                {i > 0 && <span className="crumb-sep" aria-hidden="true">/</span>}
                {c.to ? (
                  <Link to={c.to}>
                    {i === 0 && <Icon name="chevLeft" size={14} strokeWidth={2.2} />}
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1>{title}</h1>
        {sub && <span className="page-sub">{sub}</span>}
      </div>
      <button type="button" className="hamb" onClick={toggleMenu} aria-label={label} aria-expanded={menuOpen} title={label}>
        <Icon name={menuOpen ? 'close' : 'menu'} size={20} strokeWidth={1.8} />
      </button>
      {children}
    </header>
  );
}

/** Bordered box on the right of the page header holding filters (§5 Page header). */
export function FilterBox({ children, label, onSubmit }: { children: ReactNode; label: string; onSubmit?: () => void }) {
  return (
    <form
      className="page-actions"
      aria-label={label}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.();
      }}
    >
      {children}
    </form>
  );
}

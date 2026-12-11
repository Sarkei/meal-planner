import type { ReactNode } from 'react';

/**
 * Rahmen der App: schwebende Glas-Leiste am Handy, Kopfzeile mit Aktionen,
 * Glas-Schiene ab 1100 px. Formen und Farben kommen aus `src/styles/koch.css`.
 *
 * Fünf Ziele in der Leiste, alle mit Beschriftung. „Haushalt" bleibt in der
 * Schiene und ist über den Haushaltsnamen in der Kopfzeile erreichbar.
 */

export type NavItem = { id: string; label: string; icon?: ReactNode };

/** Reihenfolge der Leistenziele am Handy — bewusst fünf. */
const LEISTE = ['week', 'shopping', 'recipes', 'chat', 'settings'];

export function AppShell({
  name,
  subtitle,
  mark,
  items,
  active,
  onNavigate,
  theme,
  onToggleTheme,
  actions,
  konto,
  footer,
  children,
}: {
  name: string;
  subtitle: string;
  mark?: ReactNode;
  items: NavItem[];
  active: string;
  onNavigate: (id: string) => void;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  actions?: ReactNode;
  /** Zusatz in der Schiene (Haushalt, Konto). */
  konto?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const start = items[0];
  const leiste = LEISTE.map((id) => items.find((i) => i.id === id)).filter(
    (i): i is NavItem => Boolean(i),
  );
  const themenKnopf = onToggleTheme ? (
    <button
      type="button"
      className="k-iconknopf"
      onClick={onToggleTheme}
      aria-label={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
      title={theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
    >
      <span aria-hidden>{theme === 'dark' ? '☀' : '☾'}</span>
    </button>
  ) : null;

  const marke = (
    <>
      {mark ? <span className="k-marke__zeichen">{mark}</span> : null}
      <span style={{ display: 'grid', textAlign: 'left', minWidth: 0 }}>
        <span className="k-marke__name">{name}</span>
        <span className="k-marke__unter">{subtitle}</span>
      </span>
    </>
  );

  return (
    <div className="k-rahmen">
      <a className="skip-link" href="#inhalt">
        Zum Inhalt
      </a>

      <aside className="k-schiene k-glas" aria-label="Bereiche">
        <button
          type="button"
          className="k-marke"
          onClick={() => onNavigate(start?.id ?? 'week')}
          style={{ border: 0, background: 'none', padding: '4px 8px 14px', cursor: 'pointer' }}
        >
          {marke}
        </button>

        <span className="k-schiene__gruppe">Planen</span>
        {items.slice(0, 4).map((item) => (
          <button
            key={item.id}
            type="button"
            className="k-schiene__ziel"
            aria-current={item.id === active ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}

        <span className="k-schiene__gruppe">Organisieren</span>
        {items.slice(4).map((item) => (
          <button
            key={item.id}
            type="button"
            className="k-schiene__ziel"
            aria-current={item.id === active ? 'page' : undefined}
            onClick={() => onNavigate(item.id)}
          >
            {item.icon}
            {item.label}
          </button>
        ))}

        <div className="k-schiene__fuss">
          {konto ? <div className="k-schiene__konto">{konto}</div> : null}
          {onToggleTheme ? (
            <button type="button" className="k-knopf k-knopf--klein" onClick={onToggleTheme}>
              {theme === 'dark' ? 'Helles Design' : 'Dunkles Design'}
            </button>
          ) : null}
        </div>
      </aside>

      <div className="k-haupt">
        <header className="k-topbar k-glas">
          <div className="k-seite k-topbar__inner">
            <button
              type="button"
              className="k-marke k-topbar__mobil"
              onClick={() => onNavigate(start?.id ?? 'week')}
              style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }}
            >
              {marke}
            </button>
            <div className="k-aktionen">
              {actions}
              {themenKnopf}
            </div>
          </div>
        </header>

        <main id="inhalt">{children}</main>

        {footer ? (
          <footer className="k-seite" style={{ paddingBottom: 32, paddingTop: 8 }}>
            <div style={{ borderTop: '1px solid var(--kante)', paddingTop: 14, color: 'var(--muted)', fontSize: 12 }}>
              {footer}
            </div>
          </footer>
        ) : null}

        <nav className="k-tabbar k-glas" aria-label="Bereiche">
          <div className="k-tabbar__inner">
            {leiste.map((item) => (
              <button
                key={item.id}
                type="button"
                className="k-tabbar__ziel"
                aria-current={item.id === active ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
              >
                <span aria-hidden style={{ display: 'grid', placeItems: 'center', height: 22 }}>
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      </div>
    </div>
  );
}

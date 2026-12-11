import { useEffect, useState } from 'react';
import { useAuth } from './lib/auth';
import { prefetchBereiche } from './lib/api';
import { lazy, Suspense } from 'react';

/*
 * Jede Seite in einem eigenen Bündel: der Erstaufruf lädt nur Rahmen und Woche.
 * Die übrigen Bereiche kommen beim ersten Wechsel nach.
 */
const WeekPage = lazy(() => import('./pages/WeekPage').then((m) => ({ default: m.WeekPage })));
const RecipesPage = lazy(() => import('./pages/RecipesPage').then((m) => ({ default: m.RecipesPage })));
const RecipeDetailPage = lazy(() =>
  import('./pages/RecipeDetailPage').then((m) => ({ default: m.RecipeDetailPage })),
);
const HouseholdPage = lazy(() =>
  import('./pages/HouseholdPage').then((m) => ({ default: m.HouseholdPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const ShoppingPage = lazy(() =>
  import('./pages/ShoppingPage').then((m) => ({ default: m.ShoppingPage })),
);
const ChatPage = lazy(() => import('./pages/ChatPage').then((m) => ({ default: m.ChatPage })));
const AuthPage = lazy(() => import('./pages/AuthPage').then((m) => ({ default: m.AuthPage })));
const ResetPasswordPage = lazy(() =>
  import('./pages/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })),
);
import { BookOpenText, CalendarDays, CookingPot, MessagesSquare, ShoppingBasket, UserRound, Users } from 'lucide-react';
import { AppShell } from './components/AppShell';

export type Route = { name: string; id?: string; params: URLSearchParams };

function parseHash(): Route {
  const raw = window.location.hash.replace(/^#\/?/, '');
  // Query VOR dem Pfad abtrennen: "#/week?w=2026-11-23" -> path "week", Query "w=..."
  const qIndex = raw.indexOf('?');
  const path = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const query = qIndex >= 0 ? raw.slice(qIndex + 1) : '';
  const [name, id] = path.split('/');
  // Die Woche ist die Startseite — alte Links auf die frühere Übersicht landen dort.
  const start = !name || name === 'home' ? 'week' : name;
  return { name: start, id, params: new URLSearchParams(query) };
}

export function navigate(path: string): void {
  window.location.hash = `#/${path}`;
}

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parseHash);
  useEffect(() => {
    const onChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

/** Bereiche der App — höchstens sieben, damit die Kopfzeile ruhig bleibt. */
/*
 * Reihenfolge nach Tims Ablauf: erst die Woche, dann was man dafür einkauft,
 * dann die Rezepte, der Assistent, der Haushalt und zuletzt die Einstellungen.
 */
const NAV = [
  { id: 'week', label: 'Woche', icon: <CalendarDays size={18} aria-hidden /> },
  { id: 'shopping', label: 'Einkauf', icon: <ShoppingBasket size={18} aria-hidden /> },
  { id: 'recipes', label: 'Rezepte', icon: <BookOpenText size={18} aria-hidden /> },
  { id: 'chat', label: 'Assistent', icon: <MessagesSquare size={18} aria-hidden /> },
  { id: 'household', label: 'Haushalt', icon: <Users size={18} aria-hidden /> },
  { id: 'settings', label: 'Profil', icon: <UserRound size={18} aria-hidden /> },
];

export function App() {
  const { user, loading, activeHousehold, households, selectHousehold, logout, settings, applyTheme } = useAuth();
  const route = useRoute();
  const [isDark, setIsDark] = useState(() => document.documentElement.dataset.theme === 'dark');

  useEffect(() => {
    setIsDark(document.documentElement.dataset.theme === 'dark');
  }, [settings.theme]);

  // Alle Bereiche einmal im Hintergrund laden, damit Tab-Wechsel ohne Wartezeit laufen.
  useEffect(() => {
    if (!user || !activeHousehold) return;
    void prefetchBereiche(activeHousehold.id);
  }, [user, activeHousehold]);

  if (route.name === 'reset') {
    const token = route.params.get('token') ?? '';
    return (
      <Suspense fallback={null}>
        <ResetPasswordPage token={token} />
      </Suspense>
    );
  }

  if (loading) {
    return (
      <div className="k-seite" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--muted)', fontSize: 14 }}>
          <CookingPot size={18} className="animate-pulse" aria-hidden /> Wird geladen …
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Suspense fallback={null}>
        <AuthPage />
      </Suspense>
    );
  }

  const page = (() => {
    switch (route.name) {
      case 'chat':
        return <ChatPage />;
      case 'recipes':
        return <RecipesPage />;
      case 'shopping':
        return <ShoppingPage />;
      case 'recipe':
        return <RecipeDetailPage recipeId={route.id} from={route.params.get('from') ?? ''} />;
      case 'household':
        return <HouseholdPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <WeekPage initialWeek={route.params.get('w') ?? undefined} />;
    }
  })();

  const activeId = route.name === 'recipe' ? 'recipes' : route.name;
  const activeLabel = NAV.find((item) => item.id === activeId)?.label ?? 'Woche';
  const householdSelect =
    households.length > 1 ? (
      <select
        className="k-eingabe"
        style={{ width: 'auto', maxWidth: 190, minHeight: 38, padding: '0 10px', fontSize: 13 }}
        value={activeHousehold?.id ?? ''}
        onChange={(e) => selectHousehold(e.target.value)}
        aria-label="Haushalt wählen"
      >
        {households.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </select>
    ) : null;

  return (
    <AppShell
      name="Meal Planner"
      subtitle={activeLabel}
      mark={<CookingPot size={19} aria-hidden />}
      items={NAV}
      active={activeId}
      onNavigate={navigate}
      theme={isDark ? 'dark' : 'light'}
      onToggleTheme={() => {
        const next = isDark ? 'light' : 'dark';
        applyTheme(next);
        setIsDark(next === 'dark');
      }}
      actions={householdSelect}
      konto={
        <>
          <div className="k-schiene__konto">
            {user.displayName}
            {activeHousehold ? ` · ${activeHousehold.name}` : ''}
          </div>
          <button type="button" className="k-knopf k-knopf--klein" onClick={logout}>
            Abmelden
          </button>
        </>
      }
      footer={`Meal Planner · ${user.displayName}${activeHousehold ? ` · ${activeHousehold.name}` : ''}`}
    >
      <div className="k-seite" style={{ paddingTop: 22, paddingBottom: 24 }}>
        <Suspense
          fallback={
            <div style={{ display: 'grid', gap: 12 }} aria-busy="true" aria-label="Bereich wird geladen">
              <div className="k-skelett" style={{ height: 140, borderRadius: 22 }} />
              <div className="k-skelett" style={{ height: 96, borderRadius: 16 }} />
              <div className="k-skelett" style={{ height: 96, borderRadius: 16 }} />
            </div>
          }
        >
          {page}
        </Suspense>
      </div>
    </AppShell>
  );
}
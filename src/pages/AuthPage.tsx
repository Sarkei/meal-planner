import { useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { AlertCircle, ArrowLeft, CookingPot, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';
import { Feld, Knopf, Skelett } from '../components/kit';

type Mode = 'login' | 'register' | 'forgot';

const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

const nutzenpunkte = [
  'Gemeinsame Rezeptsammlung — nichts geht verloren',
  'Wochenpläne im Haushalt, Einkaufsliste auf Knopfdruck',
  'Rezepte aus einer Idee, mit Nährwerten',
  'Favoriten, Bewertungen und Notizen',
];

export function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  // Auf der Demo-Domain gibt es keine Registrierung — sonst wäre der Weg in die echte App sichtbar.
  const isDemoHost = typeof location !== 'undefined' && location.hostname.startsWith('demo-');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [zeigePasswort, setZeigePasswort] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [resetMailed, setResetMailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'register') await register(displayName, email, password);
      else if (mode === 'login') await login(email, password);
      else {
        const data = await api<{ mailed?: boolean; devLink?: string | null }>('/auth/forgot-password', {
          method: 'POST',
          body: { email },
        });
        setResetMailed(Boolean(data.mailed));
        setResetLink(data.devLink ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Etwas ist schiefgelaufen.');
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setResetLink(null);
    setResetMailed(false);
    setZeigePasswort(false);
  };

  /** Pfeiltasten wechseln zwischen Anmelden und Registrieren (tablist-Verhalten). */
  const tabKeys = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (isDemoHost) return;
    event.preventDefault();
    switchMode(mode === 'login' ? 'register' : 'login');
  };

  const titel =
    mode === 'register' ? 'Konto anlegen' : mode === 'login' ? 'Willkommen zurück' : 'Passwort zurücksetzen';

  const unter =
    mode === 'register'
      ? 'Ein Konto für den ganzen Haushalt — den Einladungscode gibst du danach ein.'
      : mode === 'login'
        ? 'Melde dich an, um Wochenplan und Einkaufsliste zu sehen.'
        : 'Wir schicken dir einen Link zum Zurücksetzen — er gilt eine Stunde.';

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'grid', placeItems: 'center' }}>
      <div
        className="min-[900px]:grid-cols-[1.04fr_0.96fr] min-[900px]:items-center min-[900px]:gap-12"
        style={{
          width: '100%',
          maxWidth: 1080,
          margin: '0 auto',
          padding: '24px 16px 32px',
          display: 'grid',
          gap: 22,
          alignContent: 'center',
        }}
      >
        {/* Markenbühne: ab 900 px mit Claim, Nutzenpunkten und Wochenvorschau.
            Darunter bleibt ein knapper Kopf mit Verlaufszeichen stehen. */}
        <aside style={{ display: 'grid', gap: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span
              aria-hidden="true"
              style={{
                display: 'grid',
                placeItems: 'center',
                width: 44,
                height: 44,
                flexShrink: 0,
                borderRadius: 14,
                background: 'var(--verlauf-marke)',
                color: 'var(--on-accent)',
                boxShadow: 'var(--schatten-sm)',
              }}
            >
              <CookingPot size={22} />
            </span>
            <span style={{ display: 'grid', gap: 1, minWidth: 0 }}>
              <span style={{ fontSize: 17, fontWeight: 660, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                Meal Planner
              </span>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>Gemeinsam planen</span>
            </span>
          </div>

          <div className="hidden min-[900px]:grid" style={{ gap: 22 }}>
            <h1
              style={{
                margin: 0,
                fontSize: 'clamp(30px, 3.4vw, 46px)',
                fontWeight: 670,
                letterSpacing: '-0.045em',
                lineHeight: 1.03,
              }}
            >
              Die Woche essen,
              <br />
              <span className="k-verlauf">nicht verplanen.</span>
            </h1>

            <ul style={{ display: 'grid', gap: 10, margin: 0, padding: 0, listStyle: 'none' }}>
              {nutzenpunkte.map((punkt) => (
                <li
                  key={punkt}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13.5, lineHeight: 1.5 }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      marginTop: 7,
                      width: 6,
                      height: 6,
                      flexShrink: 0,
                      borderRadius: 3,
                      background: 'var(--verlauf-held)',
                    }}
                  />
                  <span style={{ color: 'var(--muted)' }}>{punkt}</span>
                </li>
              ))}
            </ul>

            {/* Wochenvorschau als Raster — reines CSS, keine Bilddatei */}
            <div className="k-karte" style={{ padding: 16 }} aria-hidden="true">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                <span style={{ fontSize: 12, fontWeight: 620, color: 'var(--muted)' }}>Diese Woche</span>
                <span className="k-badge k-badge--akzent">7 Tage geplant</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
                {WOCHENTAGE.map((tag, i) => (
                  <div key={tag} style={{ display: 'grid', gap: 6, justifyItems: 'center' }}>
                    <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>{tag}</span>
                    <span
                      style={{
                        display: 'block',
                        width: '100%',
                        height: 30,
                        borderRadius: 8,
                        border: i % 4 === 3 ? '1px dashed var(--line-strong)' : '1px solid transparent',
                        background: i % 4 === 3 ? 'transparent' : 'var(--accent-soft)',
                      }}
                    />
                  </div>
                ))}
              </div>
            </div>

            <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
              Selbst gehostet — deine Daten bleiben bei dir.
            </p>
          </div>
        </aside>

        {/* Formkarte: dieselbe Fläche für Anmelden, Registrieren und Zurücksetzen. */}
        <section
          aria-label="Anmeldung"
          style={{
            display: 'grid',
            gap: 16,
            padding: 24,
            border: '1px solid var(--kante)',
            borderRadius: 'var(--radius-lg)',
            background: 'var(--surface)',
            boxShadow: 'var(--schatten)',
          }}
        >
          {mode !== 'forgot' ? (
            <div className="k-segment" role="tablist" aria-label="Anmelden oder registrieren">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                tabIndex={mode === 'login' ? 0 : -1}
                className="k-segment__knopf"
                style={{ minHeight: 44 }}
                onClick={() => switchMode('login')}
                onKeyDown={tabKeys}
              >
                Anmelden
              </button>
              {!isDemoHost && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  tabIndex={mode === 'register' ? 0 : -1}
                  className="k-segment__knopf"
                  style={{ minHeight: 44 }}
                  onClick={() => switchMode('register')}
                  onKeyDown={tabKeys}
                >
                  Registrieren
                </button>
              )}
            </div>
          ) : (
            <div>
              <Knopf variante="still" onClick={() => switchMode('login')}>
                <ArrowLeft size={16} aria-hidden="true" /> Zurück zur Anmeldung
              </Knopf>
            </div>
          )}

          <form ref={formRef} onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <div style={{ display: 'grid', gap: 4 }}>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 660, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
                {titel}
              </h2>
              <p style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--muted)' }}>{unter}</p>
            </div>

            {mode === 'register' && (
              <Feld
                label="Name"
                id="name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Vor- und Nachname"
                required
                minLength={2}
                autoComplete="name"
              />
            )}

            <Feld
              label="E-Mail"
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@beispiel.de"
              required
              autoComplete="email"
            />

            {mode !== 'forgot' && (
              <div className="k-feld">
                <label className="k-label" htmlFor="password">
                  Passwort
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="password"
                    type={zeigePasswort ? 'text' : 'password'}
                    className="k-eingabe"
                    style={{ paddingRight: 52 }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'mindestens 8 Zeichen' : '••••••••'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  />
                  <Knopf
                    variante="still"
                    kreis
                    onClick={() => setZeigePasswort((v) => !v)}
                    aria-label={zeigePasswort ? 'Passwort verbergen' : 'Passwort anzeigen'}
                    aria-pressed={zeigePasswort}
                    style={{ position: 'absolute', right: 1, top: '50%', transform: 'translateY(-50%)' }}
                  >
                    {zeigePasswort ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
                  </Knopf>
                </div>
              </div>
            )}

            {/* Zustand: Fehler — Klartext in --danger, mit Weg zum erneuten Versuch. */}
            {error && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                <AlertCircle size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0, color: 'var(--danger)' }} />
                <p role="alert" style={{ margin: 0, flex: 1, minWidth: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--danger)' }}>
                  {error}
                </p>
                <Knopf
                  variante="still"
                  onClick={() => formRef.current?.requestSubmit()}
                  disabled={busy}
                  style={{ flexShrink: 0, color: 'var(--danger)' }}
                >
                  Erneut
                </Knopf>
              </div>
            )}

            {/* Zustand: lädt — Skelett dort, wo gleich die Antwort steht. */}
            {mode === 'forgot' && busy && (
              <div style={{ display: 'grid', gap: 8 }} aria-hidden="true">
                <Skelett hoehe={12} breite="72%" />
                <Skelett hoehe={12} breite="48%" />
              </div>
            )}

            {/* Zustand: leer — die Mail ist raus, der nächste Schritt steht daneben. */}
            {mode === 'forgot' && !busy && resetMailed && (
              <div style={{ display: 'grid', gap: 10 }}>
                <p style={{ margin: 0, display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, lineHeight: 1.5 }}>
                  <MailCheck size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent)' }} />
                  <span>Wenn es ein Konto gibt, ist die Mail unterwegs. Der Link gilt eine Stunde.</span>
                </p>
                <div className="k-reihe">
                  <Knopf onClick={() => formRef.current?.requestSubmit()} disabled={busy || !email}>
                    Erneut senden
                  </Knopf>
                  <Knopf variante="still" onClick={() => switchMode('login')}>
                    Zur Anmeldung
                  </Knopf>
                </div>
              </div>
            )}

            {mode === 'forgot' && resetLink && (
              <div
                style={{
                  display: 'grid',
                  gap: 6,
                  padding: '12px 14px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                }}
              >
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>
                  Kein Mailversand eingerichtet — hier ist der Link:
                </p>
                <a
                  href={resetLink}
                  style={{ color: 'var(--accent-ink)', fontSize: 12.5, wordBreak: 'break-all', textUnderlineOffset: 3 }}
                >
                  {resetLink}
                </a>
              </div>
            )}

            <Knopf
              type="submit"
              variante="voll"
              disabled={busy}
              style={{ width: '100%', minHeight: 46, marginTop: 2 }}
            >
              {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {mode === 'register' ? 'Konto erstellen' : mode === 'login' ? 'Anmelden' : 'Link anfordern'}
            </Knopf>

            {mode === 'login' && (
              <div>
                <Knopf variante="still" onClick={() => switchMode('forgot')} style={{ paddingLeft: 0 }}>
                  Passwort vergessen?
                </Knopf>
              </div>
            )}
          </form>

          <p
            style={{
              margin: 0,
              paddingTop: 14,
              borderTop: '1px solid var(--line)',
              fontSize: 11.5,
              lineHeight: 1.55,
              color: 'var(--muted)',
            }}
          >
            Nach der Registrierung legst du im Tab „Haushalt" einen eigenen an oder trittst mit einem
            Einladungscode bei. Alle Rezepte der Sammlung sind für alle sichtbar.
          </p>
        </section>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useAuth } from '../lib/auth';
import { api } from '../lib/api';
import { AlertCircle, ArrowLeft, CookingPot, Eye, EyeOff, Loader2, MailCheck } from 'lucide-react';

type Mode = 'login' | 'register' | 'forgot';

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

  return (
    <div className="anmeldung">
      <div className="anmeldung__inhalt">
        {/* Markenfläche: Desktop links, mobil ein kompakter Kopf */}
        <aside className="marken-flaeche">
          <div className="marken-flaeche__kopf">
            <span className="marken-flaeche__zeichen" aria-hidden="true">
              <CookingPot className="h-6 w-6" />
            </span>
            <span className="marken-flaeche__wortmarke">
              <span className="marken-flaeche__name">Meal Planner</span>
              <span className="marken-flaeche__unter">Gemeinsam planen</span>
            </span>
          </div>

          <div className="marken-flaeche__text">
            <h1 className="marken-flaeche__claim">
              Die Woche essen,
              <br />
              nicht verplanen.
            </h1>
            <ul className="marken-flaeche__punkte">
              <li>Gemeinsame Rezeptsammlung — nichts geht verloren</li>
              <li>Wochenpläne im Haushalt, Einkaufsliste auf Knopfdruck</li>
              <li>Rezepte aus einer Idee, mit Nährwerten</li>
              <li>Favoriten, Bewertungen und Notizen</li>
            </ul>
          </div>

          {/* Wochenvorschau als Raster — reines CSS, keine Bilddatei */}
          <div className="wochen-vorschau" aria-hidden="true">
            <div className="wochen-vorschau__kopf">
              <span>Diese Woche</span>
              <span className="wochen-vorschau__pill">7 Tage geplant</span>
            </div>
            <div className="wochen-vorschau__tage">
              {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((tag, i) => (
                <div key={tag} className="wochen-vorschau__tag">
                  <span className="wochen-vorschau__label">{tag}</span>
                  <span
                    className={`wochen-vorschau__feld${i % 4 === 3 ? ' wochen-vorschau__feld--leer' : ''}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <p className="marken-flaeche__fuss">Selbst gehostet — deine Daten bleiben bei dir.</p>
        </aside>

        <section className="anmeldung__karte" aria-label="Anmeldung">
          {mode !== 'forgot' ? (
            <div className="auth-tabs" role="tablist" aria-label="Anmelden oder registrieren">
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                tabIndex={mode === 'login' ? 0 : -1}
                className="auth-tab"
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
                  className="auth-tab"
                  onClick={() => switchMode('register')}
                  onKeyDown={tabKeys}
                >
                  Registrieren
                </button>
              )}
            </div>
          ) : (
            <button type="button" className="auth-zurueck" onClick={() => switchMode('login')}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Zurück zur Anmeldung
            </button>
          )}

          <form onSubmit={submit} className="auth-form">
            <div className="auth-form__kopf">
              <h2 className="auth-form__titel">
                {mode === 'register'
                  ? 'Konto anlegen'
                  : mode === 'login'
                    ? 'Willkommen zurück'
                    : 'Passwort zurücksetzen'}
              </h2>
              <p className="auth-form__unter">
                {mode === 'register'
                  ? 'Ein Konto für den ganzen Haushalt — den Einladungscode gibst du danach ein.'
                  : mode === 'login'
                    ? 'Melde dich an, um Wochenplan und Einkaufsliste zu sehen.'
                    : 'Wir schicken dir einen Link zum Zurücksetzen — er gilt eine Stunde.'}
              </p>
            </div>

            {mode === 'register' && (
              <div>
                <label className="label" htmlFor="name">
                  Name
                </label>
                <input
                  id="name"
                  className="input"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Vor- und Nachname"
                  required
                  minLength={2}
                  autoComplete="name"
                />
              </div>
            )}

            <div>
              <label className="label" htmlFor="email">
                E-Mail
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@beispiel.de"
                required
                autoComplete="email"
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <label className="label" htmlFor="password">
                  Passwort
                </label>
                <div className="auth-feld">
                  <input
                    id="password"
                    type={zeigePasswort ? 'text' : 'password'}
                    className="input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'mindestens 8 Zeichen' : '••••••••'}
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  />
                  <button
                    type="button"
                    className="auth-feld__auge"
                    onClick={() => setZeigePasswort((v) => !v)}
                    aria-label={zeigePasswort ? 'Passwort verbergen' : 'Passwort anzeigen'}
                    aria-pressed={zeigePasswort}
                  >
                    {zeigePasswort ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="auth-fehler" role="alert">
                <AlertCircle className="h-4 w-4" aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            {mode === 'forgot' && resetMailed && (
              <p className="auth-info">
                <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Wenn es ein Konto gibt, ist die Mail unterwegs. Der Link gilt eine Stunde.
              </p>
            )}

            {mode === 'forgot' && resetLink && (
              <div className="auth-info auth-info--link">
                <p>Kein Mailversand eingerichtet — hier ist der Link:</p>
                <a href={resetLink}>{resetLink}</a>
              </div>
            )}

            <button type="submit" className="btn btn-primary auth-knopf" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {mode === 'register' ? 'Konto erstellen' : mode === 'login' ? 'Anmelden' : 'Link anfordern'}
            </button>

            {mode === 'login' && (
              <div className="auth-form__fuss">
                <button type="button" className="auth-link" onClick={() => switchMode('forgot')}>
                  Passwort vergessen?
                </button>
              </div>
            )}
          </form>

          <p className="auth-hinweis">
            Nach der Registrierung legst du im Tab „Haushalt" einen eigenen an oder trittst mit einem
            Einladungscode bei. Alle Rezepte der Sammlung sind für alle sichtbar.
          </p>
        </section>
      </div>
    </div>
  );
}

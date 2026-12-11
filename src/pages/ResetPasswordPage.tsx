import { useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, CookingPot, Loader2 } from 'lucide-react';
import { api, setToken } from '../lib/api';
import { useAuth } from '../lib/auth';
import { navigate } from '../App';
import { Feld, Knopf, Skelett } from '../components/kit';

export function ResetPasswordPage({ token }: { token: string }) {
  const { refresh } = useAuth();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== repeat) {
      setError('Die Passwörter stimmen nicht überein.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ token: string }>('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword: password },
      });
      setToken(data.token);
      await refresh();
      setDone(true);
      setTimeout(() => navigate('week'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Zurücksetzen fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'grid', placeItems: 'center' }}>
      <div style={{ width: '100%', maxWidth: 420, margin: '0 auto', padding: '24px 16px 32px' }}>
        {/* Dieselbe Formkarte wie bei der Anmeldung — nur ein Weg, ein Feld. */}
        <section
          aria-label="Neues Passwort"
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
            <div style={{ display: 'grid', gap: 2, minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: 21, fontWeight: 660, letterSpacing: '-0.03em', lineHeight: 1.15 }}>
                Neues Passwort
              </h1>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted)' }}>Der Link ist eine Stunde gültig.</p>
            </div>
          </div>

          {done ? (
            <p
              style={{
                margin: 0,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 8,
                fontSize: 13.5,
                lineHeight: 1.5,
                color: 'var(--success)',
              }}
            >
              <CheckCircle2 size={16} aria-hidden="true" style={{ marginTop: 2, flexShrink: 0 }} />
              <span>Passwort gespeichert — du wirst angemeldet.</span>
            </p>
          ) : (
            <form ref={formRef} onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
              <Feld
                label="Neues Passwort"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
                autoComplete="new-password"
              />
              <Feld
                label="Passwort wiederholen"
                type="password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                minLength={8}
                required
                autoComplete="new-password"
              />

              {/* Zustand: Fehler — Klartext in --danger, „Erneut" schickt dasselbe Formular. */}
              {error && (
                <div style={{ display: 'grid', gap: 8, justifyItems: 'start' }}>
                  <p role="alert" style={{ margin: 0, fontSize: 13, lineHeight: 1.5, color: 'var(--danger)' }}>
                    {error}
                  </p>
                  <Knopf onClick={() => formRef.current?.requestSubmit()} disabled={busy || password.length < 8}>
                    Erneut
                  </Knopf>
                </div>
              )}

              {/* Zustand: lädt — Skelett dort, wo gleich die Bestätigung steht. */}
              {busy && (
                <div style={{ display: 'grid', gap: 8 }} aria-hidden="true">
                  <Skelett hoehe={12} breite="72%" />
                  <Skelett hoehe={12} breite="46%" />
                </div>
              )}

              <Knopf
                type="submit"
                variante="voll"
                disabled={busy || password.length < 8}
                style={{ width: '100%', minHeight: 46 }}
              >
                {busy && <Loader2 size={16} className="animate-spin" aria-hidden="true" />} Passwort speichern
              </Knopf>

              <div>
                <Knopf variante="still" onClick={() => navigate('week')} style={{ paddingLeft: 0 }}>
                  <ArrowLeft size={15} aria-hidden="true" /> Abbrechen
                </Knopf>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

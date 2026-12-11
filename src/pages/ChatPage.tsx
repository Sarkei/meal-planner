import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Loader2, Sparkles, Trash2, X } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ChatText } from '../components/ChatText';
import { Knopf, Pille, Skelett } from '../components/kit';

type ChatAction = { tool: string; summary: string; ok: boolean };
type ChatMessage = {
  id: number | string;
  role: 'user' | 'assistant';
  content: string;
  actions?: ChatAction[];
  created_at?: string;
};

const SUGGESTIONS = [
  'Was koche ich diese Woche?',
  'Plan mir eine schnelle Woche, nichts Scharfes',
  'Der Wochenplan gefällt mir nicht, mach ihn neu',
  'Ich mag keinen Rosenkohl',
  'Zeig mir vegane Rezepte unter 30 Minuten',
];

const TOOL_LABELS: Record<string, string> = {
  rezepte_suchen: 'Rezepte durchsucht',
  rezept_details: 'Rezept gelesen',
  wochenplan_lesen: 'Wochenplan gelesen',
  einstellungen_lesen: 'Einstellungen gelesen',
  einstellungen_aendern: 'Einstellungen geändert',
  abneigung_hinzufuegen: 'Abneigung gespeichert',
  abneigung_entfernen: 'Abneigung entfernt',
  haushalt_vorgaben_aendern: 'Haushalt geändert',
  woche_planen: 'Woche geplant',
  mahlzeit_hinzufuegen: 'Mahlzeit eingetragen',
  mahlzeit_entfernen: 'Mahlzeit entfernt',
  woche_leeren: 'Woche geleert',
  favorit_setzen: 'Favorit geändert',
  einkaufsliste_lesen: 'Einkaufsliste gelesen',
  einkauf_hinzufuegen: 'Artikel ergänzt',
  rezept_anlegen: 'Rezept angelegt',
};

/** Tagesschlüssel in lokaler Zeit (YYYY-MM-DD) für die Datums-Trenner. */
function tagKey(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Überschrift für einen Tag: Heute, Gestern oder ausgeschriebenes Datum. */
function tagLabel(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  const heute = new Date();
  const gestern = new Date();
  gestern.setDate(heute.getDate() - 1);
  if (tagKey(iso) === tagKey(heute.toISOString())) return 'Heute';
  if (tagKey(iso) === tagKey(gestern.toISOString())) return 'Gestern';
  return d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });
}

/** Uhrzeit HH:MM in lokaler Zeit. */
function zeitLabel(iso?: string): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
}

/** Fläche einer Sprechblase — Assistent ruhig auf --surface-2, Nutzer auf --accent-soft. */
const blaseAssistent: React.CSSProperties = {
  display: 'grid',
  gap: 8,
  maxWidth: '100%',
  padding: '11px 14px',
  border: '1px solid var(--line)',
  borderRadius: '16px 16px 16px 8px',
  background: 'var(--surface-2)',
  color: 'var(--ink)',
  fontSize: 13.5,
  lineHeight: 1.55,
};

const blaseNutzer: React.CSSProperties = {
  display: 'grid',
  gap: 8,
  maxWidth: '100%',
  padding: '11px 14px',
  border: '1px solid color-mix(in srgb, var(--accent) 26%, var(--line))',
  borderRadius: '16px 16px 8px 16px',
  background: 'var(--accent-soft)',
  color: 'var(--accent-ink)',
  fontSize: 13.5,
  lineHeight: 1.55,
};

/** Skelett in der Form des Verlaufs: zwei Antworten, eine eigene Nachricht. */
function VerlaufSkelett() {
  return (
    <div style={{ display: 'grid', gap: 14 }} aria-hidden>
      <div style={{ display: 'grid', gap: 6, justifyItems: 'start', maxWidth: '82%' }}>
        <Skelett hoehe={10} breite={62} />
        <Skelett hoehe={58} radius={16} />
      </div>
      <div style={{ display: 'grid', gap: 6, justifyItems: 'end', maxWidth: '70%', marginLeft: 'auto' }}>
        <Skelett hoehe={10} breite={44} />
        <Skelett hoehe={44} radius={16} />
      </div>
      <div style={{ display: 'grid', gap: 6, justifyItems: 'start', maxWidth: '82%' }}>
        <Skelett hoehe={10} breite={70} />
        <Skelett hoehe={78} radius={16} />
      </div>
    </div>
  );
}

/**
 * Assistent-Chat: ruhiger Verlauf mit Datums-Trennern wie im Messenger,
 * Sprechblasen aus den Tokens (Assistent --surface-2, Nutzer --accent-soft)
 * und einer Eingabezeile, die am Handy über der Tastatur bleibt.
 */
export function ChatPage() {
  const { activeHousehold, refresh, user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Entwurf überlebt Tab-Wechsel und Neuladen
  const draftKey = `mealplanner.chatDraft.${user?.id ?? 'anon'}`;
  const [draft, setDraft] = useState(() => localStorage.getItem(draftKey) ?? '');
  const [busy, setBusy] = useState(false);
  const [laedt, setLaedt] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Der Chat muss der sichtbaren Fläche folgen, sonst liegt die Eingabezeile
  // auf dem Handy hinter der Tastatur (100dvh kennt die Tastatur nicht).
  const [sichtbareHoehe, setSichtbareHoehe] = useState<number | null>(null);

  // Kopfzeile der App messen: ihre Höhe hängt vom Theme/Viewport ab (mal 56, mal 64 px).
  const [kopfHoehe, setKopfHoehe] = useState(64);

  useEffect(() => {
    const messen = () => {
      const el = document.querySelector('.app-header, .k-topbar');
      if (el) setKopfHoehe(Math.round(el.getBoundingClientRect().height));
    };
    messen();
    window.addEventListener('resize', messen);
    return () => window.removeEventListener('resize', messen);
  }, []);

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const aktualisieren = () => setSichtbareHoehe(Math.round(vv.height));
    aktualisieren();
    vv.addEventListener('resize', aktualisieren);
    vv.addEventListener('scroll', aktualisieren);
    return () => {
      vv.removeEventListener('resize', aktualisieren);
      vv.removeEventListener('scroll', aktualisieren);
    };
  }, []);

  /** Textfeld wächst mit dem Inhalt statt Scrollbalken zu zeigen */
  const autoGrow = (el: HTMLTextAreaElement) => {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (!draft) {
      el.style.height = '';
      return;
    }
    autoGrow(el);
  }, [draft]);

  useEffect(() => {
    if (draft) localStorage.setItem(draftKey, draft);
    else localStorage.removeItem(draftKey);
  }, [draft, draftKey]);

  // Nach unten scrollen, aber nur innerhalb der Chatbox — die Seite selbst bleibt stehen.
  const scrollDown = useCallback(() => {
    window.setTimeout(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    }, 50);
  }, []);

  const laden = useCallback(async () => {
    setLaedt(true);
    setError(null);
    try {
      const data = await api<{ messages: ChatMessage[] }>('/chat/messages');
      setMessages(data.messages ?? []);
      scrollDown();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Chat konnte nicht geladen werden.');
    } finally {
      setLaedt(false);
    }
  }, [scrollDown]);

  useEffect(() => {
    void laden();
  }, [laden]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setDraft('');
    setError(null);
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}`, role: 'user', content: message, created_at: new Date().toISOString() },
    ]);
    scrollDown();
    try {
      const data = await api<{
        reply: string;
        actions: ChatAction[];
        id?: number | null;
        createdAt?: string | null;
      }>('/chat', {
        method: 'POST',
        body: { message, householdId: activeHousehold?.id },
      });
      setMessages((prev) => [
        ...prev,
        {
          id: data.id ?? `a-${Date.now()}`,
          role: 'assistant',
          content: data.reply,
          actions: data.actions,
          created_at: data.createdAt ?? new Date().toISOString(),
        },
      ]);
      // Profil-Vorgaben im Kopf der App sofort nachziehen, wenn der Assistent sie geändert hat
      if (
        data.actions.some((a) =>
          ['einstellungen_aendern', 'abneigung_hinzufuegen', 'abneigung_entfernen', 'haushalt_vorgaben_aendern'].includes(a.tool),
        )
      ) {
        void refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Der Assistent antwortet gerade nicht.');
    } finally {
      setBusy(false);
      scrollDown();
    }
  };

  const reset = async () => {
    if (!window.confirm('Den ganzen Chatverlauf löschen?')) return;
    try {
      await api('/chat/messages', { method: 'DELETE' });
      setMessages([]);
      setDraft('');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.');
    }
  };

  const leer = !laedt && messages.length === 0;

  return (
    // Höhe folgt dem sichtbaren Bereich (visualViewport). Auf dem Handy schrumpft
    // --vv-height, sobald die Tastatur aufgeht — dadurch bleibt die Eingabezeile sichtbar.
    <div
      className="flex w-full flex-col gap-3"
      style={{
        height: `calc(${sichtbareHoehe ? `${sichtbareHoehe}px` : 'var(--vv-height, 100dvh)'} - ${kopfHoehe}px - 5.5rem)`,
      }}
    >
      {/* Kopf: Zweck des Chats und Verlauf löschen — kein Held mit Zahl. */}
      <header
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'grid', gap: 3, minWidth: 0 }}>
          <span className="k-auge">Assistent</span>
          <h1 style={{ margin: 0, fontSize: 'clamp(22px, 4.4vw, 28px)', fontWeight: 660, letterSpacing: '-0.03em', lineHeight: 1.1 }}>
            Küchen-Chat
          </h1>
          <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: 'var(--muted)' }}>
            Frag nach Rezepten, ändere Wochenplan und Vorgaben — er kennt deine Einstellungen
            {activeHousehold ? ` und den Haushalt ${activeHousehold.name}` : ''}.
          </p>
        </div>
        {messages.length > 0 && (
          <Knopf
            variante="still"
            onClick={() => void reset()}
            style={{ flexShrink: 0 }}
            aria-label="Verlauf löschen"
          >
            <Trash2 size={15} aria-hidden /> Verlauf löschen
          </Knopf>
        )}
      </header>

      {/* Verlauf: die Nachrichten liegen direkt auf dem Hintergrund, keine äußere Box. */}
      <div
        ref={scrollRef}
        style={{
          minHeight: 0,
          flex: 1,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          display: 'grid',
          alignContent: 'start',
          gap: 12,
          padding: '4px 0',
        }}
      >
        {laedt && <VerlaufSkelett />}

        {leer && (
          <div style={{ display: 'grid', gap: 14, padding: '4px 0' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                padding: '14px 16px',
                borderRadius: 16,
                border: '1px solid color-mix(in srgb, var(--accent) 22%, var(--line))',
                background: 'linear-gradient(140deg, var(--accent-soft), transparent 70%), var(--surface)',
                color: 'var(--ink)',
              }}
            >
              <Sparkles size={16} style={{ marginTop: 2, flexShrink: 0, color: 'var(--accent)' }} aria-hidden />
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>
                Ich kenne deine Rezepte, deine Abneigungen und den Wochenplan. Sag mir, was du willst — ich passe es
                direkt an.
              </p>
            </div>
            <div className="k-reihe">
              {SUGGESTIONS.map((s) => (
                <Pille
                  key={s}
                  onClick={() => void send(s)}
                  style={{
                    minHeight: 44,
                    maxWidth: '100%',
                    padding: '8px 14px',
                    textAlign: 'left',
                    whiteSpace: 'normal',
                    lineHeight: 1.4,
                    fontSize: 13,
                  }}
                >
                  {s}
                </Pille>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, index) => {
          const eigen = m.role === 'user';
          const vorherige = index > 0 ? messages[index - 1] : null;
          // Datums-Trenner, sobald ein neuer Kalendertag beginnt (wie im Messenger)
          const neuerTag = !vorherige || tagKey(vorherige.created_at) !== tagKey(m.created_at);
          return (
            <div key={m.id} style={{ width: '100%' }}>
              {neuerTag && (
                <div
                  style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0 12px' }}
                  aria-label={tagLabel(m.created_at)}
                >
                  <span style={{ height: 1, flex: 1, background: 'var(--line)' }} />
                  <span className="k-badge" style={{ letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                    {tagLabel(m.created_at)}
                  </span>
                  <span style={{ height: 1, flex: 1, background: 'var(--line)' }} />
                </div>
              )}
              <div style={{ display: 'flex', width: '100%', justifyContent: eigen ? 'flex-end' : 'flex-start' }}>
                {/* Breite: der Verlauf bleibt ruhig, Sprechblasen enden bei 75 % */}
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: eigen ? 'flex-end' : 'flex-start',
                    gap: 3,
                    width: 'fit-content',
                  }}
                  className="max-w-[92%] sm:max-w-[75%]"
                >
                  <span
                    style={{
                      padding: '0 4px',
                      fontSize: 10,
                      fontWeight: 650,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      color: 'var(--muted)',
                    }}
                  >
                    {eigen ? 'Du' : 'Assistent'}
                  </span>
                  <div style={eigen ? blaseNutzer : blaseAssistent}>
                    {eigen ? (
                      <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{m.content}</p>
                    ) : (
                      <ChatText text={m.content} />
                    )}
                    {(m.actions?.length ?? 0) > 0 && (
                      <div
                        style={{
                          display: 'grid',
                          gap: 4,
                          paddingTop: 8,
                          borderTop: `1px solid ${
                            eigen ? 'color-mix(in srgb, var(--accent-ink) 22%, transparent)' : 'var(--line)'
                          }`,
                        }}
                      >
                        {m.actions?.map((a, i) => (
                          <p
                            key={`${a.tool}-${i}`}
                            style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 620 }}
                            title={a.summary}
                          >
                            {a.ok ? <Check size={12} aria-hidden /> : <X size={12} aria-hidden />}
                            {TOOL_LABELS[a.tool] ?? a.tool}
                            {a.summary ? (
                              <span style={{ fontWeight: 400, opacity: 0.7 }}>· {a.summary}</span>
                            ) : null}
                          </p>
                        ))}
                      </div>
                    )}
                    <p
                      style={{
                        margin: 0,
                        textAlign: 'right',
                        fontSize: 10,
                        fontVariantNumeric: 'tabular-nums',
                        opacity: 0.62,
                      }}
                    >
                      {zeitLabel(m.created_at)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {busy && (
          <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
            <div style={{ ...blaseAssistent, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--muted)' }}>
              <Loader2 size={14} className="animate-spin" aria-hidden /> denkt nach …
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '6px 6px 6px 12px',
            borderRadius: 14,
            background: 'var(--danger-soft)',
            color: 'var(--danger)',
            fontSize: 13,
          }}
        >
          <span style={{ flex: 1, minWidth: 0, lineHeight: 1.45 }}>{error}</span>
          <Knopf variante="still" onClick={() => void laden()} style={{ color: 'var(--danger)', flexShrink: 0 }}>
            Erneut
          </Knopf>
        </div>
      )}

      {/* Eingabezeile: eigene Fläche am unteren Rand, Knopf mit 44 px. */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
        style={{
          flexShrink: 0,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 8,
          padding: 6,
          border: '1px solid var(--line-strong)',
          borderRadius: 22,
          background: 'var(--surface)',
          boxShadow: 'var(--schatten)',
        }}
      >
        <textarea
          ref={inputRef}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            autoGrow(e.currentTarget);
          }}
          onFocus={() => {
            // Tastatur öffnet erst kurz danach - dann ans Ende scrollen,
            // damit die letzte Nachricht über der Eingabe sichtbar bleibt.
            [120, 320, 600].forEach((ms) =>
              window.setTimeout(() => {
                const el = scrollRef.current;
                if (el) el.scrollTop = el.scrollHeight;
              }, ms),
            );
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(draft);
            }
          }}
          rows={1}
          enterKeyHint="send"
          autoComplete="off"
          aria-label="Nachricht an den Assistenten"
          placeholder="Frag den Assistenten …"
          className="k-eingabe"
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 44,
            maxHeight: 160,
            padding: '11px 12px',
            border: 0,
            borderRadius: 16,
            background: 'transparent',
            color: 'var(--ink)',
            fontSize: 15,
            lineHeight: 1.45,
            resize: 'none',
          }}
        />
        <Knopf
          type="submit"
          variante="voll"
          kreis
          disabled={busy || !draft.trim()}
          aria-label="Senden"
          style={{ flexShrink: 0 }}
        >
          {busy ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <ArrowUpIcon />}
        </Knopf>
      </form>
    </div>
  );
}

/** Pfeil nach oben im Senden-Knopf (derselbe wie im Coach-Chat). */
function ArrowUpIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M12 19V5M5 12l7-7 7 7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { navigate } from '../App';
import { addDays, api, formatWeekLabel, mondayOf } from '../lib/api';
import { useHouseholdEvents } from '../lib/useHouseholdEvents';
import { Abschnitt, Badge, Feld, Karte, Knopf, Leer, Seitenkopf, Skelett, Zeile } from '../components/kit';

type ShoppingItem = {
  id: string;
  name: string;
  amount: number | null;
  unit: string;
  category: string;
  checked: boolean;
  source: string;
  price: number | null;
  priceNote: string | null;
  priceBasis: string | null;
};

type ShoppingList = {
  weekStart: string;
  categories: { id: string; label: string; items: ShoppingItem[]; sum: number }[];
  items: ShoppingItem[];
  openCount: number;
  totalCount: number;
  estimatedTotal: number;
  estimatedOpen: number;
  pricedCount: number;
  unpricedCount: number;
};

/** 61.4 → „61,40 €" (deutsche Schreibweise). */
function formatEuro(value: number): string {
  return `${value.toFixed(2).replace('.', ',')} €`;
}

/** 1.5 → „1,5" (deutsche Schreibweise, ganze Zahlen ohne Komma). */
function formatAmount(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
}

/** 2 + „Stück" → „2 Stück"; ohne Menge bleibt die Einheit allein stehen. */
function formatMenge(item: ShoppingItem): string {
  const zahl = item.amount != null ? formatAmount(item.amount) : '';
  return `${zahl} ${item.unit}`.trim();
}

/** Gruppensumme für Abteilungen, die der Server (noch) nicht summiert hat. */
function summeDer(items: ShoppingItem[]): number {
  return Math.round(items.reduce((a, i) => a + (i.price ?? 0), 0) * 100) / 100;
}

/** Skelett in Zielform: Held, zwei Abteilungen mit je vier Zeilen. */
function ListenSkelett() {
  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="k-held" style={{ display: 'grid', gap: 16 }}>
        <Skelett hoehe={11} breite={96} radius={6} />
        <Skelett hoehe={46} breite={190} radius={10} />
        <Skelett hoehe={8} radius={999} />
        <Skelett hoehe={11} breite={130} radius={6} />
      </div>
      {[0, 1].map((gruppe) => (
        <div key={gruppe} style={{ display: 'grid', gap: 10 }}>
          <Skelett hoehe={11} breite={120} radius={6} />
          <Karte>
            <div style={{ display: 'grid', gap: 16 }}>
              {[0, 1, 2, 3].map((zeile) => (
                <div key={zeile} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Skelett hoehe={44} breite={44} radius={22} />
                  <Skelett hoehe={14} breite={`${52 + zeile * 8}%`} radius={7} />
                  <Skelett hoehe={14} breite={48} radius={7} />
                </div>
              ))}
            </div>
          </Karte>
        </div>
      ))}
    </div>
  );
}

export function ShoppingPage() {
  const { activeHousehold } = useAuth();
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [list, setList] = useState<ShoppingList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newItem, setNewItem] = useState('');
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    if (!activeHousehold) {
      setLoading(false);
      return;
    }
    try {
      const data = await api<ShoppingList>(`/shopping/${activeHousehold.id}/${weekStart}`);
      setList(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Einkaufsliste konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [activeHousehold, weekStart]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  // Echtzeit: Änderungen anderer Mitglieder sofort übernehmen
  useHouseholdEvents(activeHousehold?.id, (type) => {
    if (type === 'shopping' || type === 'plan' || type === 'hello') void load();
  });

  /*
   * Der Server liefert die Abteilungen schon in Supermarkt-Reihenfolge und ohne
   * leere Gruppen — die Reihenfolge wird übernommen, nicht nachsortiert. Nur
   * Artikel, die in keiner Abteilung auftauchen (z. B. unbekannte Kategorie),
   * bekommen am Ende eine eigene Gruppe, damit nichts unsichtbar wird.
   */
  const grouped = useMemo(() => {
    if (!list) return [];
    const bekannt = new Set(list.categories.map((gruppe) => gruppe.id));
    const rest = list.items.filter((item) => !bekannt.has(item.category));
    if (rest.length === 0) return list.categories;
    return [
      ...list.categories,
      { id: 'ohne-abteilung', label: 'Ohne Abteilung', items: rest, sum: summeDer(rest) },
    ];
  }, [list]);

  const toggle = async (item: ShoppingItem) => {
    if (!activeHousehold) return;
    // optimistisch
    setList((prev) =>
      prev
        ? {
            ...prev,
            items: prev.items.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i)),
            categories: prev.categories.map((c) => ({
              ...c,
              items: c.items.map((i) => (i.id === item.id ? { ...i, checked: !i.checked } : i)),
            })),
          }
        : prev,
    );
    try {
      const data = await api<ShoppingList>(`/shopping/${activeHousehold.id}/${weekStart}/items/${item.id}`, {
        method: 'PATCH',
        body: { checked: !item.checked },
      });
      setList(data);
    } catch {
      void load();
    }
  };

  const addItem = async () => {
    if (!activeHousehold || newItem.trim().length < 2) return;
    setAdding(true);
    setError(null);
    try {
      const data = await api<ShoppingList>(`/shopping/${activeHousehold.id}/${weekStart}/items`, {
        method: 'POST',
        body: { name: newItem.trim() },
      });
      setList(data);
      setNewItem('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Artikel konnte nicht hinzugefügt werden.');
    } finally {
      setAdding(false);
    }
  };

  const removeItem = async (item: ShoppingItem) => {
    if (!activeHousehold) return;
    try {
      const data = await api<ShoppingList>(`/shopping/${activeHousehold.id}/${weekStart}/items/${item.id}`, {
        method: 'DELETE',
      });
      setList(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Artikel konnte nicht entfernt werden.');
    }
  };

  const resetChecked = async () => {
    if (!activeHousehold || !list) return;
    const checked = list.items.filter((i) => i.checked);
    for (const item of checked) {
      await api(`/shopping/${activeHousehold.id}/${weekStart}/items/${item.id}`, {
        method: 'PATCH',
        body: { checked: false },
      });
    }
    await load();
  };

  if (!activeHousehold) {
    return (
      <Karte variante="gross" kante>
        <Leer
          titel="Wohin soll die Planung?"
          text="Ein Haushalt ist die gemeinsame Kasse deiner Küche: Wer mitplant, sieht denselben Wochenplan und dieselbe Einkaufsliste."
          aktion={
            <Knopf variante="voll" onClick={() => window.location.assign('#/household')}>
              Haushalt anlegen
            </Knopf>
          }
        />
        <ol
          style={{
            margin: '4px auto 0',
            paddingLeft: 18,
            maxWidth: '46ch',
            fontSize: 13,
            lineHeight: 1.7,
            color: 'var(--muted)',
          }}
        >
          <li>Haushalt anlegen</li>
          <li>Einladungscode teilen</li>
          <li>Gemeinsam planen</li>
        </ol>
      </Karte>
    );
  }

  const erledigt = list ? Math.max(0, list.totalCount - list.openCount) : 0;
  const anteil = list && list.totalCount > 0 ? Math.round((erledigt / list.totalCount) * 100) : 0;
  const hatErledigte = Boolean(list?.items.some((i) => i.checked));

  const wochenWechsel = (
    <>
      <Knopf
        kreis
        variante="still"
        aria-label="Vorherige Woche"
        onClick={() => setWeekStart(addDays(weekStart, -7))}
      >
        <ChevronLeft size={18} aria-hidden />
      </Knopf>
      <Knopf kreis variante="still" aria-label="Nächste Woche" onClick={() => setWeekStart(addDays(weekStart, 7))}>
        <ChevronRight size={18} aria-hidden />
      </Knopf>
      <Knopf onClick={() => setWeekStart(mondayOf(new Date()))}>
        Diese Woche
      </Knopf>
    </>
  );

  const hinzufuegen = (
    <Karte>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
        <div style={{ flex: '1 1 240px', minWidth: 0 }}>
          <Feld
            label="Eigene Position"
            value={newItem}
            onChange={(e) => setNewItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void addItem();
            }}
            placeholder="Artikel hinzufügen — z. B. Klopapier, Basilikum, Milch"
          />
        </div>
        <Knopf variante="voll" onClick={() => void addItem()} disabled={adding || newItem.trim().length < 2}>
          {adding ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Plus size={16} aria-hidden />}
          Hinzufügen
        </Knopf>
      </div>
      <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.5, color: 'var(--muted)' }}>
        Die KI sortiert neue Artikel selbst ein (Obst &amp; Gemüse, Milchprodukte, Vorrat, Gewürze, Haushalt …).
      </p>
    </Karte>
  );

  const meldung = error ? (
    <div
      role="alert"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        padding: '10px 14px',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--danger-soft)',
        color: 'var(--danger)',
        fontSize: 13.5,
        fontWeight: 600,
      }}
    >
      <span style={{ minWidth: 0 }}>{error}</span>
      <Knopf variante="still" style={{ color: 'var(--danger)' }} onClick={() => void load()}>
        Erneut
      </Knopf>
    </div>
  ) : null;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Seitenkopf
        augenbraue={`Einkauf · ${activeHousehold.name}`}
        titel={formatWeekLabel(weekStart)}
        aktion={wochenWechsel}
      />

      {loading ? (
        <ListenSkelett />
      ) : error && !list ? (
        <Karte variante="gross" kante>
          <Leer
            titel="Liste konnte nicht geladen werden"
            text={error}
            aktion={
              <Knopf variante="voll" onClick={() => void load()}>
                Erneut
              </Knopf>
            }
          />
        </Karte>
      ) : list && grouped.length === 0 ? (
        <>
          {hinzufuegen}
          {meldung}
          <Karte variante="gross" kante>
            <Leer
              titel="Liste ist leer"
              text="Sobald Mahlzeiten für die Woche stehen, sammelt die App alle Zutaten hier ein — nach Abteilung sortiert und mit Preis. Eigene Positionen kannst du oben eintragen."
              aktion={
                <div className="k-reihe" style={{ justifyContent: 'center' }}>
                  <Knopf variante="voll" onClick={() => void load()}>
                    Aus dem Plan füllen
                  </Knopf>
                  <Knopf variante="still" onClick={() => navigate('week')}>
                    Zum Wochenplan
                  </Knopf>
                </div>
              }
            />
          </Karte>
        </>
      ) : list ? (
        <>
          <section className="k-held" aria-label="Fortschritt dieser Woche">
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'flex-end',
                justifyContent: 'space-between',
                gap: 18,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <span className="k-held__label">Noch offen</span>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span className="k-held__zahl">{list.openCount}</span>
                  <span style={{ fontSize: 18, fontWeight: 620, color: 'var(--muted)' }}>von {list.totalCount}</span>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <span className="k-held__label">Geschätzt offen</span>
                <span
                  style={{
                    display: 'block',
                    fontSize: 24,
                    fontWeight: 660,
                    letterSpacing: '-0.03em',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  {formatEuro(list.estimatedOpen)}
                </span>
                <span className="k-held__neben">
                  {list.unpricedCount > 0 ? `${list.unpricedCount} ohne Preis` : `${list.pricedCount} mit Preis`}
                </span>
              </div>
            </div>

            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={list.totalCount}
              aria-valuenow={erledigt}
              aria-label={`${erledigt} von ${list.totalCount} Positionen erledigt`}
              style={{
                marginTop: 16,
                height: 8,
                borderRadius: 999,
                background: 'var(--surface-3)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${anteil}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'var(--verlauf-held)',
                  transition: 'width var(--dur-3) var(--ease-out)',
                }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginTop: 8,
                fontSize: 12.5,
                color: 'var(--muted)',
              }}
            >
              <span>{erledigt} erledigt</span>
              <span className="k-num">{anteil} %</span>
            </div>
          </section>

          {hinzufuegen}
          {meldung}

          <div className="k-reihe" style={{ justifyContent: 'space-between' }}>
            <span className="k-auge">Nach Abteilung</span>
            {hatErledigte ? (
              <Knopf variante="still" onClick={() => void resetChecked()}>
                <RotateCcw size={14} aria-hidden /> Erledigte zurücksetzen
              </Knopf>
            ) : null}
          </div>

          {grouped.map((gruppe) => (
            <Abschnitt
              key={gruppe.id}
              titel={gruppe.label}
              aktion={gruppe.sum > 0 ? <Badge>{formatEuro(gruppe.sum)}</Badge> : undefined}
            >
              <Karte>
                {gruppe.items.map((item) => (
                  <Zeile
                    key={item.id}
                    vor={
                      <Knopf
                        variante={item.checked ? 'voll' : 'rand'}
                        kreis
                        aria-pressed={item.checked}
                        aria-label={`${item.name} ${item.checked ? 'als offen markieren' : 'abhaken'}`}
                        onClick={() => void toggle(item)}
                        style={{ flexShrink: 0 }}
                      >
                        {item.checked ? (
                          <Check size={18} aria-hidden />
                        ) : (
                          <span
                            aria-hidden
                            style={{
                              width: 16,
                              height: 16,
                              borderRadius: 4,
                              border: '1.5px solid var(--muted)',
                            }}
                          />
                        )}
                      </Knopf>
                    }
                    titel={
                      <span
                        style={
                          item.checked ? { textDecoration: 'line-through', color: 'var(--placeholder)' } : undefined
                        }
                      >
                        {item.name}
                      </span>
                    }
                    neben={
                      <span className="k-reihe" style={{ gap: 6 }}>
                        <span
                          title={
                            item.priceNote
                              ? `Kein Preis: ${item.priceNote}`
                              : item.priceBasis
                                ? `Schätzung ${item.priceBasis}`
                                : undefined
                          }
                        >
                          {item.price != null ? formatEuro(item.price) : item.priceNote ? 'ohne Preis' : '—'}
                        </span>
                        {item.source === 'manual' ? <Badge ton="akzent">manuell</Badge> : null}
                      </span>
                    }
                    wert={formatMenge(item) || undefined}
                    aktion={
                      item.source === 'manual' ? (
                        <Knopf
                          variante="still"
                          kreis
                          aria-label={`${item.name} entfernen`}
                          onClick={() => void removeItem(item)}
                        >
                          <Trash2 size={16} aria-hidden />
                        </Knopf>
                      ) : undefined
                    }
                  />
                ))}
              </Karte>
            </Abschnitt>
          ))}
        </>
      ) : null}
    </div>
  );
}

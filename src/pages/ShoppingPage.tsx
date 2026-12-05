import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, RotateCcw, ShoppingBasket, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { navigate } from '../App';
import { addDays, api, formatWeekLabel, mondayOf } from '../lib/api';
import { useHouseholdEvents } from '../lib/useHouseholdEvents';
import { LeerZustand, Skelett } from '../design/LeerZustand';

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

  const grouped = useMemo(() => list?.categories ?? [], [list]);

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
      <div className="card p-4">
        <LeerZustand
          motiv="kueche"
          frei
          titel="Wohin soll die Planung?"
          text="Ein Haushalt ist die gemeinsame Kasse deiner Küche: Wer mitplant, sieht denselben Wochenplan und dieselbe Einkaufsliste."
          schritte={['Haushalt anlegen', 'Einladungscode teilen', 'Gemeinsam planen']}
          aktion={{ label: 'Haushalt anlegen', onClick: () => window.location.assign('#/household') }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="label !mb-0">Einkaufsliste · {activeHousehold.name}</p>
          <div className="mt-1 flex items-center gap-1">
            <button className="grid h-11 w-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Vorherige Woche">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="font-display text-lg font-bold">{formatWeekLabel(weekStart)}</span>
            <button className="grid h-11 w-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Nächste Woche">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button className="btn btn-ghost text-[12px] min-h-[44px]" onClick={() => setWeekStart(mondayOf(new Date()))}>
              Diese Woche
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {list && (
            <div className="text-right">
              <p className="font-display text-lg font-bold leading-none">
                {formatEuro(list.estimatedOpen)}
              </p>
              <p className="mt-0.5 text-[11.5px] text-ink/70">
                {list.openCount} offen · {list.totalCount} gesamt
                {list.unpricedCount > 0 ? ` · ${list.unpricedCount} ohne Preis` : ''}
              </p>
            </div>
          )}
          {list && list.items.some((i) => i.checked) && (
            <button className="btn btn-ghost btn-sm text-xs" onClick={() => void resetChecked()}>
              <RotateCcw className="h-3.5 w-3.5" /> Erledigte zurücksetzen
            </button>
          )}
        </div>
      </div>

      <div className="card flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
        <input
          className="input flex-1"
          value={newItem}
          onChange={(e) => setNewItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void addItem();
          }}
          placeholder="Artikel hinzufügen — z. B. Klopapier, Basilikum, Milch"
        />
        <button className="btn btn-primary" onClick={() => void addItem()} disabled={adding || newItem.trim().length < 2}>
          {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Hinzufügen
        </button>
      </div>
      <p className="-mt-2 text-[11.5px] text-ink/70">
        Die KI sortiert neue Artikel selbst ein (Obst & Gemüse, Milchprodukte, Vorrat, Gewürze, Haushalt …).
      </p>

      {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p>}

      {loading ? (
        <div className="card p-4">
          <Skelett art="titel" anzahl={1} />
          <Skelett art="zeile" anzahl={6} />
        </div>
      ) : grouped.length === 0 ? (
        <div className="card p-4">
          <LeerZustand
            motiv="kueche"
            frei
            titel="Noch nichts einzukaufen"
            text="Sobald Mahlzeiten für die Woche stehen, sammelt die App alle Zutaten hier ein — sortiert nach Abteilung und mit Preis."
            schritte={['Mahlzeit einplanen', 'Zutaten sammeln sich', 'Abhaken im Laden']}
            aktion={{
              label: 'Zum Wochenplan',
              onClick: () => navigate('week'),
            }}
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {grouped.map((group) => (
            <section key={group.id} className="card p-4">
              {/* Kopf in derselben Spaltenaufteilung wie die Artikel-Zeilen:
                  „Summe:" steht in der Mengen-Spalte, der Betrag in der Preisspalte. */}
              <div className="mb-2 flex items-center gap-3">
                <span className="h-5 w-5 shrink-0" aria-hidden="true" />
                <h2 className="flex-1 font-display text-sm font-bold">{group.label}</h2>
                <span className="text-sm font-semibold text-ink/70">Summe:</span>
                <span className="w-14 shrink-0 text-right text-[11.5px] font-semibold tabular-nums text-ink/70">
                  {group.sum > 0 ? formatEuro(group.sum) : '—'}
                </span>
              </div>
              <ul className="divide-y divide-ink/5">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <div className="flex min-h-[52px] items-center gap-3 py-2">
                      {/* Ganze Zeile abhakbar: ein 20px-Kaestchen trifft man im Laden nicht. */}
                      <button
                        onClick={() => void toggle(item)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        aria-pressed={item.checked}
                        aria-label={`${item.name} ${item.checked ? 'als offen markieren' : 'abhaken'}`}
                      >
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[13px] ${
                            item.checked ? 'border-leaf bg-leaf text-on-accent' : 'border-ink/35'
                          }`}
                        >
                          {item.checked ? '✓' : ''}
                        </span>
                        <span className={`min-w-0 flex-1 text-sm ${item.checked ? 'text-ink/65 line-through' : ''}`}>
                          {item.name}
                          {item.source === 'manual' && (
                            <span className="ml-2 text-[10px] font-semibold text-leaf">manuell</span>
                          )}
                        </span>
                        <span className="shrink-0 text-right text-[12.5px] font-semibold text-ink/80">
                          {item.amount != null ? `${formatAmount(item.amount)} ` : ''}
                          {item.unit}
                        </span>
                      </button>
                      <span
                        className="w-14 shrink-0 text-right text-[11.5px] tabular-nums text-ink/70"
                        title={
                          item.priceNote
                            ? `Kein Preis: ${item.priceNote}`
                            : item.priceBasis
                              ? `Schätzung ${item.priceBasis}`
                              : undefined
                        }
                      >
                        {item.price != null ? formatEuro(item.price) : item.priceNote ? '—' : ''}
                      </span>
                      {item.source === 'manual' && (
                        <button
                          className="grid h-11 w-9 shrink-0 place-items-center rounded-lg text-ink/65 transition hover:bg-danger-soft hover:text-clay"
                          onClick={() => void removeItem(item)}
                          aria-label="Artikel entfernen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

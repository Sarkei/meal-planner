import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  GripVertical,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { addDays, api, formatDayMonth, formatWeekLabel, mondayOf, toYmd } from '../lib/api';
import { SLOTS, WEEKDAYS, type PlanEntry, type Recipe, type WeekPlan } from '../lib/types';
import { useHouseholdEvents } from '../lib/useHouseholdEvents';
import { Modal } from '../components/Modal';
import { PlanWeekModal } from '../components/PlanWeekModal';
import { LeerZustand } from '../design/LeerZustand';

const EMPTY_DAYS: PlanEntry[][] = [[], [], [], [], [], [], []];

type DropTarget = { dayIndex: number; index: number } | null;

export function WeekPage({ initialWeek }: { initialWeek?: string } = {}) {
  const { activeHousehold, settings } = useAuth();
  const [weekStart, setWeekStart] = useState(() => initialWeek ?? mondayOf(new Date()));
  /** Montag der laufenden Woche — Bezugspunkt für die Markierung „diese Woche". */
  const aktuelleWoche = useMemo(() => mondayOf(new Date()), []);
  const istAktuelleWoche = weekStart === aktuelleWoche;
  const [plan, setPlan] = useState<WeekPlan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pickerDay, setPickerDay] = useState<number | null>(null);
  /** Tag, der neu geplant werden soll (null = Dialog zu). */
  const [replanDay, setReplanDay] = useState<number | null>(null);
  /** Zwei Gerichte tauschen: erst Quelle, dann Ziel. */
  const [swapSource, setSwapSource] = useState<PlanEntry | null>(null);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const [busy, setBusy] = useState(false);
  const dragRef = useRef<string | null>(null);

  const load = useCallback(async () => {
    if (!activeHousehold) return;
    setLoading(true);
    setError(null);
    try {
      setPlan(await api<WeekPlan>(`/plans/${activeHousehold.id}/${weekStart}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Woche konnte nicht geladen werden.');
    } finally {
      setLoading(false);
    }
  }, [activeHousehold, weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  // Echtzeit: Änderungen anderer Mitglieder sofort übernehmen
  useHouseholdEvents(activeHousehold?.id, (type) => {
    if (type === 'plan' || type === 'hello') void load();
  });

  const byDay = useMemo(() => {
    const days: PlanEntry[][] = EMPTY_DAYS.map(() => []);
    for (const entry of plan?.entries ?? []) {
      if (days[entry.dayIndex]) days[entry.dayIndex].push(entry);
    }
    for (const day of days) day.sort((a, b) => a.position - b.position);
    return days;
  }, [plan]);

  const kcalPerDay = useMemo(
    () => byDay.map((entries) => entries.reduce((sum, e) => sum + Number(e.nutrition?.kcal ?? 0), 0)),
    [byDay],
  );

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

  const [confirmClear, setConfirmClear] = useState(false);
  /** Planungsdialog aus der Wochenübersicht heraus. */
  const [planModal, setPlanModal] = useState(false);
  /** Rückmeldung nach dem Planen (kurz oben eingeblendet). */
  const [hinweis, setHinweis] = useState<string | null>(null);

  const clearWeek = async () => {
    setBusy(true);
    setError(null);
    try {
      setPlan(await api<WeekPlan>(`/plans/${activeHousehold.id}/${weekStart}`, { method: 'DELETE' }));
      setConfirmClear(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die Woche konnte nicht geleert werden.');
    } finally {
      setBusy(false);
    }
  };

  const removeEntry = async (entry: PlanEntry) => {
    setBusy(true);
    try {
      setPlan(await api<WeekPlan>(`/plans/${activeHousehold.id}/${weekStart}/entry/${entry.id}`, { method: 'DELETE' }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Eintrag konnte nicht entfernt werden.');
    } finally {
      setBusy(false);
    }
  };

  /** Alles neu nummerieren und speichern — Basis für Drag & Drop und die Pfeiltasten. */
  const persistOrder = async (days: PlanEntry[][]) => {
    const items: Array<{ id: string; dayIndex: number; position: number }> = [];
    days.forEach((entries, dayIndex) => {
      entries.forEach((entry, position) => items.push({ id: entry.id, dayIndex, position }));
    });
    const optimisticEntries: PlanEntry[] = [];
    days.forEach((entries, dayIndex) => {
      entries.forEach((entry, position) => optimisticEntries.push({ ...entry, dayIndex, position }));
    });
    setPlan((prev) => (prev ? { ...prev, entries: optimisticEntries } : prev));
    try {
      const updated = await api<WeekPlan>(`/plans/${activeHousehold.id}/${weekStart}/reorder`, {
        method: 'PUT',
        body: { items },
      });
      setPlan(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reihenfolge konnte nicht gespeichert werden.');
      void load();
    }
  };

  const onSwapClick = (entry: PlanEntry) => {
    if (!swapSource) {
      setSwapSource(entry);
      return;
    }
    if (swapSource.id === entry.id) {
      setSwapSource(null);
      return;
    }
    // Tauschen: beide Einträge bekommen Tag und Position des anderen
    const from = swapSource;
    const to = entry;
    setSwapSource(null);
    if (from.dayIndex === to.dayIndex && from.position === to.position) return;
    const days = byDay.map((entries) => [...entries]);
    const fromDay = days[from.dayIndex];
    const toDay = days[to.dayIndex];
    const fromIdx = fromDay.findIndex((e) => e.id === from.id);
    const toIdx = toDay.findIndex((e) => e.id === to.id);
    if (fromIdx < 0 || toIdx < 0) return;
    days[from.dayIndex][fromIdx] = { ...to, dayIndex: from.dayIndex };
    days[to.dayIndex][toIdx] = { ...from, dayIndex: to.dayIndex };
    void persistOrder(days);
  };

  const moveEntry = (entryId: string, toDay: number, toIndex: number) => {
    const days = byDay.map((entries) => [...entries]);
    let moved: PlanEntry | undefined;
    for (const entries of days) {
      const idx = entries.findIndex((e) => e.id === entryId);
      if (idx >= 0) {
        moved = entries[idx];
        entries.splice(idx, 1);
        break;
      }
    }
    if (!moved) return;
    const target = days[toDay];
    const insertAt = Math.max(0, Math.min(toIndex, target.length));
    target.splice(insertAt, 0, moved);
    void persistOrder(days);
  };

  const nudge = (entry: PlanEntry, direction: -1 | 1) => {
    const entries = byDay[entry.dayIndex];
    const index = entries.findIndex((e) => e.id === entry.id);
    const next = index + direction;
    if (next < 0 || next >= entries.length) return;
    moveEntry(entry.id, entry.dayIndex, direction === 1 ? next + 1 : next);
  };

  const handleDrop = (dayIndex: number, index?: number) => {
    const id = dragRef.current;
    setDropTarget(null);
    setDraggingId(null);
    dragRef.current = null;
    if (!id) return;
    const target = index ?? byDay[dayIndex].length;
    moveEntry(id, dayIndex, target);
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="label !mb-0">Woche · {activeHousehold.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <button className="grid h-11 w-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => setWeekStart(addDays(weekStart, -7))} aria-label="Vorherige Woche">
              <ChevronLeft className="h-4 w-4" />
            </button>
            {/*
             * Markierung der laufenden Woche: nur die Farbe des Datums.
             *
             * Vorher gab es zusätzlich einen Punkt davor und den Text „diese
             * Woche" daneben — beides war doppelt zur Farbe und machte die Zeile
             * voll. Tim will ausschließlich die farbliche Hervorhebung.
             */}
            <span
              className={`font-display text-lg font-bold ${istAktuelleWoche ? 'text-leaf' : ''}`}
            >
              {formatWeekLabel(weekStart)}
            </span>
            <button className="grid h-11 w-11 place-items-center rounded-lg hover:bg-ink/5" onClick={() => setWeekStart(addDays(weekStart, 7))} aria-label="Nächste Woche">
              <ChevronRight className="h-4 w-4" />
            </button>
            {!istAktuelleWoche && (
              <button className="btn btn-ghost btn-sm ml-1 text-[11px]" onClick={() => setWeekStart(mondayOf(new Date()))}>
                Zur aktuellen Woche
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-ghost" onClick={() => window.location.assign('#/shopping')}>
            <ClipboardList className="h-4 w-4" /> Einkaufsliste
          </button>
          {/* Direkt aus der Woche planen — Wünsche und Ersetzen/Hinzufügen im Dialog. */}
          <button className="btn btn-primary" onClick={() => setPlanModal(true)}>
            <Sparkles className="h-4 w-4" /> Woche planen
          </button>
          {plan && plan.entries.length > 0 && (
            <button
              className="btn btn-ghost text-clay"
              onClick={() => setConfirmClear(true)}
              title="Alle Einträge dieser Woche entfernen"
            >
              <Trash2 className="h-4 w-4" /> Woche leeren
            </button>
          )}
        </div>
      </div>

      {swapSource && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-leaf/30 bg-leaf-soft px-3 py-2 text-xs font-semibold text-leaf">
          <ArrowLeftRight className="h-4 w-4" />
          <span>„{swapSource.title}“ tauschen — jetzt das Zielgericht antippen.</span>
          <button className="ml-auto rounded-lg border border-leaf/40 px-2 py-1" onClick={() => setSwapSource(null)}>
            Abbrechen
          </button>
        </div>
      )}
      {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p>}
      {confirmClear && (
        <div className="card flex flex-col gap-3 border-danger/30 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm font-medium text-ink/70">
            Alle {plan?.entries.length ?? 0} Einträge dieser Woche entfernen? Die Rezepte bleiben in der Sammlung.
          </p>
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={() => setConfirmClear(false)} disabled={busy}>
              Abbrechen
            </button>
            <button className="btn bg-clay text-on-accent hover:bg-clay/90" onClick={() => void clearWeek()} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Woche leeren
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="card flex items-center justify-center gap-2 p-10 text-sm text-ink/60">
          <Loader2 className="h-4 w-4 animate-spin" /> Woche wird geladen …
        </div>
      ) : (
        <div className="w-full space-y-3">
          {WEEKDAYS.map((day, dayIndex) => {
            const isToday = addDays(weekStart, dayIndex) === toYmd(new Date());
            const entries = byDay[dayIndex];
            const isDropDay = dropTarget?.dayIndex === dayIndex;
            return (
              <section
                key={day}
                /*
                 * Heute bekommt eine eigene Kante und eine Fläche, die sich vom
                 * Kartenweiß abhebt — vorher war es nur das Wort „heute" neben
                 * dem Datum, zwischen sieben gleich aussehenden Tagen kaum zu finden.
                 */
                className={`card p-4 transition ${
                  isToday ? 'border-leaf/45 bg-leaf-soft/25 ring-1 ring-leaf/20' : ''
                } ${isDropDay ? 'ring-2 ring-leaf/40' : ''}`}
                onDragOver={(e) => {
                  if (!dragRef.current) return;
                  e.preventDefault();
                  if (dropTarget?.dayIndex !== dayIndex || dropTarget?.index !== entries.length) {
                    setDropTarget({ dayIndex, index: entries.length });
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setDropTarget((prev) => (prev?.dayIndex === dayIndex ? null : prev));
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(dayIndex);
                }}
              >
                <header className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                    <h2 className={`font-display text-base font-bold ${isToday ? 'text-leaf-strong' : ''}`}>{day}</h2>
                    <span className="text-[11.5px] text-ink/70">{formatDayMonth(addDays(weekStart, dayIndex))}</span>
                    {isToday && (
                      <span className="rounded-full bg-leaf px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-on-accent">
                        heute
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {kcalPerDay[dayIndex] > 0 && (
                      <span className="text-[11px] font-semibold text-ink/65">≈ {Math.round(kcalPerDay[dayIndex])} kcal</span>
                    )}
                    <button
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-ink/15 text-ink/60 transition hover:border-leaf hover:text-leaf disabled:opacity-40"
                      onClick={() => setReplanDay(dayIndex)}
                      disabled={busy}
                      aria-label={`${day} neu planen`}
                      title={`${day} mit der KI neu planen`}
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="flex h-10 w-10 items-center justify-center rounded-xl border border-ink/15 text-leaf-strong transition hover:border-leaf hover:bg-leaf-soft"
                      onClick={() => setPickerDay(dayIndex)}
                      aria-label={`Rezept zu ${day} hinzufügen`}
                      title={`Rezept zu ${day} hinzufügen`}
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </header>

                {entries.length === 0 ? (
                  <button
                    onClick={() => setPickerDay(dayIndex)}
                    aria-label={`Rezept zu ${day} hinzufügen — noch nichts geplant`}
                    className={`flex min-h-[64px] w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-4 text-xs font-semibold transition ${
                      isDropDay ? 'border-leaf bg-leaf-soft/40 text-leaf-strong' : 'border-ink/25 text-ink/70 hover:border-leaf/50 hover:text-leaf-strong'
                    }`}
                  >
                    <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                    <span aria-hidden="true" className="hidden sm:inline">Noch nichts geplant — antippen</span>
                    <span aria-hidden="true" className="sm:hidden">Hinzufügen</span>
                  </button>
                ) : (
                  <ul className="space-y-2">
                    {entries.map((entry, index) => {
                      const isDragging = draggingId === entry.id;
                      const showLineBefore = dropTarget?.dayIndex === dayIndex && dropTarget.index === index;
                      return (
                        <li key={entry.id}>
                          {showLineBefore && <div className="mb-1 h-0.5 rounded-full bg-leaf" />}
                          <div
                            draggable
                            onDragStart={(e) => {
                              dragRef.current = entry.id;
                              setDraggingId(entry.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', entry.id);
                            }}
                            onDragEnd={() => {
                              dragRef.current = null;
                              setDraggingId(null);
                              setDropTarget(null);
                            }}
                            onDragOver={(e) => {
                              if (!dragRef.current) return;
                              e.preventDefault();
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              const after = e.clientY > rect.top + rect.height / 2;
                              setDropTarget({ dayIndex, index: after ? index + 1 : index });
                            }}
                            onDrop={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleDrop(dayIndex, dropTarget?.index ?? index);
                            }}
                            className={`group rounded-xl border border-ink/10 bg-surface px-2 py-2 transition ${
                              isDragging ? 'opacity-40' : 'hover:border-leaf/40'
                            }`}
                          >
                            {/*
                             * Aufbau: mobil zwei Zeilen, ab `sm` eine.
                             *
                             * Vorher stand alles nebeneinander — Name, Tauschen,
                             * Pfeile, Abend-Tag und „Entfernen". Auf einem Handy
                             * blieben dem Namen dadurch ~90 px, der Rest wurde
                             * abgeschnitten („Rinderhac…"). Jetzt bekommt der Name
                             * die volle Breite und darf auf zwei Zeilen umbrechen;
                             * Tag und Knöpfe stehen darunter.
                             */}
                            <div className="flex items-start gap-2">
                              <span className="mt-0.5 cursor-grab text-ink/65 active:cursor-grabbing" title="Ziehen zum Sortieren">
                                <GripVertical className="h-4 w-4" />
                              </span>

                              <div className="min-w-0 flex-1">
                                {entry.recipeId ? (
                                  <button
                                    className="block w-full text-left text-sm font-semibold leading-snug hover:text-leaf line-clamp-2 sm:truncate"
                                    onClick={() => window.location.assign(`#/recipe/${entry.recipeId}?from=week&week=${weekStart}`)}
                                    title={entry.title}
                                  >
                                    {entry.title}
                                  </button>
                                ) : (
                                  <p className="text-sm font-semibold leading-snug line-clamp-2 sm:truncate">{entry.title}</p>
                                )}
                                <p className="mt-0.5 text-[11px] text-ink/65">
                                  {[
                                    entry.prepMinutes ? `${entry.prepMinutes} min` : '',
                                    entry.servings ? `${entry.servings} Port.` : '',
                                    entry.nutrition?.kcal ? `${Math.round(Number(entry.nutrition.kcal))} kcal` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'ohne Angaben'}
                                </p>
                              </div>

                              {/* Ab `sm` bleiben die Bedienelemente rechts in der Zeile */}
                              <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                                {(() => {
                                  const slotLabel =
                                    SLOTS.find((x) => x.id === String(entry.slot ?? ''))?.label ?? null;
                                  return slotLabel ? (
                                    <span className="shrink-0 rounded-full bg-leaf-soft px-2 py-1 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-leaf">
                                      {slotLabel}
                                    </span>
                                  ) : null;
                                })()}
                                <button
                                  className={`rounded p-1 transition ${
                                    swapSource?.id === entry.id
                                      ? 'bg-leaf-soft text-leaf ring-1 ring-leaf'
                                      : swapSource
                                        ? 'text-ink/65 hover:text-leaf'
                                        : 'text-ink/65 hover:text-leaf'
                                  }`}
                                  onClick={() => onSwapClick(entry)}
                                  aria-label={`${entry.title} tauschen`}
                                  title="Mit einem anderen Gericht tauschen: hier tippen, dann das Ziel wählen"
                                >
                                  <ArrowLeftRight className="h-3.5 w-3.5" />
                                </button>
                                <div className="flex flex-col gap-0.5">
                                  <button
                                    className="rounded p-0.5 text-ink/65 disabled:opacity-20"
                                    onClick={() => nudge(entry, -1)}
                                    disabled={index === 0}
                                    aria-label="Nach oben"
                                  >
                                    <ChevronUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    className="rounded p-0.5 text-ink/65 disabled:opacity-20"
                                    onClick={() => nudge(entry, 1)}
                                    disabled={index === entries.length - 1}
                                    aria-label="Nach unten"
                                  >
                                    <ChevronDown className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                                <button
                                  className="flex items-center gap-1 rounded-lg border border-ink/10 px-2 py-1.5 text-ink/65 transition hover:border-danger/30 hover:bg-danger-soft hover:text-clay disabled:opacity-40"
                                  onClick={() => void removeEntry(entry)}
                                  disabled={busy}
                                  aria-label="Aus dem Tag entfernen"
                                  title="Aus dem Tag entfernen"
                                >
                                  <Trash2 className="h-4 w-4" />
                                  <span className="text-[11px] font-semibold">Entfernen</span>
                                </button>
                              </div>
                            </div>

                            {/*
                             * Mobil unter dem Namen: erst der Tag (Tageszeit), dann
                             * zwei gleich hohe Knöpfe über die volle Breite —
                             * „Tauschen" links, „Entfernen" rechts.
                             *
                             * Die Hoch/Runter-Pfeile sind hier weg: Auf dem Handy
                             * standen sie zwischen Tag und Papierkorb und machten die
                             * Reihe eng, ohne dass man sie ohne Erklärung verstand.
                             * Sortiert wird weiter per Ziehen (Desktop) — und die
                             * Reihenfolge innerhalb eines Tages ist auf dem Handy
                             * selten das Thema.
                             */}
                            <div className="mt-1.5 space-y-1.5 pl-6 sm:hidden">
                              {(() => {
                                const slotLabel =
                                  SLOTS.find((x) => x.id === String(entry.slot ?? ''))?.label ?? null;
                                return slotLabel ? (
                                  <span className="inline-block rounded-full bg-leaf-soft px-2 py-1 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-leaf">
                                    {slotLabel}
                                  </span>
                                ) : null;
                              })()}
                              <div className="flex gap-1.5">
                                <button
                                  className={`flex h-9 flex-[3] items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-semibold transition ${
                                    swapSource?.id === entry.id
                                      ? 'border-leaf bg-leaf-soft text-leaf'
                                      : 'border-ink/10 text-ink/60 hover:border-leaf/40 hover:text-leaf'
                                  }`}
                                  onClick={() => onSwapClick(entry)}
                                  aria-label={`${entry.title} tauschen`}
                                >
                                  <ArrowLeftRight className="h-3.5 w-3.5" /> Tauschen
                                </button>
                                <button
                                  className="flex h-9 flex-[2] items-center justify-center gap-1.5 rounded-lg border border-ink/10 text-[11.5px] font-semibold text-ink/60 transition hover:border-danger/30 hover:bg-danger-soft hover:text-clay disabled:opacity-40"
                                  onClick={() => void removeEntry(entry)}
                                  disabled={busy}
                                  aria-label="Aus dem Tag entfernen"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Entfernen
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                    {isDropDay && dropTarget?.index === entries.length && <div className="mt-1 h-0.5 rounded-full bg-leaf" />}
                  </ul>
                )}
              </section>
            );
          })}
          <p className="pb-2 text-center text-[11.5px] text-ink/65">
            Rezepte lassen sich mit der Maus in der Tageskarte sortieren und in andere Tage ziehen — auf dem Handy mit den Pfeilen.
          </p>
        </div>
      )}

      {/* Wochenplanung aus der Übersicht: Wünsche + Ersetzen/Hinzufügen */}
      {planModal && (
        <PlanWeekModal
          householdId={activeHousehold.id}
          prefs={{
            // Werktage sind der Standard; im Dialog lässt sich das ändern.
            planDays: [0, 1, 2, 3, 4],
            planSlots: settings.defaultSlots,
            planServings: settings.defaultServings ?? 2,
            diets: settings.diets ?? [],
            cuisines: settings.cuisines ?? [],
            allergies: settings.allergies ?? [],
            dislikes: settings.dislikes ?? [],
            appliances: settings.appliances ?? [],
            maxMinutes: settings.maxMinutes ?? null,
            kcalTarget: settings.kcalTarget ?? null,
            note: '',
            autoPlan: false,
          }}
          fixedWeekStart={weekStart}
          onClose={() => setPlanModal(false)}
          onDone={(info) => {
            setPlanModal(false);
            setHinweis(`${info.created} neu geplant, ${info.reused} aus der Sammlung.`);
            void load();
          }}
        />
      )}

      {replanDay !== null && (
        <PlanWeekModal
          householdId={activeHousehold.id}
          prefs={{
            planDays: [replanDay],
            planSlots: settings.defaultSlots,
            planServings: settings.defaultServings ?? 2,
            diets: settings.diets ?? [],
            cuisines: settings.cuisines ?? [],
            allergies: settings.allergies ?? [],
            dislikes: settings.dislikes ?? [],
            appliances: settings.appliances ?? [],
            maxMinutes: settings.maxMinutes ?? null,
            kcalTarget: settings.kcalTarget ?? null,
            note: '',
            autoPlan: false,
          }}
          fixedWeekStart={weekStart}
          initialDays={[replanDay]}
          initialMode="replace"
          title={`${WEEKDAYS[replanDay]} neu planen`}
          subtitle={`${formatDayMonth(addDays(weekStart, replanDay))} wird neu belegt — die übrigen Tage bleiben unverändert.`}
          onClose={() => setReplanDay(null)}
          onDone={() => {
            setReplanDay(null);
            void load();
          }}
        />
      )}

      {pickerDay !== null && (
        <DayPicker
          householdId={activeHousehold.id}
          weekStart={weekStart}
          dayIndex={pickerDay}
          servings={settings.defaultServings}
          onClose={() => setPickerDay(null)}
          onSaved={(next) => {
            setPlan(next);
            setPickerDay(null);
          }}
        />
      )}



    </div>
  );
}

function DayPicker({
  householdId,
  weekStart,
  dayIndex,
  servings,
  onClose,
  onSaved,
}: {
  householdId: string;
  weekStart: string;
  dayIndex: number;
  servings: number;
  onClose: () => void;
  onSaved: (plan: WeekPlan) => void;
}) {
  const [tab, setTab] = useState<'recipe' | 'text' | 'ai'>('recipe');
  const [query, setQuery] = useState('');
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [idea, setIdea] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        const data = await api<{ recipes: Recipe[] }>(`/recipes?q=${encodeURIComponent(query)}&limit=30&sort=popular`);
        setRecipes(data.recipes);
      } catch {
        setRecipes([]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [query]);

  const add = async (body: { recipeId?: string; customTitle?: string }) => {
    const plan = await api<WeekPlan>(`/plans/${householdId}/${weekStart}/entries`, {
      method: 'POST',
      body: { dayIndex, servings, ...body },
    });
    onSaved(plan);
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Konnte nicht speichern.');
      setBusy(false);
    }
  };

  return (
    <Modal title={`${WEEKDAYS[dayIndex]} — Rezept hinzufügen`} subtitle="Aus der Sammlung, als Freitext oder neu von der KI" onClose={onClose} wide>
      <div className="mb-4 flex gap-1 rounded-xl bg-ink/5 p-1 text-sm font-semibold" role="tablist" aria-label="Quelle des Rezepts">
        {[
          { id: 'recipe' as const, label: 'Sammlung' },
          { id: 'text' as const, label: 'Freitext' },
          { id: 'ai' as const, label: 'KI-Rezept' },
        ].map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
            onKeyDown={(event) => {
              if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
              event.preventDefault();
              const ids = ['recipe', 'text', 'ai'] as const;
              const i = ids.indexOf(tab);
              setTab(ids[(i + (event.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length]);
            }}
            className={`min-h-[44px] flex-1 rounded-lg transition ${tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-ink/70 hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'recipe' && (
        <div className="space-y-3">
          <input className="input" placeholder="Rezept suchen …" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="max-h-[45vh] space-y-2 overflow-y-auto">
            {recipes.length === 0 && (
              <LeerZustand
                motiv={query ? 'suche' : 'kueche'}
                frei
                titel={query ? `Nichts zu „${query}"` : 'Noch kein Rezept in der Sammlung'}
                text={
                  query
                    ? 'Versuch einen kürzeren Begriff oder leg das Gericht als Freitext direkt in den Plan.'
                    : 'Im Tab „Rezepte" anlegen oder übernehmen — danach steht es hier mit einem Tipp im Plan.'
                }
                aktion={{ label: 'Als Freitext eintragen', onClick: () => setTab('text') }}
              />
            )}
            {recipes.map((r) => (
              <button
                key={r.id}
                onClick={() => void run(() => add({ recipeId: r.id }))}
                disabled={busy}
                className="flex min-h-[56px] w-full items-center justify-between gap-3 rounded-xl border border-ink/10 px-3 py-2.5 text-left transition hover:border-leaf/40 hover:bg-leaf-soft/30"
              >
                <span>
                  <span className="block text-sm font-semibold">{r.title}</span>
                  <span className="text-[11.5px] text-ink/70">
                    {[r.prepMinutes ? `${r.prepMinutes} min` : '', `${r.servings} Portionen`, r.nutrition?.kcal ? `${Math.round(r.nutrition.kcal)} kcal` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <Plus className="h-4 w-4 text-leaf" />
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'text' && (
        <div className="space-y-3">
          <div>
            <label className="label">Was gibt es?</label>
            <input
              className="input"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="z. B. Pizza vom Italiener, Reste vom Vortag"
            />
          </div>
          <button
            className="btn btn-primary w-full"
            onClick={() => void run(async () => add({ customTitle: customTitle.trim() }))}
            disabled={busy || !customTitle.trim()}
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Eintragen
          </button>
        </div>
      )}

      {tab === 'ai' && (
        <div className="space-y-3">
          <div>
            <label className="label">Idee für diesen Tag</label>
            <textarea
              className="textarea"
              rows={3}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="z. B. etwas Schnelles mit Kürbis, vegetarisch, max. 30 Minuten"
            />
          </div>
          <button
            className="btn btn-primary w-full"
            onClick={() =>
              void run(async () => {
                const data = await api<{ recipe: Recipe }>('/ai/recipe', {
                  method: 'POST',
                  body: { householdId, idea, servings, save: 'favorite' },
                });
                await add({ recipeId: data.recipe.id });
              })
            }
            disabled={busy || idea.trim().length < 3}
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy ? 'Rezept wird geschrieben …' : 'Rezept erzeugen und einplanen'}
          </button>
          <p className="text-[11px] text-ink/60">Das Rezept landet zusätzlich in deinen Favoriten.</p>
        </div>
      )}

      {error && <p className="mt-3 rounded-xl bg-danger-soft px-3 py-2 text-sm font-medium text-danger">{error}</p>}
    </Modal>
  );
}

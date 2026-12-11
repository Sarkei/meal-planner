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
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { addDays, api, formatDayMonth, formatWeekLabel, mondayOf, toYmd } from '../lib/api';
import { SLOTS, WEEKDAYS, type PlanEntry, type Recipe, type WeekPlan } from '../lib/types';
import { useHouseholdEvents } from '../lib/useHouseholdEvents';
import { Modal } from '../components/Modal';
import { PlanWeekModal } from '../components/PlanWeekModal';
import { LeerZustand } from '../design/LeerZustand';
import { Badge, Karte, Knopf, Segment, Skelett } from '../components/kit';

const EMPTY_DAYS: PlanEntry[][] = [[], [], [], [], [], [], []];

type DropTarget = { dayIndex: number; index: number } | null;

function slotLabel(slot: unknown): string | null {
  return SLOTS.find((x) => x.id === String(slot ?? ''))?.label ?? null;
}

function metaZeile(entry: PlanEntry): string {
  return (
    [
      entry.prepMinutes ? `${entry.prepMinutes} min` : '',
      entry.servings ? `${entry.servings} Port.` : '',
      entry.nutrition?.kcal ? `${Math.round(Number(entry.nutrition.kcal))} kcal` : '',
    ]
      .filter(Boolean)
      .join(' · ') || 'ohne Angaben'
  );
}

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

  const [confirmClear, setConfirmClear] = useState(false);
  /** Planungsdialog aus der Wochenübersicht heraus. */
  const [planModal, setPlanModal] = useState(false);
  /** Rückmeldung nach dem Planen (kurz oben eingeblendet). */
  const [hinweis, setHinweis] = useState<string | null>(null);

  if (!activeHousehold) {
    return (
      <Karte>
        <LeerZustand
          motiv="kueche"
          frei
          titel="Wohin soll die Planung?"
          text="Ein Haushalt ist die gemeinsame Kasse deiner Küche: Wer mitplant, sieht denselben Wochenplan und dieselbe Einkaufsliste."
          schritte={['Haushalt anlegen', 'Einladungscode teilen', 'Gemeinsam planen']}
          aktion={{ label: 'Haushalt anlegen', onClick: () => window.location.assign('#/household') }}
        />
      </Karte>
    );
  }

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

  const heuteIndex = (new Date().getDay() + 6) % 7;
  const geplant = plan?.entries.length ?? 0;
  const belegteTage = byDay.filter((eintraege) => eintraege.length > 0).length;
  const kcalSchnitt = kcalPerDay.filter((wert) => wert > 0);
  const kcalProTag = kcalSchnitt.length
    ? Math.round(kcalSchnitt.reduce((sum, wert) => sum + wert, 0) / kcalSchnitt.length)
    : 0;

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="k-held k-kante">
        <div className="k-held__label">
          {istAktuelleWoche ? 'Diese Woche' : formatWeekLabel(weekStart)}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 14 }}>
          <span className="k-held__zahl">{geplant}</span>
          <span className="k-held__neben" style={{ paddingBottom: 6 }}>
            {geplant === 1 ? 'Gericht geplant' : 'Gerichte geplant'} · {belegteTage} von 7 Tagen belegt
            {kcalProTag ? ` · ≈ ${kcalProTag} kcal pro Tag` : ''}
          </span>
        </div>
        <div className="k-reihe" style={{ marginTop: 16 }}>
          <Knopf variante="voll" onClick={() => setPlanModal(true)}>
            <Sparkles size={16} aria-hidden /> Woche planen
          </Knopf>
          <Knopf onClick={() => window.location.assign('#/shopping')}>
            <ClipboardList size={16} aria-hidden /> Einkaufsliste
          </Knopf>
          {plan && plan.entries.length > 0 ? (
            <Knopf variante="still" onClick={() => setConfirmClear(true)} title="Alle Einträge dieser Woche entfernen">
              <Trash2 size={16} aria-hidden /> Woche leeren
            </Knopf>
          ) : null}
        </div>
      </section>

      <div className="k-tageskopf">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="k-ikon"
            onClick={() => setWeekStart(addDays(weekStart, -7))}
            aria-label="Vorherige Woche"
          >
            <ChevronLeft size={17} aria-hidden />
          </button>
          <span
            className="k-abschnitt__titel"
            style={{ color: istAktuelleWoche ? 'var(--accent-ink)' : undefined, fontSize: 14 }}
          >
            {formatWeekLabel(weekStart)}
          </span>
          <button
            type="button"
            className="k-ikon"
            onClick={() => setWeekStart(addDays(weekStart, 7))}
            aria-label="Nächste Woche"
          >
            <ChevronRight size={17} aria-hidden />
          </button>
          {!istAktuelleWoche ? (
            <Knopf variante="still" klein onClick={() => setWeekStart(mondayOf(new Date()))}>
              Zur aktuellen Woche
            </Knopf>
          ) : null}
        </div>
        {!istAktuelleWoche ? <Badge>andere Woche</Badge> : <Badge ton="akzent">laufende Woche</Badge>}
      </div>

      {swapSource ? (
        <div className="k-hinweis" role="status">
          <ArrowLeftRight size={16} aria-hidden />
          <span>„{swapSource.title}" tauschen — jetzt das Zielgericht antippen.</span>
          <Knopf variante="still" klein onClick={() => setSwapSource(null)} style={{ marginLeft: 'auto' }}>
            Abbrechen
          </Knopf>
        </div>
      ) : null}

      {hinweis ? (
        <div className="k-hinweis" role="status">
          <Sparkles size={16} aria-hidden />
          <span>{hinweis}</span>
          <Knopf variante="still" klein onClick={() => setHinweis(null)} style={{ marginLeft: 'auto' }}>
            Schließen
          </Knopf>
        </div>
      ) : null}

      {error ? (
        <div className="k-fehler" role="alert">
          {error}{' '}
          <Knopf variante="still" klein onClick={() => void load()} style={{ marginLeft: 6 }}>
            Erneut
          </Knopf>
        </div>
      ) : null}

      {confirmClear ? (
        <Karte style={{ borderColor: 'color-mix(in srgb, var(--danger) 35%, var(--line))' }}>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--ink)' }}>
            Alle {plan?.entries.length ?? 0} Einträge dieser Woche entfernen? Die Rezepte bleiben in der Sammlung.
          </p>
          <div className="k-reihe" style={{ marginTop: 12 }}>
            <Knopf variante="still" onClick={() => setConfirmClear(false)} disabled={busy}>
              Abbrechen
            </Knopf>
            <Knopf
              onClick={() => void clearWeek()}
              disabled={busy}
              style={{ background: 'var(--danger)', borderColor: 'transparent', color: '#fff' }}
            >
              {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Trash2 size={15} aria-hidden />}
              Woche leeren
            </Knopf>
          </div>
        </Karte>
      ) : null}

      {loading ? (
        <div style={{ display: 'grid', gap: 12 }} aria-busy="true" aria-label="Woche wird geladen">
          {[0, 1, 2].map((i) => (
            <Karte key={i}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                <Skelett hoehe={16} breite={120} />
                <Skelett hoehe={26} breite={72} radius={999} />
              </div>
              <Skelett hoehe={56} breite="100%" radius={10} />
            </Karte>
          ))}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {WEEKDAYS.map((day, dayIndex) => {
            const isToday = addDays(weekStart, dayIndex) === toYmd(new Date());
            const entries = byDay[dayIndex];
            const isDropDay = dropTarget?.dayIndex === dayIndex;
            return (
              <section
                key={day}
                className={`k-karte k-tageskarte${isToday ? ' k-tageskarte--heute' : ''}${
                  isDropDay ? ' k-tageskarte--ziel' : ''
                }`}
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
                <header className="k-tageskopf">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: 8 }}>
                    <h2
                      style={{
                        margin: 0,
                        fontSize: 16,
                        fontWeight: 640,
                        color: isToday ? 'var(--accent-ink)' : undefined,
                      }}
                    >
                      {day}
                    </h2>
                    <span style={{ fontSize: 12, color: 'var(--muted)' }}>
                      {formatDayMonth(addDays(weekStart, dayIndex))}
                    </span>
                    {isToday ? <span className="k-tag">heute</span> : null}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {kcalPerDay[dayIndex] > 0 ? (
                      <span className="k-eintrag__meta">≈ {Math.round(kcalPerDay[dayIndex])} kcal</span>
                    ) : null}
                    <button
                      type="button"
                      className="k-ikon"
                      onClick={() => setReplanDay(dayIndex)}
                      disabled={busy}
                      aria-label={`${day} neu planen`}
                      title={`${day} mit der KI neu planen`}
                    >
                      <RefreshCw size={15} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="k-ikon"
                      onClick={() => setPickerDay(dayIndex)}
                      aria-label={`Rezept zu ${day} hinzufügen`}
                      title={`Rezept zu ${day} hinzufügen`}
                    >
                      <Plus size={17} aria-hidden />
                    </button>
                  </div>
                </header>

                {entries.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setPickerDay(dayIndex)}
                    aria-label={`Rezept zu ${day} hinzufügen — noch nichts geplant`}
                    style={{
                      display: 'flex',
                      minHeight: 64,
                      width: '100%',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 8,
                      borderRadius: 10,
                      border: '1px dashed var(--line-strong)',
                      background: 'transparent',
                      color: 'var(--muted)',
                      font: 'inherit',
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <UtensilsCrossed size={16} aria-hidden />
                    Noch nichts geplant — antippen
                  </button>
                ) : (
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 8 }}>
                    {entries.map((entry, index) => {
                      const isDragging = draggingId === entry.id;
                      const showLineBefore = dropTarget?.dayIndex === dayIndex && dropTarget.index === index;
                      const slot = slotLabel(entry.slot);
                      return (
                        <li key={entry.id}>
                          {showLineBefore ? <div className="k-falllinie" /> : null}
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
                            className={`k-eintrag${isDragging ? ' k-eintrag--ziehen' : ''}`}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                              <span className="k-griff" title="Ziehen zum Sortieren" aria-hidden>
                                <GripVertical size={16} />
                              </span>
                              <div style={{ minWidth: 0, flex: 1, display: 'grid', gap: 2 }}>
                                {entry.recipeId ? (
                                  <button
                                    type="button"
                                    className="k-eintrag__titel"
                                    onClick={() =>
                                      window.location.assign(
                                        `#/recipe/${entry.recipeId}?from=week&week=${weekStart}`,
                                      )
                                    }
                                    title={entry.title}
                                  >
                                    {entry.title}
                                  </button>
                                ) : (
                                  <span className="k-eintrag__titel" style={{ cursor: 'default' }}>
                                    {entry.title}
                                  </span>
                                )}
                                <span className="k-eintrag__meta">{metaZeile(entry)}</span>
                              </div>
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                              {slot ? <span className="k-tag">{slot}</span> : null}
                              <button
                                type="button"
                                className="k-ikon"
                                onClick={() => onSwapClick(entry)}
                                aria-label={`${entry.title} tauschen`}
                                title="Mit einem anderen Gericht tauschen"
                                style={
                                  swapSource?.id === entry.id
                                    ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)', color: 'var(--accent-ink)' }
                                    : undefined
                                }
                              >
                                <ArrowLeftRight size={15} aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="k-ikon"
                                onClick={() => nudge(entry, -1)}
                                disabled={index === 0}
                                aria-label="Nach oben"
                              >
                                <ChevronUp size={15} aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="k-ikon"
                                onClick={() => nudge(entry, 1)}
                                disabled={index === entries.length - 1}
                                aria-label="Nach unten"
                              >
                                <ChevronDown size={15} aria-hidden />
                              </button>
                              <button
                                type="button"
                                className="k-ikon k-ikon--gefahr"
                                onClick={() => void removeEntry(entry)}
                                disabled={busy}
                                aria-label="Aus dem Tag entfernen"
                                title="Aus dem Tag entfernen"
                                style={{ marginLeft: 'auto' }}
                              >
                                <Trash2 size={15} aria-hidden />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                    {isDropDay && dropTarget?.index === entries.length ? <div className="k-falllinie" /> : null}
                  </ul>
                )}
              </section>
            );
          })}
          <p style={{ paddingBottom: 6, textAlign: 'center', fontSize: 11.5, color: 'var(--muted)' }}>
            Gerichte mit der Maus ziehen, um sie zu sortieren oder in einen anderen Tag zu legen.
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
    <Modal
      title={`${WEEKDAYS[dayIndex]} — Rezept hinzufügen`}
      subtitle="Aus der Sammlung, als Freitext oder neu von der KI"
      onClose={onClose}
      wide
    >
      <div style={{ marginBottom: 16 }}>
        <Segment
          label="Quelle des Rezepts"
          wert={tab}
          onChange={setTab}
          optionen={[
            { wert: 'recipe', label: 'Sammlung' },
            { wert: 'text', label: 'Freitext' },
            { wert: 'ai', label: 'KI-Rezept' },
          ]}
        />
      </div>

      {tab === 'recipe' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <input
            className="k-eingabe"
            placeholder="Rezept suchen …"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Rezept suchen"
          />
          <div style={{ maxHeight: '45vh', overflowY: 'auto', display: 'grid', gap: 8 }}>
            {recipes.length === 0 && (
              <LeerZustand
                motiv={query ? 'suche' : 'kueche'}
                frei
                titel={query ? `Nichts zu „${query}"` : 'Noch kein Rezept in der Sammlung'}
                text={
                  query
                    ? 'Versuch einen kürzeren Begriff oder leg das Gericht als Freitext direkt in den Plan.'
                    : 'Im Bereich Rezepte anlegen oder übernehmen — danach steht es hier mit einem Tipp im Plan.'
                }
                aktion={{ label: 'Als Freitext eintragen', onClick: () => setTab('text') }}
              />
            )}
            {recipes.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void run(() => add({ recipeId: r.id }))}
                disabled={busy}
                style={{
                  display: 'flex',
                  minHeight: 56,
                  width: '100%',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '10px 12px',
                  borderRadius: 10,
                  border: '1px solid var(--line)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>{r.title}</span>
                  <span className="k-eintrag__meta">
                    {[r.prepMinutes ? `${r.prepMinutes} min` : '', `${r.servings} Portionen`, r.nutrition?.kcal ? `${Math.round(r.nutrition.kcal)} kcal` : '']
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                <Plus size={16} style={{ color: 'var(--accent)', flex: '0 0 auto' }} aria-hidden />
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'text' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="k-label">Was gibt es?</span>
            <input
              className="k-eingabe"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="z. B. Pizza vom Italiener, Reste vom Vortag"
            />
          </label>
          <Knopf
            variante="voll"
            onClick={() => void run(async () => add({ customTitle: customTitle.trim() }))}
            disabled={busy || !customTitle.trim()}
          >
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : null} Eintragen
          </Knopf>
        </div>
      )}

      {tab === 'ai' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="k-label">Idee für diesen Tag</span>
            <textarea
              className="k-eingabe"
              rows={3}
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="z. B. etwas Schnelles mit Kürbis, vegetarisch, max. 30 Minuten"
            />
          </label>
          <Knopf
            variante="voll"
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
            {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Sparkles size={15} aria-hidden />}
            {busy ? 'Rezept wird geschrieben …' : 'Rezept erzeugen und einplanen'}
          </Knopf>
          <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted)' }}>
            Das Rezept landet zusätzlich in deinen Favoriten.
          </p>
        </div>
      )}

      {error ? (
        <p className="k-fehler" style={{ marginTop: 12 }} role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}

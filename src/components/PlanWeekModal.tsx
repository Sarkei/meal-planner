import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Loader2, Sparkles, X } from 'lucide-react';
import { addDays, api, formatDayMonth, formatWeekLabel, mondayOf, toYmd } from '../lib/api';
import { WEEKDAYS, type HouseholdPreferences, type WeekPlan } from '../lib/types';

/**
 * Wochenplan für einen Haushalt erzeugen. Die Eingaben gelten nur für diesen einen Lauf —
 * die gespeicherten Haushalts-Vorgaben werden nicht verändert.
 */
export function PlanWeekModal({
  householdId,
  prefs,
  onClose,
  onDone,
  fixedWeekStart,
  initialDays,
  initialMode,
  title,
  subtitle,
}: {
  householdId: string;
  prefs: HouseholdPreferences;
  onClose: () => void;
  onDone: (info: { weekStart: string; created: number; reused: number }) => void;
  /** Woche fest vorgeben (z. B. wenn nur ein Tag der aktuellen Woche neu geplant wird). */
  fixedWeekStart?: string;
  initialDays?: number[];
  initialMode?: 'replace' | 'fill';
  title?: string;
  subtitle?: string;
}) {
  const weeks = useMemo(() => {
    const monday = new Date();
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    return Array.from({ length: 5 }, (_, i) => {
      const d = new Date(monday);
      d.setDate(d.getDate() + i * 7);
      return toYmd(d);
    });
  }, []);

  const [weekStartWeek, setWeekStartWeek] = useState(fixedWeekStart ?? weeks[0]);
  const weekStart = fixedWeekStart ?? weekStartWeek;
  const [days, setDays] = useState<number[]>(initialDays ?? (prefs.planDays.length ? prefs.planDays : [0, 1, 2, 3, 4]));
  const [slots, setSlots] = useState<string[]>(prefs.planSlots.length ? prefs.planSlots : ['abend']);
  const [servings, setServings] = useState(prefs.planServings || 2);
  const [mode, setMode] = useState<'replace' | 'fill'>(initialMode ?? 'replace');
  /** Besondere Wünsche für diese Woche („mehr Fisch", „schnell unter der Woche"). */
  const [wuensche, setWuensche] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDay = (index: number) =>
    setDays((prev) => (prev.includes(index) ? prev.filter((d) => d !== index) : [...prev, index].sort()));
  const toggleSlot = (id: string) =>
    setSlots((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));

  const submit = async () => {
    if (!days.length) {
      setError('Mindestens einen Tag wählen.');
      return;
    }
    if (!slots.length) {
      setError('Mindestens eine Mahlzeit wählen.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const data = await api<{ plan: WeekPlan; created: number; reused: number }>('/ai/week', {
        method: 'POST',
        body: {
          householdId,
          weekStart,
          days,
          slots,
          servings,
          mode,
          mergeMembers: true,
          // Freitext-Wünsche gehen als 'constraints' an die KI — das ist der Name,
          // den der Server erwartet. 'likes' wurde ignoriert, die Eingabe kam nie an.
          constraints: wuensche.trim() || undefined,
        },
      });
      onDone({ weekStart, created: data.created, reused: data.reused });
      onClose();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      // Proxy liefert bei Zeitüberschreitung eine HTML-Seite — dann ist die KI noch dran.
      setError(
        /not valid JSON|Unexpected token '<'|DOCTYPE/i.test(msg)
          ? 'Die KI braucht länger als der Server wartet. Bitte noch einmal versuchen — beim zweiten Lauf greifen vorhandene Rezepte.'
          : msg || 'Die Woche konnte nicht geplant werden.',
      );
    } finally {
      setBusy(false);
    }
  };

  const inhalt = (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/50 p-0 sm:flex sm:items-center sm:justify-center sm:p-6"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Woche planen'}
    >
      {/*
       * Großes Popup statt eines halbhohen Sheets: vorher `max-w-md` und ohne
       * feste Höhe — auf dem Handy war der Dialog ein schmaler Streifen von
       * unten, das Textfeld für die Besonderheiten lag unter dem Rand. Jetzt
       * füllt er den Bildschirm (mobil fast voll, Desktop breit und hoch),
       * Inhalt scrollt innen, Wunschfeld bekommt eine echte Größe.
       */}
      <div
        className="flex h-[100dvh] w-full flex-col border border-ink/10 bg-surface sm:h-auto sm:min-h-0 sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-ink/10 px-5 py-4">
          <div className="min-w-0">
            <p className="label !mb-0">{title ?? 'Woche planen'}</p>
            <p className="mt-1 text-xs text-ink/50">
              {subtitle ?? 'Gilt nur für diesen Lauf — die Vorgaben im Haushalt bleiben unverändert.'}
            </p>
          </div>
          <button className="shrink-0 rounded-lg p-2 text-ink/40 hover:bg-ink/5" onClick={onClose} aria-label="Schließen">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
        {/* Für welche Woche geplant wird — immer sichtbar, auch wenn sie feststeht */}
        <div className="rounded-xl border border-leaf/30 bg-leaf-soft/40 px-3 py-2.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-leaf">Geplant wird für</p>
          <p className="mt-0.5 font-display text-base font-bold text-ink">
            {formatWeekLabel(weekStart)}
            {weekStart === mondayOf(new Date()) && <span className="ml-2 text-[11px] font-semibold text-leaf">diese Woche</span>}
          </p>
          <p className="text-[11px] text-ink/50">
            {formatDayMonth(weekStart)} – {formatDayMonth(addDays(weekStart, 6))}
          </p>
        </div>

        {!fixedWeekStart && (
        <div>
          <label className="label">Woche wählen</label>
          <select className="input" value={weekStartWeek} onChange={(e) => setWeekStartWeek(e.target.value)}>
            {weeks.map((week, index) => (
              <option key={week} value={week}>
                {index === 0 ? 'Diese Woche' : index === 1 ? 'Nächste Woche' : ''} {formatWeekLabel(week)}
              </option>
            ))}
          </select>
        </div>
        )}

        <div>
          <label className="label">Tage</label>
          <div className="flex flex-wrap gap-1.5">
            {WEEKDAYS.map((day, index) => {
              const active = days.includes(index);
              return (
                <button
                  key={day}
                  onClick={() => toggleDay(index)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active ? 'border-leaf bg-leaf text-on-accent' : 'border-ink/15 text-ink/55 hover:border-leaf/40'
                  }`}
                >
                  {day.slice(0, 2)}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="label">Mahlzeiten</label>
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'fruehstueck', label: 'Frühstück' },
              { id: 'mittag', label: 'Mittag' },
              { id: 'abend', label: 'Abend' },
              { id: 'snack', label: 'Snack' },
            ].map((slot) => {
              const active = slots.includes(slot.id);
              return (
                <button
                  key={slot.id}
                  onClick={() => toggleSlot(slot.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active ? 'border-leaf bg-leaf text-on-accent' : 'border-ink/15 text-ink/55 hover:border-leaf/40'
                  }`}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Besonderheiten zuerst und über die volle Breite — dort steht das meiste */}
        <div>
          <label className="label" htmlFor="plan-wuensche">
            Besonderheiten für diese Woche
          </label>
          <textarea
            id="plan-wuensche"
            className="input min-h-[120px] w-full resize-y text-[13px] leading-relaxed"
            placeholder="z. B. mehr Fisch, schnell unter der Woche, kein Schweinefleisch, am Wochenende etwas Aufwendigeres"
            value={wuensche}
            onChange={(e) => setWuensche(e.target.value)}
            maxLength={400}
          />
          <p className="mt-1 flex items-center justify-between text-[10.5px] text-ink/40">
            <span>Gilt nur für diesen Lauf, deine Haushalts-Vorgaben bleiben unverändert.</span>
            <span className="tabular-nums">{wuensche.length}/400</span>
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label">Portionen</label>
            <input
              type="number"
              min={1}
              max={12}
              className="input"
              value={servings}
              onChange={(e) => setServings(Number(e.target.value) || 1)}
            />
          </div>
          <div>
            <label className="label">Bestehender Plan</label>
            <div className="flex gap-1.5">
              {[
                { id: 'replace' as const, label: 'Ersetzen' },
                { id: 'fill' as const, label: 'Hinzufügen' },
              ].map((option) => (
                <button
                  key={option.id}
                  onClick={() => setMode(option.id)}
                  className={`flex-1 rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                    mode === option.id
                      ? 'border-leaf bg-leaf-soft text-leaf'
                      : 'border-ink/15 text-ink/55 hover:border-leaf/40'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="rounded-xl bg-danger-soft px-3 py-2 text-xs font-semibold text-danger">{error}</p>}
        </div>

        {/* Aktion bleibt unten stehen, damit sie beim Scrollen nicht verschwindet */}
        <div className="shrink-0 border-t border-ink/10 px-5 py-3">
          <button className="btn btn-primary w-full" onClick={() => void submit()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {busy ? 'Wird geplant …' : (fixedWeekStart ? 'Neu planen' : 'Woche planen')}
          </button>
        </div>
      </div>
    </div>
  );

  // Portal: haengt am <body>, damit der Dialog die Seite nicht verschiebt.
  return typeof document === 'undefined' ? inhalt : createPortal(inhalt, document.body);
}

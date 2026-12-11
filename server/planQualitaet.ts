/**
 * Prüft einen KI-Wochenplan, bevor er in die Datenbank geht.
 *
 * Das Modell hält die Prompt-Regeln meistens, aber nicht immer: zwei Gerichte
 * mit demselben Namen in anderer Schreibweise, ein Allergen in den Zutaten,
 * ein Sonntagsbraten an einem Dienstag. Bisher fiel das erst beim Einkaufen
 * auf. Diese Prüfung ist die zweite Instanz — sie meldet Verstöße zurück
 * (für einen Korrekturversuch) und wirft am Ende nur die betroffenen Mahlzeiten
 * raus, statt die ganze Woche scheitern zu lassen.
 */

import type { WeekPlanAi } from './recipeSchema';

export type PlanVorgaben = {
  /** Titel, die in den letzten drei Wochen tatsächlich gekocht wurden. */
  recentTitles: string[];
  /** Allergien und Abneigungen — als Wortteile in Zutatennamen gesucht. */
  meiden: string[];
  /** Harte Obergrenze für die Arbeitszeit einer Mahlzeit. */
  maxMinutes: number | null;
  /** Gewünschte Slots je Tag, z. B. ['abend']. */
  slots: string[];
  /** Tage, die überhaupt geplant werden dürfen. */
  allowedDays: number[];
};

export type PlanPruefung = {
  /** Bereinigter Plan — nur die Mahlzeiten, die durchgehen. */
  plan: WeekPlanAi;
  /** Verstöße in Klartext, für den Korrekturversuch. */
  probleme: string[];
  /** Wie viele Mahlzeiten entfernt wurden. */
  entfernt: number;
};

/** „Hähnchen-Pfanne" und „Hähnchenpfanne" sind dasselbe Gericht. */
function streng(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '')
    .trim();
}

function normal(text: string): string {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Steckt ein verbotenes Lebensmittel in einer Zutat?
 *
 * Wortweise, nicht als Teilstring: „Ei" darf nicht in „Eisbergsalat" treffen.
 * Mehrwortige Einträge („Schweinefleisch") werden als Folge geprüft.
 */
function enthaeltVerbotenes(zutat: string, meiden: string[]): string | null {
  const z = ` ${normal(zutat)} `;
  for (const wort of meiden) {
    const w = normal(wort);
    if (!w) continue;
    if (z.includes(` ${w} `) || z.includes(` ${w}s `) || z.includes(` ${w}e `)) {
      return wort;
    }
    /* Zusammensetzungen wie „Erdnussbutter" bei „Erdnuss". */
    if (w.length >= 5 && z.includes(w)) {
      return wort;
    }
  }
  return null;
}

/** „Rinderhack" trifft „Hack" nur, wenn das Wort lang genug ist. */
function zuKurz(wort: string): boolean {
  return normal(wort).length < 3;
}

export function pruefeWoche(plan: WeekPlanAi, vorgaben: PlanVorgaben): PlanPruefung {
  const probleme: string[] = [];
  const gesehen = new Map<string, string>(); // streng → Titel
  const recent = new Set(vorgaben.recentTitles.map(streng));
  const meiden = vorgaben.meiden.filter((m) => !zuKurz(m));

  let entfernt = 0;
  type Tag = WeekPlanAi['days'][number];
  type Mahlzeit = NonNullable<Tag['meals']>;
  const days: WeekPlanAi['days'] = [];

  for (const tag of plan.days) {
    if (!vorgaben.allowedDays.includes(tag.dayIndex)) {
      probleme.push(`Tag ${tag.dayIndex} war nicht erlaubt und wurde entfernt.`);
      entfernt += (tag.meals ?? []).length;
      continue;
    }

    const meals: Mahlzeit = [];
    const belegt = new Set<string>();

    for (const meal of tag.meals ?? []) {
      const titel = meal.recipe?.title ?? '';
      const kennung = streng(titel);

      if (belegt.has(meal.slot)) {
        probleme.push(`Tag ${tag.dayIndex}: Slot ${meal.slot} doppelt belegt (${titel}).`);
        entfernt += 1;
        continue;
      }
      if (gesehen.has(kennung)) {
        probleme.push(
          `„${titel}" kommt doppelt vor (auch „${gesehen.get(kennung)}") — ein Gericht pro Woche.`,
        );
        entfernt += 1;
        continue;
      }
      if (recent.has(kennung)) {
        probleme.push(`„${titel}" wurde in den letzten drei Wochen schon gekocht.`);
        entfernt += 1;
        continue;
      }

      const zutaten = (meal.recipe?.ingredients ?? []).map((z) => z.name);
      const treffer = zutaten
        .map((z) => ({ zutat: z, verboten: enthaeltVerbotenes(z, meiden) }))
        .find((t) => t.verboten);
      if (treffer) {
        probleme.push(`„${titel}" enthält „${treffer.zutat}" (gemieden: ${treffer.verboten}).`);
        entfernt += 1;
        continue;
      }

      const minuten = meal.recipe?.totalMinutes ?? meal.recipe?.prepMinutes ?? null;
      if (vorgaben.maxMinutes && minuten && minuten > vorgaben.maxMinutes) {
        probleme.push(
          `„${titel}" braucht ${minuten} Minuten, erlaubt sind ${vorgaben.maxMinutes}.`,
        );
        entfernt += 1;
        continue;
      }

      const doppelteZutat = zutaten.find((z) => {
        const n = normal(z);
        return n.length > 2 && zutaten.filter((x) => normal(x) === n).length > 1;
      });
      if (doppelteZutat) {
        probleme.push(`„${titel}" führt „${doppelteZutat}" zweimal in den Zutaten.`);
        /* Kein Grund zum Rauswerfen — nur ein Hinweis an das Modell. */
      }

      meals.push(meal);
      belegt.add(meal.slot);
      if (kennung) gesehen.set(kennung, titel);
    }

    for (const slot of vorgaben.slots) {
      if (!belegt.has(slot)) {
        probleme.push(`Tag ${tag.dayIndex}: ${slot} fehlt.`);
      }
    }

    if (meals.length) days.push({ ...tag, meals });
  }

  return { plan: { ...plan, days }, probleme, entfernt };
}

/**
 * Zusatzhinweise für den Prompt, die aus der echten Kochhistorie kommen.
 *
 * `recentTitles` sind die Gerichte der letzten drei Wochen. Wenn dort drei
 * Mal Nudeln stehen, soll die neue Woche bewusst anderes planen — das kann das
 * Modell nur wissen, wenn es die Liste sieht (steht schon im Prompt) und wenn
 * daraus eine Ansage wird.
 */
export function abwechslungsHinweis(recentTitles: string[]): string {
  const texte = recentTitles.map((t) => t.toLowerCase());
  const zaehle = (wort: string) => texte.filter((t) => t.includes(wort)).length;
  const hinweise: string[] = [];

  if (zaehle('nudel') + zaehle('pasta') + zaehle('spaghetti') >= 2) {
    hinweise.push('die letzten Wochen waren nudel-lastig — diese Woche höchstens ein Nudelgericht');
  }
  if (zaehle('hack') + zaehle('bolognese') + zaehle('frikadell') >= 2) {
    hinweise.push('Hackfleisch kam oft vor — plane höchstens einmal Hack');
  }
  if (zaehle('hähnchen') + zaehle('huhn') + zaehle('geflügel') >= 2) {
    hinweise.push('Geflügel kam oft vor — wechsle die Proteinquelle');
  }
  if (zaehle('curry') + zaehle('asiatisch') + zaehle('wok') >= 2) {
    hinweise.push('asiatisch war zuletzt häufig — plane eine andere Küche');
  }
  return hinweise.length ? `Aus der Kochhistorie: ${hinweise.join('; ')}.` : '';
}

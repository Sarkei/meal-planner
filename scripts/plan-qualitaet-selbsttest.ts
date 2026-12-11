/**
 * Selbsttest der Wochenplan-Prüfung.
 *
 * Kein Test-Framework: das Projekt hat keins, und für diese eine Prüfung lohnt
 * sich keins. Aufruf:
 *
 *   npx tsx scripts/plan-qualitaet-selbsttest.ts
 *
 * Exit-Code 1 bei einem Fehlschlag — taugt damit für die CI.
 */

import { pruefeWoche, abwechslungsHinweis } from '../server/planQualitaet';
import type { WeekPlanAi } from '../server/recipeSchema';

let fehler = 0;

function pruefe(name: string, bedingung: boolean, zusatz = ''): void {
  if (bedingung) {
    console.log(`ok   ${name}`);
  } else {
    fehler += 1;
    console.error(`FEHL ${name}${zusatz ? ` — ${zusatz}` : ''}`);
  }
}

type Rezept = WeekPlanAi['days'][number]['meals'][number]['recipe'];

function rezept(titel: string, zutaten: string[], minuten = 25): Rezept {
  return {
    title: titel,
    description: '',
    servings: 2,
    prepMinutes: minuten,
    totalMinutes: minuten,
    difficulty: 'leicht',
    tags: [],
    ingredients: zutaten.map((name) => ({ name, amount: 1, unit: 'Stück' })),
    steps: ['schneiden', 'braten'],
    nutrition: {},
  } as Rezept;
}

function woche(tage: Array<Array<{ slot: string; titel: string; zutaten?: string[]; minuten?: number }>>): WeekPlanAi {
  return {
    days: tage.map((mahlzeiten, dayIndex) => ({
      dayIndex,
      meals: mahlzeiten.map((m) => ({
        slot: m.slot as never,
        recipe: rezept(m.titel, m.zutaten ?? ['Kartoffel'], m.minuten),
      })),
    })),
    notes: '',
  } as WeekPlanAi;
}

const vorgaben = {
  recentTitles: ['Spaghetti Bolognese'],
  meiden: ['Erdnuss', 'Laktose'],
  maxMinutes: 45,
  slots: ['abend'],
  allowedDays: [0, 1, 2, 3, 4],
};

/* 1. Saubere Woche bleibt unangetastet. */
const sauber = woche([
  [{ slot: 'abend', titel: 'Kartoffelsuppe' }],
  [{ slot: 'abend', titel: 'Ofengemüse mit Feta' }],
  [{ slot: 'abend', titel: 'Hähnchengeschnetzeltes' }],
  [{ slot: 'abend', titel: 'Linseneintopf' }],
  [{ slot: 'abend', titel: 'Pizza Margherita' }],
]);
const p1 = pruefeWoche(sauber, vorgaben);
pruefe('saubere Woche: nichts entfernt', p1.entfernt === 0, p1.probleme.join(' | '));
pruefe('saubere Woche: alle Tage bleiben', p1.plan.days.length === 5);

/* 2. Dublette in anderer Schreibweise fliegt raus. */
const dublette = woche([
  [{ slot: 'abend', titel: 'Hähnchen-Pfanne' }],
  [{ slot: 'abend', titel: 'Hähnchenpfanne' }],
]);
const p2 = pruefeWoche(dublette, vorgaben);
pruefe('Dublette erkannt', p2.entfernt === 1, p2.probleme.join(' | '));

/* 3. Gericht aus den letzten drei Wochen fliegt raus. */
const wiederholung = woche([[{ slot: 'abend', titel: 'Spaghetti Bolognese' }]]);
const p3 = pruefeWoche(wiederholung, vorgaben);
pruefe('Wiederholung erkannt', p3.entfernt === 1, p3.probleme.join(' | '));

/* 4. Allergen in den Zutaten fliegt raus. */
const allergen = woche([[{ slot: 'abend', titel: 'Satay-Spieße', zutaten: ['Hähnchen', 'Erdnussbutter'] }]]);
const p4 = pruefeWoche(allergen, vorgaben);
pruefe('Allergen erkannt', p4.entfernt === 1, p4.probleme.join(' | '));

/* 5. „Ei" trifft nicht „Eisbergsalat". */
const keinTreffer = woche([[{ slot: 'abend', titel: 'Salat', zutaten: ['Eisbergsalat', 'Tomate'] }]]);
const p5 = pruefeWoche(keinTreffer, { ...vorgaben, meiden: ['Ei'] });
pruefe('kein falscher Allergen-Treffer', p5.entfernt === 0, p5.probleme.join(' | '));

/* 6. Zeitlimit greift. */
const langsam = woche([[{ slot: 'abend', titel: 'Sonntagsbraten', minuten: 120 }]]);
const p6 = pruefeWoche(langsam, vorgaben);
pruefe('Zeitlimit erkannt', p6.entfernt === 1, p6.probleme.join(' | '));

/* 7. Nicht erlaubter Tag fällt weg. */
const samstag = {
  days: [
    {
      dayIndex: 5,
      meals: [{ slot: 'abend', recipe: rezept('SamstagsAuflauf', ['Kartoffel']) }],
    },
  ],
  notes: '',
} as unknown as WeekPlanAi;
const p7 = pruefeWoche(samstag, vorgaben);
pruefe('Tag außerhalb der Auswahl fällt weg', p7.plan.days.length === 0, JSON.stringify(p7.probleme));

/* 8. Abwechslungshinweis aus der Historie. */
const hinweis = abwechslungsHinweis(['Pasta Carbonara', 'Nudelauflauf', 'Hackbraten', 'Hackfleischpfanne']);
pruefe('Hinweis auf Nudeln', hinweis.includes('nudel'), hinweis);
pruefe('Hinweis auf Hack', hinweis.includes('Hack'), hinweis);

if (fehler > 0) {
  console.error(`\n${fehler} Prüfung(en) fehlgeschlagen.`);
  process.exit(1);
}
console.log('\nAlle Prüfungen grün.');

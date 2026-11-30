/**
 * Chefkoch-Anbindung für den Mealplanner.
 *
 * Warum so und nicht als eigene Tabelle:
 * Der Wochenplan (`plan_entries`) und die Einkaufsliste arbeiten mit
 * `recipes.id`. Wenn ein Chefkoch-Rezept als normale Zeile in `recipes` landet
 * (`source = 'chefkoch'`), funktioniert alles Bestehende ohne Sonderfall —
 * Einplanen, Portionen, Einkaufsliste, Favoriten. Eine zweite Tabelle hätte
 * jede dieser Stellen doppelt gebraucht.
 *
 * Quelle ist die öffentliche Chefkoch-API (api.chefkoch.de/v2), unangemeldet
 * nutzbar. Gespeichert werden nur Titel, Zutaten, Schritte und Nährwerte —
 * keine Bilder, keine fremden Rezepttexte als Volltext.
 */

export type ChefkochTreffer = {
  id: string;
  titel: string;
  beschreibung: string;
  portionen: number;
  arbeitszeitMin: number | null;
  schwierigkeit: number | null;
  tags: string[];
  /** Nährwerte je Portion, so wie Chefkoch sie liefert. */
  kcalPortion: number | null;
  proteinPortion: number | null;
  carbsPortion: number | null;
  fettPortion: number | null;
  url: string;
  /** Zutaten als „Menge Einheit Name". */
  zutaten: string[];
  /** Zubereitungsschritte als Klartext. */
  schritte: string[];
};

const BASIS = 'https://api.chefkoch.de/v2';

const KOPF = {
  Accept: 'application/json',
  /* Ohne üblichen Browser-Kopf antwortet Chefkoch mit 403. */
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

type ApiZutat = {
  name?: string;
  amount?: number | string;
  unit?: string;
  ingredient?: string;
};

type ApiRezept = {
  id?: string | number;
  title?: string;
  subtitle?: string;
  difficulty?: number;
  preparationTime?: number;
  servings?: number;
  siteUrl?: string;
  tags?: string[];
  nutrition?: {
    kCalories?: number;
    proteinContent?: number;
    carbohydrateContent?: number;
    fatContent?: number;
    status?: string;
    servingCount?: number;
  };
  ingredientGroups?: Array<{ header?: string; ingredients?: ApiZutat[] }>;
  /** Zubereitung: ein Textfeld mit Absätzen (nicht `preparation`). */
  instructions?: string;
};

/** Kleiner Zwischenspeicher — Rezepte ändern sich nicht. */
const cache = new Map<string, ChefkochTreffer[]>();
const CACHE_MAX = 120;
let gesperrtBis = 0;
const SPERRE_MS = 5 * 60_000;

function zahl(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Zutaten in lesbare Zeilen übersetzen („250 g Mehl"). */
function zutatenAus(r: ApiRezept): string[] {
  const liste: string[] = [];
  for (const g of r.ingredientGroups ?? []) {
    for (const z of g.ingredients ?? []) {
      const name = String(z.name ?? z.ingredient ?? '').trim();
      if (!name) continue;
      const menge = z.amount == null ? '' : String(z.amount).replace('.', ',');
      const einheit = String(z.unit ?? '').trim();
      liste.push([menge, einheit, name].filter(Boolean).join(' ').trim());
    }
  }
  return liste.slice(0, 40);
}

function schritteAus(r: ApiRezept): string[] {
  /*
   * Chefkoch liefert die Zubereitung als EINEN Text mit Absätzen
   * (Feld `instructions`). Vorher wurde `preparation` gelesen — das gibt es
   * nicht, deshalb blieben die Schritte leer.
   */
  const roh = String(r.instructions ?? '').trim();
  if (!roh) return [];
  return roh
    .split(/\n{1,}/)
    .map((z) => z.trim())
    .filter((z) => z.length > 2)
    .slice(0, 30);
}

function ausApi(r: ApiRezept): ChefkochTreffer | null {
  const id = String(r.id ?? '');
  const titel = String(r.title ?? '').trim();
  if (!id || !titel) return null;

  const tags = (Array.isArray(r.tags) ? r.tags : [])
    .map((t) => String(t).trim())
    .filter(Boolean)
    .slice(0, 8);

  return {
    id,
    titel,
    beschreibung: String(r.subtitle ?? '').trim(),
    portionen: Math.max(1, Math.round(zahl(r.servings) ?? 2)),
    arbeitszeitMin: zahl(r.preparationTime),
    schwierigkeit: zahl(r.difficulty),
    tags,
    kcalPortion: zahl(r.nutrition?.kCalories),
    proteinPortion: zahl(r.nutrition?.proteinContent),
    carbsPortion: zahl(r.nutrition?.carbohydrateContent),
    fettPortion: zahl(r.nutrition?.fatContent),
    url: String(r.siteUrl ?? `https://www.chefkoch.de/rezepte/${id}`),
    zutaten: zutatenAus(r),
    schritte: schritteAus(r),
  };
}

/**
 * Rezepte suchen.
 *
 * Die Suchantwort enthält noch keine Zutaten und Schritte — die kommen erst
 * aus der Detailabfrage (`ladeRezept`). So bleibt das Suchen billig, und
 * importiert wird nur, was wirklich gebraucht wird.
 */
export async function sucheRezepte(begriff: string, grenze = 10): Promise<ChefkochTreffer[]> {
  const q = begriff.trim();
  if (q.length < 2) return [];

  const key = `${q.toLowerCase()}::${grenze}`;
  const gespeichert = cache.get(key);
  if (gespeichert) return gespeichert;
  if (Date.now() < gesperrtBis) return [];

  try {
    const params = new URLSearchParams({ query: q, limit: String(Math.min(30, Math.max(1, grenze))) });
    const r = await fetch(`${BASIS}/search/recipe?${params.toString()}`, {
      headers: KOPF,
      signal: AbortSignal.timeout(12_000),
    });
    if (r.status === 429) {
      gesperrtBis = Date.now() + SPERRE_MS;
      console.warn('[chefkoch] Anfrage-Limit erreicht — 5 Minuten pausiert.');
      return [];
    }
    if (!r.ok) {
      console.warn('[chefkoch] Suche fehlgeschlagen', r.status, q);
      return [];
    }

    const daten = (await r.json()) as { results?: Array<{ recipe?: ApiRezept }> };
    const treffer = (daten.results ?? [])
      .map((e) => ausApi(e.recipe ?? {}))
      .filter((x): x is ChefkochTreffer => x != null);

    if (cache.size > CACHE_MAX) cache.clear();
    cache.set(key, treffer);
    return treffer;
  } catch (e) {
    console.warn('[chefkoch] Suche abgebrochen', e instanceof Error ? e.message : e);
    return [];
  }
}

/** Ein einzelnes Rezept mit Zutaten und Zubereitung laden. */
export async function ladeRezept(id: string): Promise<ChefkochTreffer | null> {
  const nummer = String(id).replace(/[^0-9]/g, '');
  if (!nummer) return null;
  if (Date.now() < gesperrtBis) return null;

  try {
    const r = await fetch(`${BASIS}/recipes/${nummer}`, {
      headers: KOPF,
      signal: AbortSignal.timeout(12_000),
    });
    if (r.status === 429) {
      gesperrtBis = Date.now() + SPERRE_MS;
      console.warn('[chefkoch] Anfrage-Limit erreicht — 5 Minuten pausiert.');
      return null;
    }
    if (!r.ok) {
      console.warn('[chefkoch] Rezept laden fehlgeschlagen', r.status, id);
      return null;
    }
    return ausApi((await r.json()) as ApiRezept);
  } catch (e) {
    console.warn('[chefkoch] Rezept laden abgebrochen', e instanceof Error ? e.message : e);
    return null;
  }
}

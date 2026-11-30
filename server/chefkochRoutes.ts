/**
 * Chefkoch-Endpunkte für den Mealplanner.
 *
 *   GET  /api/chefkoch/suche?q=…            Rezepte suchen (ohne Import)
 *   POST /api/chefkoch/import               Rezept in die eigene Sammlung holen
 *   POST /api/chefkoch/einplanen            Rezept holen UND direkt einplanen
 *
 * Warum Import statt Verweis: Der Wochenplan und die Einkaufsliste arbeiten mit
 * `recipes.id`. Ein importiertes Rezept ist eine normale Zeile mit
 * `source = 'chefkoch'` — damit greifen Portionsrechnung, Einkaufsliste,
 * Favoriten und der Coach ohne Sonderweg.
 */
import { Router } from 'express';
import { pool } from './db';
import { fail, type AuthRequest } from './guards';
import { ladeRezept, sucheRezepte, type ChefkochTreffer } from './chefkoch';
import { resolveHousehold } from './recipes';

export const chefkochRouter = Router();

/** Nährwerte je Portion in die Form, die der Mealplanner erwartet. */
function nahrwerte(r: ChefkochTreffer): Record<string, number> {
  const werte: Record<string, number> = {};
  if (r.kcalPortion != null) werte.kcal = Math.round(r.kcalPortion);
  if (r.proteinPortion != null) werte.protein = Math.round(r.proteinPortion * 10) / 10;
  if (r.carbsPortion != null) werte.carbs = Math.round(r.carbsPortion * 10) / 10;
  if (r.fettPortion != null) werte.fat = Math.round(r.fettPortion * 10) / 10;
  return werte;
}

/**
 * Chefkoch-Rezept als Zeile in `recipes` anlegen.
 *
 * Doppelte Importe werden vermieden: Eine vorhandene Zeile mit gleichem Titel
 * und `source='chefkoch'` im selben Haushalt wird wiederverwendet.
 */
async function importiere(
  r: ChefkochTreffer,
  householdId: string | null,
  userId: number,
): Promise<{ id: string; neu: boolean }> {
  const vorhanden = await pool.query<{ id: string }>(
    `SELECT id FROM recipes
      WHERE source = 'chefkoch' AND lower(title) = lower($1)
        AND (household_id = $2 OR (household_id IS NULL AND $2::uuid IS NULL))
      LIMIT 1`,
    [r.titel, householdId],
  );
  if (vorhanden.rowCount) return { id: vorhanden.rows[0].id, neu: false };

  const tags = [...new Set([...r.tags, 'Chefkoch'])].slice(0, 10);
  const created = await pool.query<{ id: string }>(
    `INSERT INTO recipes (household_id, owner_id, title, description, servings,
                          prep_minutes, total_minutes, difficulty, tags, source,
                          ingredients, steps, nutrition)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'chefkoch',$10::jsonb,$11::jsonb,$12::jsonb)
     RETURNING id`,
    [
      householdId,
      userId,
      r.titel,
      r.beschreibung || `Aus Chefkoch übernommen (${r.url}).`,
      r.portionen,
      r.arbeitszeitMin,
      /* total_minutes: Chefkoch nennt nur die Arbeitszeit — gleicher Wert. */
      r.arbeitszeitMin,
      /* Chefkoch-Schwierigkeit 1–3 auf die App-Skala abbilden. */
      r.schwierigkeit == null ? null : r.schwierigkeit <= 1 ? 'einfach' : r.schwierigkeit >= 3 ? 'anspruchsvoll' : 'mittel',
      tags,
      JSON.stringify(r.zutaten),
      JSON.stringify(r.schritte),
      JSON.stringify(nahrwerte(r)),
    ],
  );
  return { id: created.rows[0].id, neu: true };
}

chefkochRouter.get('/suche', async (req: AuthRequest, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) {
    fail(res, 400, 'invalid-input', 'Mindestens zwei Zeichen eingeben.');
    return;
  }
  const treffer = await sucheRezepte(q, Number(req.query.limit) || 12);
  res.json({ query: q, anzahl: treffer.length, rezepte: treffer });
});

chefkochRouter.post('/import', async (req: AuthRequest, res) => {
  const id = String((req.body as { id?: string })?.id ?? '');
  if (!id) {
    fail(res, 400, 'invalid-input', 'Rezept-ID fehlt.');
    return;
  }
  const rezept = await ladeRezept(id);
  if (!rezept) {
    fail(res, 404, 'not-found', 'Rezept konnte bei Chefkoch nicht geladen werden.');
    return;
  }
  const householdId = await resolveHousehold(String((req.body as { householdId?: string })?.householdId ?? ''), req.userId!);
  const { id: recipeId, neu } = await importiere(rezept, householdId, req.userId!);
  res.status(neu ? 201 : 200).json({ id: recipeId, neu, titel: rezept.titel });
});

/**
 * Rezept importieren und direkt einem Tag zuordnen.
 *
 * Das ist der Weg, den der Coach und die Oberfläche nutzen: ein Aufruf, fertig.
 * `dayIndex` 0 = Montag … 6 = Sonntag, `slot` z. B. 'abend'.
 */
chefkochRouter.post('/einplanen', async (req: AuthRequest, res) => {
  const body = req.body as { id?: string; weekStart?: string; dayIndex?: number; slot?: string; householdId?: string };
  const id = String(body.id ?? '');
  const weekStart = String(body.weekStart ?? '');
  const dayIndex = Number(body.dayIndex);
  const slot = String(body.slot ?? 'abend');

  if (!id) {
    fail(res, 400, 'invalid-input', 'Rezept-ID fehlt.');
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) {
    fail(res, 400, 'invalid-input', 'Wochenstart (YYYY-MM-DD) fehlt.');
    return;
  }
  if (!Number.isInteger(dayIndex) || dayIndex < 0 || dayIndex > 6) {
    fail(res, 400, 'invalid-input', 'Tag muss zwischen 0 (Montag) und 6 (Sonntag) liegen.');
    return;
  }

  const rezept = await ladeRezept(id);
  if (!rezept) {
    fail(res, 404, 'not-found', 'Rezept konnte bei Chefkoch nicht geladen werden.');
    return;
  }

  const householdId = await resolveHousehold(String(body.householdId ?? ''), req.userId!);
  if (!householdId) {
    fail(res, 400, 'invalid-input', 'Kein Haushalt vorhanden.');
    return;
  }
  const { id: recipeId } = await importiere(rezept, householdId, req.userId!);

  /* Plan der Woche holen oder anlegen — gleiche Logik wie der Wochenplan selbst. */
  const plan = await pool.query<{ id: string }>(
    `INSERT INTO meal_plans (household_id, week_start, created_by)
     VALUES ($1,$2,$3)
     ON CONFLICT (household_id, week_start) DO UPDATE SET week_start = EXCLUDED.week_start
     RETURNING id`,
    [householdId, weekStart, req.userId],
  );
  const planId = plan.rows[0].id;

  const pos = await pool.query<{ pos: number }>(
    'SELECT coalesce(max(position) + 1, 0)::int AS pos FROM plan_entries WHERE plan_id = $1 AND day_index = $2',
    [planId, dayIndex],
  );
  const entry = await pool.query<{ id: string }>(
    `INSERT INTO plan_entries (plan_id, day_index, slot, position, recipe_id, servings)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id`,
    [planId, dayIndex, slot, pos.rows[0].pos, recipeId, rezept.portionen],
  );

  res.status(201).json({
    ok: true,
    eintragId: entry.rows[0].id,
    recipeId,
    titel: rezept.titel,
    weekStart,
    dayIndex,
    slot,
  });
});

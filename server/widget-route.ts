/**
 * Kopplung und Datenwege der Android-Widgets.
 *
 * Der Weg in Kurzform:
 * 1. In der App einen sechsstelligen Code erzeugen (`POST /code`, 15 Minuten gültig).
 * 2. Im Widget-Code eintippen — `POST /koppeln` tauscht ihn gegen ein Geräte-Token.
 * 3. Das Token holt die Daten: `GET /heute?token=…` und `GET /einkauf?token=…`.
 *    Diese beiden Wege laufen ohne Login, weil im Widget niemand angemeldet ist.
 *
 * Gespeichert wird nie das Token selbst, sondern nur sein SHA-256 — ein
 * Datenbankauszug enthält damit nichts, womit man sich anmelden könnte. Der
 * Code wird ebenfalls nur als Hash abgelegt; er wird einmal ausgeliefert und
 * ist danach nicht mehr nachlesbar.
 *
 * Die Zahlen für den Einkauf kommen aus derselben Abfrage wie die
 * Einkaufsliste der App (OFFEN = `checked = false` in der laufenden Woche),
 * die Mahlzeiten aus `loadPlan` — damit Widget und App nicht auseinanderlaufen.
 *
 * Einbindung (macht server/index.ts):
 *   app.use('/api/widget', widgetRouter);
 */
import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { pool } from './db';
import { fail, type AuthRequest } from './guards';
import { loadPlan } from './plans';

export const widgetRouter = Router();

/** Gültigkeit eines Kopplungscodes. */
const CODE_MINUTEN = 15;
/** 32 Byte Token, hex geschrieben — 64 Zeichen, nur so kommt es wieder an. */
const TOKEN_BYTES = 32;
const TOKEN_MUSTER = /^[0-9a-f]{64}$/;
/** Wie oft ein Code pro Absender falsch sein darf, bevor es eine Pause gibt. */
const VERSUCHE_PRO_FENSTER = 30;
const FENSTER_MS = 15 * 60 * 1000;

/**
 * Wann ein Slot am Tag dran ist (Berliner Zeit, Minuten seit Mitternacht).
 *
 * Die App kennt keine Uhrzeiten pro Mahlzeit — sie speichert nur den Slot.
 * Diese Tabelle ist die einzige Annahme im ganzen Weg: `mahlzeit` ist der
 * Standard, den `plans.ts` beim Einplanen schreibt, und liegt deshalb auf
 * derselben Zeit wie `abend`.
 */
const SLOTS: Record<string, { minute: number; label: string }> = {
  fruehstueck: { minute: 8 * 60, label: 'Frühstück' },
  mittag: { minute: 12 * 60 + 30, label: 'Mittag' },
  snack: { minute: 15 * 60 + 30, label: 'Snack' },
  abend: { minute: 18 * 60 + 30, label: 'Abend' },
  mahlzeit: { minute: 18 * 60 + 30, label: 'Mahlzeit' },
};

type PlanEintrag = {
  id: string;
  dayIndex: number;
  position: number;
  slot: string;
  title: string;
  prepMinutes: number | null;
  customTitle: string | null;
};

type Geraet = {
  id: number;
  userId: number;
  householdId: string | null;
  geraet: string;
};

/* ------------------------------------------------------------------ Tabellen */

let tabellenLauf: Promise<void> | null = null;

/**
 * Legt die beiden Tabellen beim ersten Zugriff an.
 *
 * Absichtlich hier und nicht in `db.ts`: dieser Baustein kommt als eigener
 * Router dazu, und ein Verteiler soll sich nicht darum kümmern müssen. Der
 * Lauf wird gemerkt, damit nicht jede Anfrage erneut `CREATE TABLE` schickt.
 */
function tabellen(): Promise<void> {
  if (!tabellenLauf) {
    tabellenLauf = pool
      .query(`
        CREATE TABLE IF NOT EXISTS widget_kodes (
          id         serial PRIMARY KEY,
          user_id    integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          code_hash  text NOT NULL,
          expires_at timestamptz NOT NULL,
          used_at    timestamptz,
          created_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS widget_kodes_hash_idx ON widget_kodes (code_hash);
        CREATE INDEX IF NOT EXISTS widget_kodes_user_idx ON widget_kodes (user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS widget_geraete (
          id           serial PRIMARY KEY,
          user_id      integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          household_id uuid REFERENCES households(id) ON DELETE SET NULL,
          geraet       text NOT NULL DEFAULT 'Android',
          token_hash   text NOT NULL UNIQUE,
          zuletzt      timestamptz NOT NULL DEFAULT now(),
          created_at   timestamptz NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS widget_geraete_user_idx ON widget_geraete (user_id, created_at DESC);
      `)
      .then(() => undefined)
      .catch((e) => {
        /* Beim nächsten Zugriff erneut versuchen statt dauerhaft aufzugeben. */
        tabellenLauf = null;
        throw e;
      });
  }
  return tabellenLauf;
}

widgetRouter.use((_req, res, next) => {
  tabellen()
    .then(() => next())
    .catch((e) => {
      console.error('[widget] Tabellen', e);
      fail(res, 503, 'db-unavailable', 'Die Widget-Tabellen sind gerade nicht erreichbar.');
    });
});

/* -------------------------------------------------------------------- Hilfen */

function hash(wert: string): string {
  return createHash('sha256').update(wert).digest('hex');
}

function klartext(wert: unknown): string {
  return typeof wert === 'string' ? wert.trim() : '';
}

/** Heutiges Datum und Uhrzeit in Berlin — die App rechnet auch damit. */
function berlinJetzt(): { ymd: string; minuten: number } {
  const teile = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());

  const wert = (art: string) => teile.find((t) => t.type === art)?.value ?? '00';
  return {
    ymd: `${wert('year')}-${wert('month')}-${wert('day')}`,
    minuten: Number(wert('hour')) * 60 + Number(wert('minute')),
  };
}

/** Montag der Woche, in der `ymd` liegt — 0 = Montag wie `day_index`. */
function montagVon(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** 0 = Montag … 6 = Sonntag. */
function tagIndex(ymd: string): number {
  return (new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7;
}

function tagName(index: number): string {
  return ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'][index] ?? '';
}

/** `2025-12-09` → `09.12.` */
function kurz(ymd: string): string {
  const d = new Date(`${ymd}T12:00:00Z`);
  return new Intl.DateTimeFormat('de-DE', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
  }).format(d);
}

function wochenLabel(montag: string): string {
  const ende = new Date(`${montag}T12:00:00Z`);
  ende.setUTCDate(ende.getUTCDate() + 6);
  return `${kurz(montag)} – ${kurz(ende.toISOString().slice(0, 10))}`;
}

function uhrzeit(minuten: number): string {
  const stunde = Math.floor(minuten / 60) % 24;
  return `${String(stunde).padStart(2, '0')}:${String(minuten % 60).padStart(2, '0')}`;
}

function slotInfo(slot: string): { minute: number; label: string } {
  return SLOTS[slot] ?? { minute: SLOTS.mahlzeit.minute, label: slot || SLOTS.mahlzeit.label };
}

/**
 * Der Haushalt, für den ein Gerät liest.
 *
 * Beim Koppeln wird der Haushalt mitgeschrieben; wer ihn inzwischen verlassen
 * hat, bekommt über die Mitgliedschaft den aktuellen. Ohne Haushalt gibt es
 * nichts anzuzeigen — dann antwortet der Endpunkt mit 409.
 */
async function haushaltFuer(userId: number, gespeichert: string | null): Promise<string | null> {
  if (gespeichert) {
    const mitglied = await pool.query(
      'SELECT 1 FROM household_members WHERE household_id = $1 AND user_id = $2',
      [gespeichert, userId],
    );
    if (mitglied.rowCount) return gespeichert;
  }
  const offen = await pool.query<{ household_id: string }>(
    'SELECT household_id FROM household_members WHERE user_id = $1 ORDER BY joined_at ASC LIMIT 1',
    [userId],
  );
  return offen.rows[0]?.household_id ?? null;
}

async function geraetZuToken(token: unknown): Promise<Geraet | null> {
  if (typeof token !== 'string' || !TOKEN_MUSTER.test(token)) return null;
  const r = await pool.query<{ id: number; user_id: number; household_id: string | null; geraet: string }>(
    'SELECT id, user_id, household_id, geraet FROM widget_geraete WHERE token_hash = $1',
    [hash(token)],
  );
  const zeile = r.rows[0];
  if (!zeile) return null;
  await pool.query('UPDATE widget_geraete SET zuletzt = now() WHERE id = $1', [zeile.id]);
  return { id: zeile.id, userId: zeile.user_id, householdId: zeile.household_id, geraet: zeile.geraet };
}

/* ---------------------------------------------------------- Einkauf (geteilt) */

/**
 * Offene Positionen der Woche — dieselbe Rechnung wie `loadList` in
 * `server/shopping.ts`: „offen" heißt `checked = false`, die Woche ist
 * `week_start`. Bewusst eine eigene Abfrage, weil `loadList` nicht
 * exportiert ist; die Spalten und der Filter sind identisch, damit App und
 * Widget nie zwei verschiedene Zahlen zeigen.
 */
async function einkaufStand(
  householdId: string,
  weekStart: string,
): Promise<{ woche: string; offen: number; gesamt: number; posten: string[]; weitere: number }> {
  const rows = await pool.query<{ name: string; checked: boolean }>(
    `SELECT name, checked FROM shopping_items
      WHERE household_id = $1 AND week_start = $2
      ORDER BY checked ASC, category ASC, lower(name) ASC`,
    [householdId, weekStart],
  );

  const offen = rows.rows.filter((r) => !r.checked);
  const namen = offen.map((r) => r.name).filter((n) => n.length > 0);

  return {
    woche: wochenLabel(weekStart),
    offen: offen.length,
    gesamt: rows.rows.length,
    posten: namen.slice(0, 3),
    weitere: Math.max(0, namen.length - 3),
  };
}

/* ------------------------------------------------------------------ Endpunkte */

/**
 * Fängt Fehler aus den asynchronen Griffen ab.
 *
 * Express 4 kennt keine Fehler aus `async`-Funktionen: ohne diesen Mantel
 * bliebe die Anfrage offen — und ein abgelehntes Promise beendet in Node 18
 * sogar den Prozess. Ein Datenbankstocken im Widget darf den Server nicht
 * mitnehmen, das Widget bekommt stattdessen 500 und zeigt den letzten Stand.
 */
function sicher(griff: (req: AuthRequest, res: Response) => Promise<void>): RequestHandler {
  return (req: Request, res: Response, _next: NextFunction) => {
    griff(req as AuthRequest, res).catch((e) => {
      console.error('[widget]', e);
      if (!res.headersSent) {
        fail(res, 500, 'internal', 'Interner Fehler.');
      }
    });
  };
}

/** Sechsstelligen Kopplungscode erzeugen (nur mit Login). */
widgetRouter.post('/code', sicher(async (req: AuthRequest, res) => {
  const userId = req.userId;
  if (!userId) {
    fail(res, 401, 'unauthorized', 'Bitte einloggen.');
    return;
  }

  /* Unbenutzte Codes verfallen: es gilt immer nur der zuletzt erzeugte. */
  await pool.query('UPDATE widget_kodes SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId]);

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const r = await pool.query<{ expires_at: string }>(
    `INSERT INTO widget_kodes (user_id, code_hash, expires_at)
     VALUES ($1, $2, now() + ($3 || ' minutes')::interval)
     RETURNING expires_at`,
    [userId, hash(code), String(CODE_MINUTEN)],
  );

  res.set('Cache-Control', 'no-store');
  res.json({ code, gueltigBis: r.rows[0]?.expires_at ?? null, minuten: CODE_MINUTEN });
}));

/** Gekoppelte Geräte auflisten (nur mit Login). */
widgetRouter.get('/geraete', sicher(async (req: AuthRequest, res) => {
  const userId = req.userId;
  if (!userId) {
    fail(res, 401, 'unauthorized', 'Bitte einloggen.');
    return;
  }
  const r = await pool.query<{ id: number; geraet: string; zuletzt: string }>(
    'SELECT id, geraet, zuletzt FROM widget_geraete WHERE user_id = $1 ORDER BY zuletzt DESC',
    [userId],
  );
  res.json({ geraete: r.rows.map((g) => ({ id: g.id, geraet: g.geraet, zuletzt: g.zuletzt })) });
}));

/** Ein Gerät abmelden — sein Token gilt danach nicht mehr (nur mit Login). */
widgetRouter.delete('/geraete/:id', sicher(async (req: AuthRequest, res) => {
  const userId = req.userId;
  if (!userId) {
    fail(res, 401, 'unauthorized', 'Bitte einloggen.');
    return;
  }
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    fail(res, 400, 'invalid-input', 'Gerät nicht erkannt.');
    return;
  }
  const geloescht = await pool.query('DELETE FROM widget_geraete WHERE id = $1 AND user_id = $2', [id, userId]);
  res.json({ ok: true, entfernt: geloescht.rowCount ?? 0 });
}));

/*
 * Code gegen Token tauschen — ohne Login, das Widget hat keinen.
 *
 * Sechs Ziffern sind wenig, deshalb: ein Code gilt 15 Minuten, genau einmal,
 * und pro Absender sind 30 Fehlversuche im Fenster erlaubt. Ohne die Bremse
 * wären 10^6 Möglichkeiten in einer Viertelstunde durchprobierbar.
 */
const fehlversuche = new Map<string, { anzahl: number; seit: number }>();

widgetRouter.post('/koppeln', sicher(async (req, res) => {
  const jetzt = Date.now();
  const absender = req.ip || 'unbekannt';
  const bisher = fehlversuche.get(absender);
  if (bisher && jetzt - bisher.seit < FENSTER_MS && bisher.anzahl >= VERSUCHE_PRO_FENSTER) {
    fail(res, 429, 'too-many-attempts', 'Zu viele Versuche. Warte einen Moment und tipp den Code erneut.');
    return;
  }

  const koerper = (req.body ?? {}) as { code?: string; geraet?: string };
  const ziffern = klartext(koerper.code).replace(/\D/g, '');
  const geraet = klartext(koerper.geraet).slice(0, 80) || 'Android';

  if (ziffern.length !== 6) {
    zaehleFehlversuch(absender, jetzt);
    fail(res, 400, 'invalid-code', 'Code unbekannt oder abgelaufen. In der App neu erzeugen.');
    return;
  }

  const treffer = await pool.query<{ id: number; user_id: number }>(
    `SELECT id, user_id FROM widget_kodes
      WHERE code_hash = $1 AND used_at IS NULL AND expires_at > now()
      ORDER BY id DESC LIMIT 1`,
    [hash(ziffern)],
  );
  const kode = treffer.rows[0];
  if (!kode) {
    zaehleFehlversuch(absender, jetzt);
    fail(res, 400, 'invalid-code', 'Code unbekannt oder abgelaufen. In der App neu erzeugen.');
    return;
  }

  /* Genau einmal: ein zweiter Tipp mit demselben Code darf kein zweites Token geben. */
  const verbraucht = await pool.query(
    'UPDATE widget_kodes SET used_at = now() WHERE id = $1 AND used_at IS NULL RETURNING id',
    [kode.id],
  );
  if (!verbraucht.rowCount) {
    fail(res, 400, 'invalid-code', 'Dieser Code wurde schon benutzt. In der App neu erzeugen.');
    return;
  }

  const token = randomBytes(TOKEN_BYTES).toString('hex');
  const householdId = await haushaltFuer(kode.user_id, null);
  await pool.query(
    'INSERT INTO widget_geraete (user_id, household_id, geraet, token_hash) VALUES ($1,$2,$3,$4)',
    [kode.user_id, householdId, geraet, hash(token)],
  );

  fehlversuche.delete(absender);
  res.set('Cache-Control', 'no-store');
  res.json({ token, geraet });
}));

function zaehleFehlversuch(absender: string, jetzt: number): void {
  /* Der Zähler lebt im Arbeitsspeicher und darf nicht wachsen, ohne Ende:
     bei vielen Absendern von vorn beginnen. */
  if (fehlversuche.size > 1000) {
    fehlversuche.clear();
  }
  const bisher = fehlversuche.get(absender);
  if (!bisher || jetzt - bisher.seit >= FENSTER_MS) {
    fehlversuche.set(absender, { anzahl: 1, seit: jetzt });
    return;
  }
  bisher.anzahl += 1;
}

/** Nächste Mahlzeit heute (ohne Login, Token genügt). */
widgetRouter.get('/heute', sicher(async (req, res) => {
  const geraet = await geraetZuToken(req.query.token);
  if (!geraet) {
    res.set('Cache-Control', 'no-store');
    fail(res, 401, 'invalid-token', 'Token unbekannt. Widget neu koppeln.');
    return;
  }
  const householdId = await haushaltFuer(geraet.userId, geraet.householdId);
  if (!householdId) {
    fail(res, 409, 'no-household', 'Noch kein Haushalt angelegt.');
    return;
  }

  const { ymd, minuten } = berlinJetzt();
  const weekStart = montagVon(ymd);
  const dayIndex = tagIndex(ymd);

  /* Dieselbe Rechnung wie der Wochenplan der App. */
  const plan = (await loadPlan(householdId, weekStart)) as { entries: PlanEintrag[] };

  const heute = plan.entries
    .filter((e) => e.dayIndex === dayIndex)
    .map((e) => ({ eintrag: e, minute: slotInfo(e.slot).minute }))
    .sort((a, b) => a.minute - b.minute || a.eintrag.position - b.eintrag.position);

  /*
   * Der erste Slot, der noch nicht vorbei ist. Ist der Tag durch, steht die
   * letzte Mahlzeit da und der Balken ist voll — ehrlicher als ein leerer
   * Kasten, denn der Plan für heute ist abgearbeitet.
   */
  const offen = heute.findIndex((h) => h.minute >= minuten);
  const naechste = offen >= 0 ? heute[offen] : heute[heute.length - 1] ?? null;
  const erledigt = offen >= 0 ? offen : heute.length;

  res.set('Cache-Control', 'no-store');
  res.json({
    tag: tagName(dayIndex),
    datum: kurz(ymd),
    woche: wochenLabel(weekStart),
    gesamt: heute.length,
    erledigt: Math.min(erledigt, heute.length),
    mahlzeit: naechste
      ? {
          titel: naechste.eintrag.title,
          slot: naechste.eintrag.slot,
          slotLabel: slotInfo(naechste.eintrag.slot).label,
          zeit: uhrzeit(naechste.minute),
          vorbereitung: naechste.eintrag.prepMinutes ?? 0,
        }
      : null,
  });
}));

/** Offene Positionen der laufenden Woche (ohne Login, Token genügt). */
widgetRouter.get('/einkauf', sicher(async (req, res) => {
  const geraet = await geraetZuToken(req.query.token);
  if (!geraet) {
    res.set('Cache-Control', 'no-store');
    fail(res, 401, 'invalid-token', 'Token unbekannt. Widget neu koppeln.');
    return;
  }
  const householdId = await haushaltFuer(geraet.userId, geraet.householdId);
  if (!householdId) {
    fail(res, 409, 'no-household', 'Noch kein Haushalt angelegt.');
    return;
  }

  const weekStart = montagVon(berlinJetzt().ymd);
  const stand = await einkaufStand(householdId, weekStart);
  res.set('Cache-Control', 'no-store');
  res.json(stand);
}));

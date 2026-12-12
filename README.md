# Meal Planner

**Gemeinsame Essensplanung, die satt macht statt Diskussionen.** Rezeptsammlung für den ganzen
Haushalt, Wochenplan per Drag & Drop — und ein KI-Assistent, der aus den Vorgaben aller
Mitglieder (Allergien, Küchen, Zeit, Kalorien) eine Woche baut und die Einkaufsliste daraus
ableitet. Selbst gehostet: Rezepte und Pläne bleiben auf dem eigenen NAS.

| Rezepte | Wochenplan am Handy |
| --- | --- |
| ![Rezepte](docs/bilder/rezepte-desktop-hell.png) | ![Wochenplan](docs/bilder/wochenplan-mobil-hell.png) |

## Was es löst

Wer für mehrere Personen kocht, sammelt Rezepte in Chats, Zetteln und Screenshots. Diese App
bündelt Sammlung, Planung und Einkauf an einer Stelle — und hält fest, was niemand essen darf
oder mag, damit der Plan nicht an einer Allergie scheitert.

## Funktionen

| | |
| --- | --- |
| ![Einkauf](docs/bilder/einkauf-mobil-dunkel.png) | **Einkauf** — aus dem Plan abgeleitet, nach Zutaten gruppiert, Mengen über Einheiten hinweg korrekt summiert, Positionen abhakbar. |
| ![Wochenplan dunkel](docs/bilder/wochenplan-desktop-dunkel.png) | **Wochenplan** — eine Woche, sieben Tage, Mahlzeiten mit einem Griff getauscht; Echtzeit-Synchronisation zwischen den Geräten des Haushalts. |
| ![Rezepte](docs/bilder/rezepte-desktop-hell.png) | **Rezeptsammlung** — Suche über Titel, Zutat und Autor, Favoriten, Bewertungen, „Chefkoch"-Import. Rezepte werden nie gelöscht, nur archiviert. |

## Funktionen

**Konten**
- Registrierung mit E-Mail und Passwort (bcrypt, Kostenfaktor 12), Login per JWT (30 Tage).
- Beim Registrieren entsteht automatisch ein eigener Haushalt „Küche von …".
- Profilseite: Anzeigename ändern, KI-Status sehen, abmelden.

**Haushalte / Gruppen**
- Nach der Registrierung gibt es **keinen automatischen Haushalt**: Der Tab „Haushalt" zeigt
  „Haushalt erstellen" (eigener Name) und „Haushalt beitreten" (Einladungscode).
- **Genau ein Haushalt pro Person** — ein zweiter Beitritt oder eine zweite Gründung wird mit
  409 abgelehnt. Rezepte lassen sich auch ohne Haushalt anlegen, nur Wochenpläne hängen daran.
- Im Haushalt: Mitglieder, Einladungscode (rotierbar) und **Wochenplan für den ganzen Haushalt
  erstellen** — Tage und Mahlzeiten auswählen, die KI plant nach den Vorgaben *aller* Mitglieder
  (Ernährungsformen, Allergien, Küchen, Zeit, Kalorien, Sonderwünsche).
- Beitritt über 6-stelligen Einladungscode (ohne 0/O/1/I, damit man ihn vorlesen kann).
- Besitzer kann Code neu erzeugen, Mitglieder entfernen, Haushalt umbenennen oder löschen.
- Mitglieder sehen alle Rezepte und Wochenpläne des Haushalts.

**Rezeptsammlung (wie ein Kochbuch für alle)**
- Alle Rezepte aller Nutzer sind sichtbar — unabhängig vom Haushalt.
- Drei Ansichten: **Alle**, **Favoriten**, **Meine**; Sortierung nach neu, Bewertung, Beliebtheit,
  Zubereitungszeit oder A–Z.
- Suche über Titel, Beschreibung, **Zutaten** und **Autor**.
- Filter: Tags (mit Anzahl), maximale Zeit, maximale Kalorien pro Portion, Mindest-Protein, Quelle
  (KI / selbst geschrieben / kopiert) — kombinierbar, auch auf Favoriten.
- Favoriten pro Nutzer; Herz auf jeder Karte, Zähler „× gemerkt".
- **Bewertung** mit 1–5 Sternen pro Nutzer, Durchschnitt und Anzahl; **Kommentare/Notizen** unter
  jedem Rezept (eigene wieder löschbar).
- Fremde Rezepte lassen sich mit einem Klick **kopieren und anpassen** (Kopie gehört dir).
- **Archivieren statt löschen**: Das Rezept verschwindet aus der Sammlung, bleibt aber mit
  Bewertungen und Kommentaren in der Datenbank erhalten.
- Portions-Schieber im Detail rechnet Zutatenmengen live um.
- Anlegen per Hand oder per KI-Idee; Editor für Titel, Beschreibung, Portionen, Vorbereitungs- und
  Gesamtzeit, Aufwand (leicht/mittel/schwer), Bild, Tags, Zutaten, Schritte und Nährwerte.
- **Bild oben:** Rezeptfoto per URL oder Upload (im Browser auf 1200 px verkleinert und als
  Data-URL gespeichert); ohne Bild erscheint ein ruhiger Farbverlauf mit Küchensymbol.
- Detailseite in fester Reihenfolge: Bild → Überblick (Vorbereitung, Gesamtzeit, Aufwand, Basis-
  Portionen) → Zutaten mit **+/−-Portionsschalter** (Mengen rechnen live um) → nummerierte Anleitung.

**Wochenplan**
- Sieben Tageskarten untereinander (keine Mahlzeiten-Slots): pro Tag ein „+", das Rezepte aus der
  Sammlung, Freitext oder ein frisches KI-Rezept hinzufügt.
- Die Rezepte eines Tages stehen als Karten untereinander und lassen sich **per Drag & Drop**
  sortieren — auch in einen anderen Tag hinein. Auf dem Handy übernehmen Pfeile das Verschieben.
- Reihenfolge liegt als `position` in der Datenbank (`PUT …/reorder` schreibt sie in einer Transaktion).
- **Echtzeit:** Der Plan ist für alle Haushaltsmitglieder derselbe Datensatz. Änderungen werden per
  Server-Sent-Events (`GET /api/events?householdId=…&token=…`) an alle offenen Clients gemeldet,
  die Ansicht lädt daraufhin nach. Kein lokaler Plan, kein Abgleich nötig — wer beitritt, sieht sofort
  den Plan des Haushalts.
- Tageskalorien werden aus den Nährwerten der geplanten Rezepte summiert.
- Einkaufsliste aus der Woche: Zutaten werden über alle Rezepte aggregiert, auf die im Slot
  geplante Portionszahl umgerechnet und abhakbar dargestellt; Kopieren als Text.

**KI-Assistent**
- `POST /api/ai/recipe` — Rezept aus einer Idee, speichert es direkt und legt es (Standard) in die
  Favoriten; Vorgaben aus dem Profil (Ernährungsform, Allergien, Zeit, Kalorien) fließen automatisch ein.
- Eigene Vorgaben und Standard-Portionen wirken auch auf die Wochenplanung.
- `POST /api/ai/recipe/refine` — bestehendes Rezept nach Wunsch überarbeiten (minimaler Diff).
- `POST /api/ai/week` — komplette Woche planen; Modus `replace` ersetzt nur KI-Einträge,
  `fill` füllt ausschließlich leere Slots.
- Provider: DeepSeek (Standard), Mistral, Gemini als Fallback — jeweils OpenAI-kompatibel bzw.
  eigene API; Prompts liegen als Markdown in `prompts/` mit `{{platzhaltern}}`.

**Konten & Sicherheit**
- **Passwort vergessen**: Reset-Link per Mail (SMTP) oder — wenn kein SMTP konfiguriert ist — direkt
  in der App (`ALLOW_DEV_RESET_LINK=1`). Link gilt 60 Minuten, ist einmalig.
- Passwort ändern im Profil; dabei werden alle anderen Sitzungen ungültig (`token_version` im JWT).
- „Auf allen Geräten abmelden", Datenexport als JSON, Konto löschen (Rezepte bleiben anonymisiert).
- Einstellungen: Anzeigename; KI-Vorgaben als **feste Klick-Optionen** — Portionen, **Ernährungsform
  (Mehrfachauswahl)**, **präferierte Küche (Mehrfachauswahl, „Egal")**, **Allergien (Mehrfachauswahl
  mit „Keine Allergien")**, max. Zeit, Kalorienziel, Auto-Favorit — plus **ein** Freitextfeld
  „Sonderwünsche"; Design (System/Hell/Dunkel); Passwort, Datenexport, Konto löschen.

**Einkaufsliste (eigener Tab)**
- Zutaten der Woche werden automatisch aus dem Plan berechnet und nach Supermarkt-Logik gruppiert:
  Obst & Gemüse · Milchprodukte & Eier · Fleisch & Fisch · Brot & Backwaren · Nudeln, Reis & Vorrat ·
  Tiefkühl · Getränke · Gewürze & Saucen · Haushalt & Drogerie · Sonstiges.
- Manuelle Artikel über **einen** Button/Feld; die Kategorie bestimmt die KI (mit Stichwort-Fallback).
- Abhaken, „Erledigte zurücksetzen", manuelle Artikel löschen; alles wird im Haushalt synchronisiert
  und per SSE in Echtzeit verteilt.

**Betrieb**
- `/api/health` liefert DB-Status, KI-Provider und Uptime; Docker-Healthcheck nutzt diesen Endpunkt.
- Schema wird beim Start angelegt (`CREATE TABLE IF NOT EXISTS` in `server/db.ts`), keine
  separaten Migrationsdateien.
- KI-Aufrufe werden in `ai_runs` protokolliert (Art, Provider, Modell, Dauer, Fehler).

## Technik

| Baustein | Version / Rolle |
|---|---|
| Frontend | React 19, Vite 6, Tailwind 4 (SPA, ausgeliefert vom Express-Server) |
| Backend | Express 4, ein Prozess (`server/`), gebündelt per esbuild nach `server.js` |
| **Datenbank** | PostgreSQL 16, Zugriff über `pg`; Tabellen u. a. `users`, `households`, `recipes`, `favorites`, `recipe_ratings`, `recipe_comments`, `meal_plans`, `plan_entries`, `user_settings`, `password_reset_tokens` |
| Auth | JWT (`jsonwebtoken`), Passwörter mit `bcryptjs` |
| Validierung | `zod` serverseitig für alle Schreib-Endpunkte |

## Projektstruktur

```
server/
  index.ts         Express-App, /api/health, Static-Serving der SPA
  db.ts            Pool + Schema
  auth.ts          Registrierung, Login, /api/auth/me
  households.ts    Haushalte, Einladungscodes, Mitglieder
  recipes.ts       Rezepte + Favoriten
  plans.ts         Wochenpläne, Einträge, Einkaufsliste
  ai.ts            Provider-Auswahl, Prompts, Rezept-/Wochen-Generierung
  recipeSchema.ts  Zod-Schemas für Rezept und Wochenplan
  guards.ts        Auth-Middleware, Haushalts-Zugriffsprüfung
src/
  App.tsx          Hash-Router, Navigation, Layout
  lib/             API-Client, Auth-Kontext, Typen
  pages/           Auth, Passwort-Reset, Woche, Rezepte, Rezept-Detail, Haushalt, Einstellungen
  components/      Modal, Rezeptkarte, Rezept-Editor
prompts/
  recipe-draft.md  Rezept aus Idee
  recipe-refine.md Rezept überarbeiten
  week-plan.md     Wochenplan
```

## API-Überblick

| Methode + Pfad | Zweck |
|---|---|
| `POST /api/auth/register`, `POST /api/auth/login` | Konto anlegen / anmelden (liefert JWT) |
| `GET/PATCH /api/auth/me` | Profil und Haushalte lesen / Namen ändern |
| `GET/POST /api/households`, `POST /api/households/join` | Haushalte listen, anlegen, beitreten |
| `GET/PATCH/DELETE /api/households/:id` | Haushalt lesen (inkl. Mitglieder) / umbenennen / löschen |
| `POST /api/households/:id/invite-code` | Code neu erzeugen |
| `DELETE /api/households/:id/members/:userId` | Mitglied entfernen oder selbst verlassen |
| `GET /api/recipes?q=&tags=&maxMinutes=&maxKcal=&minProtein=&source=&sort=&favorites=1&mine=1` | Sammlung mit Filtern (`limit`/`offset`) |
| `GET /api/recipes/facets` | Tags, Autoren, Zähler für die Filterleiste |
| `GET/POST /api/recipes`, `GET/PATCH/DELETE /api/recipes/:id` | Rezept lesen/anlegen/ändern/archivieren |
| `POST /api/recipes/:id/favorite`, `GET /api/recipes/favorites` | Favoriten |
| `POST /api/recipes/:id/rating`, `DELETE /api/recipes/:id/rating` | Bewertung 1–5 |
| `GET/POST /api/recipes/:id/comments`, `DELETE /api/recipes/:id/comments/:commentId` | Kommentare |
| `POST /api/recipes/:id/copy` | Rezept in den eigenen Haushalt kopieren |
| `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` | Passwort-Reset |
| `POST /api/auth/change-password`, `POST /api/auth/logout-all` | Passwort ändern, Sitzungen beenden |
| `GET/PUT /api/auth/settings` | Benutzereinstellungen |
| `GET /api/plans/:householdId/:weekStart` | Woche lesen |
| `PUT /api/plans/:householdId/:weekStart/entry` | Slot besetzen |
| `DELETE /api/plans/:householdId/:weekStart/entry/:entryId` | Slot leeren |
| `GET /api/plans/:householdId/:weekStart/shopping-list` | Einkaufsliste |
| `POST /api/ai/recipe`, `POST /api/ai/recipe/refine`, `POST /api/ai/week` | KI-Funktionen |
| `GET /api/ai/status` | aktiver Provider und Modell |

Alle Endpunkte außer Auth und Health erwarten `Authorization: Bearer <token>`.

## Start

### Docker (empfohlen)

```bash
cp .env.example .env      # POSTGRES_PASSWORD, JWT_SECRET, DEEPSEEK_API_KEY eintragen
docker compose up -d --build
curl -fsS http://127.0.0.1:22226/api/health
```

Die App hört auf Port `22226` (intern 3000). Postgres läuft im Compose-Netz ohne Port nach außen.
Neben `default` hängt der Container im externen Netz `cloudflare-tunnel-net`; ohne Cloudflare-Tunnel
muss das Netz existieren oder die Zeile im Compose entfernt werden
(`docker network create cloudflare-tunnel-net`).

### Lokal entwickeln

```bash
npm install
cp .env.example .env      # POSTGRES_* auf eine lokale Datenbank zeigen lassen
npm run dev               # tsx watch, Vite proxyt /api auf :3000
npm run lint              # tsc --noEmit
npm run build && npm run build:server
```

## Deploy auf den eigenen Server

Die Produktion liegt getrennt vom Git-Checkout (`/volume1/docker/compose_files/mealplanner`).
`scripts/deploy.sh` baut das Image aus dem Repo, sichert den Vorstand als
`mealplanner-app:rollback-<datum>-<sha>` und startet den Container im Compose-Verzeichnis:

```bash
./scripts/deploy.sh
```

### Bilder neu erzeugen

`scripts/shot-config.json` beschreibt Ansichten und Themes (Demo-Zugang über
`demo-mealplanner.nas-timgreen.com`, weil die reguläre Instanz die Demo absichtlich nicht anbietet);
das Skript liegt im Agenten-Stack (`tools/shots.cjs`, Playwright-Container).

## Konfiguration

| Variable | Bedeutung |
|---|---|
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Datenbank |
| `DATABASE_URL` | alternativ eine vollständige Verbindungs-URL |
| `JWT_SECRET` | Signatur der Auth-Tokens (Pflicht) |
| `AI_ACTIVE_PROVIDER` | `deepseek` (Default), `mistral` oder `gemini` |
| `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `AI_DEEPSEEK_MODEL` | DeepSeek (Default-Modell `deepseek-chat`) |
| `MISTRAL_API_KEY`, `MISTRAL_BASE_URL`, `AI_MISTRAL_MODEL` | Mistral als Fallback |
| `GEMINI_API_KEY`, `GEMINI_BASE_URL`, `AI_GEMINI_MODEL` | Gemini als Fallback |
| `PORT` | Server-Port (Default 3000) |
| `PROMPT_DIR` | Ordner der Prompt-Dateien (Default `./prompts`) |
| `APP_PUBLIC_URL` | Basis-URL für Links (Passwort-Reset), z. B. `https://meal-planner.nas-timgreen.com` |
| `ALLOW_DEV_RESET_LINK` | `1` (Default): Reset-Link in der App anzeigen, wenn kein SMTP konfiguriert ist |
| `RESET_TTL_MINUTES` | Gültigkeit des Reset-Links (Default 60) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | optionaler Mailversand |

Ohne API-Key startet die App normal; nur die KI-Endpunkte antworten dann mit 503/502.

## Hinweise

- Der Wochenstart ist immer Montag (`YYYY-MM-DD`), die Woche läuft Montag–Sonntag.
- Portionen im Slot können von den Rezeptportionen abweichen; die Einkaufsliste rechnet mit dem
  Faktor `Slot-Portionen / Rezept-Portionen`.
- Zutaten ohne Menge erscheinen in der Einkaufsliste mit `~` („nach Bedarf").
- Der KI-Modus `replace` löscht nur Einträge, deren Rezept `source = 'ai'` ist — manuell
  eingetragene Mahlzeiten bleiben erhalten.

## Rezeptfilter

Die Bibliothek filtert nach denselben Kriterien wie die KI-Vorgaben im Profil:

- **Ernährungsform** (Mehrfachauswahl, „Egal"): vegetarisch, vegan, pescetarisch, low carb,
  high protein, glutenfrei, laktosefrei, kalorienbewusst
- **Präferierte Küche** (Mehrfachauswahl, „Egal")
- **Allergien ausschließen** („Keine Allergien" = keine Einschränkung)
- **Max. Zeit** und **Kalorien** als feste Optionen, **Protein** als Mindestwert
- zusätzlich Tags, Quelle und Autor

Die Merkmale stehen am Rezept (`diets`, `cuisines`, `allergens`) und werden aus Titel, Tags und
Zutaten abgeleitet (`server/recipeMeta.ts`); bestehende Rezepte rüstet der Server beim Start nach.
API: `?diets=…&cuisines=…&excludeAllergens=…`.


## KI-Bilder für Rezepte

Beim Speichern eines Rezepts ohne Bild erzeugt die App im Hintergrund eine **gezeichnete
Illustration** des fertigen Gerichts:

- Die Text-KI (DeepSeek) beschreibt das Gericht in einer englischen Zeile — ausschließlich aus den
  Zutaten, die im Rezept stehen, damit nichts erfunden wird.
- Daraus erzeugt ein Bildmodell (Pollinations/FLUX, kostenlos) eine Illustration im Comic-Stil.
- Das Bild wird auf 768×576 gebracht, das Wasserzeichen entfernt und am Rezept gespeichert.
- Auf der Rezeptseite: „Bild neu zeichnen" jederzeit per Klick; während der Erzeugung läuft ein
  Hinweis mit automatischer Aktualisierung.


## Haushalts-Vorgaben und Küchengeräte

Jeder Haushalt hat eigene Vorgaben, die für alle Mitglieder gelten: Ernährungsform, bevorzugte
Küche, auszuschließende Allergien, **Küchengeräte**, maximale Zubereitungszeit, Kalorienziel und
eine Freitext-Notiz. Sie steuern den KI-Wochenplan und lassen sich in der Rezeptsammlung mit einem
Klick als Filter übernehmen („Haushalt übernehmen").

Küchengeräte stehen zusätzlich im Profil (`appliances`) — die KI schlägt nur Gerichte vor, die mit
den vorhandenen Geräten machbar sind. Auswahl: Ofen, Herd, Mikrowelle, Thermomix, Reiskocher,
Heißluftfritteuse, Slow Cooker, Grill, Kontaktgrill, Küchenmaschine, Pürierstab, Dampfgarer.


## KI-Chat-Assistent

Der Tab **Assistent** ist ein Chat, der die App wirklich bedient — nicht nur erklärt. Er kennt
Profil, Haushalt, Woche und Sammlung und ändert auf Zuruf:

- **Rezepte**: suchen mit allen Filtern (Ernährungsform, Küche, Allergien, Zeit, Kalorien), Details lesen, Favorit setzen
- **Wochenplan**: lesen, neu planen, einzelne Mahlzeiten eintragen/entfernen, ganze Woche leeren
- **Vorgaben**: Ernährungsform, Küche, Allergien, Geräte, Zeit, Kalorien — persönlich und für den Haushalt
- **Abneigungen**: Lebensmittel eintragen/entfernen, wahlweise im Profil oder im Haushalt
- **Einkaufsliste**: lesen und ergänzen

„Der Wochenplan gefällt mir nicht" führt also zu einer neuen Planung, nicht zu einer Erklärung.
Technisch läuft das über Function Calling (DeepSeek/Mistral), jede Aktion mit den Rechten des
angemeldeten Nutzers. Der Verlauf bleibt pro Konto gespeichert („Neuer Chat" löscht ihn).

## Lebensmittel, die nicht gemocht werden

Eine freie Liste im Profil **und** im Haushalt („Lebensmittel, die niemand mag"). Eintragen mit
Enter, Chip mit X entfernen. Die KI erhält die Zeile „Diese Lebensmittel werden nicht gemocht,
nicht verwenden" in Rezept- und Wochenplan-Prompts — und der Chat kann die Liste lesen und pflegen.


## Ersatzprodukte nur bei Bedarf

Ohne eingestellte Allergie oder Unverträglichkeit kocht die KI **normal**: Weizenmehl, Weizennudeln,
Kuhmilch, Butter, Sahne, üblicher Käse — keine glutenfreien, laktosefreien oder veganen
Ersatzprodukte „nur so". Ebenso bleiben Gerichte alltäglich (Hausmannskost statt Spezialzutaten).
Sobald eine Allergie oder eine Diät wie glutenfrei/laktosefrei/vegan gesetzt ist, greift sie wieder
voll — im Profil und in den Haushalts-Vorgaben.


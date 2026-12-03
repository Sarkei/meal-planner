# Stand Meal Planner — 03.12.2026

## Läuft

- Konten mit JWT, Haushalte mit Einladungscode (6 Stellen, ohne 0/O/1/I).
- Gemeinsame Rezeptsammlung — jede Person sieht jedes Rezept.
- Wochenplan je Haushalt, KI plant nach Vorgaben aller Mitglieder (Ernährungsformen, Allergien, Kalorien).
- Rezepte bewerten, favorisieren, nie löschen (Löschen archiviert).

## Zuletzt geändert

- 03.12.2026 — Kontrastkorrektur und Doku auf den neuen Standard umgestellt

## Bekannte Fehler

- Keine bekannt (Stand 03.12.2026).

## Nächste Schritte

- [ ] Einkaufsliste nach Abteilung sortieren
- [ ] Rezept-Import per URL
- [ ] Wochenplan mit Resten-Vorschlägen

## Deploy

| Was | Wert |
|---|---|
| Container | `mealplanner` |
| Domain | `meal-planner.nas-timgreen.com` |
| Datenbank | PostgreSQL im Container `mealplanner-db` |
| Build | `npm run build` (Vite) + Server-Build |
| Deploy | `docker cp dist/. mealplanner:/app/dist/` + Restart |
| Rollback | vorheriger Container-Build |

## Fallstricke

- **Genau ein Haushalt pro Person** — zweiter Beitritt gibt 409.
- **Rezepte werden nie gelöscht**, nur archiviert; die DB wächst dadurch immer.
- **Einladungscode ohne 0/O/1/I**, damit man ihn vorlesen kann.

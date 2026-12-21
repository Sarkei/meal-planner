# Änderungen Meal Planner

Alle nennenswerten Änderungen an diesem Projekt. Format nach
[Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach
[SemVer](https://semver.org/lang/de/).

## [2.1.0] — 21.12.2026

### Geändert
- **Hell ist der Startzustand** für neue Nutzer, dunkel bleibt über die Einstellungen wählbar
  (Design-Regel von Tim, einheitlich über alle Apps; vorher dunkel als Standard).
  Die bewusste Wahl „System folgen“ bleibt erhalten, nur der leere Speicher bedeutet jetzt hell.
- Deployment zieht nach: Der Font-Subset-Fix (griechische Zeichen wieder im Schnitt,
  125 KB statt 352 KB) ist jetzt live.

## [2.0.0] — 11.12.2026

Rework in einem Durchgang: neue Gestaltung, Symbole aus einer Quelle, Widgets,
eigene Android-Hülle.

### Hinzugefügt
- Gestaltungsschicht `src/styles/koch.css`: Farbwelt „Rote Bete" (dunkel `#ff6b9d`,
  hell `#a81d55`, Safran nur als zweite Ebene), heller Start, dunkel im Profil,
  Radien 10/16/22/999, Glas-Leiste, Kochkante auf Held-Karten.
- `src/components/kit.tsx` als einzige Quelle für Karte, Knopf, Pille, Segment,
  Feld, Zeile, Kennzahl, Badge, Leerzustand und Skelett.
- Rahmen neu: schwebende Glas-Leiste mit fünf beschrifteten Zielen am Handy,
  Glas-Schiene ab 1100 px, Kopfzeile mit Haushaltswahl und Theme-Schalter.
- Inter selbst gehostet (`public/fonts/InterVariable.woff2`), Google-Schrift entfernt.
- `scripts/icons-bauen.py`: Teller mit Blatt, aus einer Zeichnung für Favicon,
  PWA-Manifest (auch maskable), Apple-Touch, Windows-Symbol, Splash, Adaptive und
  Monochrom-Icon, Benachrichtigungs-Symbol und Store-Symbol.
- Android-Projekt in `twa/` (Gradle, Java, Layouts): zwei Widgets „Heute" und
  „Einkauf", Kopplung per sechsstelligem Code, Selbst-Update über GitHub-Releases,
  Fassungsanzeige im Profil.
- `/api/widget/*`: Code erzeugen, Gerät koppeln, Heute und Einkauf abrufen;
  Codes und Tokens nur als SHA-256, sechs Ziffern, 15 Minuten gültig.
- `/api/version` mit Fassung und Build-Sha.
- `.github/workflows/windows.yml`: Installer und Portable als Release-Assets.

### Geändert
- Alle Seiten auf das Kit gezogen: ein Held, vier Zustände, Listen untereinander.
- Einkaufsliste folgt der Abteilungsreihenfolge des Servers.
- Seiten werden als eigene Bündel geladen; Erstaufruf 77 kB gzip statt 127 kB.
- Android-Workflow baut mit Gradle und signiert mit apksigner statt bubblewrap.
- `assetlinks.json` nennt beide Fingerprints (E9:48… der bisherigen APK, 84:DE… des
  gemeinsamen Schlüssels).

### Behoben
- Vorladen rief `/api/settings` statt `/api/auth/settings` — jede Seite erzeugte
  einen stillen 404.

## [Unreleased]

### Geändert
- Dokumentation auf den gemeinsamen Standard umgestellt (STAND.md, CHANGELOG.md,
  CONTRIBUTING.md).

## [0.1.0] — 03.12.2026

### Hinzugefügt
- Stand dokumentiert: was läuft, bekannte Fehler, nächste Schritte, Deploy-Weg.

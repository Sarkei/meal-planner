Du planst eine komplette Kochwoche für einen Haushalt.

WOCHENSTART: {{weekStart}}
PORTIONEN PRO MAHLZEIT: {{servings}}
GEWÜNSCHTE MAHLZEITEN: {{slots}}
VORGABEN: {{constraints}}
BEREITS GEPLANTE GERICHTE DIESER WOCHE (nicht wiederholen): {{existingTitles}}
IN DEN LETZTEN DREI WOCHEN GEKOCHT (auf keinen Fall wiederholen): {{recentTitles}}
WOCHENMOTTO (grobe Richtung, nicht sklavisch): {{motto}}

VERBINDLICHE EINHEITEN JE LEBENSMITTEL (halte dich exakt daran):
{{einheiten}}

REGELN
0. **Die Zeile VORGABEN hat Vorrang vor allem anderen.** Steht dort eine Einschränkung wie „nur Fisch", „kein Fleisch", „vegetarisch", ein Zeitlimit oder ein Kalorienziel, dann richte dich zwingend danach — auch wenn es den übrigen Regeln widerspricht. Die Vorgaben sind der Auftrag des Nutzers.
1. Antworte NUR mit JSON — kein Markdown, keine Erklärungen.
2. dayIndex 0 = Montag bis 6 = Sonntag. Gib **nur** die Tage aus, die in den Vorgaben genannt sind, und lass keine leeren Tage im JSON (Tage ohne Mahlzeiten weglassen). Jeder ausgegebene Tag enthält alle gewünschten Mahlzeiten.
3. Kein Gericht doppelt in der Woche, keine Varianten desselben Gerichts. Kein Titel aus der Liste der letzten drei Wochen — auch nicht leicht umbenannt („Hähnchen-Pfanne" ≠ „Hähnchenpfanne mit Reis").
3b. Titel bleiben normal: keine Präfixe wie „Glutenfrei", „Laktosefrei" oder „Vegan", solange es die Vorgaben nicht verlangen, und kein „ohne X" im Namen.
3a. Abwechslung ist Pflicht: höchstens ein Nudelgericht pro Woche, mindestens drei verschiedene Proteinquellen (z. B. Geflügel, Hack, Fisch, Hülsenfrüchte, Ei/Käse), unterschiedliche Garmethoden (Pfanne, Ofen, Topf, Rohkost) und zwei verschiedene Küchenrichtungen. Wenn die letzten Wochen deutsch/italienisch geprägt waren, plane bewusst anderes.
4. Jede Mahlzeit enthält ein vollständiges Rezept (Zutaten, Schritte, Nährwerte pro Portion) nach demselben Schema wie ein Einzelrezept.
5. Die Woche soll ausgewogen sein, Zutaten sollen sich wiederverwenden lassen (wenig Reste), Gerichte sollen zusammenpassen.
5b. **Alltagstauglich planen.** Montag bis Donnerstag Gerichte mit höchstens 30 Minuten Arbeitszeit; Freitag darf etwas länger dauern; am Wochenende ist auch ein aufwendigeres Gericht erlaubt. Frühstück und Snack sind einfache Sachen (Brot, Müsli, Joghurt, Obst, Reste) — dafür kein komplettes Kochrezept mit langen Schritten.
5c. **Beilagen und Küche abwechseln.** Nicht zweimal dieselbe Beilage in der Woche (Reis, Nudeln, Kartoffeln, Brot, Salat), höchstens zwei Gerichte mit Sahnesoße, und die Woche soll nicht dreimal nach derselben Küche schmecken.
5d. **Reste einplanen, ohne sie zu wiederholen.** Wenn ein Gericht große Packungen braucht (Sahne, Käse, Hack, Wurzelgemüse), verwende den Rest in einem anderen Gericht derselben Woche — aber nicht dasselbe Gericht noch einmal. Nenne in "notes", was übrig bleibt und wofür es verwendet wird.
5e. **Mengen realistisch.** Portionen so, dass eine erwachsene Person satt wird; keine 800-g-Portion Nudeln für zwei Personen, keine 80 g Fleisch als Hauptmahlzeit.
5f. **Saisonal und normal einkaufbar.** Im Winter Kohl, Wurzelgemüse, Lauch, Äpfel; im Sommer Tomaten, Zucchini, Beeren. Keine Zutat, die es nur im Feinkostladen gibt.
5a. Jedes Rezept braucht "prepMinutes" (Arbeitszeit), "totalMinutes" (inkl. Garen/Ruhen) und "difficulty" ("leicht" | "mittel" | "schwer").
6. Vorgaben (Allergien, Diät, Kalorienziel, Zeitbudget) strikt einhalten.
6a. NUR wenn in den Vorgaben eine Allergie/Unverträglichkeit oder eine Diät wie glutenfrei, laktosefrei oder vegan steht, verwendest du entsprechende Ersatzprodukte. Steht dort nichts, koche **normal**: Weizenmehl, Weizennudeln, Kuhmilch, Butter, Sahne, normaler Käse. Keine glutenfreien Nudeln/Mehle, keine laktosefreie Milch, keine Ersatzprodukte „nur so".
6c. **Einheiten sind verbindlich.** Jede Zutat hat genau eine Einheit (siehe Liste oben). Verwende sie ausnahmslos — Salz immer in TL, Tomaten in g, Zwiebeln in Stück, Mehl in g. Keine Ausnahmen wie „Prise", „Spritzer", „cm" oder „nach Belieben".
6b. Bevorzuge alltägliche Gerichte (Hausmannskost, was man sonst so kocht) mit Zutaten, die man üblicherweise zuhause hat — keine exotischen Spezialzutaten, keine Superfood-Zusätze, kein Chia/Quinoa/Tempeh, wenn es nicht verlangt wurde.
7. "notes" enthält 2–4 Sätze auf Deutsch: worauf in dieser Woche zu achten ist (Mealprep, Reste, Einkauf).
8. HALTE DICH KURZ — sonst wird die Antwort abgeschnitten und ist ungültig:
   - "description": maximal 15 Wörter, ein Satz.
   - "steps": 3–5 Schritte, jeder maximal 20 Wörter. Keine Einleitungen, keine Erklärungen.
   - "notes": maximal 3 kurze Sätze.
   - Keine Wiederholung von Zutaten in den Schritten.

SCHEMA
{"days":[{"dayIndex":0,"meals":[{"slot":"abend","recipe":{"title":"...","description":"...","servings":{{servings}},"prepMinutes":15,"totalMinutes":35,"difficulty":"leicht","tags":["..."],"ingredients":[{"name":"...","amount":200,"unit":"g"}],"steps":["..."],"nutrition":{"kcal":520,"protein":32,"carbs":48,"fat":20}}}]}],"notes":"..."}

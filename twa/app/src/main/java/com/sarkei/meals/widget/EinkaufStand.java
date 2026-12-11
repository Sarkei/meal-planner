package com.sarkei.meals.widget;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Was das Widget „Einkauf" anzeigen darf — eine Antwort von
 * `/api/widget/einkauf`.
 *
 * `offen` und `gesamt` stammen aus derselben Abfrage wie die Einkaufsliste der
 * App (server/widget-route.ts, offene Positionen der laufenden Woche), damit
 * Widget und App nie auseinanderlaufen.
 */
final class EinkaufStand {

    boolean verbunden;

    String woche = "";
    int offen;
    int gesamt;

    /** Die ersten offenen Posten, höchstens drei. */
    String[] posten = new String[0];
    /** Wie viele offene Posten darüber hinaus noch da sind. */
    int weitere;

    static EinkaufStand leer() {
        return new EinkaufStand();
    }

    static EinkaufStand ausJson(String json) {
        EinkaufStand s = new EinkaufStand();
        if (json == null || json.trim().isEmpty()) {
            return s;
        }
        try {
            JSONObject o = new JSONObject(json);
            s.woche = o.optString("woche", "");
            s.offen = o.optInt("offen", 0);
            s.gesamt = o.optInt("gesamt", 0);
            s.weitere = o.optInt("weitere", 0);

            JSONArray p = o.optJSONArray("posten");
            int laenge = p == null ? 0 : Math.min(3, p.length());
            s.posten = new String[laenge];
            for (int i = 0; i < laenge; i++) {
                s.posten[i] = p.optString(i, "");
            }

            s.verbunden = true;
        } catch (JSONException e) {
            return EinkaufStand.leer();
        }
        return s;
    }

    /** Anteil, der schon im Korb liegt — 0 bis 1000. */
    int balken() {
        if (gesamt <= 0) {
            return 0;
        }
        int fertig = Math.max(0, gesamt - offen);
        int anteil = Math.round(fertig * 1000f / gesamt);
        return Math.max(0, Math.min(1000, anteil));
    }
}

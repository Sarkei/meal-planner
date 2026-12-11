package com.sarkei.meals.widget;

import org.json.JSONException;
import org.json.JSONObject;

/**
 * Was das Widget „Heute" anzeigen darf — eine Antwort von
 * `/api/widget/heute`.
 *
 * Bewusst flach: RemoteViews kann nur Zahlen und Texte setzen, also wird hier
 * schon alles in Anzeigeform gebracht. Der Server rechnet (welche Mahlzeit
 * heute als nächste dran ist), das Widget zeichnet nur.
 */
final class HeuteStand {

    boolean verbunden;

    String tag = "";
    String datum = "";
    String woche = "";

    boolean hatMahlzeit;
    String titel = "";
    String slotLabel = "";
    String zeit = "";
    int vorbereitung;

    /** Mahlzeiten heute: wie viele schon dran waren und wie viele es sind. */
    int erledigt;
    int gesamt;

    static HeuteStand leer() {
        return new HeuteStand();
    }

    static HeuteStand ausJson(String json) {
        HeuteStand s = new HeuteStand();
        if (json == null || json.trim().isEmpty()) {
            return s;
        }
        try {
            JSONObject o = new JSONObject(json);
            s.tag = o.optString("tag", "");
            s.datum = o.optString("datum", "");
            s.woche = o.optString("woche", "");
            s.erledigt = o.optInt("erledigt", 0);
            s.gesamt = o.optInt("gesamt", 0);

            JSONObject m = o.optJSONObject("mahlzeit");
            if (m != null) {
                s.hatMahlzeit = true;
                s.titel = m.optString("titel", "");
                s.slotLabel = m.optString("slotLabel", "");
                s.zeit = m.optString("zeit", "");
                s.vorbereitung = m.optInt("vorbereitung", 0);
            }

            s.verbunden = true;
        } catch (JSONException e) {
            return HeuteStand.leer();
        }
        return s;
    }

    /** Anteil des Tages, der schon gegessen ist — 0 bis 1000. */
    int balken() {
        if (gesamt <= 0) {
            return 0;
        }
        int anteil = Math.round(erledigt * 1000f / gesamt);
        return Math.max(0, Math.min(1000, anteil));
    }
}

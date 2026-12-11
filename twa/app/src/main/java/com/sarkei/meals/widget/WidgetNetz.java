package com.sarkei.meals.widget;

import android.content.Context;
import android.util.Log;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Der Datenweg der Widgets: Aufrufe gegen `/api/widget/*`.
 *
 * Kein OkHttp, keine zusätzliche Abhängigkeit — HttpURLConnection reicht für
 * kleine JSON-Aufrufe und hält die APK klein. Alle Aufrufe laufen im
 * Hintergrundfaden; das Ergebnis ist `null`, wenn das Netz oder der Server
 * nicht mitspielt (Widgets zeigen dann den letzten bekannten Stand).
 *
 * Die beiden Datenwege (`/heute`, `/einkauf`) nehmen den Token als
 * Query-Parameter, weil sie ohne Login laufen; die Kopplung schickt ihn nicht.
 */
final class WidgetNetz {

    private static final String TAG = "MealWidget";
    private static final int TIMEOUT_MS = 8000;

    private WidgetNetz() {
    }

    static HeuteStand holeHeute(Context c) {
        String json = ruf(c, "GET", "/api/widget/heute", null, true, null);
        if (json == null) {
            return null;
        }
        WidgetDaten.setzeHeuteJson(c, json);
        WidgetDaten.setzeStand(c, System.currentTimeMillis());
        return HeuteStand.ausJson(json);
    }

    static EinkaufStand holeEinkauf(Context c) {
        String json = ruf(c, "GET", "/api/widget/einkauf", null, true, null);
        if (json == null) {
            return null;
        }
        WidgetDaten.setzeEinkaufJson(c, json);
        WidgetDaten.setzeStand(c, System.currentTimeMillis());
        return EinkaufStand.ausJson(json);
    }

    /**
     * Ergebnis einer Kopplung: entweder ein Token oder der Grund.
     *
     * `netz` unterscheidet „Server nicht erreichbar" von „Code unbekannt" —
     * beides sieht sonst gleich aus und der Hinweis im Fenster wäre geraten.
     */
    static final class Kopplung {
        final String token;
        final boolean netz;

        Kopplung(String token, boolean netz) {
            this.token = token;
            this.netz = netz;
        }
    }

    /** Kopplungscode gegen ein Geräte-Token tauschen. */
    static Kopplung paare(Context c, String code, String geraet) {
        String body = "{\"code\":\"" + nurZiffern(code) + "\",\"geraet\":\""
                + geraet.replace("\\", "").replace("\"", "") + "\"}";
        boolean[] erreicht = new boolean[]{false};
        String json = ruf(c, "POST", "/api/widget/koppeln", body, false, erreicht);
        if (json == null) {
            return new Kopplung(null, !erreicht[0]);
        }
        try {
            return new Kopplung(new JSONObject(json).optString("token", ""), false);
        } catch (Exception e) {
            return new Kopplung(null, false);
        }
    }

    private static String nurZiffern(String wert) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; wert != null && i < wert.length(); i++) {
            char zeichen = wert.charAt(i);
            if (zeichen >= '0' && zeichen <= '9') {
                sb.append(zeichen);
            }
        }
        return sb.toString();
    }

    /**
     * Ein Aufruf. `erreicht[0]` wird auf true gesetzt, sobald der Server
     * geantwortet hat — daran hängt die Unterscheidung Netz/Code.
     */
    private static String ruf(
            Context c, String methode, String pfad, String body, boolean mitToken, boolean[] erreicht) {
        HttpURLConnection verbindung = null;
        try {
            String adresse = WidgetDaten.BASIS + pfad;
            String token = WidgetDaten.token(c);
            if (mitToken && !token.isEmpty()) {
                adresse = adresse + "?token=" + token;
            }
            verbindung = (HttpURLConnection) new URL(adresse).openConnection();
            verbindung.setRequestMethod(methode);
            verbindung.setConnectTimeout(TIMEOUT_MS);
            verbindung.setReadTimeout(TIMEOUT_MS);
            verbindung.setRequestProperty("Accept", "application/json");
            if (body != null) {
                verbindung.setDoOutput(true);
                verbindung.setRequestProperty("Content-Type", "application/json");
                OutputStream aus = verbindung.getOutputStream();
                aus.write(body.getBytes(StandardCharsets.UTF_8));
                aus.close();
            }
            int code = verbindung.getResponseCode();
            if (erreicht != null) {
                erreicht[0] = true;
            }
            /* 401 heißt: Token gilt nicht mehr. Widget zeigt „neu koppeln". */
            if (code == 401) {
                WidgetDaten.setzeToken(c, "");
                WidgetDaten.setzeHeuteJson(c, "");
                WidgetDaten.setzeEinkaufJson(c, "");
                return null;
            }
            if (code != 200) {
                Log.w(TAG, pfad + ": HTTP " + code);
                return null;
            }
            return lies(verbindung.getInputStream());
        } catch (Exception e) {
            Log.w(TAG, pfad + " fehlgeschlagen", e);
            return null;
        } finally {
            if (verbindung != null) {
                verbindung.disconnect();
            }
        }
    }

    private static String lies(InputStream ein) throws Exception {
        StringBuilder sb = new StringBuilder();
        BufferedReader leser = new BufferedReader(new InputStreamReader(ein, StandardCharsets.UTF_8));
        String zeile;
        while ((zeile = leser.readLine()) != null) {
            sb.append(zeile);
        }
        leser.close();
        return sb.toString();
    }
}

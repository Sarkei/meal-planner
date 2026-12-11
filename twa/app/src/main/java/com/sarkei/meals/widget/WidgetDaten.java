package com.sarkei.meals.widget;

import android.content.Context;
import android.content.SharedPreferences;

/**
 * Ablage für Geräte-Token und den letzten Stand.
 *
 * Widgets laufen im selben Prozess wie die App, deshalb reicht
 * SharedPreferences. Der Token ist der einzige Weg an Daten, wenn niemand
 * angemeldet ist — genau deshalb liegt er hier und nicht im WebView.
 */
final class WidgetDaten {

    /** Adresse der App; ein Ort, damit ein Domainwechsel nicht drei Stellen braucht. */
    static final String BASIS = "https://meals.nas-timgreen.com";

    /** Pfad der Einkaufsliste in der Web-Fassung (Hash-Router, siehe src/App.tsx). */
    static final String EINKAUF_PFAD = "/#/shopping";

    private static final String DATEI = "meals_widget";

    private WidgetDaten() {
    }

    private static SharedPreferences datei(Context c) {
        return c.getSharedPreferences(DATEI, Context.MODE_PRIVATE);
    }

    static boolean verbunden(Context c) {
        return !token(c).isEmpty();
    }

    static String token(Context c) {
        return datei(c).getString("token", "");
    }

    static void setzeToken(Context c, String token) {
        datei(c).edit().putString("token", token == null ? "" : token).apply();
    }

    static String geraet(Context c) {
        String name = datei(c).getString("geraet", "");
        return name == null || name.isEmpty() ? "Android" : name;
    }

    static void setzeGeraet(Context c, String name) {
        datei(c).edit().putString("geraet", name == null ? "" : name).apply();
    }

    /** Letzte Antwort des Servers als Rohtext — Anzeige, wenn das Netz fehlt. */
    static String heuteJson(Context c) {
        return datei(c).getString("heute", "");
    }

    static void setzeHeuteJson(Context c, String json) {
        datei(c).edit().putString("heute", json).apply();
    }

    static String einkaufJson(Context c) {
        return datei(c).getString("einkauf", "");
    }

    static void setzeEinkaufJson(Context c, String json) {
        datei(c).edit().putString("einkauf", json).apply();
    }

    static long stand(Context c) {
        return datei(c).getLong("stand", 0L);
    }

    static void setzeStand(Context c, long millis) {
        datei(c).edit().putLong("stand", millis).apply();
    }

    static void trennen(Context c) {
        datei(c).edit().clear().apply();
    }
}

package com.sarkei.meals.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;

import com.sarkei.meals.LauncherActivity;

import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Verteilt einen Stand an alle platzierten Widgets.
 *
 * Ein Abruf, zwei Widgets: die Launcher rufen `onUpdate` je Widget auf, das
 * würde sonst zweimal dasselbe holen. `LAEUFT` verhindert genau das.
 */
public final class WidgetAktualisierer {

    private static final AtomicBoolean LAEUFT = new AtomicBoolean(false);

    private static final int ANFRAGE_APP = 100;
    private static final int ANFRAGE_EINKAUF = 101;

    private WidgetAktualisierer() {
    }

    /** Holt Mahlzeit und Einkauf und zeichnet alle Widgets neu. */
    public static void alle(Context context) {
        final Context c = context.getApplicationContext();
        if (!WidgetDaten.verbunden(c)) {
            zeichne(c, HeuteStand.leer(), EinkaufStand.leer());
            return;
        }
        if (!LAEUFT.compareAndSet(false, true)) {
            return;
        }
        Thread faden = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    HeuteStand heute = WidgetNetz.holeHeute(c);
                    EinkaufStand einkauf = WidgetNetz.holeEinkauf(c);
                    zeichne(
                            c,
                            heute != null ? heute : HeuteStand.ausJson(WidgetDaten.heuteJson(c)),
                            einkauf != null ? einkauf : EinkaufStand.ausJson(WidgetDaten.einkaufJson(c)));
                } finally {
                    LAEUFT.set(false);
                }
            }
        }, "meals-widget");
        faden.start();
    }

    /** Zeichnet mit einem bereits bekannten Stand — ohne Netz. */
    public static void zeichne(Context c, HeuteStand heute, EinkaufStand einkauf) {
        AppWidgetManager manager = AppWidgetManager.getInstance(c);

        int[] heuteIds = manager.getAppWidgetIds(new ComponentName(c, HeuteWidget.class));
        for (int id : heuteIds) {
            manager.updateAppWidget(id, HeuteWidget.baue(c, heute));
        }

        int[] einkaufIds = manager.getAppWidgetIds(new ComponentName(c, EinkaufWidget.class));
        for (int id : einkaufIds) {
            manager.updateAppWidget(id, EinkaufWidget.baue(c, einkauf));
        }
    }

    /** Tipp auf das Heute-Widget: App öffnen (Wochenplan ist die Startseite). */
    static PendingIntent appIntent(Context c) {
        Intent i = new Intent(c, LauncherActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, ANFRAGE_APP, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /**
     * Tipp auf das Einkauf-Widget: die Einkaufsliste.
     *
     * Über die Adresse statt über eine eigene Activity: die TWA ist für diesen
     * Host verifiziert (assetlinks.json), Android öffnet den Link deshalb in
     * der App. Der Hash-Router der Web-Fassung liest `#/shopping`.
     */
    static PendingIntent einkaufIntent(Context c) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(WidgetDaten.BASIS + WidgetDaten.EINKAUF_PFAD));
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, ANFRAGE_EINKAUF, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}

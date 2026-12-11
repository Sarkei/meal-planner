package com.sarkei.meals.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

import com.sarkei.meals.R;

/**
 * Widget „Heute", 4x1: die nächste Mahlzeit, Etikett HEUTE, Slot und Uhrzeit,
 * darunter der Balken des Tages.
 *
 * Eine Zahl beziehungsweise ein Name, den man ohne Öffnen der App wissen will —
 * deshalb keine drei gleichrangigen Werte.
 */
public class HeuteWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetAktualisierer.zeichne(
                context,
                HeuteStand.ausJson(WidgetDaten.heuteJson(context)),
                EinkaufStand.ausJson(WidgetDaten.einkaufJson(context)));
        WidgetAktualisierer.alle(context);
    }

    static RemoteViews baue(Context c, HeuteStand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_heute);
        v.setOnClickPendingIntent(R.id.w_heute_wurzel, WidgetAktualisierer.appIntent(c));
        v.setTextViewText(R.id.w_heute_kicker, c.getString(R.string.widget_heute_kicker));

        if (!s.verbunden) {
            v.setTextViewText(R.id.w_heute_meta, "");
            v.setTextViewText(R.id.w_heute_gross, c.getString(R.string.widget_nicht_gekoppelt));
            v.setTextViewText(R.id.w_heute_klein, c.getString(R.string.widget_tippen_verbinden));
            v.setProgressBar(R.id.w_heute_balken, 1000, 0, false);
            return v;
        }

        /* Rechts oben der Fortschritt des Tages — nur wenn es mehr als eine
           Mahlzeit gibt, sonst wäre „1 von 1" eine Zeile ohne Aussage. */
        if (s.gesamt > 1) {
            v.setTextViewText(
                    R.id.w_heute_meta,
                    c.getString(R.string.widget_heute_zaehler, s.erledigt, s.gesamt));
        } else {
            v.setTextViewText(R.id.w_heute_meta, s.datum);
        }

        if (!s.hatMahlzeit) {
            v.setTextViewText(R.id.w_heute_gross, c.getString(R.string.widget_keine_mahlzeit));
            v.setTextViewText(R.id.w_heute_klein, c.getString(R.string.widget_mahlzeit_planen));
            v.setProgressBar(R.id.w_heute_balken, 1000, s.balken(), false);
            return v;
        }

        v.setTextViewText(R.id.w_heute_gross, s.titel.isEmpty() ? c.getString(R.string.widget_platzhalter) : s.titel);
        v.setTextViewText(R.id.w_heute_klein, kleinText(c, s));
        v.setProgressBar(R.id.w_heute_balken, 1000, s.balken(), false);
        return v;
    }

    /** „Abend · 18:30" oder „Abend · 18:30 · 25 Min". */
    private static String kleinText(Context c, HeuteStand s) {
        if (s.zeit.isEmpty()) {
            return s.slotLabel;
        }
        if (s.slotLabel.isEmpty()) {
            return s.zeit;
        }
        if (s.vorbereitung > 0) {
            return c.getString(R.string.widget_slot_zeit_dauer, s.slotLabel, s.zeit, s.vorbereitung);
        }
        return c.getString(R.string.widget_slot_zeit, s.slotLabel, s.zeit);
    }
}

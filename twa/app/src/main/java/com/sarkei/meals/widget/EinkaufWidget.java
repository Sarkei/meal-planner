package com.sarkei.meals.widget;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

import com.sarkei.meals.R;

/**
 * Widget „Einkauf", 4x1: offene Positionen als große Zahl („7 von 12"),
 * darunter die ersten offenen Posten, unten der Balken des Fortschritts.
 *
 * Der Anteil kommt aus derselben Abfrage wie die Einkaufsliste der App, damit
 * die Zahl im Widget nicht neben der Zahl in der App steht.
 */
public class EinkaufWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        WidgetAktualisierer.zeichne(
                context,
                HeuteStand.ausJson(WidgetDaten.heuteJson(context)),
                EinkaufStand.ausJson(WidgetDaten.einkaufJson(context)));
        WidgetAktualisierer.alle(context);
    }

    static RemoteViews baue(Context c, EinkaufStand s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_einkauf);
        v.setOnClickPendingIntent(R.id.w_einkauf_wurzel, WidgetAktualisierer.einkaufIntent(c));
        v.setTextViewText(R.id.w_einkauf_kicker, c.getString(R.string.widget_einkauf_kicker));

        if (!s.verbunden) {
            v.setTextViewText(R.id.w_einkauf_meta, "");
            v.setTextViewText(R.id.w_einkauf_gross, c.getString(R.string.widget_platzhalter));
            v.setTextViewText(R.id.w_einkauf_wort, "");
            v.setTextViewText(R.id.w_einkauf_klein, c.getString(R.string.widget_nicht_gekoppelt));
            v.setProgressBar(R.id.w_einkauf_balken, 1000, 0, false);
            return v;
        }

        v.setTextViewText(
                R.id.w_einkauf_meta,
                s.woche.isEmpty() ? "" : c.getString(R.string.widget_einkauf_woche, s.woche));

        if (s.gesamt <= 0) {
            /* Leer heißt: nichts offen, nichts gekauft. Die Handlung steht
               in der kleinen Zeile — der ganze Rest ist der Tipp-Ziel. */
            v.setTextViewText(R.id.w_einkauf_gross, "0");
            v.setTextViewText(R.id.w_einkauf_wort, "");
            v.setTextViewText(R.id.w_einkauf_klein, c.getString(R.string.widget_einkauf_fuellen));
            v.setProgressBar(R.id.w_einkauf_balken, 1000, 0, false);
            return v;
        }

        v.setTextViewText(R.id.w_einkauf_gross, String.valueOf(s.offen));
        v.setTextViewText(R.id.w_einkauf_wort, c.getString(R.string.widget_von_gesamt, s.gesamt));

        if (s.offen <= 0) {
            v.setTextViewText(R.id.w_einkauf_klein, c.getString(R.string.widget_einkauf_fertig));
        } else {
            v.setTextViewText(R.id.w_einkauf_klein, postenText(c, s));
        }
        v.setProgressBar(R.id.w_einkauf_balken, 1000, s.balken(), false);
        return v;
    }

    /** „Tomaten · Basilikum · Reis +4". */
    private static String postenText(Context c, EinkaufStand s) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.posten.length; i++) {
            if (s.posten[i].isEmpty()) {
                continue;
            }
            if (sb.length() > 0) {
                sb.append(" · ");
            }
            sb.append(s.posten[i]);
        }
        if (sb.length() == 0) {
            return "";
        }
        if (s.weitere > 0) {
            return c.getString(R.string.widget_einkauf_mehr, sb.toString(), s.weitere);
        }
        return sb.toString();
    }
}

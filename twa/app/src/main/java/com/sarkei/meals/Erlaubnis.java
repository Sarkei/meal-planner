package com.sarkei.meals;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

/**
 * Fragt einmal um Erlaubnis für Benachrichtigungen.
 *
 * Ohne sie bleibt die Update-Meldung stumm, ohne dass irgendwo ein Fehler
 * auftaucht. Gefragt wird aus einem eigenen, unsichtbaren Fenster heraus (siehe
 * {@link ErlaubnisFenster}): beim Start der App überlagert Chrome das Fenster
 * sofort, der Systemdialog verschwindet dann ungesehen.
 */
final class Erlaubnis {

    private static final String ABLAGE = "meals_mitteilung";
    private static final String GEFRAGT = "gefragt";

    private Erlaubnis() {
    }

    /**
     * Fragt, wenn es noch etwas zu fragen gibt. Ist die Erlaubnis dauerhaft
     * abgelehnt, führt der Weg in die App-Einstellungen — ein Dialog, den
     * Android nicht mehr zeigt, wäre sonst ein Tipp ohne Wirkung.
     */
    /** @return true, wenn ein Dialog unterwegs ist — dann erst im Rückruf schließen. */
    static boolean nachfragen(Activity a) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return false;
        }
        NotificationManager m = (NotificationManager) a.getSystemService(Context.NOTIFICATION_SERVICE);
        if (m == null || m.areNotificationsEnabled()) {
            return false;
        }
        SharedPreferences p = a.getSharedPreferences(ABLAGE, Context.MODE_PRIVATE);
        int gefragt = p.getInt(GEFRAGT, 0);
        boolean nochEinDialog = gefragt == 0
                || a.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);

        if (!nochEinDialog) {
            einstellungen(a);
            return false;
        }
        p.edit().putInt(GEFRAGT, gefragt + 1).apply();
        a.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 4310);
        return true;
    }

    /** Systemseite „Benachrichtigungen" der App. */
    private static void einstellungen(Activity a) {
        try {
            Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, a.getPackageName())
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            a.startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
                    .setData(Uri.parse("package:" + a.getPackageName()))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            a.startActivity(i);
        }
    }
}

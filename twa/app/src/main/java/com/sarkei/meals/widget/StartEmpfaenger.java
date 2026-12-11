package com.sarkei.meals.widget;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Nach Neustart oder App-Update: Widgets auffrischen.
 *
 * Ohne `MY_PACKAGE_REPLACED` zeigen die Widgets nach dem Installieren weiter
 * die alte Optik, bis der Launcher sie von selbst neu zeichnet.
 */
public class StartEmpfaenger extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        String aktion = intent == null ? null : intent.getAction();
        boolean relevant = Intent.ACTION_BOOT_COMPLETED.equals(aktion)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(aktion)
                || "android.intent.action.QUICKBOOT_POWERON".equals(aktion);
        if (!relevant) {
            return;
        }
        WidgetAktualisierer.alle(context);
    }
}

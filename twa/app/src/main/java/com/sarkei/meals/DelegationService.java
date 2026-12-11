package com.sarkei.meals;

/**
 * Leitet Benachrichtigungen aus der Web-Fassung an Android weiter.
 *
 * Ohne diesen Dienst bliebe Web Push stumm, sobald die App im Hintergrund
 * liegt — die Meldungen aus `server/push-route.ts` hätten keinen Empfänger.
 */
public class DelegationService extends
        com.google.androidbrowserhelper.trusted.DelegationService {
    @Override
    public void onCreate() {
        super.onCreate();
    }
}

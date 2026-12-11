package com.sarkei.meals;

import android.app.Activity;
import android.os.Bundle;

/**
 * Unsichtbares Fenster, das nur die Benachrichtigungs-Erlaubnis einholt.
 *
 * Aufruf aus der App: `meals://benachrichtigungen`. Warum nicht beim Start der
 * App: die Trusted Web Activity startet Chrome sofort, das eigene Fenster
 * wandert in den Hintergrund und Android nimmt den eben geöffneten Dialog
 * wieder weg — die Frage wäre gestellt und niemand hätte sie gesehen.
 *
 * Das Fenster schließt sich, sobald Android geantwortet hat. Ist bereits alles
 * erlaubt, blitzt es nicht einmal auf.
 */
public class ErlaubnisFenster extends Activity {

    @Override
    protected void onCreate(Bundle stand) {
        super.onCreate(stand);
        /*
         * Nicht sofort schließen: das Fenster besitzt den Dialog. Ein finish()
         * direkt nach der Frage nimmt ihn wieder weg, ohne dass jemand ihn
         * gesehen hat.
         */
        if (!Erlaubnis.nachfragen(this)) {
            finish();
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] rechte, int[] ergebnis) {
        super.onRequestPermissionsResult(code, rechte, ergebnis);
        finish();
    }
}

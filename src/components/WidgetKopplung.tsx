/**
 * Kopplung der Android-Widgets mit diesem Konto.
 *
 * Zeigt den sechsstelligen Code an, den die Widgets beim Einrichten abfragen,
 * und listet die gekoppelten Geräte mit Widerruf. Der Datenweg liegt unter
 * `/api/widget/*`; die Zahlen selbst rechnet der Server.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { Badge, Knopf, Karte } from './kit';

type Geraet = { id: number; geraet: string; zuletzt: string | null };

export function WidgetKopplung() {
  const [code, setCode] = useState<string | null>(null);
  const [geraete, setGeraete] = useState<Geraet[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const laden = async () => {
    try {
      const daten = await api<{ geraete: Geraet[] }>('/widget/geraete');
      setGeraete(daten.geraete);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Geräte konnten nicht geladen werden.');
    }
  };

  useEffect(() => {
    void laden();
  }, []);

  const codeHolen = async () => {
    setBusy(true);
    setFehler(null);
    try {
      const daten = await api<{ code: string }>('/widget/code', { method: 'POST' });
      setCode(daten.code);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Code konnte nicht erzeugt werden.');
    } finally {
      setBusy(false);
    }
  };

  const widerrufen = async (id: number) => {
    try {
      await api(`/widget/geraete/${id}`, { method: 'DELETE' });
      await laden();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Gerät konnte nicht entfernt werden.');
    }
  };

  return (
    <Karte>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div>
          <div className="k-zeile__titel">Android-Widgets</div>
          <div className="k-zeile__neben">Heute und Einkauf auf dem Homescreen</div>
        </div>
        <Badge ton={geraete.length ? 'ok' : 'neutral'}>
          {geraete.length ? `${geraete.length} gekoppelt` : 'nicht gekoppelt'}
        </Badge>
      </div>

      {code ? (
        <p style={{ margin: '14px 0 6px' }}>
          Code <strong style={{ letterSpacing: '0.18em', fontSize: 22 }}>{code}</strong> — im Widget
          eintragen. Gültig 15 Minuten.
        </p>
      ) : null}

      <div className="k-reihe" style={{ marginTop: 12 }}>
        <Knopf variante={code ? 'rand' : 'voll'} klein onClick={() => void codeHolen()} disabled={busy}>
          {code ? 'Neuen Code erzeugen' : 'Code für Widget erzeugen'}
        </Knopf>
      </div>

      {geraete.length ? (
        <div style={{ marginTop: 14 }}>
          {geraete.map((geraet) => (
            <div className="k-zeile" key={geraet.id}>
              <div className="k-zeile__haupt">
                <span className="k-zeile__titel">{geraet.geraet}</span>
                <span className="k-zeile__neben">
                  zuletzt {geraet.zuletzt ? new Date(geraet.zuletzt).toLocaleDateString('de-DE') : '—'}
                </span>
              </div>
              <Knopf variante="still" klein onClick={() => void widerrufen(geraet.id)}>
                Entfernen
              </Knopf>
            </div>
          ))}
        </div>
      ) : null}

      {fehler ? (
        <p style={{ marginTop: 10, color: 'var(--danger)', fontSize: 13 }}>{fehler}</p>
      ) : null}
    </Karte>
  );
}

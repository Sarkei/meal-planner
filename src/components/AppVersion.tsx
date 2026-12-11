/**
 * Fassungszeile für das Profil: installierte APK, ausgelieferte Web-Fassung
 * und ob auf GitHub ein neueres Release liegt.
 */
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { installierteFassung, vergleicheFassung } from '../lib/appVersion';
import { Badge, Knopf, Zeile } from './kit';

type Web = { version: string; sha: string | null };

export function AppVersion() {
  const installiert = installierteFassung();
  const [web, setWeb] = useState<Web | null>(null);
  const [neueste, setNeueste] = useState<string | null>(null);

  useEffect(() => {
    void api<Web>('/version')
      .then(setWeb)
      .catch(() => setWeb(null));
  }, []);

  useEffect(() => {
    if (!installiert) return;
    const controller = new AbortController();
    const lauf = async () => {
      try {
        const res = await fetch('https://api.github.com/repos/Sarkei/meal-planner/releases/latest', {
          signal: controller.signal,
          headers: { Accept: 'application/vnd.github+json' },
        });
        if (!res.ok) return;
        const daten = (await res.json()) as { tag_name?: string };
        if (daten.tag_name) setNeueste(daten.tag_name.replace(/^v/, ''));
      } catch {
        /* Ohne Netz bleibt die Zeile bei der installierten Fassung */
      }
    };
    void lauf();
    return () => controller.abort();
  }, [installiert]);

  const neuerDa = Boolean(installiert && neueste && vergleicheFassung(neueste, installiert) > 0);

  return (
    <>
      {installiert ? (
        <Zeile
          titel="Installierte App"
          neben={neuerDa ? `neu verfügbar: ${neueste}` : 'aktuell'}
          wert={installiert}
          aktion={<Badge ton={neuerDa ? 'warn' : 'ok'}>{neuerDa ? 'Update da' : 'aktuell'}</Badge>}
        />
      ) : null}
      {neuerDa ? (
        <div className="k-reihe" style={{ marginTop: 10 }}>
          <Knopf variante="voll" klein onClick={() => { window.location.href = 'meals://update'; }}>
            Update laden
          </Knopf>
        </div>
      ) : null}
      <Zeile
        titel="Unterwegs"
        neben={web?.sha ? `Build ${web.sha.slice(0, 7)}` : 'Web-Fassung'}
        wert={web?.version ?? '—'}
      />
    </>
  );
}

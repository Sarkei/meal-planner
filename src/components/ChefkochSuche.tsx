/**
 * Chefkoch-Rezepte suchen und übernehmen.
 *
 * Steht als eigener Bereich auf der Rezeptseite: Tim sucht ein Gericht, sieht
 * die Treffer mit echten Nährwerten und holt sie mit einem Klick in die eigene
 * Sammlung. Danach verhalten sie sich wie jedes andere Rezept — einplanen,
 * Einkaufsliste, Portionen.
 *
 * Bewusst ohne eigene Datenhaltung im Frontend: Was angezeigt wird, kommt
 * frisch von Chefkoch; gespeichert wird erst beim Übernehmen.
 */
import { useCallback, useState } from 'react';
import { api } from '../lib/api';

type Treffer = {
  id: string;
  titel: string;
  beschreibung: string;
  portionen: number;
  arbeitszeitMin: number | null;
  schwierigkeit: number | null;
  tags: string[];
  kcalPortion: number | null;
  proteinPortion: number | null;
  carbsPortion: number | null;
  fettPortion: number | null;
  url: string;
  zutaten: string[];
};

export default function ChefkochSuche({ onUebernommen }: { onUebernommen: () => void }) {
  const [begriff, setBegriff] = useState('');
  const [treffer, setTreffer] = useState<Treffer[]>([]);
  const [laedt, setLaedt] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [uebernommen, setUebernommen] = useState<string | null>(null);
  const [gesucht, setGesucht] = useState(false);

  const suchen = useCallback(async () => {
    const q = begriff.trim();
    if (q.length < 2) return;
    setLaedt(true);
    setFehler(null);
    setUebernommen(null);
    try {
      const r = await api<{ rezepte: Treffer[] }>(`/chefkoch/suche?q=${encodeURIComponent(q)}&limit=12`);
      setTreffer(r.rezepte ?? []);
      setGesucht(true);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Suche fehlgeschlagen.');
      setTreffer([]);
    } finally {
      setLaedt(false);
    }
  }, [begriff]);

  const uebernehmen = async (t: Treffer) => {
    setUebernommen(t.id);
    setFehler(null);
    try {
      await api('/chefkoch/import', { method: 'POST', body: { id: t.id } });
      /*
       * Kurz sichtbar bestätigen, DANN die Liste neu laden.
       *
       * Vorher wurde sofort neu geladen; dabei verschwand der Knopf samt
       * Zustand und wirkte hängen. Jetzt bleibt „Übernommen ✓" stehen, bis die
       * Elternseite aktualisiert ist.
       */
      setUebernommen(`fertig:${t.id}`);
      setTimeout(() => {
        setUebernommen(null);
        onUebernommen();
      }, 900);
    } catch (e) {
      setFehler(e instanceof Error ? e.message : 'Übernehmen fehlgeschlagen.');
      setUebernommen(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink/60">
        Rezepte von Chefkoch übernehmen — mit Nährwerten je Portion. Danach lassen sie sich wie
        eigene Rezepte einplanen.
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          value={begriff}
          onChange={(e) => setBegriff(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void suchen();
          }}
          placeholder="Gericht suchen, z. B. Flammkuchen, Lasagne, Currywurst"
          className="input min-w-0 flex-1"
          aria-label="Chefkoch-Suche"
        />
        <button
          type="button"
          onClick={() => void suchen()}
          disabled={laedt || begriff.trim().length < 2}
          className="btn btn-primary disabled:opacity-50"
        >
          {laedt ? 'Suche …' : 'Suchen'}
        </button>
      </div>

      {fehler && (
        <p className="rounded-xl bg-butter/40 px-3 py-2 text-sm text-ink">
          {fehler}
        </p>
      )}

      {gesucht && !laedt && treffer.length === 0 && !fehler && (
        <p className="text-sm text-ink/60">Keine Rezepte gefunden. Anderen Begriff versuchen.</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        {treffer.map((t) => (
          <div
            key={t.id}
            className="card flex flex-col p-4"
          >
            <p className="font-serif text-[17px] leading-snug">{t.titel}</p>

            {t.beschreibung && (
              <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink/60">{t.beschreibung}</p>
            )}

            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-ink/65">
              {t.kcalPortion != null && <span>{Math.round(t.kcalPortion)} kcal/Portion</span>}
              <span>{t.portionen} Port.</span>
              {t.arbeitszeitMin != null && <span>{t.arbeitszeitMin} min</span>}
              {t.schwierigkeit != null && (
                <span>{t.schwierigkeit <= 1 ? 'einfach' : t.schwierigkeit >= 3 ? 'anspruchsvoll' : 'mittel'}</span>
              )}
            </div>

            {t.kcalPortion != null && (
              <div className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                <span>P {Math.round(t.proteinPortion ?? 0)} g</span>
                <span>KH {Math.round(t.carbsPortion ?? 0)} g</span>
                <span>F {Math.round(t.fettPortion ?? 0)} g</span>
              </div>
            )}

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void uebernehmen(t)}
                disabled={uebernommen === t.id || uebernommen === `fertig:${t.id}`}
                className="btn btn-ghost disabled:opacity-60"
              >
                {uebernommen === t.id ? 'Übernehme …' : uebernommen === `fertig:${t.id}` ? 'Übernommen ✓' : 'Übernehmen'}
              </button>
              <a
                href={t.url}
                target="_blank"
                rel="noreferrer"
                className="text-[12px] text-ink/65 underline"
              >
                bei Chefkoch ansehen
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

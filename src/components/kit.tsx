import { useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react';

/**
 * kit.tsx — die einzigen Bausteine für Flächen, Knöpfe und Listen.
 *
 * Neue Seiten benutzen ausschließlich diese Komponenten; Formen und Farben
 * stehen in `src/styles/koch.css`. Kein Hex-Wert, keine eigenen Rahmen-Styles.
 */

export function Seite({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`k-seite ${className}`.trim()}>{children}</div>;
}

export function Seitenkopf({
  augenbraue,
  titel,
  unter,
  aktion,
}: {
  augenbraue?: ReactNode;
  titel: ReactNode;
  unter?: ReactNode;
  aktion?: ReactNode;
}) {
  return (
    <header className="k-kopf">
      {augenbraue ? <span className="k-auge">{augenbraue}</span> : null}
      <div className="k-kopfreihe">
        <h1 className="k-titel">{titel}</h1>
        {aktion ? <div className="k-reihe">{aktion}</div> : null}
      </div>
      {unter ? <p className="k-unter">{unter}</p> : null}
    </header>
  );
}

export function Abschnitt({
  titel,
  aktion,
  children,
}: {
  titel: ReactNode;
  aktion?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section>
      <div className="k-abschnitt">
        <h2 className="k-abschnitt__titel">{titel}</h2>
        {aktion}
      </div>
      {children}
    </section>
  );
}

type KarteVariante = 'flach' | 'gross' | 'ki' | 'hebbar';

export function Karte({
  variante,
  kante,
  className = '',
  children,
  ...rest
}: {
  variante?: KarteVariante;
  kante?: boolean;
  className?: string;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const klassen = [
    'k-karte',
    variante ? `k-karte--${variante}` : '',
    kante ? 'k-kante' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={klassen} {...rest}>
      {children}
    </div>
  );
}

type KnopfVariante = 'voll' | 'rand' | 'still' | 'tinte';

export function Knopf({
  variante = 'rand',
  klein,
  kreis,
  className = '',
  children,
  ...rest
}: {
  variante?: KnopfVariante;
  klein?: boolean;
  kreis?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const klassen = [
    'k-knopf',
    `k-knopf--${variante}`,
    klein ? 'k-knopf--klein' : '',
    kreis ? 'k-knopf--kreis' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <button type="button" className={klassen} {...rest}>
      {children}
    </button>
  );
}

export function Pille({
  aktiv,
  children,
  ...rest
}: { aktiv?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className="k-pille"
      aria-pressed={aktiv}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Segment<T extends string>({
  optionen,
  wert,
  onChange,
  label,
}: {
  optionen: { wert: T; label: ReactNode }[];
  wert: T;
  onChange: (wert: T) => void;
  label: string;
}) {
  return (
    <div className="k-segment" role="tablist" aria-label={label}>
      {optionen.map((option) => (
        <button
          key={option.wert}
          type="button"
          role="tab"
          aria-selected={option.wert === wert}
          className="k-segment__knopf"
          onClick={() => onChange(option.wert)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Feld({
  label,
  className = '',
  ...rest
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <label className="k-feld" htmlFor={rest.id ?? id}>
      <span className="k-label">{label}</span>
      <input id={rest.id ?? id} className={`k-eingabe ${className}`.trim()} {...rest} />
    </label>
  );
}

export function Zeile({
  titel,
  neben,
  wert,
  vor,
  aktion,
}: {
  titel: ReactNode;
  neben?: ReactNode;
  wert?: ReactNode;
  vor?: ReactNode;
  aktion?: ReactNode;
}) {
  return (
    <div className="k-zeile">
      {vor}
      <div className="k-zeile__haupt">
        <span className="k-zeile__titel">{titel}</span>
        {neben ? <span className="k-zeile__neben">{neben}</span> : null}
      </div>
      {wert ? <span className="k-zeile__wert">{wert}</span> : null}
      {aktion}
    </div>
  );
}

export function Kennzahl({ wert, label }: { wert: ReactNode; label: ReactNode }) {
  return (
    <div className="k-kennzahl">
      <span className="k-kennzahl__wert">{wert}</span>
      <span className="k-kennzahl__label">{label}</span>
    </div>
  );
}

export function Badge({
  ton = 'neutral',
  children,
}: {
  ton?: 'neutral' | 'akzent' | 'ok' | 'warn' | 'gefahr';
  children: ReactNode;
}) {
  return <span className={`k-badge${ton === 'neutral' ? '' : ` k-badge--${ton}`}`}>{children}</span>;
}

export function Leer({
  titel,
  text,
  aktion,
  bild,
}: {
  titel: ReactNode;
  text?: ReactNode;
  aktion?: ReactNode;
  bild?: ReactNode;
}) {
  return (
    <div className="k-leer">
      {bild}
      <p className="k-leer__titel">{titel}</p>
      {text ? <p className="k-leer__text">{text}</p> : null}
      {aktion}
    </div>
  );
}

export function Skelett({
  hoehe = 16,
  breite = '100%',
  radius = 8,
}: {
  hoehe?: number;
  breite?: number | string;
  radius?: number;
}) {
  return (
    <div
      className="k-skelett"
      style={{ height: hoehe, width: breite, borderRadius: radius }}
      aria-hidden
    />
  );
}

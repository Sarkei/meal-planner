/**
 * Fassungen: was auf dem Gerät installiert ist (APK) und was der Server
 * ausliefert. Die APK gibt ihre Fassung beim Start als `?apk=` an die Seite;
 * sie bleibt im localStorage, damit sie auch nach einem Web-Update sichtbar ist.
 */

const SCHLUESSEL = 'meal.apk';

export function installierteFassung(): string | null {
  try {
    const ausUrl = new URLSearchParams(location.search).get('apk');
    if (ausUrl && /^\d+\.\d+(\.\d+)?/.test(ausUrl)) {
      localStorage.setItem(SCHLUESSEL, ausUrl);
      return ausUrl;
    }
    return localStorage.getItem(SCHLUESSEL);
  } catch {
    return null;
  }
}

/** -1 wenn a älter, 0 gleich, 1 wenn a neuer. */
export function vergleicheFassung(a: string, b: string): number {
  const teile = (wert: string) =>
    wert
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .slice(0, 3)
      .map((zahl) => Number.parseInt(zahl, 10) || 0);
  const links = teile(a);
  const rechts = teile(b);
  for (let i = 0; i < 3; i += 1) {
    if ((links[i] ?? 0) !== (rechts[i] ?? 0)) return (links[i] ?? 0) > (rechts[i] ?? 0) ? 1 : -1;
  }
  return 0;
}

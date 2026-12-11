#!/usr/bin/env python3
"""Baut alle Symbole des Meal Planners aus einer Zeichnung.

Eine Quelle, alle Ausgaben: Web (Favicon, PWA, Badge), Desktop (EXE-Symbol)
und Android (Launcher, Adaptive Icon, Splash, Benachrichtigung). Aufruf:

    python3 scripts/icons-bauen.py

Marke heißt überall Marke: wer das Motiv oder die Farben ändert, ändert diese
Datei und lässt das Skript laufen — sonst bleibt irgendwo ein altes Symbol
liegen (Manifest, Favicon, APK, Store-Eintrag).

Motiv: ein Teller (Ring) mit einem Blatt darin, dieselbe Form in jeder Größe.
Grund: Verlauf Rote Bete → Safran aus `src/styles/koch.css` (--verlauf-held),
Motiv in Tinte (--on-accent). Kein Text, keine Emoji.

Das Skript ist idempotent: zweimal laufen erzeugt dieselben Bytes.
"""
from __future__ import annotations

import json
import math
import pathlib

from PIL import Image, ImageChops, ImageDraw, ImageFilter

WURZEL = pathlib.Path(__file__).resolve().parent.parent
PUBLIC = WURZEL / "public"
DESKTOP = WURZEL / "desktop"
TWA = WURZEL / "twa"
RES = TWA / "app" / "src" / "main" / "res"

# --- Marke „Rote Bete" ------------------------------------------------------
# Dieselben Werte wie src/styles/koch.css: Rote Bete als Akzent, Safran als
# zweite Ebene, Tinte als Schrift auf Akzentflächen. Das Symbol ist die einzige
# Stelle, an der der Verlauf als Bild entsteht — deshalb stehen die Farben hier
# und nicht in CSS.
ROTE_BETE = (0xFF, 0x6B, 0x9D)   # --accent (dunkel), Anfang --verlauf-held
SAFRAN = (0xFF, 0xB0, 0x66)      # Ende --verlauf-held
LICHT = (0xFF, 0xE2, 0xEC)       # Licht oben links, haucht dem Verlauf Tiefe ein
TIEFE = (0xB8, 0x3A, 0x2E)       # Schatten unten rechts
TINTE = (0x2B, 0x07, 0x13)       # --on-accent (dunkel)

# Der Hellmodus-Verlauf (--verlauf-held hell: #a81d55 → #c8762f) steht in
# koch.css und bleibt dort: die Tinte #2b0713 braucht den hellen Grund, sonst
# ist das Motiv auf dem Symbol kaum zu sehen. Das Symbol trägt deshalb überall
# den Dunkelmodus-Verlauf — dieselbe Regel wie bei --on-accent. Der helle
# Akzent erscheint dort, wo Fläche und Schrift getrennt sind: themeColor der
# TWA (#a81d55) und die Knöpfe der App.

SS = 4  # Supersampling: 4x zeichnen, einmal sauber runterskalieren.

DICHTEN = {
    "mdpi": 1.0,
    "hdpi": 1.5,
    "xhdpi": 2.0,
    "xxhdpi": 3.0,
    "xxxhdpi": 4.0,
}

# --- Geometrie im 512er Raum (y wächst nach unten) --------------------------
MITTE = (256.0, 258.0)
RING_AUSSEN = 184.0   # Teller-Durchmesser 368 px = 72 % der Fläche
RING_DICKE = 42.0     # bei 24 px Ausgabe noch gut 2 px Strich
KLEIN_DICKE = 1.32    # optische Korrektur: kleine Symbole brauchen mehr Strich
KLEIN_BLATT = 0.86    # … und etwas weniger Blatt, sonst klebt es am Ring

BLATT_BASIS = (224.0, 352.0)   # Blattansatz unten links
BLATT_SPITZE = (296.0, 146.0)  # Blattspitze oben rechts
BLATT_HALB = 68.0              # halbe Blattbreite
BLATT_BOGEN = 10.0              # leichte Krümmung der Mittelrippe
ADER_DICKE = 9.0              # Mittelrippe, als Schnitt ausgespart

RADIUS = 116.0                 # Ecken wie ein App-Symbol (22,7 % von 512)
SCHATTEN_VERSATZ = (4.0, 10.0)
SCHATTEN_BLUR = 10.0
SCHATTEN_DECKUNG = 0.16


def mische(a: tuple[int, int, int], b: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    """Zwei Farben linear mischen, t von 0 bis 1."""
    t = max(0.0, min(1.0, t))
    return tuple(round(x + (y - x) * t) for x, y in zip(a, b))


def flaeche(groesse: int) -> Image.Image:
    """Diagonaler Verlauf Rote Bete → Safran mit Licht oben links.

    Auf 256 px gerechnet und danach hochskaliert: ein Verlauf braucht die
    Auflösung nicht, und die Schleife wäre bei 2048 px je Kante zu langsam.
    """
    n = 256
    klein = Image.new("RGB", (n, n))
    px = klein.load()
    for y in range(n):
        for x in range(n):
            t = (x * 0.8 + y) / (n * 1.8)
            farbe = mische(ROTE_BETE, SAFRAN, t**0.9)
            d = math.hypot(x / n - 0.20, y / n - 0.12) / 0.85
            farbe = mische(farbe, LICHT, max(0.0, 1 - d) ** 2.6 * 0.38)
            farbe = mische(farbe, TIEFE, max(0.0, (t - 0.60) / 0.40) ** 1.4 * 0.22)
            px[x, y] = farbe
    return klein.resize((groesse, groesse), Image.LANCZOS)


def _achse(t: float) -> tuple[float, float, float, float, float]:
    """Punkt, Normale und halbe Breite des Blattes an der Stelle t (0…1).

    Ein Blatt ist an Ansatz und Spitze schmal und in der Mitte breit; die
    Achse ist leicht gebogen, und eine Seite ist bauchiger als die andere.
    Alles aus dieser einen Funktion — Umriss und Adern können nicht
    auseinanderlaufen.
    """
    ax, ay = BLATT_BASIS
    bx, by = BLATT_SPITZE
    dx, dy = bx - ax, by - ay
    laenge = math.hypot(dx, dy)
    ux, uy = dx / laenge, dy / laenge
    nx, ny = -uy, ux
    bogen = BLATT_BOGEN * math.sin(math.pi * t)
    cx = ax + dx * t + nx * bogen
    cy = ay + dy * t + ny * bogen
    w = BLATT_HALB * math.sin(math.pi * t) ** 0.78
    return cx, cy, nx, ny, w


def _blatt_pfad(n: int = 96) -> list[tuple[float, float]]:
    """Blattumriss als geschlossener Streckenzug, Spitze oben."""
    seite_a: list[tuple[float, float]] = []
    seite_b: list[tuple[float, float]] = []
    for i in range(n + 1):
        t = i / n
        cx, cy, nx, ny, w = _achse(t)
        bauch = 0.18 * math.sin(math.pi * t)
        wa = w * (1 + bauch)
        wb = w * (1 - bauch)
        seite_a.append((cx + nx * wa, cy + ny * wa))
        seite_b.append((cx - nx * wb, cy - ny * wb))
    return seite_a + seite_b[::-1]


def _adern(n: int = 24) -> list[tuple[list[tuple[float, float]], float]]:
    """Mittelrippe und drei Seitenadern je Seite, als Schnitt ausgespart.

    Rückgabe ist Pfad plus Dickefaktor: die Mittelrippe ist kräftiger als die
    Seitenadern, sonst wirkt das Blatt grob.
    """
    pfade: list[tuple[list[tuple[float, float]], float]] = []
    rippe = [_achse(0.06 + (0.92 - 0.06) * i / n)[:2] for i in range(n + 1)]
    pfade.append((rippe, 1.0))

    for seite in (1, -1):
        for t0 in (0.22, 0.42, 0.62):
            cx, cy, nx, ny, w = _achse(t0)
            cx2, cy2, _, _, _ = _achse(t0 + 0.14)
            ziel_x = cx + seite * nx * w * 0.60 + (cx2 - cx) * 0.9
            ziel_y = cy + seite * ny * w * 0.60 + (cy2 - cy) * 0.9
            start = (cx + seite * nx * w * 0.08, cy + seite * ny * w * 0.08)
            pfade.append(([start, (ziel_x, ziel_y)], 0.58))
    return pfade


def _stadium(d: ImageDraw.ImageDraw, punkte: list[tuple[float, float]], dicke: float, farbe) -> None:
    """Linienzug mit runden Enden — für die Mittelrippe."""
    d.line([(x, y) for x, y in punkte], fill=farbe, width=max(1, round(dicke)), joint="curve")
    r = dicke / 2
    for p in (punkte[0], punkte[-1]):
        d.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=farbe)


def _motiv_fest(
    farbe=TINTE,
    dicke: float = RING_DICKE,
    blattskala: float = 1.0,
    adern: bool = True,
) -> Image.Image:
    """Ring und Blatt ohne Schatten, im 512er Raum mit SS-facher Auflösung."""
    s = round(512 * SS)
    fest = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(fest)

    cx, cy = MITTE[0] * SS, MITTE[1] * SS
    aussen = RING_AUSSEN * SS
    d.ellipse(
        [cx - aussen, cy - aussen, cx + aussen, cy + aussen],
        outline=farbe,
        width=max(1, round(dicke * SS)),
    )

    mx, my = MITTE
    blaetter = [
        (
            mx + (x - mx) * blattskala,
            my + (y - my) * blattskala,
        )
        for x, y in _blatt_pfad()
    ]
    d.polygon([(x * SS, y * SS) for x, y in blaetter], fill=farbe)

    if adern:
        # Mittelrippe aussparen: der Verlauf scheint durch, das Blatt bekommt
        # Struktur. Bei kleinen Ausgaben (< 64 px) ist der Schnitt breiter als
        # ein Pixel und würde das Blatt zerstören — dort bleibt es kompakt.
        rippe = Image.new("L", (s, s), 0)
        strich = ImageDraw.Draw(rippe)
        for punkte, faktor in _adern():
            _stadium(
                strich,
                [(x * SS, y * SS) for x, y in punkte],
                ADER_DICKE * SS * blattskala * faktor,
                255,
            )
        alpha = ImageChops.subtract(fest.getchannel("A"), rippe)
        fest.putalpha(alpha)
    return fest


def _mit_schatten(fest: Image.Image) -> Image.Image:
    """Weicher Tintenschatten unter dem Motiv — nur auf hellem Grund sinnvoll."""
    s = fest.width
    ebene = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    sch = Image.new("RGBA", (s, s), TINTE + (0,))
    sch.putalpha(fest.getchannel("A").point(lambda v: int(v * SCHATTEN_DECKUNG)))
    sch = sch.filter(ImageFilter.GaussianBlur(SCHATTEN_BLUR * SS))
    ebene.alpha_composite(sch, (round(SCHATTEN_VERSATZ[0] * SS), round(SCHATTEN_VERSATZ[1] * SS)))
    ebene.alpha_composite(fest)
    return ebene


def _einpassen(
    kante: int,
    anteil: float,
    farbe=TINTE,
    dicke: float = RING_DICKE,
    blattskala: float = 1.0,
    adern: bool = True,
    schatten: bool = True,
    einfarbig: bool = True,
) -> Image.Image:
    """Motiv zentriert auf `kante` px, mit `anteil` Füllung der festen Form.

    Maßgeblich ist die Form ohne Schatten: sonst schiebt der weiche Schatten
    das Motiv nach oben links aus der Mitte.
    """
    fest = _motiv_fest(farbe, dicke, blattskala, adern)
    voll = _mit_schatten(fest) if schatten else fest
    box = fest.getbbox()
    skala = anteil * kante / max(box[2] - box[0], box[3] - box[1])
    breite = max(1, round(voll.width * skala))
    klein = voll.resize((breite, breite), Image.LANCZOS)
    raus = Image.new("RGBA", (kante, kante), (0, 0, 0, 0))
    links = (kante - (box[2] - box[0]) * skala) / 2 - box[0] * skala
    oben = (kante - (box[3] - box[1]) * skala) / 2 - box[1] * skala
    raus.alpha_composite(klein, (round(links), round(oben)))

    # Deckkraft behalten, Farbe festlegen: das Motiv ist einfarbig, also darf
    # kein Zwischenschritt Farbkanäle verrechnen. Ohne das tragen einzeln
    # deckende Pixel nach dem Lanczos-Filter Farben, die ein Pixel neben der
    # Tinte liegen — sichtbar wird das nie, aber eine Vordergrundebene soll
    # exakt eine Farbe sein.
    if einfarbig:
        alpha = raus.getchannel("A")
        raus = Image.new("RGBA", (kante, kante), farbe + (0,))
        raus.putalpha(alpha)
    return raus


def icon(
    anteil: float = 0.72,
    rand: bool = True,
    schatten: bool = True,
    klein: bool = False,
) -> Image.Image:
    """Vollständiges Symbol: Verlaufsfläche plus Motiv, in 512 px.

    `rand=False` liefert eine randlose Fläche — für Maskable-Icons, Splash und
    Apple-Touch, wo das System selbst beschneidet.
    """
    s = round(512 * SS)
    dicke = RING_DICKE * (KLEIN_DICKE if klein else 1.0)
    blattskala = KLEIN_BLATT if klein else 1.0
    adern = not klein

    bild = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    maske = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(maske)
    if rand:
        md.rounded_rectangle([0, 0, s - 1, s - 1], radius=RADIUS * SS, fill=255)
    else:
        md.rectangle([0, 0, s, s], fill=255)
    bild.paste(flaeche(s).convert("RGBA"), (0, 0), maske)

    if rand:
        # Lichtkante: haucht dem Symbol Tiefe ein, ohne bunt zu werden.
        ImageDraw.Draw(bild).rounded_rectangle(
            [5 * SS, 5 * SS, s - 5 * SS, s - 5 * SS],
            radius=(RADIUS - 4) * SS,
            outline=(255, 255, 255, 58),
            width=2 * SS,
        )

    bild.alpha_composite(
        _einpassen(s, anteil, TINTE, dicke, blattskala, adern, schatten and not klein)
    )
    return bild


def speichern(
    bild: Image.Image,
    ziel: pathlib.Path,
    groesse: int,
    vollton: tuple[int, int, int] | None = None,
) -> None:
    """PNG schreiben; mit `vollton` bleibt eine einfarbige Fassung exakt einfarbig.

    Auch beim Verkleinern verrechnet Lanczos die Farbkanäle. Für Silhouetten
    (Badge, Vordergrund, Benachrichtigung) ist das unnötig: dort zählt nur die
    Deckkraft, die Farbe steht fest.
    """
    ziel.parent.mkdir(parents=True, exist_ok=True)
    klein = bild.resize((groesse, groesse), Image.LANCZOS)
    if vollton is not None:
        alpha = klein.getchannel("A")
        klein = Image.new("RGBA", (groesse, groesse), vollton + (0,))
        klein.putalpha(alpha)
    klein.save(ziel, "PNG", optimize=True)
    print(f"{ziel.relative_to(WURZEL)}  {groesse}x{groesse}")


def _f(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".")


def _hex(farbe: tuple[int, int, int]) -> str:
    return "#%02x%02x%02x" % farbe


def svg(rand: bool = True, klein: bool = False) -> str:
    """Dieselbe Geometrie als SVG — für icon.svg und favicon.svg."""
    dicke = RING_DICKE * (KLEIN_DICKE if klein else 1.0)
    blattskala = KLEIN_BLATT if klein else 1.0
    adern = not klein
    cx, cy = MITTE
    ring_radius = RING_AUSSEN - dicke / 2

    blaetter = [
        (
            cx + (x - cx) * blattskala,
            cy + (y - cy) * blattskala,
        )
        for x, y in _blatt_pfad()
    ]
    blatt_d = "M" + " L".join(f"{_f(x)} {_f(y)}" for x, y in blaetter) + " Z"

    teile = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">',
        "  <defs>",
        '    <linearGradient id="verlauf" x1="0" y1="0" x2="0.85" y2="1">',
        f'      <stop offset="0" stop-color="{_hex(ROTE_BETE)}"/>',
        f'      <stop offset="1" stop-color="{_hex(SAFRAN)}"/>',
        "    </linearGradient>",
    ]
    if adern:
        teile += [
            '    <mask id="ader" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">',
            '      <rect width="512" height="512" fill="#fff"/>',
        ]
        for punkte, faktor in _adern():
            skaliert = [
                (cx + (x - cx) * blattskala, cy + (y - cy) * blattskala) for x, y in punkte
            ]
            pfad = "M" + " L".join(f"{_f(x)} {_f(y)}" for x, y in skaliert)
            teile.append(
                f'      <path d="{pfad}" fill="none" stroke="#000" '
                f'stroke-width="{_f(ADER_DICKE * blattskala * faktor)}" stroke-linecap="round"/>'
            )
        teile.append("    </mask>")
    teile += ["  </defs>"]

    if rand:
        teile.append(f'  <rect width="512" height="512" rx="{_f(RADIUS)}" fill="url(#verlauf)"/>')
        teile.append(
            f'  <rect x="5" y="5" width="502" height="502" rx="{_f(RADIUS - 4)}" fill="none" '
            'stroke="#ffffff" stroke-opacity="0.23" stroke-width="2"/>'
        )
    else:
        teile.append('  <rect width="512" height="512" fill="url(#verlauf)"/>')

    schleier = ' mask="url(#ader)"' if adern else ""
    teile += [
        f"  <g fill=\"{_hex(TINTE)}\"{schleier}>",
        f'    <circle cx="{_f(cx)}" cy="{_f(cy)}" r="{_f(ring_radius)}" fill="none" '
        f'stroke="{_hex(TINTE)}" stroke-width="{_f(dicke)}"/>',
        f'    <path d="{blatt_d}" fill="{_hex(TINTE)}"/>',
        "  </g>",
        "</svg>",
    ]
    return "\n".join(teile) + "\n"


def main() -> None:
    # --- Web ---------------------------------------------------------------
    # Kleine Größen bekommen mehr Strich und weniger Blatt: bei 24 px muss der
    # Ring noch als Teller erkennbar sein.
    web = {
        "icon-192.png": (icon(anteil=0.72), 192),
        "icon-512.png": (icon(anteil=0.72), 512),
        "icon-maskable-192.png": (icon(anteil=0.62, rand=False, schatten=False), 192),
        "icon-maskable-512.png": (icon(anteil=0.62, rand=False, schatten=False), 512),
        "apple-touch-icon.png": (icon(anteil=0.66, rand=False), 180),
        "favicon-32.png": (icon(anteil=0.80, klein=True), 32),
        "favicon-16.png": (icon(anteil=0.84, klein=True), 16),
    }
    for name, (bild, groesse) in web.items():
        speichern(bild, PUBLIC / name, groesse)

    badge = _einpassen(
        round(512 * SS), 0.86, (255, 255, 255), RING_DICKE, 1.0, False, False
    )
    for name, groesse in (("badge-96.png", 96), ("badge-24.png", 24)):
        speichern(badge, PUBLIC / name, groesse, vollton=(255, 255, 255))

    (PUBLIC / "icon.svg").write_text(svg(), encoding="utf-8")
    (PUBLIC / "favicon.svg").write_text(svg(klein=True), encoding="utf-8")
    print("public/icon.svg, public/favicon.svg")

    # --- Desktop und Store -------------------------------------------------
    speichern(icon(anteil=0.72), DESKTOP / "icon.png", 512)
    speichern(icon(anteil=0.72), TWA / "store_icon.png", 512)

    # --- Manifest ----------------------------------------------------------
    manifest = {
        "name": "Mealplanner",
        "short_name": "Meal",
        "description": "Mealplanner — eigene App.",
        "start_url": "/",
        "scope": "/",
        "display": "standalone",
        "orientation": "portrait",
        "background_color": "#100a0e",
        "theme_color": "#100a0e",
        "lang": "de",
        "categories": ["food", "lifestyle"],
        "icons": [
            {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
            {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
            {"src": "/icon-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable"},
            {"src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
            {"src": "/apple-touch-icon.png", "sizes": "180x180", "type": "image/png"},
        ],
        "_hinweis": "Akzent dieser App: #ff6b9d (dunkel) / #a81d55 (hell) — steht in src/styles/koch.css",
    }
    (PUBLIC / "manifest.webmanifest").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    print("public/manifest.webmanifest")

    # --- Android ------------------------------------------------------------
    # 48 dp Launcher, 108 dp Adaptive Icon (72 dp sichtbar), 24 dp
    # Benachrichtigung, 300 dp Splash.
    rund = icon(anteil=0.72)
    randlos = icon(anteil=0.62, rand=False, schatten=False)
    vordergrund = _einpassen(round(512 * SS), 0.62, TINTE, RING_DICKE, 1.0, False, False)
    einfarbig = _einpassen(round(512 * SS), 0.62, (255, 255, 255), RING_DICKE, 1.0, False, False)
    benachrichtigung = _einpassen(round(512 * SS), 0.88, (255, 255, 255), RING_DICKE, 1.0, False, False)
    splash = icon(anteil=0.74)
    grund = flaeche(round(512 * SS)).convert("RGBA")  # randlos: der Launcher beschneidet

    for dichte, faktor in DICHTEN.items():
        speichern(rund, RES / f"mipmap-{dichte}" / "ic_launcher.png", round(48 * faktor))
        speichern(randlos, RES / f"mipmap-{dichte}" / "ic_maskable.png", round(48 * faktor))
        speichern(
            vordergrund,
            RES / f"mipmap-{dichte}" / "ic_foreground.png",
            round(108 * faktor),
            vollton=TINTE,
        )
        speichern(
            einfarbig,
            RES / f"mipmap-{dichte}" / "ic_monochrome.png",
            round(108 * faktor),
            vollton=(255, 255, 255),
        )
        speichern(grund, RES / f"mipmap-{dichte}" / "ic_background.png", round(108 * faktor))
        speichern(splash, RES / f"drawable-{dichte}" / "splash.png", round(300 * faktor))
        speichern(
            benachrichtigung,
            RES / f"drawable-{dichte}" / "ic_notification_icon.png",
            round(24 * faktor),
            vollton=(255, 255, 255),
        )

    # Adaptive Icon: alle drei Ebenen entstehen aus derselben Geometrie. Der
    # Grund ist eine PNG-Ebene und kein XML-Verlauf, damit Launcher-Symbol und
    # Web-Symbol nachweislich dieselben Farben tragen.
    adaptive = [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<adaptive-icon xmlns:android=\"http://schemas.android.com/apk/res/android\">",
        '    <background android:drawable="@mipmap/ic_background" />',
        '    <foreground android:drawable="@mipmap/ic_foreground" />',
        '    <monochrome android:drawable="@mipmap/ic_monochrome" />',
        "</adaptive-icon>",
    ]
    ziel = RES / "mipmap-anydpi-v26" / "ic_launcher.xml"
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_text("\n".join(adaptive) + "\n", encoding="utf-8")
    print(f"{ziel.relative_to(WURZEL)}")

    farben = [
        '<?xml version="1.0" encoding="utf-8"?>',
        "<resources>",
        f'    <color name="shortcut_background">{_hex((0x10, 0x0A, 0x0E))}</color>',
        f'    <color name="ic_launcher_background">{_hex(ROTE_BETE)}</color>',
        "</resources>",
    ]
    ziel = RES / "values" / "colors.xml"
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_text("\n".join(farben) + "\n", encoding="utf-8")
    print(f"{ziel.relative_to(WURZEL)}")

    print("Symbole gebaut")


if __name__ == "__main__":
    main()

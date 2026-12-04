"""
Converte i testi del lockup ("SC" e "SAVERIO CORNACCHIA") in tracciati SVG (<path>),
così assets/logo-lockup.svg non dipende da nessun font installato.

Come si esegue (dalla cartella del progetto):
    python tools/text_to_paths.py

Pacchetti esterni richiesti (solo per questo script, il sito non li usa):
    python -m pip install --user fonttools brotli
    - fonttools: legge i file dei font ed estrae il contorno di ogni lettera
    - brotli:    serve a fonttools per aprire i file .woff2 (sono compressi con Brotli)

Lo script legge i font Inter già presenti in assets/fonts/ e riscrive in
assets/logo-lockup.svg solo la parte compresa tra i marcatori
<!-- testo:inizio --> e <!-- testo:fine -->. Il resto del file non viene toccato.
"""

from pathlib import Path
import re

from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

ROOT = Path(__file__).resolve().parent.parent
LOCKUP = ROOT / "assets" / "logo-lockup.svg"
FONTS = ROOT / "assets" / "fonts"

# Ogni riga: file del font, testo, dimensione (unità SVG), x di partenza,
# linea di base y, spaziatura extra tra le lettere. Valori presi dal lockup originale.
TEXTS = [
    ("Inter-Medium.woff2", "SC", 74, 158, 80, 0),
    ("Inter-Regular.woff2", "SAVERIO CORNACCHIA", 14.5, 162, 108, 4),
]


def fmt(value):
    """Due decimali bastano a questa scala e tengono il file leggero."""
    text = f"{value:.2f}".rstrip("0").rstrip(".")
    return "0" if text == "-0" else text


def text_to_path(font_file, text, size, x, baseline, spacing):
    """Restituisce il dato 'd' di un unico <path> con tutte le lettere del testo."""
    font = TTFont(FONTS / font_file)
    glyph_set = font.getGlyphSet()
    cmap = font.getBestCmap()
    scale = size / font["head"].unitsPerEm

    pen = SVGPathPen(glyph_set, ntos=fmt)
    cursor = x
    for char in text:
        name = cmap[ord(char)]
        # Nel font l'asse y va verso l'alto, in SVG verso il basso: per questo -scale.
        glyph_set[name].draw(TransformPen(pen, (scale, 0, 0, -scale, cursor, baseline)))
        # Avanzamento della lettera + spaziatura, come fa letter-spacing in SVG.
        # La crenatura (kerning) è ignorata: su queste maiuscole la differenza è trascurabile.
        cursor += glyph_set[name].width * scale + spacing
    return pen.getCommands(), cursor


def main():
    lines = []
    for font_file, text, size, x, baseline, spacing in TEXTS:
        d, end = text_to_path(font_file, text, size, x, baseline, spacing)
        lines.append(f'  <!-- "{text}" in Inter, convertito in tracciato -->')
        lines.append(f'  <path d="{d}"/>')
        print(f"{text!r}: da x={x} a x={fmt(end - spacing)}")

    block = "<!-- testo:inizio -->\n" + "\n".join(lines) + "\n  <!-- testo:fine -->"
    svg = LOCKUP.read_text(encoding="utf-8")
    new_svg, count = re.subn(r"<!-- testo:inizio -->.*?<!-- testo:fine -->", block, svg, flags=re.S)
    if count != 1:
        raise SystemExit("Marcatori <!-- testo:inizio --> / <!-- testo:fine --> non trovati nel lockup.")
    LOCKUP.write_text(new_svg, encoding="utf-8")
    print(f"Aggiornato {LOCKUP.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

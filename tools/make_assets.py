"""
Genera dal logo le icone del sito e l'immagine di anteprima per i social.

Come si esegue (dalla cartella del progetto):
    python tools/make_assets.py

Nessun pacchetto esterno: solo la libreria standard di Python più Microsoft Edge,
già installato su Windows. Edge viene avviato "headless" (senza finestra) e disegna
gli SVG su un canvas della misura esatta; i PNG tornano a Python come testo base64.

File prodotti (vanno committati: il sito usa solo questi, non lo script):
    assets/favicon/favicon.svg            icona del tab, chiara o scura secondo il tema
    assets/favicon/favicon-16.png         sagoma disegnata a mano pixel per pixel (PIXELS_16)
    assets/favicon/favicon-32.png         sagoma piena per tab e segnalibri
    assets/favicon/apple-touch-icon.png   180×180, icona sulla schermata Home di iPhone
    assets/favicon/icon-192.png           Android e site.webmanifest
    assets/favicon/icon-512.png           Android (schermata di avvio) e site.webmanifest
    assets/favicon/site.webmanifest       descrive le icone ai telefoni
    assets/og-image.png                   1200×630, anteprima su WhatsApp, LinkedIn, ecc.
"""

from pathlib import Path
import base64
import html
import struct
import zlib
import json
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"
FAVICON = ASSETS / "favicon"

# Stessi valori di --ink e --paper in css/base.css
INK = "#0B0B0B"
PAPER = "#F3F3F3"

EDGE_PATHS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
]

# Ogni immagine: nome file, larghezza, altezza, quale SVG, margine (frazione del lato corto),
# angoli arrotondati dello sfondo (frazione del lato), larghezza della zona centrale in cui
# il disegno deve stare (None = tutta l'immagine). Lo sfondo è sempre --paper, così
# l'icona si vede sia sui tab chiari sia su quelli scuri.
JOBS = [
    ("favicon/favicon-32.png", 32, 32, "silhouette", 0.08, 0.2, None),
    # iOS arrotonda da solo gli angoli e non accetta trasparenze: quadrato pieno.
    ("favicon/apple-touch-icon.png", 180, 180, "logo", 0.16, 0, None),
    ("favicon/icon-192.png", 192, 192, "logo", 0.16, 0, None),
    ("favicon/icon-512.png", 512, 512, "logo", 0.16, 0, None),
    # WhatsApp a volte ritaglia l'anteprima in un quadrato centrale 630×630:
    # il lockup intero sta dentro quel quadrato, così non viene mai tagliato.
    ("og-image.png", 1200, 630, "lockup", 0.08, 0, 630),
]


# Favicon da 16 px disegnata a mano, un carattere per pixel: "#" = inchiostro, "." = sfondo,
# " " = trasparente (gli angoli, per arrotondare il quadrato). Ridotto in automatico,
# a questa misura il logo diventa sgranato: qui ogni bordo cade esattamente su un pixel.
# Sagoma semplificata della cornacchia, senza tagli, occhio né barra.
PIXELS_16 = [
    " .............. ",
    "........##......",
    ".......####.....",
    "......#######...",
    "......#####.....",
    ".....######.....",
    ".....######.....",
    "....#######.....",
    "....######......",
    "...######.......",
    "...#####........",
    "...####.........",
    "..###...........",
    "..###...........",
    "..##............",
    " .............. ",
]


def hex_to_rgba(color):
    return bytes.fromhex(color[1:]) + b"\xff"


def pixel_png(rows):
    """Scrive un PNG con la sola libreria standard: intestazione, dati compressi con zlib, fine."""
    palette = {"#": hex_to_rgba(INK), ".": hex_to_rgba(PAPER), " ": b"\x00\x00\x00\x00"}
    width, height = len(rows[0]), len(rows)
    # ogni riga del PNG inizia con un byte "filtro" (0 = nessuno), poi 4 byte per pixel
    raw = b"".join(b"\x00" + b"".join(palette[c] for c in row) for row in rows)

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)  # 8 bit per canale, RGBA
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header)
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def ink(svg):
    """currentColor in un'immagine diventerebbe nero di default: fissiamo il colore esatto."""
    return svg.replace('fill="currentColor"', f'fill="{INK}"', 1)


def silhouette(svg):
    """Sagoma senza tagli, occhio e barra: a 16-32 pixel i tagli larghi mezzo pixel
    diventerebbero una macchia grigia e la barra una lineetta sottile che disturba.
    Togliamo la maschera e il rettangolo della barra."""
    result = svg.replace(' mask="url(#logo-cuts)"', "")
    # la barra è l'unico <rect> fuori dalla maschera, preceduto dal suo commento
    result, bars = re.subn(r"\s*<!-- barra orizzontale.*?-->\s*<rect [^>]*/>", "", result, flags=re.S)
    if result == svg or bars != 1:
        raise SystemExit("Maschera o barra non trovate in logo.svg: lo script va aggiornato.")
    return result


def favicon_svg(svg):
    """L'icona SVG del tab: nera sui temi chiari, chiara sui temi scuri."""
    style = (
        "<style>svg { fill: %s } @media (prefers-color-scheme: dark) { svg { fill: %s } }</style>"
        % (INK, PAPER)
    )
    svg = svg.replace(' fill="currentColor"', "", 1)
    # Il commento copiato da logo.svg parla di currentColor: qui il colore lo decide lo <style>
    svg = svg.replace("(fill = currentColor)", "(colore deciso dallo <style> qui sopra)")
    return re.sub(r"(<svg[^>]*>)", r"\1\n  " + style, svg, count=1)


def data_url(svg):
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode("utf-8")).decode("ascii")


def render_page(sources):
    """Pagina temporanea: disegna ogni immagine su un canvas e scrive i PNG nel DOM."""
    jobs = [
        {"name": name, "w": w, "h": h, "src": sources[kind], "pad": pad, "round": rnd, "area": area or w}
        for name, w, h, kind, pad, rnd, area in JOBS
    ]
    script = """
    const jobs = %s;
    const out = {};
    (async () => {
      for (const job of jobs) {
        const image = new Image();
        image.src = job.src;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = job.w;
        canvas.height = job.h;
        const ctx = canvas.getContext('2d');
        // Sfondo chiaro, eventualmente con angoli arrotondati
        ctx.fillStyle = '%s';
        ctx.beginPath();
        ctx.roundRect(0, 0, job.w, job.h, Math.min(job.w, job.h) * job.round);
        ctx.fill();
        // Il disegno entra nella zona centrale larga job.area, dentro il margine, senza deformarsi
        const pad = Math.min(job.w, job.h) * job.pad;
        const scale = Math.min((job.area - 2 * pad) / image.naturalWidth, (job.h - 2 * pad) / image.naturalHeight);
        const w = image.naturalWidth * scale;
        const h = image.naturalHeight * scale;
        ctx.drawImage(image, (job.w - w) / 2, (job.h - h) / 2, w, h);
        out[job.name] = canvas.toDataURL('image/png');
      }
      document.getElementById('out').textContent = JSON.stringify(out);
    })().catch((error) => { document.getElementById('out').textContent = 'ERROR ' + error; });
    """ % (json.dumps(jobs), PAPER)
    return f'<!DOCTYPE html><meta charset="utf-8"><pre id="out"></pre><script>{script}</script>'


def find_edge():
    for path in EDGE_PATHS:
        if Path(path).exists():
            return path
    found = shutil.which("msedge")
    if not found:
        raise SystemExit("Microsoft Edge non trovato.")
    return found


def run_edge(page_html):
    with tempfile.TemporaryDirectory() as temp:
        page = Path(temp) / "render.html"
        page.write_text(page_html, encoding="utf-8")
        result = subprocess.run(
            [
                find_edge(),
                "--headless",
                "--disable-gpu",
                # profilo separato: non tocca l'Edge che usi tutti i giorni
                f"--user-data-dir={Path(temp) / 'profile'}",
                # tempo massimo concesso alla pagina per finire i disegni
                "--virtual-time-budget=15000",
                # stampa l'HTML finale: lì dentro ci sono i PNG
                "--dump-dom",
                page.as_uri(),
            ],
            capture_output=True,
            text=True,
            encoding="utf-8",
            timeout=120,
        )
    match = re.search(r'<pre id="out">(.*?)</pre>', result.stdout, flags=re.S)
    text = html.unescape(match.group(1)) if match else ""
    if not text.startswith("{"):
        raise SystemExit(f"Edge non ha prodotto le immagini: {text or result.stderr[-500:]}")
    return json.loads(text)


def write_manifest():
    # Gli indirizzi nel manifest sono relativi al manifest stesso (assets/favicon/)
    manifest = {
        "name": "Saverio Cornacchia · Murmuration",
        "short_name": "Murmuration",
        "start_url": "../../",
        "scope": "../../",
        "display": "standalone",
        "background_color": PAPER,
        "theme_color": PAPER,
        "icons": [
            {"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
            {"src": "icon-512.png", "sizes": "512x512", "type": "image/png"},
        ],
    }
    path = FAVICON / "site.webmanifest"
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path


def main():
    logo = (ASSETS / "logo.svg").read_text(encoding="utf-8")
    lockup = (ASSETS / "logo-lockup.svg").read_text(encoding="utf-8")
    FAVICON.mkdir(exist_ok=True)

    written = [FAVICON / "favicon.svg", FAVICON / "favicon-16.png"]
    written[0].write_text(favicon_svg(logo), encoding="utf-8")
    written[1].write_bytes(pixel_png(PIXELS_16))

    sources = {
        "logo": data_url(ink(logo)),
        "silhouette": data_url(ink(silhouette(logo))),
        "lockup": data_url(ink(lockup)),
    }
    for name, url in run_edge(render_page(sources)).items():
        path = ASSETS / name
        path.write_bytes(base64.b64decode(url.split(",", 1)[1]))
        written.append(path)

    written.append(write_manifest())
    for path in written:
        print(f"{path.relative_to(ROOT).as_posix():40} {path.stat().st_size:>7} byte")


if __name__ == "__main__":
    main()

"""
Genera dal logo le icone del sito e l'immagine di anteprima per i social.

Come si esegue (dalla cartella del progetto):
    python tools/make_assets.py

Nessun pacchetto esterno: solo la libreria standard di Python più Microsoft Edge,
già installato su Windows. Edge viene avviato "headless" (senza finestra) e disegna
gli SVG su un canvas della misura esatta; i PNG tornano a Python come testo base64.

File prodotti (vanno committati: il sito usa solo questi, non lo script):
    assets/favicon/favicon.svg            icona del tab, chiara o scura secondo il tema
    assets/favicon/favicon-16.png         sagoma piena per tab piccoli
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
# angoli arrotondati dello sfondo (frazione del lato). Lo sfondo è sempre --paper, così
# l'icona si vede sia sui tab chiari sia su quelli scuri.
JOBS = [
    ("favicon/favicon-16.png", 16, 16, "silhouette", 0.06, 0.2),
    ("favicon/favicon-32.png", 32, 32, "silhouette", 0.08, 0.2),
    # iOS arrotonda da solo gli angoli e non accetta trasparenze: quadrato pieno.
    ("favicon/apple-touch-icon.png", 180, 180, "logo", 0.16, 0),
    ("favicon/icon-192.png", 192, 192, "logo", 0.16, 0),
    ("favicon/icon-512.png", 512, 512, "logo", 0.16, 0),
    ("og-image.png", 1200, 630, "lockup", 0.24, 0),
]


def ink(svg):
    """currentColor in un'immagine diventerebbe nero di default: fissiamo il colore esatto."""
    return svg.replace('fill="currentColor"', f'fill="{INK}"', 1)


def silhouette(svg):
    """Sagoma senza tagli né occhio: a 16-32 pixel i tagli larghi mezzo pixel
    diventerebbero solo una macchia grigia. Basta togliere la maschera."""
    result = svg.replace(' mask="url(#logo-cuts)"', "")
    if result == svg:
        raise SystemExit("Maschera non trovata in logo.svg: lo script va aggiornato.")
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
        {"name": name, "w": w, "h": h, "src": sources[kind], "pad": pad, "round": rnd}
        for name, w, h, kind, pad, rnd in JOBS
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
        // Il disegno entra nello spazio libero dentro il margine, senza deformarsi
        const pad = Math.min(job.w, job.h) * job.pad;
        const scale = Math.min((job.w - 2 * pad) / image.naturalWidth, (job.h - 2 * pad) / image.naturalHeight);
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

    written = [FAVICON / "favicon.svg"]
    written[0].write_text(favicon_svg(logo), encoding="utf-8")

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

# CLAUDE.md, Murmuration

## Progetto
Murmuration è il sito hub personale di Saverio, pubblicato su GitHub Pages.
- Indirizzo del sito: https://saveriocornacchia-design.github.io/ (sito "utente", alla radice, senza cartella).
- Repo GitHub: `saveriocornacchia-design/saveriocornacchia-design.github.io`. La cartella sul PC resta `murmuration/`.
- "Murmuration" è il nome del progetto. Il sito porta il nome di Saverio: `<title>`, `og:title` e `og:site_name` sono "Saverio Cornacchia".
- Gli indirizzi completi (canonical, `og:url`, `og:image`) partono da https://saveriocornacchia-design.github.io/.

Esperienza utente:
1. All'apertura il logo (cornacchia sfaccettata + monogramma SC, monocromo, `assets/logo.svg`) è fermo e leggibile.
2. Dopo circa 1,5 s il logo esplode in centinaia di cornacchie stilizzate che volano in modo organico (algoritmo boids), alternando calma e scatti.
3. A intervalli lo stormo ricompone il logo in grande, lo tiene qualche secondo, poi lo rimpicciolisce fino al logo fermo; dopo una pausa il ciclo riparte. Il ciclo procede solo a tempo: mouse e dito non agiscono sullo stormo (la fuga dal puntatore è stata provata e tolta nella Fase 4, issue #5).
4. Allo scroll lo stormo si dissolve e appare la galleria dei progetti personali, con card animate.

Il proprietario è principiante: lavorare a fasi, spiegare in italiano cosa si fa e perché, mostrare ogni comando, fermarsi e aspettare "avanti" prima della fase successiva.
Spiegare solo i comandi non ancora usati in questo progetto; per quelli già usati basta elencarli.

## Stack e vincoli tecnici
- HTML, CSS e JavaScript puri. Nessun framework, nessun npm, nessun build step, nessuna libreria da CDN.
- Moduli ES nativi: `<script type="module" src="js/main.js">`, con `import`/`export` tra i file.
- Canvas 2D. Passare a WebGL **solo** se un benchmark misura meno di 50 fps con 800 boid, e documentare la misura nella PR.
- Obiettivo: 60 fps su smartphone di fascia media.
- Rispettare `prefers-reduced-motion`: niente stormo animato, logo mostrato statico, transizioni ridotte al minimo.
- Palette monocroma coerente col logo, con un solo colore d'accento definito nella variabile CSS `--accent` in `css/base.css`. Il colore lo sceglie Saverio: non inventarlo.

## Struttura delle cartelle
```
murmuration/              # cartella sul PC; su GitHub il repo è saveriocornacchia-design.github.io
├── index.html            # pagina unica: hero con canvas + galleria
├── CLAUDE.md             # questo file
├── README.md             # presentazione del repo (inglese)
├── css/
│   ├── base.css          # variabili (palette, --accent), reset, tipografia, hero
│   └── gallery.css       # griglia e card della galleria
├── js/
│   ├── main.js           # punto di ingresso: avvia e collega i moduli
│   ├── config.js         # parametri numerici (n. boid, velocità, raggi, tempi)
│   ├── boids.js          # motore dello stormo (regole + griglia spaziale)
│   ├── rhythm.js         # ritmo calma/scatto e punto guida che tiene unito lo stormo
│   ├── renderer.js       # disegno delle cornacchie: sagoma, battito d'ali, profondità
│   ├── debug.js          # pannello ?debug: fps e misure dei criteri di accettazione
│   ├── logo-target.js    # campiona i punti target dal logo SVG
│   ├── formation.js      # ciclo logo ↔ stormo: macchina a stati (quando esplodere, volare, tornare)
│   ├── gather.js         # ritorno al logo: logo grande, punti assegnati, forza arrive e aggancio
│   ├── scroll.js         # dissolvenza dello stormo allo scroll
│   └── gallery.js        # animazioni delle card (IntersectionObserver)
├── data/
│   └── projects.js       # elenco dei progetti mostrati in galleria
├── assets/
│   ├── logo.svg          # fornito da Saverio, non modificarlo
│   ├── logo-lockup.svg   # cornacchia + monogramma + nome, testo in tracciati (tools/text_to_paths.py)
│   ├── fonts/            # Inter Regular e Medium in woff2 + licenza OFL, ospitati in locale
│   ├── favicon/          # icone generate dal logo + site.webmanifest
│   ├── og-image.png      # anteprima 1200×630 per WhatsApp/LinkedIn
│   └── screenshots/      # immagini dei progetti
└── tools/                # script usati una tantum per generare asset (non usati dal sito)
```

## Convenzioni di codice
- Un file = una responsabilità. Se un file supera circa 200 righe, valutare di dividerlo.
- Commenti nel codice **in italiano**: spiegare il perché, non solo il cosa.
- Testi visibili nel sito (titoli, descrizioni, alt text, aria-label) **in inglese**.
- `const`/`let`, mai `var`. Nomi di variabili e funzioni in inglese, camelCase.
- I numeri "magici" vanno in `js/config.js`, non sparsi nel codice.
- Performance: niente allocazioni dentro il loop di animazione, una sola chiamata a `requestAnimationFrame`, canvas scalato per `devicePixelRatio` con un limite massimo, animazione in pausa quando la pagina non è visibile.
- CSS: variabili per colori e spaziature, approccio mobile-first, preferire `transform`/`opacity` per le animazioni.

### Strumenti per generare asset
- Per generare asset statici (favicon PNG, `og-image.png`) è ammesso uno strumento usato una sola volta, preferibilmente uno script Python nella cartella `tools/`.
- I file generati vengono committati: il sito usa solo il risultato e non dipende mai dallo script, né in locale né su GitHub Pages.
- Preferire la libreria standard di Python. Se serve un pacchetto esterno, dichiararlo in cima allo script e spiegarlo a Saverio prima di installarlo.
- Lo script va commentato in italiano e deve indicare in cima come si esegue.
- Prima di usare uno strumento, spiegare a Saverio quale si usa e perché.

## Come testare in locale
I moduli ES non funzionano aprendo `index.html` con un doppio clic (protocollo `file://`), quindi serve sempre un server statico:
```
python -m http.server 8000 --bind 127.0.0.1
```
Poi aprire http://localhost:8000. Per fermare il server: `Ctrl+C` nel terminale.
`--bind 127.0.0.1` rende il server raggiungibile solo da questo PC: senza, sarebbe aperto a tutta la rete Wi-Fi e Windows chiederebbe di aprire il firewall.

- Contatore fps: aggiungere `?debug` all'URL (http://localhost:8000/?debug).
- Mobile: DevTools di Chrome (F12) → icona dispositivo → profilo "Mid-tier mobile" con CPU throttling 4×.
- Telefono vero: solo sul sito online, dopo la pubblicazione su GitHub Pages. Il server locale non si apre alla rete Wi-Fi.
- Ciclo del logo più frequente per le prove: `?debug&flight=3` (volo libero di 3 s invece di 15-25 s).
- Reduced motion: DevTools → Rendering → "Emulate CSS prefers-reduced-motion: reduce".
- Prima di ogni PR: nessun errore nella Console.

## Regole git
- `main` è sempre funzionante. Dopo la Fase 0 niente commit diretti su `main`.
- Un ramo per fase, con nome `fase-N-descrizione` (es. `fase-2-logo`).
- Nel ramo: commit piccoli e frequenti, uno per ogni passo funzionante, con messaggi in italiano (es. `Aggiunge favicon generate dal logo`).
- Dopo ogni commit nel ramo, subito `git push` come copia di sicurezza.
- Punti aperti, idee rimandate e difetti residui si registrano come issue su GitHub (`gh issue create`), non solo in chat.
- Il merge squash unisce tutti i commit del ramo in **un solo commit per fase** su `main`, con titolo `Fase N: descrizione breve`.
- Flusso:
  1. `git switch -c fase-N-nome`
  2. per ogni passo funzionante: `git add <file>` → `git commit -m "..."`
  3. `git push -u origin fase-N-nome`
  4. `gh pr create --base main --title "Fase N: ..." --body "..."`
  5. `gh pr merge --squash --delete-branch`
  6. `git switch main` → `git pull`
- Mai `git push --force`, mai riscrivere la storia di `main`.
  - **Unica eccezione, già avvenuta (4 dicembre 2026), approvata da Saverio:** il commit della Fase 1 (`5d459d9`) era firmato con l'email personale, perché il merge squash lo crea GitHub con l'email principale dell'account. L'autore è stato corretto con `git commit --amend --author=…` (nuovo hash `cc9fb23`) e pubblicato con `git push --force-with-lease=main:5d459d9 origin main`. Non è un precedente: ogni nuova riscrittura richiede di nuovo un'approvazione esplicita.
- Email dei commit: quella noreply di GitHub, impostata solo per questo repo.
- **I merge fatti con gh su GitHub usano l'email dell'account: tenere sempre attiva l'opzione "Keep my email addresses private"** (Settings → Emails), insieme a "Block command line pushes that expose my email".
- **Prima di ogni merge verificare con `git log --format='%h %ae'` che compaiano solo email noreply.**

## Privacy
- La galleria mostra **solo screenshot e descrizione** dei progetti.
- **Nessun link** ad app che contengono dati personali o di famiglia.
- Gli screenshot non devono mostrare nomi, email, numeri di telefono, indirizzi, foto di persone o dati reali: usare dati finti o oscurarli.
- Nel repo **mai** chiavi API, token, file `.env` o dati personali. Il sito è statico e non ne ha bisogno.
- Prima di ogni commit controllare con `git status` e `git diff --staged` cosa si sta per pubblicare.

## Accessibilità
- Ogni immagine ha un `alt` descrittivo in inglese. Le immagini solo decorative hanno `alt=""`.
- Il canvas è decorativo (`aria-hidden="true"`). Il contenuto equivalente (nome, logo, titolo `<h1>`) è nell'HTML.
- Navigazione da tastiera:
  - link "Skip to projects" come primo elemento focalizzabile;
  - card raggiungibili con Tab, in ordine logico;
  - focus sempre visibile (`:focus-visible`), mai `outline: none` senza un'alternativa;
  - l'animazione non blocca lo scroll né il focus.
- Progressive enhancement: la galleria è HTML semantico (`<main>`, `<section>`, `<article>`, `<h2>`) leggibile anche se il canvas non si carica, se JavaScript fallisce o se Canvas non è supportato. Le animazioni si aggiungono sopra, non sono indispensabili.
- Contrasto del testo almeno WCAG AA (4.5:1), anche con il colore d'accento.
- `prefers-reduced-motion` rispettato ovunque, galleria compresa.

## Cose da NON fare
- Non aggiungere framework, librerie, npm, bundler o file `package.json`.
- Non caricare script o font da CDN esterni.
- Non rendere il sito dipendente dagli script in `tools/`.
- Non passare a WebGL senza una misura che lo giustifichi.
- Non creare file monolitici che mescolano più responsabilità.
- Non scrivere testi del sito in italiano né commenti in inglese.
- Non modificare `assets/logo.svg`.
- Non scegliere il colore d'accento al posto di Saverio.
- Non inserire link ad app con dati personali o di famiglia.
- Non committare direttamente su `main` e non fare force-push.
- Non salvare bozze (es. modifiche a CLAUDE.md) senza approvazione esplicita.
- Se trovi modifiche che non hai fatto tu, fermati e chiedi prima di sovrascriverle o ripristinarle.
- Non passare alla fase successiva senza il "avanti" di Saverio.

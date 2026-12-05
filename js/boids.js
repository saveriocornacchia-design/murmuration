// boids.js: il motore dello stormo. Solo simulazione: posizioni e velocità, niente disegno.
//
// Ogni cornacchia segue tre regole guardando soltanto le vicine (Craig Reynolds, 1986):
//   separazione  → non urtare chi è troppo vicino
//   allineamento → volare nella stessa direzione dei vicini
//   coesione     → avvicinarsi al centro dei vicini
// In più sente un debole richiamo verso il punto guida (rhythm.js) e sterza via dai bordi.
//
// Prestazioni: tutti i dati stanno in array tipizzati creati una volta sola, così nel loop
// non si crea nessun oggetto nuovo (niente pause del garbage collector = niente scatti).

import { CONFIG } from './config.js';

const B = CONFIG.boids;
// Spazio personale proporzionale alla misura della cornacchia: se cambia crow.size, cambia anche lui.
const SEPARATION_RADIUS = CONFIG.crow.size * B.separationFactor;
const SEPARATION_R2 = SEPARATION_RADIUS ** 2; // confrontiamo distanze al quadrato: niente radici
const ALIGNMENT_R2 = B.alignmentRadius ** 2;
const COHESION_R2 = B.cohesionRadius ** 2;
// Metà del campo visivo in radianti, trasformata in coseno una volta sola.
const VIEW_COS = Math.cos((B.viewAngle / 2) * (Math.PI / 180));

// "Uscite" della funzione steer(): due variabili riusate invece di restituire un oggetto nuovo.
let steerX = 0;
let steerY = 0;
// Cresce di 1 a ogni frame (da 0 a 15): cambia da dove parte, e in che verso gira,
// la ricerca delle vicine in computeSteering.
let scanOffset = 0;
// Le 8 celle intorno alla propria, in ordine circolare (in senso orario partendo da in alto a sinistra).
const RING_X = new Int8Array([-1, 0, 1, 1, 1, 0, -1, -1]);
const RING_Y = new Int8Array([-1, -1, -1, 0, 1, 1, 1, 0]);

/** Crea lo stormo: count cornacchie sparse nello spazio, già orientate più o meno insieme. */
export function createFlock(count, width, height) {
  const flock = {
    count,
    width: 0,
    height: 0,
    x: new Float32Array(count),
    y: new Float32Array(count),
    vx: new Float32Array(count),
    vy: new Float32Array(count),
    ax: new Float32Array(count), // accelerazione calcolata in questo frame
    ay: new Float32Array(count),
    // Velocità preferita di ognuna rispetto a quella dello stormo (es. 0.85 … 1.15)
    speedFactor: new Float32Array(count),
    // 1 = agganciata al suo punto del logo (formation.js): integrateFlock non la muove.
    locked: new Uint8Array(count),
    // Griglia spaziale: lo schermo è diviso in celle grandi quanto il raggio di vista.
    // Per trovare le vicine basta guardare la propria cella e le 8 intorno.
    cellSize: Math.max(SEPARATION_RADIUS, B.alignmentRadius, B.cohesionRadius),
    cols: 0,
    rows: 0,
    // Spostamento della griglia, estratto a caso a ogni frame (vedi computeFlockForces).
    gridX: 0,
    gridY: 0,
    freeRadius: 0, // calcolato in resizeFlock
    cellHead: new Int32Array(0), // per ogni cella: la prima cornacchia (-1 = vuota)
    next: new Int32Array(count), // per ogni cornacchia: la successiva nella stessa cella
    // Misure per il pannello ?debug (criteri di accettazione)
    stats: { polarization: 0, isolated: 0, escapes: 0 },
  };
  resizeFlock(flock, width, height);

  // Partenza con una direzione comune più un po' di disordine: è già un gruppo, non un caos.
  const margin = edgeMargin(flock);
  const heading = Math.random() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    flock.x[i] = margin + Math.random() * (width - 2 * margin);
    flock.y[i] = margin + Math.random() * (height - 2 * margin);
    flock.speedFactor[i] = 1 + (Math.random() * 2 - 1) * B.speedVariation;
    const angle = heading + (Math.random() - 0.5);
    flock.vx[i] = Math.cos(angle) * B.minSpeed;
    flock.vy[i] = Math.sin(angle) * B.minSpeed;
  }
  return flock;
}

/** Adatta lo stormo a una nuova misura dello schermo (resize, rotazione del telefono). */
export function resizeFlock(flock, width, height) {
  flock.width = width;
  flock.height = height;
  // Una colonna e una riga in più: la griglia spostata (gridX, gridY) deve coprire tutto lo schermo.
  flock.cols = Math.ceil(width / flock.cellSize) + 1;
  flock.rows = Math.ceil(height / flock.cellSize) + 1;
  // Raggio della zona libera intorno al punto guida, proporzionale al lato corto dello schermo.
  flock.freeRadius = CONFIG.leader.freeRadiusRatio * Math.min(width, height);
  // Si alloca solo qui (raramente), mai dentro il loop di animazione.
  if (flock.cellHead.length < flock.cols * flock.rows) {
    flock.cellHead = new Int32Array(flock.cols * flock.rows);
  }
  // Chi è rimasto fuori dal nuovo schermo viene riportato dentro (criterio 2).
  for (let i = 0; i < flock.count; i++) {
    flock.x[i] = Math.min(Math.max(flock.x[i], 0), width);
    flock.y[i] = Math.min(Math.max(flock.y[i], 0), height);
  }
}

// L'avanzamento di un frame è diviso in due funzioni, chiamate da main.js una dopo l'altra:
//   1. computeFlockForces → le accelerazioni delle tre regole (in flock.ax, flock.ay);
//   2. integrateFlock     → applica le accelerazioni e sposta le cornacchie.
// In mezzo altri moduli (per esempio il ritorno al logo) possono aggiungere le loro forze a ax e ay.
// Prima calcoliamo tutte le accelerazioni, poi muoviamo tutti insieme:
// così ogni cornacchia vede le altre nello stesso istante, non a metà aggiornamento.

/**
 * Calcola le accelerazioni dello stormo, senza ancora muovere nessuno.
 * guide: { x, y, maxSpeed } — il punto guida e la velocità massima decisa dal ritmo.
 */
export function computeFlockForces(flock, guide) {
  // Ogni frame la griglia si sposta di un tratto casuale (meno di una cella). Perché: con celle
  // fisse il logo cade sulle celle in modo asimmetrico (es. una cella piena a sinistra e una quasi
  // vuota a destra) e nel logo appena esploso questo spingeva lo stormo sempre dallo stesso lato.
  flock.gridX = Math.random() * flock.cellSize;
  flock.gridY = Math.random() * flock.cellSize;
  buildGrid(flock);
  scanOffset = (scanOffset + 1) % 16; // resta piccolo anche dopo ore di animazione
  let isolated = 0;
  for (let i = 0; i < flock.count; i++) {
    if (computeSteering(flock, i, guide) === 0) isolated++;
  }
  flock.stats.isolated = isolated;
}

/**
 * Applica le accelerazioni e avanza lo stormo di dt secondi.
 * maxSpeed: di solito quella del ritmo; durante il ritorno al logo la alza formation.js.
 */
export function integrateFlock(flock, dt, maxSpeed) {
  integrate(flock, dt, maxSpeed);
}

// Larghezza della fascia vicino al bordo: proporzionale al lato corto dello schermo.
function edgeMargin(flock) {
  return B.edgeMarginRatio * Math.min(flock.width, flock.height);
}

// Mette ogni cornacchia nella sua cella. Le celle sono liste collegate dentro due array:
// cellHead[cella] = prima cornacchia, next[i] = la successiva. Zero allocazioni.
function buildGrid(flock) {
  const { cols, rows, cellSize, cellHead, next, x, y, gridX, gridY } = flock;
  cellHead.fill(-1, 0, cols * rows);
  for (let i = 0; i < flock.count; i++) {
    const cx = Math.min(cols - 1, Math.floor((x[i] + gridX) / cellSize));
    const cy = Math.min(rows - 1, Math.floor((y[i] + gridY) / cellSize));
    const cell = cy * cols + cx;
    next[i] = cellHead[cell];
    cellHead[cell] = i;
  }
}

// Calcola l'accelerazione della cornacchia i e restituisce quante vicine ha visto.
function computeSteering(flock, i, guide) {
  const { cols, rows, cellSize, cellHead, next, x, y, vx, vy } = flock;
  const px = x[i];
  const py = y[i];
  const pvx = vx[i];
  const pvy = vy[i];
  let sepX = 0, sepY = 0, sepCount = 0;
  let aliX = 0, aliY = 0, aliCount = 0;
  let cohX = 0, cohY = 0, cohCount = 0;

  // Campo visivo: chi sta nel cono cieco alle spalle non conta per allineamento e coesione.
  // Così ognuna segue chi ha davanti, e lo stormo si stira in file e nastri.
  const ownSpeed = Math.sqrt(pvx * pvx + pvy * pvy);

  const cx = Math.min(cols - 1, Math.floor((px + flock.gridX) / cellSize));
  const cy = Math.min(rows - 1, Math.floor((py + flock.gridY) / cellSize));
  // Ordine di visita delle celle: prima la propria, poi le 8 intorno in cerchio, partendo da una
  // cella che cambia per ogni cornacchia e a ogni frame, a volte in senso orario e a volte antiorario.
  // Perché: con il limite di maxNeighbors contano solo le prime vicine trovate. Con un ordine fisso
  // (prima la cella in alto a sinistra) nelle zone fitte, come il logo appena esploso, la coesione
  // tirava tutto lo stormo sempre dalla stessa parte.
  const turn = i + scanOffset;
  const start = turn % 8;
  const step = (turn >> 3) & 1 ? 1 : 7; // +1 = orario; +7 sul cerchio di 8 = un passo indietro
  for (let c = -1; c < 8; c++) {
    const k = c < 0 ? -1 : (start + step * c) % 8; // -1 = la cella della cornacchia stessa
    const gx = cx + (k < 0 ? 0 : RING_X[k]);
    const gy = cy + (k < 0 ? 0 : RING_Y[k]);
    if (gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue; // fuori dalla griglia
    for (let j = cellHead[gy * cols + gx]; j !== -1; j = next[j]) {
      if (j === i) continue;
      const dx = x[j] - px;
      const dy = y[j] - py;
      const d2 = dx * dx + dy * dy;
      if (d2 < SEPARATION_R2 && d2 > 0) {
        // Diviso d²: chi è molto vicino spinge molto di più di chi è appena dentro il raggio.
        sepX -= dx / d2;
        sepY -= dy / d2;
        sepCount++;
      }
      // Coseno dell'angolo tra la direzione di volo e la vicina, confrontato senza dividere:
      // (d · v) > cos(metà campo) × |d| × |v|
      if (dx * pvx + dy * pvy < VIEW_COS * Math.sqrt(d2) * ownSpeed) continue;
      // Come negli storni veri: si segue un numero limitato di vicine, non tutte.
      // Nelle zone fitte la spinta a stringersi non cresce, quindi lo stormo non collassa
      // in un grumo e restano zone fitte e zone rade.
      if (cohCount >= B.maxNeighbors) continue;
      if (d2 < ALIGNMENT_R2) {
        aliX += vx[j];
        aliY += vy[j];
        aliCount++;
      }
      if (d2 < COHESION_R2) {
        cohX += dx;
        cohY += dy;
        cohCount++;
      }
    }
  }

  const maxSpeed = guide.maxSpeed * flock.speedFactor[i];
  // Spinta casuale: Math.random non crea oggetti, quindi va bene anche dentro il loop.
  let fx = (Math.random() * 2 - 1) * B.jitter;
  let fy = (Math.random() * 2 - 1) * B.jitter;
  if (sepCount > 0) {
    steer(sepX, sepY, pvx, pvy, maxSpeed);
    fx += steerX * B.separationWeight;
    fy += steerY * B.separationWeight;
  }
  if (aliCount > 0) {
    steer(aliX, aliY, pvx, pvy, maxSpeed);
    fx += steerX * B.alignmentWeight;
    fy += steerY * B.alignmentWeight;
  }
  if (cohCount > 0) {
    steer(cohX, cohY, pvx, pvy, maxSpeed);
    fx += steerX * B.cohesionWeight;
    fy += steerY * B.cohesionWeight;
  }
  // Richiamo del punto guida come un guinzaglio lungo: dentro la zona libera nessuna attrazione,
  // così lo stormo può stirarsi in nastri e cambiare forma; chi si allontana troppo viene
  // richiamato sempre più forte. Se il richiamo valesse per tutti, lo stormo diventerebbe un disco.
  const toGuideX = guide.x - px;
  const toGuideY = guide.y - py;
  const guideDistance = Math.sqrt(toGuideX * toGuideX + toGuideY * toGuideY);
  const free = flock.freeRadius;
  const pull = Math.min(Math.max((guideDistance - free) / free, 0), 1);
  if (pull > 0) {
    steer(toGuideX, toGuideY, pvx, pvy, maxSpeed);
    fx += steerX * CONFIG.leader.attractionWeight * pull;
    fy += steerY * CONFIG.leader.attractionWeight * pull;
  }

  // Bordi morbidi: più la cornacchia è dentro la fascia, più forte la spinta verso l'interno.
  const margin = edgeMargin(flock);
  if (px < margin) fx += B.edgeSteer * (1 - px / margin);
  else if (px > flock.width - margin) fx -= B.edgeSteer * (1 - (flock.width - px) / margin);
  if (py < margin) fy += B.edgeSteer * (1 - py / margin);
  else if (py > flock.height - margin) fy -= B.edgeSteer * (1 - (flock.height - py) / margin);

  flock.ax[i] = fx;
  flock.ay[i] = fy;
  return cohCount;
}

// Sterzata di Reynolds: "vorrei andare in direzione (dx, dy) alla massima velocità".
// La correzione è la differenza tra quella velocità desiderata e quella attuale,
// limitata a maxSteer perché un uccello non può girare di colpo.
function steer(dx, dy, vx, vy, maxSpeed) {
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length === 0) {
    steerX = 0;
    steerY = 0;
    return;
  }
  steerX = (dx / length) * maxSpeed - vx;
  steerY = (dy / length) * maxSpeed - vy;
  const force = Math.sqrt(steerX * steerX + steerY * steerY);
  if (force > B.maxSteer) {
    steerX *= B.maxSteer / force;
    steerY *= B.maxSteer / force;
  }
}

// Applica le accelerazioni, limita la velocità e muove. Misura anche la coesione direzionale.
function integrate(flock, dt, maxSpeed) {
  const { x, y, vx, vy, ax, ay, locked, width, height, stats } = flock;
  let headingX = 0;
  let headingY = 0;
  for (let i = 0; i < flock.count; i++) {
    if (locked[i] === 1) continue; // posata sul logo: la muove formation.js
    let nvx = vx[i] + ax[i] * dt;
    let nvy = vy[i] + ay[i] * dt;
    let speed = Math.sqrt(nvx * nvx + nvy * nvy);
    if (speed === 0) {
      nvx = B.minSpeed;
      speed = B.minSpeed;
    }
    const clamped = Math.min(Math.max(speed, B.minSpeed), maxSpeed * flock.speedFactor[i]);
    nvx *= clamped / speed;
    nvy *= clamped / speed;
    headingX += nvx / clamped;
    headingY += nvy / clamped;

    let nx = x[i] + nvx * dt;
    let ny = y[i] + nvy * dt;
    // Rete di sicurezza rigida: se i bordi morbidi non sono bastati, la riportiamo dentro
    // e la facciamo rimbalzare. Il contatore serve a verificare il criterio 2.
    if (nx < 0 || nx > width) {
      nx = Math.min(Math.max(nx, 0), width);
      nvx = -nvx;
      stats.escapes++;
    }
    if (ny < 0 || ny > height) {
      ny = Math.min(Math.max(ny, 0), height);
      nvy = -nvy;
      stats.escapes++;
    }
    x[i] = nx;
    y[i] = ny;
    vx[i] = nvx;
    vy[i] = nvy;
  }
  // Media delle direzioni: 1 = tutte uguali, 0 = ognuna per conto suo (criterio 1).
  stats.polarization = Math.sqrt(headingX * headingX + headingY * headingY) / flock.count;
}

// formation.js: il legame tra stormo e logo. Una macchina a stati decide in quale momento
// del ciclo siamo e cosa fanno le cornacchie e il logo statico (<img class="hero__logo">):
//   intro   → logo fermo e leggibile: si vede l'<img>; le cornacchie sono già posate
//             sui punti del logo, ma invisibili (misura zero);
//   explode → l'<img> sfuma via, le cornacchie crescono e schizzano via dal centro del logo;
//   flight  → stormo libero, con le regole della Fase 3, per una durata casuale;
//   gather  → ogni cornacchia vola verso il suo punto del logo GRANDE (centrato nella hero);
//   holdBig → il logo grande fatto di cornacchie ferme, per qualche secondo;
//   shrink  → il logo di cornacchie si rimpicciolisce fino al posto dell'<img>, che riappare;
//   hold    → si vede di nuovo l'<img>; poi si ricomincia da explode.
//
// Perché l'<img> e non le cornacchie per il logo fermo: 800 cornacchie su un logo largo
// meno di 200 px si accavallano e i tagli sottili del disegno sparirebbero.
//
// Come le cornacchie raggiungono i punti del logo (forza arrive, aggancio) è in gather.js.

import { CONFIG } from './config.js';
import { forceBurst } from './rhythm.js';
import { measureBigLogo, assignPoints, lockRemaining, placeOnBox } from './gather.js';

const F = CONFIG.formation;

/**
 * points: coppie x,y da 0 a 1 sul riquadro del logo (da sampleLogoPoints), una per cornacchia.
 * image: l'elemento <img> del logo statico.
 * flightRange, firstFlightRange: { min, max } in secondi, durata dei voli liberi e del primo
 *   volo dopo l'apertura (di solito quelle di config.js; con ?debug&flight=N main.js le accorcia
 *   entrambe per vedere il ciclo completo più spesso).
 */
export function createFormation(
  points, image, flightRange = F.flightDuration, firstFlightRange = F.firstFlightDuration,
) {
  shufflePoints(points);
  const count = points.length / 2;
  // assigned[i] = numero del punto del logo che spetta alla cornacchia i.
  // All'inizio la cornacchia i ha il punto i; dal primo gather lo decide assignPoints.
  const assigned = new Int32Array(count);
  for (let i = 0; i < count; i++) assigned[i] = i;
  return {
    state: 'intro',
    stateTime: 0, // secondi passati nello stato in corso
    // Per il pannello ?debug: true solo nel frame del cambio di stato.
    changed: false,
    previousState: '',
    previousTime: 0,
    points,
    image,
    imageOpacity: 1, // ultima opacità scritta sull'<img>: la riscriviamo solo se cambia
    // Riquadro dell'<img> sul canvas, in pixel CSS (aggiornato da main.js con setLogoBox).
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    // Riquadro del logo grande, ricalcolato a ogni frame dalla misura dello schermo.
    bigLeft: 0,
    bigTop: 0,
    bigWidth: 0,
    bigHeight: 0,
    bigCrowScale: 1, // misura delle cornacchie nel logo grande (0..1)
    // Riquadro del logo che si vede adesso (piccolo, grande o a metà del rimpicciolimento):
    // il puntatore lo fa esplodere (predator.js). Larghezza 0 = nessun logo da colpire.
    shownLeft: 0,
    shownTop: 0,
    shownWidth: 0,
    shownHeight: 0,
    // Da dove riparte l'esplosione: misura delle cornacchie e opacità dell'<img> in quell'istante.
    explodeStartSize: 0,
    explodeStartOpacity: 1,
    explodeCause: 'timer', // 'timer' o 'pointer', per la riga in Console di ?debug
    // true = le regole dello stormo muovono le cornacchie; false = le posiziona formation.
    flying: false,
    // Velocità massima da usare nello spostamento: quella del ritmo, più alta durante il gather.
    speedLimit: CONFIG.rhythm.calmMaxSpeed,
    flightRange,
    firstFlightRange,
    firstFlight: true, // true finché non è partito il primo volo dopo l'apertura
    flightDuration: 0, // s, estratta a caso a ogni volo
    arriveWeight: 0, // 0 = comandano le regole dello stormo, 1 = comanda il punto del logo
    lockedCount: 0, // cornacchie già agganciate al loro punto nel gather in corso
    lockedShare: 0, // frazione agganciata alla fine dell'ultimo gather (per ?debug)
    assigned,
    // Array di lavoro per assignPoints (gather.js), creati una volta sola: nel ciclo non si alloca nulla.
    crowOrder: new Int32Array(count),
    pointOrder: new Int32Array(count),
    crowAngle: new Float32Array(count),
    pointAngle: new Float32Array(count),
  };
}

/** Nuova posizione o misura dell'<img> (resize, font caricato, telefono ruotato). */
export function setLogoBox(formation, left, top, width, height) {
  formation.left = left;
  formation.top = top;
  formation.width = width;
  formation.height = height;
}

/** Riparte da capo: logo fermo, cornacchie invisibili sui suoi punti. */
export function resetFormation(formation, flock, look) {
  enterState(formation, 'intro');
  formation.changed = false; // la ripartenza non è un "cambio" da registrare
  formation.flying = false;
  // Una ripartenza (es. reduced motion tolto) è come una nuova apertura: di nuovo il volo corto.
  formation.firstFlight = true;
  flock.locked.fill(0);
  look.sizeFactor.fill(0);
  setImageOpacity(formation, 1);
  // Una direzione a caso per ognuna: serve solo a orientare la sagoma quando comparirà.
  for (let i = 0; i < flock.count; i++) {
    const angle = Math.random() * Math.PI * 2;
    flock.vx[i] = Math.cos(angle) * CONFIG.boids.minSpeed;
    flock.vy[i] = Math.sin(angle) * CONFIG.boids.minSpeed;
  }
  placeOnBox(formation, flock, formation.left, formation.top, formation.width, formation.height, 1);
  setShownBox(formation, formation.left, formation.top, formation.width, formation.height);
}

/** Avanza il ciclo di dt secondi. Va chiamato a ogni frame, prima delle regole dello stormo. */
export function updateFormation(formation, flock, look, rhythm, dt) {
  formation.changed = false;
  formation.stateTime += dt;
  formation.speedLimit = rhythm.maxSpeed;
  const t = formation.stateTime;
  const state = formation.state;
  // Il logo grande dipende dalla misura dello schermo: ricalcolarlo costa poco e segue i resize.
  measureBigLogo(formation, flock);

  if (state === 'intro' || state === 'hold') {
    // Ripetuto a ogni frame: se l'<img> si sposta (resize, font) le cornacchie la seguono.
    placeOnBox(formation, flock, formation.left, formation.top, formation.width, formation.height, 1);
    setShownBox(formation, formation.left, formation.top, formation.width, formation.height);
    const duration = state === 'intro' ? F.introDuration : F.holdDuration;
    if (t >= duration) explodeLogo(formation, flock, look, rhythm, 'timer');
  } else if (state === 'explode') {
    // Si parte dalla misura e dall'opacità del momento dell'esplosione: dal logo piccolo
    // le cornacchie crescono da zero, dal logo grande dalla misura che avevano già.
    const grow = Math.min(t / F.growTime, 1);
    look.sizeFactor.fill(formation.explodeStartSize + (1 - formation.explodeStartSize) * grow);
    setImageOpacity(formation, formation.explodeStartOpacity * (1 - Math.min(t / F.imageFadeTime, 1)));
    if (t >= F.explodeDuration) {
      look.sizeFactor.fill(1);
      setImageOpacity(formation, 0);
      formation.flightDuration = randomBetween(
        formation.firstFlight ? formation.firstFlightRange : formation.flightRange,
      );
      formation.firstFlight = false;
      enterState(formation, 'flight');
    }
  } else if (state === 'flight') {
    // Lo stormo vola da solo; allo scadere torna verso il logo.
    if (t >= formation.flightDuration) startGather(formation, flock);
  } else if (state === 'gather') {
    // Il richiamo del logo cresce piano: lo stormo non frena di colpo, curva verso il logo.
    const w = Math.min(t / F.gatherRampTime, 1);
    formation.arriveWeight = w;
    look.sizeFactor.fill(1 + (formation.bigCrowScale - 1) * w);
    const fastest = Math.max(F.gatherMaxSpeed, rhythm.maxSpeed);
    formation.speedLimit = rhythm.maxSpeed + (fastest - rhythm.maxSpeed) * w;
    if (formation.lockedCount >= F.lockedShare * flock.count || t >= F.gatherMaxTime) {
      finishGather(formation, flock);
    }
  } else if (state === 'holdBig') {
    settleOnBigLogo(formation, flock, dt);
    setShownBox(formation, formation.bigLeft, formation.bigTop, formation.bigWidth, formation.bigHeight);
    look.sizeFactor.fill(formation.bigCrowScale);
    if (t >= F.holdBigDuration) enterState(formation, 'shrink');
  } else if (state === 'shrink') {
    shrinkTowardImage(formation, flock, look, dt, t);
  } else {
    // explode, flight, gather: le cornacchie volano, non c'è un logo fermo da colpire.
    formation.shownWidth = 0;
  }
}

/**
 * Il logo esplode: le cornacchie schizzano via dal centro del logo visibile (piccolo, grande
 * o a metà del rimpicciolimento), ognuna nella direzione del proprio punto.
 * cause: 'timer' (fine di intro o hold) oppure 'pointer' (il puntatore è passato sul logo).
 */
export function explodeLogo(formation, flock, look, rhythm, cause) {
  const centerX = formation.shownLeft + formation.shownWidth / 2;
  const centerY = formation.shownTop + formation.shownHeight / 2;
  formation.explodeStartSize = look.sizeFactor[0]; // in questi stati è uguale per tutte
  formation.explodeStartOpacity = formation.imageOpacity;
  formation.explodeCause = cause;
  flock.locked.fill(0);
  for (let i = 0; i < flock.count; i++) {
    const angle = Math.atan2(flock.y[i] - centerY, flock.x[i] - centerX) +
      (Math.random() - 0.5) * F.explodeSpread;
    const speed = F.explodeSpeed * (1 + (Math.random() * 2 - 1) * F.explodeSpeedVariation);
    flock.vx[i] = Math.cos(angle) * speed;
    flock.vy[i] = Math.sin(angle) * speed;
  }
  // Il punto guida parte dal centro del logo, in pieno scatto: lo stormo nasce già unito.
  forceBurst(rhythm, centerX, centerY);
  formation.flying = true;
  enterState(formation, 'explode');
}

function startGather(formation, flock) {
  assignPoints(formation, flock);
  flock.locked.fill(0);
  formation.lockedCount = 0;
  formation.arriveWeight = 0;
  enterState(formation, 'gather');
}

// Fine del gather: chi non è ancora arrivato viene agganciato lo stesso e raggiunge il suo punto
// con la stessa scivolata morbida delle altre (settleOnBigLogo).
function finishGather(formation, flock) {
  formation.lockedShare = formation.lockedCount / flock.count;
  lockRemaining(flock);
  formation.flying = false;
  enterState(formation, 'holdBig');
}

// Il logo di cornacchie passa dal riquadro grande a quello dell'<img>; verso la fine l'<img>
// riappare in dissolvenza e le cornacchie, ormai minuscole, spariscono.
function shrinkTowardImage(formation, flock, look, dt, t) {
  const linear = Math.min(t / F.shrinkDuration, 1);
  const p = linear * linear * (3 - 2 * linear); // smoothstep: parte e arriva dolcemente
  const left = formation.bigLeft + (formation.left - formation.bigLeft) * p;
  const top = formation.bigTop + (formation.top - formation.bigTop) * p;
  const width = formation.bigWidth + (formation.width - formation.bigWidth) * p;
  const height = formation.bigHeight + (formation.height - formation.bigHeight) * p;
  placeOnBox(formation, flock, left, top, width, height, Math.min(dt * F.snapRate, 1));
  setShownBox(formation, left, top, width, height);
  look.sizeFactor.fill(formation.bigCrowScale * (1 - p));
  const fadeStart = F.shrinkDuration - F.imageFadeTime;
  setImageOpacity(formation, Math.min(Math.max((t - fadeStart) / F.imageFadeTime, 0), 1));
  if (t >= F.shrinkDuration) {
    look.sizeFactor.fill(0);
    setImageOpacity(formation, 1);
    enterState(formation, 'hold');
  }
}

function settleOnBigLogo(formation, flock, dt) {
  const { bigLeft, bigTop, bigWidth, bigHeight } = formation;
  placeOnBox(formation, flock, bigLeft, bigTop, bigWidth, bigHeight, Math.min(dt * F.snapRate, 1));
}

// Mescola le coppie x,y (algoritmo di Fisher-Yates), una volta sola alla creazione.
// Perché: sampleLogoPoints li restituisce ordinati per righe, dall'alto in basso, e la cornacchia i
// riceve il punto i. Nella ricerca delle vicine (boids.js) l'ordine dei numeri conta: con i punti
// in fila, nel logo appena esploso le vicine trovate per prime erano sempre dalla stessa parte
// e lo stormo partiva sempre verso l'alto.
function shufflePoints(points) {
  for (let i = points.length / 2 - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const px = points[i * 2];
    const py = points[i * 2 + 1];
    points[i * 2] = points[j * 2];
    points[i * 2 + 1] = points[j * 2 + 1];
    points[j * 2] = px;
    points[j * 2 + 1] = py;
  }
}

function setShownBox(formation, left, top, width, height) {
  formation.shownLeft = left;
  formation.shownTop = top;
  formation.shownWidth = width;
  formation.shownHeight = height;
}

function randomBetween(range) {
  return range.min + Math.random() * (range.max - range.min);
}

function enterState(formation, state) {
  formation.previousState = formation.state;
  formation.previousTime = formation.stateTime;
  formation.state = state;
  formation.stateTime = 0;
  formation.changed = true;
}

// Scrive l'opacità dell'<img> solo quando cambia davvero: toccare lo stile a ogni frame
// costringerebbe il browser a lavoro inutile. 1 = si torna al valore del CSS.
function setImageOpacity(formation, value) {
  const rounded = Math.round(value * 100) / 100;
  if (rounded === formation.imageOpacity) return;
  formation.imageOpacity = rounded;
  formation.image.style.opacity = rounded === 1 ? '' : String(rounded);
}

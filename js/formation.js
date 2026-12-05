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

import { CONFIG } from './config.js';
import { forceBurst } from './rhythm.js';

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
    // Array di lavoro per assignPoints, creati una volta sola: nel ciclo non si alloca nulla.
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
    const duration = state === 'intro' ? F.introDuration : F.holdDuration;
    if (t >= duration) explode(formation, flock, rhythm);
  } else if (state === 'explode') {
    look.sizeFactor.fill(Math.min(t / F.growTime, 1));
    setImageOpacity(formation, 1 - Math.min(t / F.imageFadeTime, 1));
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
    look.sizeFactor.fill(formation.bigCrowScale);
    if (t >= F.holdBigDuration) enterState(formation, 'shrink');
  } else if (state === 'shrink') {
    shrinkTowardImage(formation, flock, look, dt, t);
  }
}

/**
 * Durante il gather aggiunge la forza "arrive" verso il punto del logo grande.
 * Va chiamata tra computeFlockForces e integrateFlock: mescola le forze dello stormo
 * (peso 1 − w) con quella verso il punto (peso w).
 */
export function applyFormationForces(formation, flock, dt) {
  if (formation.state !== 'gather') return;
  const { x, y, vx, vy, ax, ay, locked } = flock;
  const { points, assigned, bigLeft, bigTop, bigWidth, bigHeight } = formation;
  const w = formation.arriveWeight;
  const settle = Math.min(dt * F.snapRate, 1);
  for (let i = 0; i < flock.count; i++) {
    const p = assigned[i];
    const dx = bigLeft + points[p * 2] * bigWidth - x[i];
    const dy = bigTop + points[p * 2 + 1] * bigHeight - y[i];
    if (locked[i] === 1) {
      // Già agganciata: integrateFlock la salta, qui la posiamo sul punto (che segue i resize).
      x[i] += dx * settle;
      y[i] += dy * settle;
      continue;
    }
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance < F.lockRadius) {
      // La velocità minima della Fase 3 non le lascerebbe mai fermarsi: la "agganciamo".
      lock(flock, i);
      formation.lockedCount++;
      continue;
    }
    // Arrive di Reynolds: piena velocità da lontano, frena dentro slowRadius.
    // La differenza tra velocità voluta e attuale va corretta in una frazione di secondo
    // (arriveGain): con una correzione lenta la cornacchia oscilla attorno al punto senza arrivarci.
    const desired = formation.speedLimit * Math.min(distance / F.slowRadius, 1);
    let steerX = ((dx / distance) * desired - vx[i]) * F.arriveGain;
    let steerY = ((dy / distance) * desired - vy[i]) * F.arriveGain;
    const force = Math.sqrt(steerX * steerX + steerY * steerY);
    if (force > F.arriveMaxSteer) {
      steerX *= F.arriveMaxSteer / force;
      steerY *= F.arriveMaxSteer / force;
    }
    ax[i] = ax[i] * (1 - w) + steerX * w;
    ay[i] = ay[i] * (1 - w) + steerY * w;
  }
}

// Le cornacchie schizzano via dal centro del logo, ognuna nella direzione del proprio punto.
function explode(formation, flock, rhythm) {
  const centerX = formation.left + formation.width / 2;
  const centerY = formation.top + formation.height / 2;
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
  for (let i = 0; i < flock.count; i++) {
    if (flock.locked[i] === 0) lock(flock, i);
  }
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

// Logo grande: alto bigLogoRatio × lato corto dello schermo, con le proporzioni dell'<img>.
function measureBigLogo(formation, flock) {
  const height = F.bigLogoRatio * Math.min(flock.width, flock.height);
  const aspect = formation.height > 0 ? formation.width / formation.height : 1;
  const width = height * aspect;
  formation.bigWidth = width;
  formation.bigHeight = height;
  formation.bigLeft = flock.width / 2 - width / 2;
  formation.bigTop = flock.height * F.bigLogoCenterY - height / 2;
  // Sul telefono il logo grande è piccolo: cornacchie a misura piena diventerebbero una macchia.
  formation.bigCrowScale = Math.min(1, Math.max(F.bigCrowMinScale, height / F.bigCrowFullSizeHeight));
}

// Un punto per ogni cornacchia, una volta per ciclo. Cornacchie e punti vengono ordinati per
// angolo attorno al centro del logo grande e abbinati in ordine: ognuna va verso un punto
// "dalla sua parte", e le traiettorie si incrociano poco.
function assignPoints(formation, flock) {
  const { points, crowOrder, pointOrder, crowAngle, pointAngle, assigned } = formation;
  const centerX = formation.bigLeft + formation.bigWidth / 2;
  const centerY = formation.bigTop + formation.bigHeight / 2;
  for (let i = 0; i < flock.count; i++) {
    crowOrder[i] = i;
    crowAngle[i] = Math.atan2(flock.y[i] - centerY, flock.x[i] - centerX);
    pointOrder[i] = i;
    // Angolo misurato in pixel del logo grande (non in 0..1), così le proporzioni sono quelle vere.
    pointAngle[i] = Math.atan2(
      (points[i * 2 + 1] - 0.5) * formation.bigHeight,
      (points[i * 2] - 0.5) * formation.bigWidth,
    );
  }
  // sort crea una piccola funzione: succede una volta ogni ciclo, non a ogni frame.
  crowOrder.sort((a, b) => crowAngle[a] - crowAngle[b]);
  pointOrder.sort((a, b) => pointAngle[a] - pointAngle[b]);
  for (let k = 0; k < flock.count; k++) assigned[crowOrder[k]] = pointOrder[k];
}

// Avvicina ogni cornacchia al suo punto nel riquadro dato: amount 1 = la posa esattamente,
// meno di 1 = fa un pezzo di strada (scivolata morbida, frame dopo frame).
function placeOnBox(formation, flock, left, top, width, height, amount) {
  const { points, assigned } = formation;
  for (let i = 0; i < flock.count; i++) {
    const p = assigned[i];
    flock.x[i] += (left + points[p * 2] * width - flock.x[i]) * amount;
    flock.y[i] += (top + points[p * 2 + 1] * height - flock.y[i]) * amount;
  }
}

// Aggancia la cornacchia i: integrateFlock non la muove più. La velocità scende al minimo
// e mantiene la direzione: la sagoma resta orientata e le ali aperte (planata).
function lock(flock, i) {
  flock.locked[i] = 1;
  const speed = Math.sqrt(flock.vx[i] * flock.vx[i] + flock.vy[i] * flock.vy[i]) || 1;
  flock.vx[i] *= CONFIG.boids.minSpeed / speed;
  flock.vy[i] *= CONFIG.boids.minSpeed / speed;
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

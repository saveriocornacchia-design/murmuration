// gather.js: come le cornacchie raggiungono i punti del logo. Non decide QUANDO (lo fa la
// macchina a stati in formation.js), solo COME:
//   - misura del logo grande, centrato nella hero;
//   - assegnazione di un punto del logo a ogni cornacchia;
//   - forza "arrive" che le porta sul punto, e aggancio quando ci sono arrivate;
//   - posa delle cornacchie sui punti di un riquadro qualsiasi (logo piccolo, grande o in mezzo).
// Lavora sui campi dell'oggetto formation (points, assigned, big…), creati in createFormation.

import { CONFIG } from './config.js';

const F = CONFIG.formation;

/**
 * Durante il gather aggiunge la forza "arrive" verso il punto del logo grande.
 * Va chiamata tra computeFlockForces e integrateFlock: mescola le forze dello stormo
 * (peso 1 − w) con quella verso il punto (peso w).
 */
export function applyGatherForces(formation, flock, dt) {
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

/** Logo grande: alto bigLogoRatio × lato corto dello schermo, con le proporzioni dell'<img>. */
export function measureBigLogo(formation, flock) {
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

/**
 * Un punto per ogni cornacchia, una volta per ciclo. Cornacchie e punti vengono ordinati per
 * angolo attorno al centro del logo grande e abbinati in ordine: ognuna va verso un punto
 * "dalla sua parte", e le traiettorie si incrociano poco.
 */
export function assignPoints(formation, flock) {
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

/** Fine del gather: aggancia anche chi non è ancora arrivato al suo punto. */
export function lockRemaining(flock) {
  for (let i = 0; i < flock.count; i++) {
    if (flock.locked[i] === 0) lock(flock, i);
  }
}

/**
 * Avvicina ogni cornacchia al suo punto nel riquadro dato: amount 1 = la posa esattamente,
 * meno di 1 = fa un pezzo di strada (scivolata morbida, frame dopo frame).
 */
export function placeOnBox(formation, flock, left, top, width, height, amount) {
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

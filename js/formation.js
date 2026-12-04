// formation.js: il legame tra stormo e logo. Una macchina a stati decide in quale momento
// del ciclo siamo e cosa fanno le cornacchie e il logo statico (<img class="hero__logo">):
//   intro   → logo fermo e leggibile: si vede l'<img>; le cornacchie sono già posate
//             sui punti del logo, ma invisibili (misura zero);
//   explode → l'<img> sfuma via, le cornacchie crescono e schizzano via dal centro del logo;
//   flight  → stormo libero, con le regole della Fase 3.
// Il ritorno al logo (gather, holdBig, shrink, hold) arriva nel passo 3 della Fase 4.
//
// Perché l'<img> e non le cornacchie per il logo fermo: 800 cornacchie su un logo largo
// meno di 200 px si accavallano e i tagli sottili del disegno sparirebbero.

import { CONFIG } from './config.js';
import { forceBurst } from './rhythm.js';

const F = CONFIG.formation;

/**
 * points: coppie x,y da 0 a 1 sul riquadro del logo (da sampleLogoPoints), una per cornacchia.
 * image: l'elemento <img> del logo statico.
 */
export function createFormation(points, image) {
  shufflePoints(points);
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
    // true = le regole dello stormo muovono le cornacchie; false = le posiziona formation.
    flying: false,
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
  look.sizeFactor.fill(0);
  setImageOpacity(formation, 1);
  // Una direzione a caso per ognuna: serve solo a orientare la sagoma quando comparirà.
  for (let i = 0; i < flock.count; i++) {
    const angle = Math.random() * Math.PI * 2;
    flock.vx[i] = Math.cos(angle) * CONFIG.boids.minSpeed;
    flock.vy[i] = Math.sin(angle) * CONFIG.boids.minSpeed;
  }
  pinToLogo(formation, flock);
}

/** Avanza il ciclo di dt secondi. Va chiamato a ogni frame, prima delle regole dello stormo. */
export function updateFormation(formation, flock, look, rhythm, dt) {
  formation.changed = false;
  formation.stateTime += dt;
  const t = formation.stateTime;

  if (formation.state === 'intro') {
    // Ripetuto a ogni frame: se l'<img> si sposta (resize, font) le cornacchie la seguono.
    pinToLogo(formation, flock);
    if (t >= F.introDuration) explode(formation, flock, rhythm);
  } else if (formation.state === 'explode') {
    look.sizeFactor.fill(Math.min(t / F.growTime, 1));
    setImageOpacity(formation, 1 - Math.min(t / F.imageFadeTime, 1));
    if (t >= F.explodeDuration) {
      look.sizeFactor.fill(1);
      setImageOpacity(formation, 0);
      enterState(formation, 'flight');
    }
  }
  // flight: nulla da fare, lo stormo vola da solo.
}

// Le cornacchie schizzano via dal centro del logo, ognuna nella direzione del proprio punto.
function explode(formation, flock, rhythm) {
  const centerX = formation.left + formation.width / 2;
  const centerY = formation.top + formation.height / 2;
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

// Posa ogni cornacchia sul proprio punto del logo, alla misura attuale dell'<img>.
function pinToLogo(formation, flock) {
  const { points, left, top, width, height } = formation;
  for (let i = 0; i < flock.count; i++) {
    flock.x[i] = left + points[i * 2] * width;
    flock.y[i] = top + points[i * 2 + 1] * height;
  }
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

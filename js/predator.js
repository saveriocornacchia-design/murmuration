// predator.js: il puntatore (mouse o dito) è un predatore.
//   - In volo, le cornacchie vicine al puntatore scappano.
//   - Se il puntatore si muove sopra il logo (piccolo, grande o mentre si rimpicciolisce),
//     il logo esplode subito nello stormo.
//
// Gli eventi del puntatore arrivano quando vogliono, il disegno va a ritmo di frame:
// gli eventi salvano solo posizione e stato, il lavoro vero si fa nel loop di main.js.
//
// Ascoltiamo su window con listener "passive": diciamo al browser che non bloccheremo mai
// lo scroll, così sul telefono la pagina scorre subito. Il canvas resta pointer-events: none.

import { CONFIG } from './config.js';
import { explodeLogo } from './formation.js';

const P = CONFIG.predator;
const RADIUS2 = P.radius * P.radius; // confronto tra distanze al quadrato: niente radici inutili

/** Crea il predatore e collega gli eventi del puntatore. canvas: il canvas dello stormo. */
export function createPredator(canvas) {
  const predator = {
    active: false, // false = puntatore fuori pagina, dito sollevato: nessun effetto
    moved: false, // true se il puntatore si è mosso dall'ultimo frame
    x: 0, // posizione in pixel CSS del canvas
    y: 0,
  };
  const options = { passive: true };

  const follow = (event) => {
    // Misura del canvas a ogni evento (non a ogni frame): segue anche lo scroll della pagina.
    const box = canvas.getBoundingClientRect();
    predator.x = event.clientX - box.left;
    predator.y = event.clientY - box.top;
    predator.active = true;
    predator.moved = true;
  };
  const release = (event) => {
    // Il mouse resta "presente" anche senza tasto premuto; il dito no, appena si solleva.
    if (event.pointerType !== 'mouse') predator.active = false;
  };
  const leave = () => {
    predator.active = false;
  };

  window.addEventListener('pointermove', follow, options);
  window.addEventListener('pointerdown', follow, options);
  window.addEventListener('pointerup', release, options);
  // pointercancel: sul telefono il browser prende il dito per scorrere la pagina.
  window.addEventListener('pointercancel', leave, options);
  // Mouse uscito dalla finestra del browser (relatedTarget vuoto = non è entrato in un altro elemento).
  document.addEventListener('pointerout', (event) => {
    if (event.relatedTarget === null) leave();
  }, options);
  window.addEventListener('blur', leave);
  return predator;
}

/**
 * Se il puntatore si è appena mosso sopra il logo visibile, il logo esplode.
 * Va chiamata a ogni frame, prima di updateFormation.
 * Solo il movimento conta: con il mouse fermo sul logo, il logo che si ricompone lì sotto
 * non riesplode di continuo.
 */
export function pokeLogo(predator, formation, flock, look, rhythm) {
  const moved = predator.moved;
  predator.moved = false;
  if (!predator.active || !moved || formation.shownWidth === 0) return;
  const pad = P.logoPadding;
  const inside =
    predator.x >= formation.shownLeft - pad &&
    predator.x <= formation.shownLeft + formation.shownWidth + pad &&
    predator.y >= formation.shownTop - pad &&
    predator.y <= formation.shownTop + formation.shownHeight + pad;
  if (inside) explodeLogo(formation, flock, look, rhythm, 'pointer');
}

/**
 * Fuga: aggiunge a flock.ax/ay una spinta via dal puntatore per chi è entro il raggio.
 * Va chiamata tra computeFlockForces e integrateFlock, dopo le forze del logo.
 */
export function applyPredatorForces(predator, formation, flock) {
  if (!predator.active) return;
  // Durante il ritorno al logo niente fuga. Perché: il richiamo verso il punto del logo e la fuga
  // si annullavano, e le cornacchie con il punto sotto il puntatore, che non possono fermarsi
  // (velocità minima), giravano in tondo sul posto: sembravano vibrare, e il gather finiva
  // solo allo scadere del tempo massimo, con le ritardatarie trascinate al loro punto.
  if (formation.state === 'gather') return;
  const { x, y, ax, ay, locked } = flock;
  const px = predator.x;
  const py = predator.y;
  for (let i = 0; i < flock.count; i++) {
    if (locked[i] === 1) continue; // già posata sul logo: non scappa
    const dx = x[i] - px;
    const dy = y[i] - py;
    const d2 = dx * dx + dy * dy;
    if (d2 >= RADIUS2 || d2 === 0) continue;
    const distance = Math.sqrt(d2);
    // Più è vicina, più scappa: piena spinta sotto il puntatore, zero sul bordo del raggio.
    const strength = P.fleeSteer * (1 - distance / P.radius);
    ax[i] += (dx / distance) * strength;
    ay[i] += (dy / distance) * strength;
  }
}

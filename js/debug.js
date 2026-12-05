// debug.js: pannello di misura attivo solo con ?debug nell'indirizzo.
// Mostra gli fps e i numeri che servono a verificare i criteri di accettazione:
//   1. gruppo unico    → "alignment": quanto lo stormo vola nella stessa direzione (0..1)
//   2. mai fuori       → "edge rescues": quante volte la rete rigida ha riportato dentro qualcuno
//   3. ritmo variabile → fase in corso e secondi rimasti; ogni cambio scritto in Console
//
// I testi del pannello sono preparati solo ogni fpsSampleTime secondi, non a ogni frame:
// così il debug stesso non crea oggetti di continuo e non falsa la misura degli fps.

import { CONFIG } from './config.js';

const ALIGNED_THRESHOLD = 0.8; // soglia del criterio 1, concordata con Saverio
const FONT_SIZE = 12; // px
const LINE_HEIGHT = 16; // px
const PADDING = 8; // px

/** Crea il pannello. ink e paper sono i colori del sito, per restare nella palette. */
export function createDebugPanel(rhythm, ink, paper) {
  return {
    ink,
    paper,
    elapsed: 0, // secondi accumulati nel campione in corso
    frames: 0, // frame contati nel campione in corso
    minAlignment: 1, // la direzione comune più bassa vista nel campione
    alignedFrames: 0, // da quando è partito: frame con direzione comune sopra la soglia
    totalFrames: 0,
    previousMode: rhythm.mode,
    previousDuration: rhythm.duration,
    lines: ['measuring…'],
    width: 0, // larghezza del testo più lungo; 0 = da misurare
  };
}

/** Aggiorna le misure. Va chiamato una volta per frame, dopo integrateFlock. */
export function updateDebugPanel(panel, dt, flock, rhythm, formation) {
  const alignment = flock.stats.polarization;
  panel.elapsed += dt;
  panel.frames++;
  // I criteri della Fase 3 valgono per lo stormo libero: durante logo ed esplosione
  // le cornacchie non volano insieme apposta, e falserebbero la misura.
  if (formation.state === 'flight') {
    panel.totalFrames++;
    if (alignment > ALIGNED_THRESHOLD) panel.alignedFrames++;
    if (alignment < panel.minAlignment) panel.minAlignment = alignment;
  }

  if (formation.changed) {
    // Una riga per ogni cambio di stato del ciclo del logo, con la durata effettiva.
    // "page" = secondi dall'apertura della pagina, caricamento compreso.
    // Alla fine del gather anche la quota di cornacchie arrivate da sole al punto (obiettivo ≥ 95%).
    const locked = formation.previousState === 'gather'
      ? `, locked ${(formation.lockedShare * 100).toFixed(0)}%`
      : '';
    // Chi ha fatto esplodere il logo: il timer del ciclo o il puntatore (criterio 4 di Saverio).
    const cause = formation.state === 'explode' ? ` (${formation.explodeCause} explode)` : '';
    console.info(
      `Murmuration formation: ${formation.previousState} lasted` +
      ` ${formation.previousTime.toFixed(2)} s${locked} → ${formation.state}${cause}` +
      ` (page ${(performance.now() / 1000).toFixed(2)} s)`,
    );
  }

  if (rhythm.changed) {
    // Una riga per ogni cambio: dalla Console si leggono tutte le durate (criterio 3).
    console.info(
      `Murmuration rhythm: ${panel.previousMode} lasted ${panel.previousDuration.toFixed(1)} s` +
      ` → ${rhythm.mode} for ${rhythm.duration.toFixed(1)} s`,
    );
    panel.previousMode = rhythm.mode;
    panel.previousDuration = rhythm.duration;
  }

  if (panel.elapsed < CONFIG.debug.fpsSampleTime) return;

  const fps = panel.frames / panel.elapsed;
  const alignedShare = panel.totalFrames > 0 ? (100 * panel.alignedFrames) / panel.totalFrames : 0;
  panel.lines = [
    `fps ${fps.toFixed(0)}   boids ${flock.count}`,
    `state ${formation.state} ${formation.stateTime.toFixed(1)} s`,
    `alignment ${alignment.toFixed(2)} (min ${panel.minAlignment.toFixed(2)})`,
    `aligned > ${ALIGNED_THRESHOLD}: ${alignedShare.toFixed(0)}% of flight`,
    `isolated ${flock.stats.isolated}   edge rescues ${flock.stats.escapes}`,
    `phase ${rhythm.mode} ${rhythm.timeLeft.toFixed(1)} s left`,
  ];
  panel.width = 0; // testi nuovi: la larghezza va rimisurata
  panel.elapsed = 0;
  panel.frames = 0;
  panel.minAlignment = 1;
}

/** Disegna il pannello nell'angolo in alto a sinistra, sopra lo stormo. */
export function drawDebugPanel(ctx, panel) {
  ctx.font = `${FONT_SIZE}px ui-monospace, Consolas, monospace`;
  ctx.textBaseline = 'top';
  // measureText crea un oggetto: lo chiamiamo solo quando i testi cambiano.
  if (panel.width === 0) {
    for (const line of panel.lines) panel.width = Math.max(panel.width, ctx.measureText(line).width);
  }
  const width = panel.width;
  const height = panel.lines.length * LINE_HEIGHT;

  // Sfondo chiaro semitrasparente: il testo resta leggibile anche con lo stormo sotto.
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = panel.paper;
  ctx.fillRect(PADDING, PADDING, width + PADDING * 2, height + PADDING);
  ctx.globalAlpha = 1;

  ctx.fillStyle = panel.ink;
  for (let i = 0; i < panel.lines.length; i++) {
    ctx.fillText(panel.lines[i], PADDING * 2, PADDING * 1.5 + i * LINE_HEIGHT);
  }
}

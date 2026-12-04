// renderer.js: disegna lo stormo sul canvas. Non decide dove vanno le cornacchie (boids.js),
// solo come appaiono: sagoma, battito d'ali e profondità.
//
// Ogni cornacchia è vista dall'alto: testa, ali aperte e coda a ventaglio, ruotata nella
// direzione in cui vola. Per ruotarla usiamo seno e coseno della velocità invece di
// ctx.save()/rotate(): 800 rotazioni del contesto a ogni frame costerebbero troppo.

import { CONFIG } from './config.js';

const C = CONFIG.crow;
const TWO_PI = Math.PI * 2;

// Sagoma in coordinate "locali", in lunghezze di corpo:
// u = avanti (+) / indietro (−), v = lato. Le ali si allargano o stringono col battito.
const HEAD_U = 0.55;
const SHOULDER_U = 0.15;
const BODY_HALF_WIDTH = 0.08;
const WING_BACK_U = -0.2;
const WING_TIP_U = -0.1;
const WING_SPAN = 0.95; // mezza apertura alare, ali del tutto aperte
const TAIL_U = -0.55;
const TAIL_HALF_WIDTH = 0.14;

/**
 * Prepara l'aspetto di ogni cornacchia: scala (profondità), fase del battito, fascia di colore.
 * ink e paper sono i colori CSS (--ink, --paper), letti una volta sola da main.js.
 */
export function createCrowLook(count, ink, paper) {
  const scale = new Float32Array(count);
  const phase = new Float32Array(count);
  const bandCount = Math.max(1, C.depthBands);
  const bandOf = new Uint8Array(count);
  const bandSize = new Int32Array(bandCount);

  for (let i = 0; i < count; i++) {
    scale[i] = C.minScale + Math.random() * (C.maxScale - C.minScale);
    // Ognuna parte da un punto diverso del battito: niente stormo che sbatte "a tempo".
    phase[i] = Math.random() * TWO_PI;
    const position = (scale[i] - C.minScale) / (C.maxScale - C.minScale || 1);
    bandOf[i] = Math.min(bandCount - 1, Math.floor(position * bandCount));
    bandSize[bandOf[i]]++;
  }

  // Elenco delle cornacchie ordinate per fascia, preparato una volta: nel loop si scorre e basta.
  // order[bandStart[b] ... bandStart[b + 1] − 1] sono le cornacchie della fascia b.
  const bandStart = new Int32Array(bandCount + 1);
  for (let b = 0; b < bandCount; b++) bandStart[b + 1] = bandStart[b] + bandSize[b];
  const order = new Int32Array(count);
  const filled = bandStart.slice(0, bandCount);
  for (let i = 0; i < count; i++) order[filled[bandOf[i]]++] = i;

  // Colore di ogni fascia: la 0 (le più piccole, lontane) è la più schiarita verso lo sfondo.
  const inkRgb = parseHex(ink, [11, 11, 11]);
  const paperRgb = parseHex(paper, [243, 243, 243]);
  const colors = [];
  for (let b = 0; b < bandCount; b++) {
    const distance = bandCount === 1 ? 0 : 1 - b / (bandCount - 1); // 1 = lontanissima, 0 = vicina
    colors.push(mixColors(inkRgb, paperRgb, C.farLightening * distance));
  }

  return { scale, phase, order, bandStart, colors, bandCount };
}

/** Fa avanzare il battito d'ali: più veloce vola, più in fretta batte. */
export function advanceWings(look, flock, dt) {
  const { vx, vy } = flock;
  const minSpeed = CONFIG.boids.minSpeed;
  const speedRange = CONFIG.rhythm.burstMaxSpeed - minSpeed;
  for (let i = 0; i < flock.count; i++) {
    const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]);
    const t = Math.min(Math.max((speed - minSpeed) / speedRange, 0), 1);
    const frequency = C.flapMinFrequency + (C.flapMaxFrequency - C.flapMinFrequency) * t;
    // % TWO_PI tiene il numero piccolo: dopo ore di animazione non perde precisione.
    look.phase[i] = (look.phase[i] + TWO_PI * frequency * dt) % TWO_PI;
  }
}

/** Disegna tutto lo stormo: un beginPath + un fill per fascia, dalla più lontana alla più vicina. */
export function drawFlock(ctx, flock, look) {
  const { x, y, vx, vy } = flock;
  const { scale, phase, order, bandStart, colors } = look;

  for (let b = 0; b < look.bandCount; b++) {
    ctx.fillStyle = colors[b];
    ctx.beginPath();
    for (let k = bandStart[b]; k < bandStart[b + 1]; k++) {
      const i = order[k];
      const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) || 1;
      const length = C.size * scale[i];
      // Direzione di volo (fx, fy) e direzione laterale (sx, sy), già moltiplicate per la misura.
      const fx = (vx[i] / speed) * length;
      const fy = (vy[i] / speed) * length;
      const sx = -fy;
      const sy = fx;

      // Planata: sotto glideSpeed il battito sfuma a zero e le ali restano aperte.
      const flap = Math.min(Math.max((speed - C.glideSpeed) / C.glideBlend, 0), 1);
      // Vista dall'alto, un'ala alzata o abbassata sembra più corta: 1 = aperta, 1 − ampiezza = chiusa.
      const open = 1 - C.flapAmplitude * flap * (0.5 - 0.5 * Math.cos(phase[i]));
      const span = WING_SPAN * open;
      // Nella spinta verso il basso la punta dell'ala va un po' avanti: il gesto sembra più vivo.
      const tipU = WING_TIP_U + 0.1 * flap * Math.sin(phase[i]);

      const px = x[i];
      const py = y[i];
      ctx.moveTo(px + fx * HEAD_U, py + fy * HEAD_U);
      ctx.lineTo(px + fx * SHOULDER_U + sx * BODY_HALF_WIDTH, py + fy * SHOULDER_U + sy * BODY_HALF_WIDTH);
      ctx.lineTo(px + fx * tipU + sx * span, py + fy * tipU + sy * span);
      ctx.lineTo(px + fx * WING_BACK_U + sx * BODY_HALF_WIDTH, py + fy * WING_BACK_U + sy * BODY_HALF_WIDTH);
      ctx.lineTo(px + fx * TAIL_U + sx * TAIL_HALF_WIDTH, py + fy * TAIL_U + sy * TAIL_HALF_WIDTH);
      ctx.lineTo(px + fx * TAIL_U - sx * TAIL_HALF_WIDTH, py + fy * TAIL_U - sy * TAIL_HALF_WIDTH);
      ctx.lineTo(px + fx * WING_BACK_U - sx * BODY_HALF_WIDTH, py + fy * WING_BACK_U - sy * BODY_HALF_WIDTH);
      ctx.lineTo(px + fx * tipU - sx * span, py + fy * tipU - sy * span);
      ctx.lineTo(px + fx * SHOULDER_U - sx * BODY_HALF_WIDTH, py + fy * SHOULDER_U - sy * BODY_HALF_WIDTH);
      ctx.closePath();
    }
    ctx.fill();
  }
}

/**
 * Debug (?debug=points): un puntino per ogni destinazione del logo.
 * points sono coppie x,y da 0 a 1; box è il riquadro del logo sul canvas, in pixel CSS.
 */
export function drawLogoPoints(ctx, points, box, color) {
  const radius = CONFIG.debug.pointRadius;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const px = box.left + points[i] * box.width;
    const py = box.top + points[i + 1] * box.height;
    ctx.moveTo(px + radius, py);
    ctx.arc(px, py, radius, 0, TWO_PI);
  }
  ctx.fill();
}

// "#0B0B0B" → [11, 11, 11]. Se il colore non è un esadecimale a 6 cifre usa il valore di riserva.
function parseHex(value, fallback) {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return fallback;
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Mescola due colori: amount 0 = tutto il primo, 1 = tutto il secondo.
function mixColors(from, to, amount) {
  const channel = (k) => Math.round(from[k] + (to[k] - from[k]) * amount);
  return `rgb(${channel(0)}, ${channel(1)}, ${channel(2)})`;
}

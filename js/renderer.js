// renderer.js: disegna lo stormo sul canvas. Non decide dove vanno le cornacchie (boids.js),
// solo come appaiono: sagoma, battito d'ali e profondità.
//
// Ogni cornacchia è vista dall'alto: testa, ali aperte e coda a ventaglio, ruotata nella
// direzione in cui vola. Per ruotarla usiamo seno e coseno della velocità invece di
// ctx.save()/rotate(): 800 rotazioni del contesto a ogni frame costerebbero troppo.

import { CONFIG } from './config.js';

const C = CONFIG.crow;
const TWO_PI = Math.PI * 2;

// Sagoma in coordinate "locali", in lunghezze di corpo: u = avanti (+) / indietro (−), v = lato.
// Si parte dal becco (u = BEAK_U, v = 0), si scende lungo il lato destro fino alla coda
// e si risale a specchio lungo il lato sinistro. Ali larghe e spinte indietro con le
// "dita" sulla punta: è ciò che distingue una cornacchia da una rondine o da una stella.
const BEAK_U = 0.64;
//                     testa spalla  ala    punta  dita   ala    radice coda   coda
//                                   avanti        della  dietro ala    radice ventaglio
const SHAPE_U = new Float32Array([0.42, 0.24, 0.16, -0.06, -0.12, -0.16, -0.14, -0.32, -0.64]);
const SHAPE_V = new Float32Array([0.07, 0.09, 0.5, 0.95, 0.78, 0.45, 0.09, 0.06, 0.17]);
// 1 = punto dell'ala: la sua distanza dal corpo cambia col battito; 0 = corpo, testa, coda.
const SHAPE_WING = new Uint8Array([0, 0, 1, 1, 1, 1, 0, 0, 0]);
const WING_TIP = 3; // indice della punta: nella spinta verso il basso si sposta un po' avanti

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

  // Misura in più di ogni cornacchia, decisa da formation.js: 0 = invisibile (posata sul logo),
  // 1 = misura piena (in volo). Si moltiplica per la scala di profondità.
  const sizeFactor = new Float32Array(count).fill(1);

  return { scale, phase, order, bandStart, colors, bandCount, sizeFactor };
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
  const { scale, phase, order, bandStart, colors, sizeFactor } = look;

  for (let b = 0; b < look.bandCount; b++) {
    ctx.fillStyle = colors[b];
    ctx.beginPath();
    for (let k = bandStart[b]; k < bandStart[b + 1]; k++) {
      const i = order[k];
      if (sizeFactor[i] === 0) continue; // invisibile: inutile calcolarne la sagoma
      const speed = Math.sqrt(vx[i] * vx[i] + vy[i] * vy[i]) || 1;
      const length = C.size * scale[i] * sizeFactor[i];
      // Direzione di volo (fx, fy) e direzione laterale (sx, sy), già moltiplicate per la misura.
      const fx = (vx[i] / speed) * length;
      const fy = (vy[i] / speed) * length;
      const sx = -fy;
      const sy = fx;

      // Planata: sotto glideSpeed il battito sfuma a zero e le ali restano aperte.
      const flap = Math.min(Math.max((speed - C.glideSpeed) / C.glideBlend, 0), 1);
      // Vista dall'alto, un'ala alzata o abbassata sembra più corta: 1 = aperta, 1 − ampiezza = chiusa.
      const open = 1 - C.flapAmplitude * flap * (0.5 - 0.5 * Math.cos(phase[i]));
      // Nella spinta verso il basso la punta dell'ala va un po' avanti: il gesto sembra più vivo.
      const tipShift = 0.1 * flap * Math.sin(phase[i]);

      const px = x[i];
      const py = y[i];
      ctx.moveTo(px + fx * BEAK_U, py + fy * BEAK_U);
      // Lato destro (side = +1) dalla testa alla coda, poi lato sinistro (side = −1) a ritroso.
      for (let side = 1; side >= -1; side -= 2) {
        for (let n = 0; n < SHAPE_U.length; n++) {
          const k = side === 1 ? n : SHAPE_U.length - 1 - n;
          const u = SHAPE_U[k] + (k === WING_TIP ? tipShift : 0);
          const v = side * SHAPE_V[k] * (SHAPE_WING[k] === 1 ? open : 1);
          ctx.lineTo(px + fx * u + sx * v, py + fy * u + sy * v);
        }
      }
      ctx.closePath();
    }
    ctx.fill();
  }
}

/**
 * Prepara la sfumatura del velo dietro ai testi: un cerchio di raggio 1 del colore dello sfondo,
 * pieno al centro e trasparente sul bordo. Si crea una volta; drawTextVeils la allarga a ellisse.
 */
export function createVeilGradient(ctx, paper) {
  const [r, g, b] = parseHex(paper, [243, 243, 243]);
  const V = CONFIG.textVeil;
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${V.opacity})`);
  gradient.addColorStop(V.solidPart, `rgba(${r}, ${g}, ${b}, ${V.opacity})`);
  gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  return gradient;
}

/**
 * Disegna i veli sopra le cornacchie. veils contiene gruppi di 4 numeri per ogni testo:
 * centro x, centro y, semiasse orizzontale, semiasse verticale (pixel CSS).
 */
export function drawTextVeils(ctx, veils, veilCount, gradient) {
  ctx.fillStyle = gradient;
  for (let n = 0; n < veilCount; n++) {
    const k = n * 4;
    ctx.save();
    // Allarghiamo il cerchio di raggio 1 fino all'ellisse del testo.
    ctx.translate(veils[k], veils[k + 1]);
    ctx.scale(veils[k + 2], veils[k + 3]);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, TWO_PI);
    ctx.fill();
    ctx.restore();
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

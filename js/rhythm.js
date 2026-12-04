// rhythm.js: il "carattere" dello stormo. Decide due cose:
//   1. il ritmo: fasi di calma alternate a scatti, di durata casuale (criterio 3);
//   2. il punto guida: un bersaglio invisibile che vaga e richiama debolmente tutto lo stormo,
//      così le cornacchie restano un gruppo unico e virano insieme (criterio 1).
// boids.js legge da qui solo tre numeri: x, y del punto guida e maxSpeed.

import { CONFIG } from './config.js';

const R = CONFIG.rhythm;
const L = CONFIG.leader;

/** Crea il ritmo, che parte in calma con il punto guida al centro dello spazio. */
export function createRhythm(width, height) {
  const rhythm = {
    mode: 'calm', // 'calm' oppure 'burst' (scatto)
    duration: 0, // durata della fase in corso (s)
    timeLeft: 0, // secondi che mancano al prossimo cambio
    changed: false, // true solo nel frame in cui la fase è cambiata (per il log di ?debug)
    blend: 0, // 0 = tutto calma, 1 = tutto scatto; si muove piano per un passaggio graduale
    time: Math.random() * 100, // orologio interno, parte da un punto a caso
    maxSpeed: R.calmMaxSpeed,
    leaderSpeed: R.calmLeaderSpeed,
    x: width / 2,
    y: height / 2,
    angle: Math.random() * Math.PI * 2, // direzione del punto guida (radianti)
    width,
    height,
  };
  startPhase(rhythm, 'calm');
  return rhythm;
}

/** Nuova misura dello schermo: il punto guida resta dentro. */
export function resizeRhythm(rhythm, width, height) {
  rhythm.width = width;
  rhythm.height = height;
  rhythm.x = Math.min(Math.max(rhythm.x, 0), width);
  rhythm.y = Math.min(Math.max(rhythm.y, 0), height);
}

/** Avanza il ritmo e il punto guida di dt secondi. */
export function updateRhythm(rhythm, dt) {
  rhythm.changed = false;
  rhythm.time += dt;
  rhythm.timeLeft -= dt;
  if (rhythm.timeLeft <= 0) {
    startPhase(rhythm, rhythm.mode === 'calm' ? 'burst' : 'calm');
    rhythm.changed = true;
  }

  // blend si avvicina a 1 (scatto) o a 0 (calma) in transitionTime secondi.
  const target = rhythm.mode === 'burst' ? 1 : 0;
  const step = dt / R.transitionTime;
  rhythm.blend += Math.max(-step, Math.min(step, target - rhythm.blend));
  // smoothstep: partenza e arrivo dolci invece di una rampa rigida
  const t = rhythm.blend * rhythm.blend * (3 - 2 * rhythm.blend);
  rhythm.maxSpeed = R.calmMaxSpeed + (R.burstMaxSpeed - R.calmMaxSpeed) * t;
  rhythm.leaderSpeed = R.calmLeaderSpeed + (R.burstLeaderSpeed - R.calmLeaderSpeed) * t;

  moveLeader(rhythm, dt);
}

/**
 * Fa partire subito uno scatto con il punto guida in (x, y): serve quando il logo esplode.
 * Niente rampa graduale: le cornacchie devono poter volare veloci fin dal primo istante,
 * altrimenti il limite di velocità della calma frenerebbe l'esplosione.
 */
export function forceBurst(rhythm, x, y) {
  rhythm.x = x;
  rhythm.y = y;
  startPhase(rhythm, 'burst');
  rhythm.blend = 1;
  rhythm.maxSpeed = R.burstMaxSpeed;
  rhythm.leaderSpeed = R.burstLeaderSpeed;
  rhythm.changed = true;
}

// Inizia una fase e ne estrae la durata a caso: così gli intervalli non sono mai regolari.
function startPhase(rhythm, mode) {
  const range = mode === 'calm' ? R.calmDuration : R.burstDuration;
  rhythm.mode = mode;
  rhythm.duration = range.min + Math.random() * (range.max - range.min);
  rhythm.timeLeft = rhythm.duration;
  if (mode === 'burst') {
    // All'inizio dello scatto il punto guida punta verso un posto nuovo a caso:
    // lo stormo lo insegue con una virata improvvisa, tutto insieme.
    const margin = safeMargin(rhythm);
    const targetX = margin + Math.random() * Math.max(0, rhythm.width - 2 * margin);
    const targetY = margin + Math.random() * Math.max(0, rhythm.height - 2 * margin);
    rhythm.angle = Math.atan2(targetY - rhythm.y, targetX - rhythm.x);
  }
}

// Il punto guida resta lontano dai bordi: frazione del lato corto dello schermo.
function safeMargin(rhythm) {
  return L.edgeMarginRatio * Math.min(rhythm.width, rhythm.height);
}

function moveLeader(rhythm, dt) {
  const { width, height } = rhythm;
  const margin = safeMargin(rhythm);

  // Vagabondare: la curva è la somma di due onde con periodi diversi. Risultato: un percorso
  // morbido e irregolare, senza numeri casuali a ogni frame (che darebbero un moto tremolante).
  let turn = L.turnRate * 0.5 * (Math.sin(rhythm.time * 0.53) + Math.sin(rhythm.time * 0.31 + 1.7));

  // Fuori dalla zona sicura: il punto guida gira verso il centro, più deciso del solito.
  const outside = rhythm.x < margin || rhythm.x > width - margin ||
    rhythm.y < margin || rhythm.y > height - margin;
  if (outside) {
    const toCenter = Math.atan2(height / 2 - rhythm.y, width / 2 - rhythm.x);
    // Differenza d'angolo riportata tra -π e +π, così gira dal lato più corto.
    const diff = Math.atan2(Math.sin(toCenter - rhythm.angle), Math.cos(toCenter - rhythm.angle));
    const maxTurn = L.turnRate * 3;
    turn = Math.max(-maxTurn, Math.min(maxTurn, diff * 4));
  }

  rhythm.angle += turn * dt;
  rhythm.x += Math.cos(rhythm.angle) * rhythm.leaderSpeed * dt;
  rhythm.y += Math.sin(rhythm.angle) * rhythm.leaderSpeed * dt;
  // Sicurezza: anche nella virata più larga non esce dallo schermo.
  rhythm.x = Math.min(Math.max(rhythm.x, 0), width);
  rhythm.y = Math.min(Math.max(rhythm.y, 0), height);
}

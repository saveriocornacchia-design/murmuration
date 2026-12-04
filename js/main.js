// main.js: punto di ingresso. Prepara il canvas e collega i moduli.
// Per ora fa una sola cosa visibile: con ?debug nell'indirizzo disegna i punti del logo
// sopra il logo statico, per controllare che il campionamento sia corretto.
// Lo stormo vero arriverà nella Fase 3.

import { CONFIG } from './config.js';
import { sampleLogoPoints } from './logo-target.js';

const debug = new URLSearchParams(window.location.search).has('debug');
const canvas = document.querySelector('.hero__canvas');
const logoImage = document.querySelector('.hero__logo');

start().catch((error) => {
  // Se qualcosa va storto la pagina resta comunque leggibile: logo statico e galleria sono HTML.
  console.warn('Murmuration: animation disabled.', error);
});

async function start() {
  // Senza canvas o senza contesto 2D non facciamo nulla: resta il logo statico.
  const ctx = canvas?.getContext('2d');
  if (!ctx) return;

  const logo = await sampleLogoPoints(CONFIG.logo.url, CONFIG.boidCount, CONFIG.logo);

  if (debug) {
    const redraw = () => {
      resizeCanvas(canvas, ctx);
      drawDebugPoints(ctx, logo.points);
    };
    redraw();
    window.addEventListener('resize', redraw);
    console.info(`Murmuration debug: ${logo.points.length / 2} logo points`);
  }
}

// Adatta la risoluzione interna del canvas alla sua misura sullo schermo.
// Senza questo passaggio il disegno sarebbe sfocato sugli schermi ad alta densità.
function resizeCanvas(canvasElement, ctx) {
  const ratio = Math.min(window.devicePixelRatio || 1, CONFIG.canvas.maxDevicePixelRatio);
  const { width, height } = canvasElement.getBoundingClientRect();
  canvasElement.width = Math.round(width * ratio);
  canvasElement.height = Math.round(height * ratio);
  // Da qui in poi disegniamo in pixel CSS: il fattore di scala lo applica il contesto.
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}

// Disegna un puntino per ogni destinazione, esattamente sopra il logo statico.
function drawDebugPoints(ctx, points) {
  const canvasBox = canvas.getBoundingClientRect();
  const logoBox = logoImage.getBoundingClientRect();
  const left = logoBox.left - canvasBox.left;
  const top = logoBox.top - canvasBox.top;
  const radius = CONFIG.debug.pointRadius;

  // Il logo statico diventa tenue, così i punti si distinguono
  logoImage.style.opacity = '0.15';

  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const x = left + points[i] * logoBox.width;
    const y = top + points[i + 1] * logoBox.height;
    ctx.moveTo(x + radius, y);
    ctx.arc(x, y, radius, 0, Math.PI * 2);
  }
  ctx.fill();
}

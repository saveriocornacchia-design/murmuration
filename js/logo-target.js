// logo-target.js: trasforma il logo SVG in un elenco di punti distribuiti in modo uniforme.
// Ogni punto sarà la "destinazione" di una cornacchia quando lo stormo forma il logo.
//
// Idea: disegniamo il logo su un canvas che non si vede, leggiamo quali pixel sono pieni
// e ci appoggiamo sopra una griglia regolare. Le celle della griglia che cadono sul pieno
// diventano punti. Cambiando il passo della griglia otteniamo il numero di punti voluto.

/**
 * @param {string} url            percorso del file SVG
 * @param {number} count          quanti punti servono
 * @param {object} options        { sampleHeight, alphaThreshold }
 * @returns {Promise<{points: Float32Array, aspect: number}>}
 *   points: coppie x,y normalizzate da 0 a 1 rispetto al riquadro del logo
 *           (x = 0 bordo sinistro, 1 bordo destro; y = 0 in alto, 1 in basso);
 *   aspect: larghezza / altezza del logo, per ridisegnarlo senza deformarlo.
 */
export async function sampleLogoPoints(url, count, { sampleHeight, alphaThreshold }) {
  const image = await loadImage(url);
  const aspect = image.naturalWidth / image.naturalHeight;

  const height = sampleHeight;
  const width = Math.round(height * aspect);
  const filled = rasterize(image, width, height, alphaThreshold);

  const spacing = findSpacing(filled, width, height, count);
  const candidates = gridPoints(filled, width, height, spacing);
  const chosen = pickEvenly(candidates, count);

  // Da pixel a coordinate 0..1: così chi usa i punti può ingrandirli a qualsiasi misura.
  const points = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    points[i * 2] = chosen[i * 2] / width;
    points[i * 2 + 1] = chosen[i * 2 + 1] / height;
  }
  return { points, aspect };
}

// Carica l'SVG come immagine. decode() aspetta che sia davvero pronta da disegnare.
async function loadImage(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

// Disegna il logo e restituisce una mappa: 1 = pixel pieno, 0 = vuoto (sfondo, tagli, occhio).
function rasterize(image, width, height, alphaThreshold) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // willReadFrequently: avvisa il browser che leggeremo i pixel, così li tiene in memoria normale
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, width, height);

  const { data } = ctx.getImageData(0, 0, width, height);
  const filled = new Uint8Array(width * height);
  for (let i = 0; i < filled.length; i++) {
    // data contiene 4 valori per pixel (rosso, verde, blu, alfa): ci interessa solo l'alfa
    filled[i] = data[i * 4 + 3] >= alphaThreshold ? 1 : 0;
  }
  return filled;
}

// Punti della griglia con passo "spacing" che cadono su pixel pieni.
// Le righe dispari sono spostate di mezzo passo (come i mattoni di un muro):
// la distribuzione risulta più uniforme di una griglia quadrata.
function gridPoints(filled, width, height, spacing) {
  const result = [];
  let row = 0;
  for (let y = spacing / 2; y < height; y += spacing, row++) {
    const offset = row % 2 === 0 ? spacing / 2 : spacing;
    for (let x = offset; x < width; x += spacing) {
      if (filled[Math.floor(y) * width + Math.floor(x)]) result.push(x, y);
    }
  }
  return result;
}

// Cerca il passo di griglia più largo che dà almeno "count" punti (ricerca per dimezzamento).
function findSpacing(filled, width, height, count) {
  let low = 0.5;      // passo piccolo: tantissimi punti
  let high = height;  // passo enorme: quasi nessun punto
  for (let step = 0; step < 30; step++) {
    const middle = (low + high) / 2;
    if (gridPoints(filled, width, height, middle).length / 2 >= count) low = middle;
    else high = middle;
  }
  return low;
}

// Se la griglia ha prodotto qualche punto in più, ne tiene "count" scelti a intervalli regolari,
// così quelli tolti sono sparsi su tutto il logo e non concentrati in una zona.
function pickEvenly(candidates, count) {
  const total = candidates.length / 2;
  const chosen = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const source = Math.floor((i * total) / count);
    chosen[i * 2] = candidates[source * 2];
    chosen[i * 2 + 1] = candidates[source * 2 + 1];
  }
  return chosen;
}

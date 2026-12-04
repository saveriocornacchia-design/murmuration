// config.js: tutti i numeri regolabili del sito in un solo posto.
// Se vuoi cambiare un comportamento (quanti uccelli, quanto grandi, ecc.)
// modifichi qui e non devi cercare dentro gli altri file.

export const CONFIG = {
  // Numero di cornacchie dello stormo = numero di punti del logo da raggiungere.
  boidCount: 800,

  logo: {
    url: 'assets/logo.svg',
    // Altezza (in pixel) del disegno interno su cui misuriamo il logo.
    // Uguale al viewBox (240): i tagli larghi 5.5 unità restano larghi circa 5 pixel e si riconoscono.
    sampleHeight: 240,
    // Un pixel conta come "logo" se è coperto almeno per metà (alfa da 0 a 255).
    alphaThreshold: 128,
  },

  canvas: {
    // Gli schermi ad alta densità hanno 2, 3 o più pixel fisici per pixel CSS.
    // Oltre 2 la differenza non si vede, ma il lavoro per il telefono cresce molto.
    maxDevicePixelRatio: 2,
  },

  debug: {
    pointRadius: 1.6, // raggio in pixel CSS dei punti mostrati con ?debug
  },
};

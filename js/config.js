// config.js: tutti i numeri regolabili del sito in un solo posto.
// Se vuoi cambiare un comportamento (quanti uccelli, quanto grandi, ecc.)
// modifichi qui e non devi cercare dentro gli altri file.
//
// Unità di misura usate sotto:
//   px     = pixel CSS (quelli del layout, non i pixel fisici dello schermo)
//   px/s   = velocità, pixel percorsi in un secondo
//   px/s²  = accelerazione, quanto può cambiare la velocità in un secondo
//   s      = secondi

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

  // Le tre regole dello stormo (Reynolds): ogni cornacchia guarda solo le vicine.
  boids: {
    // Sotto questa velocità una cornacchia "cadrebbe": la teniamo sempre in movimento.
    // La velocità massima non è qui: la decide il ritmo (sezione rhythm), calma o scatto.
    minSpeed: 50, // px/s
    // Quanto può sterzare in un secondo: basso = curve ampie e morbide, alto = scatti nervosi.
    maxSteer: 420, // px/s²

    // Raggi di vista. Separazione corta (spazio personale), allineamento e coesione
    // più ampi: così l'informazione "giriamo!" passa da vicino a vicino in tutto lo stormo.
    separationRadius: 14, // px
    alignmentRadius: 42, // px
    cohesionRadius: 42, // px
    // Pesi delle regole: quanto conta ciascuna rispetto alle altre.
    separationWeight: 1.8,
    alignmentWeight: 1.1,
    cohesionWeight: 0.7,

    // Bordi morbidi: nella fascia vicino al bordo la cornacchia sterza verso l'interno.
    // La fascia è una frazione del lato più corto, così funziona anche col telefono in verticale.
    edgeMarginRatio: 0.1, // 10% del lato corto
    edgeSteer: 900, // px/s², più forte di maxSteer: il bordo vince sulle altre regole

    // Se il browser si blocca o la scheda torna visibile dopo un po', il tempo trascorso
    // sarebbe enorme e lo stormo "salterebbe": oltre questo limite il passo viene tagliato.
    maxFrameTime: 0.05, // s (equivale a 20 fps)
  },

  // Punto guida: un bersaglio invisibile che vaga nella hero e attira debolmente tutto lo stormo.
  // Serve a tenerlo unito e a farlo virare insieme (criterio 1 di Saverio).
  leader: {
    // Forza di attrazione verso il punto guida, nella stessa scala dei pesi delle regole.
    attractionWeight: 0.45,
    // Il punto guida resta lontano dai bordi: frazione del lato corto.
    edgeMarginRatio: 0.25,
    // Quanto in fretta cambia direzione mentre vaga (radianti al secondo, valore massimo).
    turnRate: 1.2,
  },

  // Ritmo: lo stormo alterna fasi di calma e scatti improvvisi (criterio 3 di Saverio).
  // Ogni durata viene estratta a caso tra min e max, così gli intervalli sono irregolari.
  rhythm: {
    calmDuration: { min: 5, max: 12 }, // s
    burstDuration: { min: 1.5, max: 4 }, // s
    calmMaxSpeed: 110, // px/s, velocità massima delle cornacchie in calma
    burstMaxSpeed: 270, // px/s, velocità massima durante lo scatto
    calmLeaderSpeed: 45, // px/s, il punto guida passeggia
    burstLeaderSpeed: 230, // px/s, il punto guida scappa e lo stormo lo insegue
    // Tempo per passare da una fase all'altra: niente cambi bruschi.
    transitionTime: 1.2, // s
  },

  // Aspetto della cornacchia disegnata.
  crow: {
    size: 7, // px, lunghezza del corpo per una cornacchia a scala 1

    // Battito d'ali: più veloce vola, più in fretta batte le ali.
    flapMinFrequency: 2.5, // battiti al secondo alla velocità minima
    flapMaxFrequency: 7, // battiti al secondo alla velocità di scatto
    flapAmplitude: 0.85, // 0 = ali ferme, 1 = ali che si chiudono del tutto
    // Sotto questa velocità la cornacchia plana: ali aperte e ferme.
    // È più bassa della velocità massima in calma, così in calma molte planano.
    glideSpeed: 85, // px/s
    glideBlend: 30, // px/s, fascia in cui il battito sfuma gradualmente in planata

    // Profondità: ogni cornacchia ha una scala fissa; le piccole sembrano lontane.
    minScale: 0.6,
    maxScale: 1.2,
    // Canvas 2D usa un solo colore per ogni fill: dividiamo le scale in poche fasce,
    // una chiamata di disegno per fascia (3 invece di 800).
    depthBands: 3,
    // Quanto schiarire la fascia più lontana: 0 = nero come le altre, 1 = colore dello sfondo.
    farLightening: 0.4,
  },

  canvas: {
    // Gli schermi ad alta densità hanno 2, 3 o più pixel fisici per pixel CSS.
    // Oltre 2 la differenza non si vede, ma il lavoro per il telefono cresce molto.
    maxDevicePixelRatio: 2,
  },

  debug: {
    pointRadius: 1.6, // raggio in pixel CSS dei punti mostrati con ?debug=points
    // Ogni quanto aggiornare il numero degli fps: più lungo = numero più stabile e leggibile.
    fpsSampleTime: 0.5, // s
  },
};

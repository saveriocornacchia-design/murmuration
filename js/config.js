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

  // Ciclo logo ↔ stormo (formation.js). All'apertura il logo è fermo, poi esplode nello stormo.
  formation: {
    introDuration: 1.5, // s, quanto resta fermo il logo all'apertura
    explodeDuration: 1, // s, durata dell'esplosione prima del volo libero
    // Velocità iniziale delle cornacchie che schizzano via dal centro del logo,
    // ± una frazione a caso: non partono tutte insieme come un cerchio perfetto.
    explodeSpeed: 144, // px/s
    explodeSpeedVariation: 0.4,
    // Angolo casuale intorno alla direzione "dal centro verso fuori" (radianti, ampiezza totale).
    explodeSpread: 6.28, // 2π = giro completo: direzione del tutto casuale
    growTime: 0.6, // s, le cornacchie crescono da invisibili a misura piena
    imageFadeTime: 0.3, // s, il logo statico (<img>) sfuma via (e riappare alla fine di shrink)

    // Volo libero tra un'esplosione e il ritorno al logo (dal secondo ciclo): durata casuale,
    // abbastanza lunga per vedere almeno una calma e uno scatto.
    flightDuration: { min: 15, max: 25 }, // s
    // Il primo volo dopo l'apertura è più corto: chi arriva sul sito vede subito il ciclo completo.
    firstFlightDuration: { min: 6, max: 8 }, // s

    // Ritorno al logo GRANDE (gather). Alto bigLogoRatio × lato corto dello schermo.
    bigLogoRatio: 0.5,
    // Altezza del centro del logo grande, come frazione dell'altezza della hero (0,5 = a metà).
    // Se il logo grande copre troppo nome e sottotitolo, si regola qui.
    bigLogoCenterY: 0.5,
    // Misura delle cornacchie nel logo grande: piena (1) se il logo è alto almeno
    // bigCrowFullSizeHeight, più piccola in proporzione (mai sotto bigCrowMinScale).
    // Sul telefono il logo grande è basso e cornacchie a misura piena farebbero una macchia.
    bigCrowFullSizeHeight: 700, // px
    bigCrowMinScale: 0.35,
    gatherMaxTime: 4, // s, poi chi non è arrivato viene portato al suo punto lo stesso
    gatherRampTime: 1, // s, il richiamo del logo cresce da 0 a pieno, le regole dello stormo calano
    gatherMaxSpeed: 260, // px/s, velocità massima durante il gather
    arriveMaxSteer: 900, // px/s², quanto può sterzare e frenare verso il suo punto
    // Rapidità della correzione verso il punto (1/s): 6 = la velocità giusta in circa 1/6 di secondo.
    arriveGain: 6,
    slowRadius: 80, // px, da qui in poi la cornacchia rallenta per non superare il punto
    lockRadius: 6, // px, più vicina di così la cornacchia si "aggancia" al punto e si ferma
    lockedShare: 0.95, // il gather finisce quando è agganciata questa frazione dello stormo
    // Quanto in fretta una cornacchia agganciata scivola sul punto esatto (per secondo):
    // 8 = in circa mezzo secondo ha fatto quasi tutta la strada.
    snapRate: 8,
    holdBigDuration: 3, // s, il logo grande di cornacchie resta fermo
    shrinkDuration: 1.2, // s, il logo grande si rimpicciolisce fino al posto dell'<img>
    holdDuration: 3, // s, l'<img> resta visibile prima della prossima esplosione
  },

  // Il puntatore (mouse o dito) è un predatore: lo stormo lo fugge, il logo si scompone.
  predator: {
    radius: 110, // px, entro questa distanza dal puntatore le cornacchie scappano
    // Spinta massima di fuga, per chi è proprio sotto il puntatore; cala fino a zero sul bordo
    // del raggio. Più forte di boids.maxSteer: la paura vince sulle regole dello stormo.
    fleeSteer: 1500, // px/s²
    // Margine intorno al riquadro del logo: il logo esplode anche se il puntatore lo sfiora.
    logoPadding: 8, // px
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
    // Il raggio di separazione non è fisso: vale crow.size × separationFactor (calcolato in boids.js),
    // così si adatta da solo se cambia la dimensione delle cornacchie.
    // L'apertura alare a scala 1 è circa crow.size × 1,9 (vedi la sagoma in renderer.js):
    // 2,85 = 1,5 × 1,9, cioè uno spazio personale di 1,5 aperture alari. Con size 10 → 28,5 px.
    separationFactor: 2.85,
    alignmentRadius: 60, // px
    cohesionRadius: 60, // px
    // Campo visivo per allineamento e coesione, in gradi: 360 = vede tutto intorno.
    // Con 270 resta un cono cieco di 90° alle spalle, come negli storni veri:
    // ognuna segue chi ha davanti e lo stormo si stira in file e nastri.
    viewAngle: 270,
    // Quante vicine al massimo contano per allineamento e coesione (gli storni ne seguono 7-10).
    // Nelle zone fitte la spinta a stringersi non cresce: restano zone fitte e zone rade.
    maxNeighbors: 10,
    // Pesi delle regole: quanto conta ciascuna rispetto alle altre.
    // Separazione moderata (una separazione forte allinea tutti a distanza fissa: un reticolo),
    // allineamento forte (lo stormo vira insieme), coesione debole (non si chiude a palla).
    separationWeight: 1.2,
    alignmentWeight: 2.0,
    cohesionWeight: 0.5,

    // Uccelli tutti identici si dispongono in file regolari, come un cristallo.
    // Ogni cornacchia ha una sua velocità preferita (± questa frazione): le più veloci
    // sorpassano le altre, rompono le file e creano zone fitte e zone rade.
    speedVariation: 0.15,
    // Piccola spinta casuale a ogni frame (px/s²): un po' di imprevedibilità individuale.
    jitter: 160,

    // Bordi morbidi: nella fascia vicino al bordo la cornacchia sterza verso l'interno.
    // La fascia è una frazione del lato più corto, così funziona anche col telefono in verticale.
    edgeMarginRatio: 0.12, // 12% del lato corto
    edgeSteer: 1400, // px/s², più forte di maxSteer: il bordo vince sulle altre regole

    // Se il browser si blocca o la scheda torna visibile dopo un po', il tempo trascorso
    // sarebbe enorme e lo stormo "salterebbe": oltre questo limite il passo viene tagliato.
    maxFrameTime: 0.05, // s (equivale a 20 fps)
  },

  // Punto guida: un bersaglio invisibile che vaga nella hero e attira debolmente tutto lo stormo.
  // Serve a tenerlo unito e a farlo virare insieme (criterio 1 di Saverio).
  leader: {
    // Zona libera intorno al punto guida (frazione del lato corto): dentro non c'è attrazione,
    // lo stormo prende la forma che vuole. Fuori il richiamo cresce con la distanza.
    // È la manopola principale tra "gruppo unito" e "forma libera": più grande = più nastri,
    // ma lo stormo può dividersi; più piccola = sempre unito, ma più compatto.
    freeRadiusRatio: 0.2,
    // Forza massima del richiamo, raggiunta a una distanza doppia della zona libera.
    attractionWeight: 0.65,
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
    // px, misura di riferimento della sagoma a scala 1: lunghezza becco-coda ≈ size × 1,28,
    // apertura alare ≈ size × 1,9. Con 7 sembravano crocette, con 14 si accavallavano.
    size: 10,

    // Battito d'ali: più veloce vola, più in fretta batte le ali.
    flapMinFrequency: 2.5, // battiti al secondo alla velocità minima
    // Battiti al secondo alla velocità di scatto. Con 7 le sagome sembravano tremare (soprattutto
    // nel ritorno al logo, dove la velocità è quasi al massimo); le cornacchie vere battono circa 3-4 volte.
    flapMaxFrequency: 4.5,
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

  // Velo dietro ai testi della hero: le cornacchie che passano sotto nome e sottotitolo
  // diventano chiare, così il testo resta sempre leggibile.
  textVeil: {
    padding: 20, // px di margine intorno al riquadro del testo
    opacity: 0.85, // copertura al centro: 0 = nessun velo, 1 = cornacchie invisibili sotto il testo
    // Fino a questa frazione del raggio il velo è pieno, poi sfuma a zero sul bordo.
    solidPart: 0.6,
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

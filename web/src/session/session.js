// Modulo 4 - Sessione XR e revisione: conversioni CAD <-> scena, misura, annotazioni, prestazioni.
//
// cad_to_scene è la matrice 4x4 (riga per riga) scritta dal convertitore in axes.json:
// porta un punto CAD (mm) nella scena (m, Y in alto). Il collegamento con WebXR (pulsanti VR/MR,
// controller, puntatore) è fornito in src/app/main.js e chiama queste funzioni.
// Nel modulo 4 si implementano le funzioni marcate "DA IMPLEMENTARE".

// ----------------------------------------------------------------------------- DA IMPLEMENTARE (modulo 4)

/** Applica la matrice 4x4 M (riga per riga) al punto p = [x, y, z]. */
export function transformPoint(M, p) {
  throw new Error('Da implementare (modulo 4)');
}

/** Inversa di una trasformazione affine 4x4 (parte 3x3 qualsiasi purché invertibile, ultima riga 0 0 0 1). */
export function invertAffine(M) {
  throw new Error('Da implementare (modulo 4)');
}

export const cadToScene = (cadToSceneM, p) => transformPoint(cadToSceneM, p);
export const sceneToCad = (cadToSceneM, p) => transformPoint(invertAffine(cadToSceneM), p);

/** Distanza in mm tra due punti della scena (metri), arrotondata al centesimo di mm. */
export function measureMm(cadToSceneM, pScene, qScene) {
  throw new Error('Da implementare (modulo 4)');
}

/** Verifica di scala: la quota misurata (mm) differisce da quella attesa al più di tolPct per cento? */
export function scaleCheck(measuredMm, expectedMm, tolPct = 1) {
  throw new Error('Da implementare (modulo 4)');
}

/** Annotazione di revisione che può tornare al CAD.
 *  a = { parte, puntoScena: [m], testo, autore }, meta = { modello, versione, cad_to_scene }
 *  Ritorna { modello, versione, parte, punto_cad_mm: [x,y,z] arrotondato a 0,01 mm, testo, autore, ora: ISO } */
export function makeAnnotation(a, meta, now = new Date()) {
  throw new Error('Da implementare (modulo 4)');
}

/** File di esportazione delle annotazioni (testo JSON): intestazione con modello, versione,
 *  unità e sistema di riferimento ("CAD, mm"), poi l'elenco. Rifiuta annotazioni di un'altra versione. */
export function exportAnnotations(list, meta) {
  throw new Error('Da implementare (modulo 4)');
}

/** Statistiche dei fotogrammi su una finestra mobile di `windowMs` millisecondi. */
export class FrameStats {
  constructor(windowMs = 2000) { this.windowMs = windowMs; this.samples = []; }
  /** dt: durata del fotogramma in ms */
  push(dt) {
    throw new Error('Da implementare (modulo 4)');
  }
  /** fotogrammi al secondo medi nella finestra */
  fps() {
    throw new Error('Da implementare (modulo 4)');
  }
  /** fotogrammi al secondo del fotogramma più lento nella finestra */
  minFps() {
    throw new Error('Da implementare (modulo 4)');
  }
}

/** Stati del meccanismo e regole. stati: elenco del descrittore [{ nome, coppia, intervallo: [min, max], segnale? }];
 *  coords: { nomeCoppia: valore }; prev: nome dello stato precedente o null.
 *  Lo stato corrente è il primo dell'elenco la cui coppia sta nell'intervallo (estremi compresi), altrimenti null.
 *  Ritorna { state, entered, signal }: entered è il nome dello stato se è appena cambiato, altrimenti null;
 *  signal è il segnale dello stato appena entrato (es. "vibrazione"), altrimenti null. */
export function updateState(stati, coords, prev) {
  throw new Error('Da implementare (modulo 4)');
}

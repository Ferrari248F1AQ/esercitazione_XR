// Modulo 2 - Editor del descrittore cinematico: operazioni sul descrittore e verifiche.
//
// Il descrittore (JSON) descrive il comportamento del modello su quattro livelli: membri e coppie
// (gradi di libertà e vincoli), interazione (parti afferrabili), stati e regole, moti automatici.
// Contiene solo riferimenti: nomi delle occorrenze dello STEP e
// identificativi degli assi del catalogo. Nessuna coordinata scritta a mano.
//
// L'interfaccia grafica (src/app/editor-ui.js) è fornita e chiama queste funzioni.
// Nel modulo 2 si implementano le funzioni marcate "DA IMPLEMENTARE".

import { sub, cross, norm, normalize } from '../lib/linalg.js';

// ----------------------------------------------------------------------------- fornito
export function newDescriptor(catalog) {
  return { modello: catalog.modello, versione: catalog.versione, unita: 'mm', membri: [], coppie: [] };
}

export function addMember(desc, nome, fisso = false) {
  if (desc.membri.some((m) => m.nome === nome)) throw new Error(`membro ${nome} già presente`);
  desc.membri.push({ nome, ...(fisso ? { fisso: true } : {}), parti: [] });
  return desc;
}

export const axesOfPart = (catalog, part) => catalog.assi.filter((a) => a.parte === part);

export function memberOfPart(desc, part, catalog) {
  // un'occorrenza appartiene al membro che la contiene, o che contiene un suo antenato
  for (let p = part; p; p = catalog?.padri?.[p]) {
    const m = desc.membri.find((mm) => mm.parti.includes(p));
    if (m) return m.nome;
  }
  return null;
}

// ----------------------------------------------------------------------------- DA IMPLEMENTARE (modulo 2)

/** Assegna l'occorrenza `part` al membro `member` (togliendola da un eventuale altro membro). */
export function assignPart(desc, part, member) {
  throw new Error('Da implementare (modulo 2)');
}

/** Assi del catalogo coassiali con l'asse `axisId` (stessa retta entro tol mm), escluso lui stesso.
 *  Servono a capire quali parti condividono quell'asse: perno, fori, boccole. */
export function coaxialAxes(catalog, axisId, tol = 0.01) {
  throw new Error('Da implementare (modulo 2)');
}

/** Membri che possiedono una parte con un asse coassiale ad `axisId` (asse compreso).
 *  Se sono esattamente due, sono i due membri di una coppia su quell'asse. */
export function membersOnAxis(desc, catalog, axisId) {
  throw new Error('Da implementare (modulo 2)');
}

/** Aggiunge una coppia. g = { nome, tipo: 'rotoidale'|'prismatico', membri: [i, j], asse, limiti?, inverti?, azionato? } */
export function addJoint(desc, g) {
  throw new Error('Da implementare (modulo 2)');
}

/** Numero di anelli indipendenti del grafo membri-coppie: coppie - membri + componenti connesse. */
export function loopCount(desc) {
  throw new Error('Da implementare (modulo 2)');
}

/** Verifica le sezioni del comportamento oltre a membri e coppie. Ritorna un elenco di errori.
 *  interazione.afferrabili: ogni parte esiste nello STEP e appartiene a un membro non fisso.
 *  stati: nomi univoci; coppia esistente; intervallo [min, max] con min < max.
 *  moti: coppia esistente; durata_s > 0; legge "lineare" o "cicloidale";
 *        valore finale "a" dentro i limiti della coppia, se la coppia ne ha. */
export function validateBehaviour(desc, catalog) {
  throw new Error('Da implementare (modulo 2)');
}

/** Verifica il descrittore rispetto al catalogo. Ritorna { errors: [], warnings: [], loops, unassigned: [] }.
 *  Errori: nomi di membro ripetuti; membri fissi diversi da uno; parti inesistenti o assegnate due volte;
 *          coppie con membri inesistenti o uguali, asse inesistente, limiti con min >= max,
 *          più di una coppia azionata; meccanismo non connesso; errori di validateBehaviour.
 *  Avvisi: occorrenze non assegnate (direttamente o tramite un antenato);
 *          asse di una coppia che non appartiene a parti dei due membri;
 *          nessuna coppia azionata. */
export function validate(desc, catalog) {
  throw new Error('Da implementare (modulo 2)');
}

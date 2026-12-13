// Modulo 3 - Solutore generale di vincoli e azionamento della mano.
//
// Il solutore non conosce il morsetto: riceve il descrittore (membri e coppie) e il catalogo
// degli assi, e calcola le pose dei membri risolvendo le equazioni delle coppie.
// Tutto è in coordinate CAD (mm): la trasformazione verso la scena la applica la radice "CAD".
//
// Incognite: la posa (R, t) di ogni membro non fisso, rispetto alla configurazione dello STEP
// (all'inizio R = I, t = 0). Un punto p del membro, dato nella configurazione dello STEP,
// si trova in R p + t.
//
// Nel modulo 3 si implementano le funzioni marcate "DA IMPLEMENTARE": le equazioni delle coppie,
// dell'azionamento, della mano e dei limiti, e i gradi di libertà. Il ciclo iterativo (solve) è fornito.

import { add, sub, scale, dot, cross, norm, normalize, I3, mulMV, mulMM, expSO3, perpBasis, solveLinear, rank } from '../lib/linalg.js';

export const W_HARD = 1000;   // peso delle equazioni rigide (coppie, limiti, azionamento)
export const L_REF = 50;      // mm: rende confrontabili equazioni di direzione e di posizione
const DEG = Math.PI / 180;

// ----------------------------------------------------------------------------- fornito
export function createModel(descriptor, catalog) {
  const axes = new Map(catalog.assi.map((a) => [a.id, a]));
  const members = descriptor.membri.map((m) => ({ name: m.nome, fixed: !!m.fisso, parts: m.parti }));
  const index = new Map(members.map((m, i) => [m.name, i]));
  const joints = descriptor.coppie.map((g) => {
    const ax = axes.get(g.asse);
    if (!ax) throw new Error(`coppia ${g.nome}: asse ${g.asse} non trovato nel catalogo`);
    let a0 = normalize(ax.direzione);
    if (g.inverti) a0 = scale(a0, -1);
    const [b1, b2] = perpBasis(a0);
    const [mi, mj] = g.membri.map((n) => {
      if (!index.has(n)) throw new Error(`coppia ${g.nome}: membro ${n} inesistente`);
      return index.get(n);
    });
    return { name: g.nome, type: g.tipo, i: mi, j: mj, p0: ax.centro, a0, b1, b2,
             limits: g.limiti || null, driven: !!g.azionato };
  });
  const free = members.map((m, i) => i).filter((i) => !members[i].fixed);
  return { members, joints, free, index };
}

export function initialState(model) {
  return { poses: model.members.map(() => ({ R: I3(), t: [0, 0, 0] })) };
}

export const cloneState = (s) => ({ poses: s.poses.map((p) => ({ R: p.R.map((r) => [...r]), t: [...p.t] })) });

// Punto e direzione del membro m nella posa corrente
export const placePoint = (pose, p) => add(mulMV(pose.R, p), pose.t);
export const placeDir = (pose, d) => mulMV(pose.R, d);

// Applica l'incremento x (6 numeri per membro libero: rotazione w, traslazione v)
export function applyIncrement(model, state, x) {
  const s = cloneState(state);
  model.free.forEach((m, k) => {
    const w = x.slice(6 * k, 6 * k + 3), v = x.slice(6 * k + 3, 6 * k + 6);
    s.poses[m].R = mulMM(expSO3(w), s.poses[m].R);
    s.poses[m].t = add(s.poses[m].t, v);
  });
  return s;
}

// Matrice 4x4 (riga per riga) del membro, per aggiornare la scena
export function memberMatrix(state, m) {
  const { R, t } = state.poses[m];
  return [[...R[0], t[0]], [...R[1], t[1]], [...R[2], t[2]], [0, 0, 0, 1]];
}

// Jacobiano numerico delle residue rispetto agli incrementi dei membri liberi
export function numericJacobian(model, state, resFn, h = 1e-6) {
  const r0 = resFn(state), n = 6 * model.free.length;
  const J = r0.map(() => new Array(n).fill(0));
  for (let k = 0; k < n; k++) {
    const x = new Array(n).fill(0); x[k] = h;
    const r1 = resFn(applyIncrement(model, state, x));
    for (let e = 0; e < r0.length; e++) J[e][k] = (r1[e] - r0[e]) / h;
  }
  return { r0, J };
}

// ----------------------------------------------------------------------------- DA IMPLEMENTARE (modulo 3)

/** Coordinata della coppia: angolo in gradi (rotoidale) o spostamento in mm (prismatico)
 *  del membro j rispetto al membro i, misurato attorno (lungo) all'asse a0 della coppia.
 *  Vale 0 nella configurazione dello STEP. */
export function jointCoordinate(state, joint) {
  throw new Error('Da implementare (modulo 3)');
}

/** Equazioni di una coppia (5 residue, nulle quando la coppia è rispettata), non pesate.
 *  Rotoidale: il punto p0 dei due membri coincide (3) e l'asse a0 resta parallelo (2).
 *  Prismatico: nessuna rotazione relativa (3) e spostamento solo lungo l'asse (2).
 *  Le residue di direzione vanno moltiplicate per L_REF, così sono in mm come le altre. */
export function jointResiduals(state, joint) {
  throw new Error('Da implementare (modulo 3)');
}

/** Tutte le residue del sistema, già pesate.
 *  opts.drive = { joint: nome, value: gradi o mm }  azionamento imposto (rigido)
 *  opts.hand  = { member: indice, local: punto di presa nella configurazione dello STEP,
 *                 target: posizione della mano (CAD, mm), k: rigidezza relativa }  vincolo cedevole
 *  active     = Map nome coppia -> valore limite da imporre (limiti di corsa attivi)
 *  Rigide (coppie, limiti, azionamento) con peso W_HARD; la mano con peso sqrt(k). */
export function residuals(model, state, opts = {}, active = new Map()) {
  throw new Error('Da implementare (modulo 3)');
}

/** Limiti di corsa violati nello stato corrente: Map nome coppia -> limite da imporre. */
export function activeLimits(model, state) {
  throw new Error('Da implementare (modulo 3)');
}

/** FORNITO. Risolve il sistema con Gauss-Newton smorzato (Levenberg-Marquardt), partendo da state.
 *  Usa le funzioni da implementare: residuals, activeLimits, jointResiduals.
 *  A ogni iterazione: limiti attivi, residue r, jacobiano numerico J,
 *  (J^T J + lambda I) dx = -J^T r, passo limitato, accettato solo se riduce |r|^2.
 *  Ritorna { state, iterations, error } con error = massima residua di coppia in mm (non pesata). */
export function solve(model, state, opts = {}) {
  const maxIt = opts.iterations ?? 12, tol = opts.tol ?? 1e-6;
  let s = state, lambda = 1e-3, it = 0;
  const n = 6 * model.free.length;
  const cost = (r) => r.reduce((a, v) => a + v * v, 0);
  for (; it < maxIt; it++) {
    const active = activeLimits(model, s);
    const f = (st) => residuals(model, st, opts, active);
    const { r0, J } = numericJacobian(model, s, f);
    const c0 = cost(r0);
    if (c0 < tol * tol) break;
    const JtJ = Array.from({ length: n }, (_, a) => Array.from({ length: n }, (_, b) => {
      let v = 0; for (let e = 0; e < r0.length; e++) v += J[e][a] * J[e][b]; return v;
    }));
    const g = Array.from({ length: n }, (_, a) => { let v = 0; for (let e = 0; e < r0.length; e++) v += J[e][a] * r0[e]; return -v; });
    let accepted = false;
    for (let tries = 0; tries < 8 && !accepted; tries++) {
      const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v + lambda * Math.max(JtJ[a][a], 1e-9) : v)));
      let dx = solveLinear(A, g);
      for (let k = 0; k < model.free.length; k++) {           // passo limitato: 0,2 rad e 20 mm
        const w = norm(dx.slice(6 * k, 6 * k + 3)), v = norm(dx.slice(6 * k + 3, 6 * k + 6));
        const f2 = Math.min(1, 0.2 / (w || 1e-30), 20 / (v || 1e-30));
        for (let q = 6 * k; q < 6 * k + 6; q++) dx[q] *= f2;
      }
      const trial = applyIncrement(model, s, dx);
      if (cost(f(trial)) < c0) { s = trial; lambda = Math.max(lambda / 3, 1e-9); accepted = true; }
      else lambda *= 4;
    }
    if (!accepted) break;
  }
  let error = 0;
  for (const j of model.joints) for (const v of jointResiduals(s, j)) error = Math.max(error, Math.abs(v));
  return { state: s, iterations: it, error };
}

/** Legge di moto normalizzata: per tau in [0, 1] restituisce s in [0, 1] (valori esterni: si satura).
 *  "lineare": s = tau.  "cicloidale": s = tau - sin(2 pi tau) / (2 pi), con velocità nulla agli estremi. */
export function motionLaw(legge, tau) {
  throw new Error('Da implementare (modulo 3)');
}

/** FORNITO. Valore della coppia al tempo t (s) di un moto automatico partito dal valore `start`. */
export function motionValue(moto, start, t) {
  return start + (moto.a - start) * motionLaw(moto.legge, t / moto.durata_s);
}

/** Gradi di libertà del meccanismo nella configurazione corrente:
 *  6 x (membri liberi) - rango dello jacobiano delle sole equazioni delle coppie.
 *  (Il criterio di Grübler non basta: il quadrilatero spaziale con assi paralleli è iperstatico.) */
export function dof(model, state) {
  throw new Error('Da implementare (modulo 3)');
}

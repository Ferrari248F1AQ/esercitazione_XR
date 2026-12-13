// RANSAC per trovare un piano in una nuvola di punti (slide «Il metodo RANSAC»). Modulo fornito, senza three.js né DOM.
// Punti: array di [x, y, z] (in qualunque unità, purché coerente con tol).
import { sub, cross, dot, norm, scale, add, normalize, solveLinear } from './linalg.js';

/** Numero di tentativi perché, con probabilità P, almeno una terna sia tutta di punti buoni,
 *  se la frazione di punti buoni è p:  N = log(1 − P) / log(1 − p³). Esempio: p = 0,6, P = 0,99 → 19. */
export function ransacTrials(p, P = 0.99, k = 3) {
  if (p <= 0) return Infinity;
  if (p >= 1) return 1;
  return Math.ceil(Math.log(1 - P) / Math.log(1 - p ** k));
}

/** Piano per tre punti: { n (versore), d } con n·x = d; null se i punti sono (quasi) allineati. */
export function planeFrom3(a, b, c) {
  const n = cross(sub(b, a), sub(c, a)), l = norm(n);
  if (l < 1e-12) return null;
  const u = scale(n, 1 / l);
  return { n: u, d: dot(u, a) };
}

/** Piano ai minimi quadrati sui punti: passa per il baricentro, normale = autovettore della covarianza
 *  con l'autovalore più piccolo (iterazione inversa). `hint` sceglie il verso della normale. */
export function fitPlane(points, hint = [0, 1, 0]) {
  const m = points.length;
  let c = [0, 0, 0];
  for (const p of points) c = add(c, p);
  c = scale(c, 1 / m);
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of points) { const q = sub(p, c); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] += q[i] * q[j]; }
  const tr = C[0][0] + C[1][1] + C[2][2] || 1;
  const A = C.map((r, i) => r.map((v, j) => v + (i === j ? 1e-9 * tr : 0)));   // regolarizzazione: piano perfetto
  let n = normalize(hint.map((v, i) => v + 1e-3 * (i + 1)));
  for (let it = 0; it < 30; it++) n = normalize(solveLinear(A, n));
  if (dot(n, hint) < 0) n = scale(n, -1);
  return { n, d: dot(n, c), centroid: c };
}

/** RANSAC: piano con più punti entro `tol`. Il numero di tentativi si adatta alla frazione di punti buoni
 *  trovata finora (ransacTrials), con un massimo `maxTrials`. Alla fine il piano si ricalcola sui punti accettati.
 *  random: funzione che dà numeri in [0, 1) (per test ripetibili).
 *  Ritorna { n, d, inliers: indici, trials } oppure null se i punti sono meno di 3. */
export function ransacPlane(points, { tol = 0.005, P = 0.99, maxTrials = 200, hint = [0, 1, 0], random = Math.random } = {}) {
  const m = points.length;
  if (m < 3) return null;
  let best = null, bestCount = 0, needed = maxTrials, trials = 0;
  while (trials < Math.min(needed, maxTrials)) {
    trials++;
    const i = Math.floor(random() * m), j = Math.floor(random() * m), k = Math.floor(random() * m);
    if (i === j || j === k || i === k) continue;
    const pl = planeFrom3(points[i], points[j], points[k]);
    if (!pl) continue;
    let count = 0;
    for (const p of points) if (Math.abs(dot(pl.n, p) - pl.d) <= tol) count++;
    if (count > bestCount) { bestCount = count; best = pl; needed = ransacTrials(count / m, P); }
  }
  if (!best) return null;
  const inliers = [];
  points.forEach((p, idx) => { if (Math.abs(dot(best.n, p) - best.d) <= tol) inliers.push(idx); });
  const fit = inliers.length >= 3 ? fitPlane(inliers.map((idx) => points[idx]), hint) : { ...best };
  if (dot(fit.n, hint) < 0) { fit.n = scale(fit.n, -1); fit.d = -fit.d; }
  return { n: fit.n, d: fit.d, inliers, trials };
}

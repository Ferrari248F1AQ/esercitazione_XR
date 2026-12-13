// Algebra lineare minima per il solutore. Modulo fornito: non fa parte del lavoro degli studenti.
// Vettori: array di 3 numeri. Matrici 3x3: array di 3 righe.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => scale(a, 1 / norm(a));

export const I3 = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
export const mulMV = (M, v) => [dot(M[0], v), dot(M[1], v), dot(M[2], v)];
export function mulMM(A, B) {
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i][j] = A[i][0] * B[0][j] + A[i][1] * B[1][j] + A[i][2] * B[2][j];
  return C;
}

// Matrice di rotazione da vettore di rotazione w (formula di Rodrigues): angolo |w|, asse w/|w|
export function expSO3(w) {
  const th = norm(w);
  if (th < 1e-12) return [[1, -w[2], w[1]], [w[2], 1, -w[0]], [-w[1], w[0], 1]];
  const [x, y, z] = scale(w, 1 / th), c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  return [[c + x * x * C, x * y * C - z * s, x * z * C + y * s],
          [y * x * C + z * s, c + y * y * C, y * z * C - x * s],
          [z * x * C - y * s, z * y * C + x * s, c + z * z * C]];
}

// Due versori ortogonali tra loro e ad a
export function perpBasis(a) {
  const t = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const b1 = normalize(cross(a, t));
  return [b1, cross(a, b1)];
}

// Risolve A x = b (A quadrata n x n) con eliminazione di Gauss e pivot parziale
export function solveLinear(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-300) throw new Error('sistema singolare');
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / d;
      if (f !== 0) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / M[r][r];
  }
  return x;
}

// Rango numerico di una matrice m x n (righe = equazioni), eliminazione con pivot completo
export function rank(J, tol = 1e-7) {
  const M = J.map((r) => [...r]), m = M.length, n = m ? M[0].length : 0;
  let maxAbs = 0;
  for (const r of M) for (const v of r) maxAbs = Math.max(maxAbs, Math.abs(v));
  const eps = tol * Math.max(1, maxAbs);
  let rk = 0;
  const used = new Array(n).fill(false);
  for (let row = 0; row < m && rk < n; ) {
    let br = -1, bc = -1, bv = eps;
    for (let r = row; r < m; r++) for (let c = 0; c < n; c++) if (!used[c] && Math.abs(M[r][c]) > bv) { bv = Math.abs(M[r][c]); br = r; bc = c; }
    if (br < 0) break;
    [M[row], M[br]] = [M[br], M[row]];
    for (let r = row + 1; r < m; r++) {
      const f = M[r][bc] / M[row][bc];
      for (let c = 0; c < n; c++) M[r][c] -= f * M[row][c];
    }
    used[bc] = true; rk++; row++;
  }
  return rk;
}

// Test del RANSAC fornito (web/src/lib/ransac.js): ricerca del piano del banco in una nuvola con pavimento e punti estranei.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ransacPlane, ransacTrials, planeFrom3, fitPlane } from '../src/lib/ransac.js';

function lcg(seed) { let s = seed >>> 0; return () => ((s = (1664525 * s + 1013904223) >>> 0) / 2 ** 32); }

test('numero di tentativi della slide 21: p = 0,6, P = 99 % → 19', () => {
  assert.equal(ransacTrials(0.6, 0.99), 19);
  assert.equal(ransacTrials(1), 1);
});

test('piano per tre punti e piano ai minimi quadrati', () => {
  const pl = planeFrom3([0, 0.75, 0], [1, 0.75, 0], [0, 0.75, 1]);
  assert.ok(Math.abs(Math.abs(pl.n[1]) - 1) < 1e-12 && Math.abs(Math.abs(pl.d) - 0.75) < 1e-12);
  assert.equal(planeFrom3([0, 0, 0], [1, 1, 1], [2, 2, 2]), null);
  const f = fitPlane([[0, 1, 0], [1, 1, 0], [0, 1, 1], [1, 1, 1]]);
  assert.ok(Math.abs(f.n[1] - 1) < 1e-9 && Math.abs(f.d - 1) < 1e-9);
});

test('banco a 0,75 m fra pavimento e punti estranei (700 punti, tolleranza 20 mm)', () => {
  const r = lcg(7), pts = [];
  for (let i = 0; i < 423; i++) pts.push([r() * 1.2, 0.75 + (r() - 0.5) * 0.01, r() * 0.6]);   // banco, rumore ±5 mm
  for (let i = 0; i < 180; i++) pts.push([r() * 3 - 1, (r() - 0.5) * 0.01, r() * 3 - 1]);       // pavimento
  for (let i = 0; i < 97; i++) pts.push([r() * 2, r() * 1.5, r() * 2]);                          // punti estranei
  const res = ransacPlane(pts, { tol: 0.02, random: lcg(3) });
  assert.ok(res.n[1] > 0.999, `normale ${res.n}`);
  assert.ok(Math.abs(res.d - 0.75) < 0.003, `quota ${res.d}`);
  assert.ok(res.inliers.length >= 423 && res.inliers.length < 450, `${res.inliers.length} punti accettati`);
  assert.ok(res.trials <= 200);
});

// Test del modulo 3 (solutore). Esegui da web/:  node --test tests/solver.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createModel, initialState, solve, dof, jointCoordinate, residuals, cloneState } from '../src/solver/solver.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/morsetto/${f}`, import.meta.url)));
const desc = load('descriptor.json'), cat = load('axes.json');
const J = (m, n) => m.joints.find((j) => j.name === n);

// Valori calcolati in modo indipendente con la soluzione in forma chiusa del quadrilatero
const REF = [[30, 12.4241], [65, 60.1645], [100, 86.9788], [7.13, -0.9848]];

test('configurazione dello STEP: coppie rispettate, coordinate nulle', () => {
  const m = createModel(desc, cat), s = initialState(m);
  for (const j of m.joints) assert.ok(Math.abs(jointCoordinate(s, j)) < 1e-9);
  assert.ok(Math.max(...residuals(m, s).map(Math.abs)) < 1e-6);
});

test('il morsetto ha 1 grado di libertà', () => {
  const m = createModel(desc, cat);
  assert.equal(dof(m, initialState(m)), 1);
});

test('azionando la leva il braccio segue la cinematica del quadrilatero', () => {
  const m = createModel(desc, cat);
  let s = initialState(m), prev = 0;
  for (const [lev, arm] of REF.slice(0, 3)) {
    for (let a = prev + 5; a <= lev; a += 5) s = solve(m, s, { drive: { joint: 'D', value: a } }).state; // passi piccoli
    const r = solve(m, s, { drive: { joint: 'D', value: lev } });
    s = r.state; prev = lev;
    assert.ok(r.error < 1e-4, `errore di chiusura ${r.error} mm`);
    assert.ok(Math.abs(jointCoordinate(s, J(m, 'A')) - arm) < 0.01, `leva ${lev}: braccio ${jointCoordinate(s, J(m, 'A'))}, atteso ${arm}`);
  }
});

test('punto morto: a 7,13 gradi il braccio scende sotto la chiusura', () => {
  const m = createModel(desc, cat);
  const r = solve(m, initialState(m), { drive: { joint: 'D', value: 7.13 } });
  assert.ok(Math.abs(jointCoordinate(r.state, J(m, 'A')) - REF[3][1]) < 0.01);
});

test('la mano trascina la leva e il limite di corsa la ferma a 0', () => {
  const m = createModel(desc, cat);
  let s = initialState(m);
  for (let a = 5; a <= 40; a += 5) s = solve(m, s, { drive: { joint: 'D', value: a } }).state;
  const grip = [-127.5, 36, 0];                      // impugnatura, configurazione dello STEP
  const lever = m.index.get('leva');
  // la mano spinge l'impugnatura molto oltre la battuta di chiusura
  for (let k = 0; k < 30; k++) s = solve(m, s, { hand: { member: lever, local: grip, target: [-120, 0, 0], k: 1 } }).state;
  const d = jointCoordinate(s, J(m, 'D'));
  assert.ok(d > -0.01 && d < 0.5, `leva a ${d} gradi`);
});

test('dalla soluzione precedente bastano poche iterazioni', () => {
  const m = createModel(desc, cat);
  let s = initialState(m);
  for (let a = 5; a <= 30; a += 5) s = solve(m, s, { drive: { joint: 'D', value: a } }).state;
  const r = solve(m, cloneState(s), { drive: { joint: 'D', value: 35 } });
  assert.ok(r.iterations <= 6, `${r.iterations} iterazioni`);
});

test('legge di moto cicloidale: estremi, metà corsa, velocità nulla agli estremi', async () => {
  const { motionLaw, motionValue } = await import('../src/solver/solver.js');
  assert.equal(motionLaw('cicloidale', 0), 0);
  assert.ok(Math.abs(motionLaw('cicloidale', 0.5) - 0.5) < 1e-12);
  assert.ok(Math.abs(motionLaw('cicloidale', 1) - 1) < 1e-12);
  assert.ok(motionLaw('cicloidale', 0.01) < 0.001);             // parte lentamente
  assert.equal(motionLaw('lineare', 0.25), 0.25);
  assert.equal(motionLaw('lineare', 2), 1);                      // saturazione
  assert.ok(Math.abs(motionValue({ a: 0, durata_s: 1, legge: 'cicloidale' }, 100, 0.5) - 50) < 1e-9);
});

test('moto automatico: chiusura cicloidale da 100 a 0 gradi seguita dal solutore', async () => {
  const { motionValue } = await import('../src/solver/solver.js');
  const m = createModel(desc, cat);
  let s = initialState(m);
  for (let a = 5; a <= 100; a += 5) s = solve(m, s, { drive: { joint: 'D', value: a } }).state;
  const moto = desc.moti.find((x) => x.nome === 'chiusura automatica');
  for (let f = 1; f <= 72; f++) s = solve(m, s, { drive: { joint: 'D', value: motionValue(moto, 100, f / 72) }, iterations: 6 }).state;
  assert.ok(Math.abs(jointCoordinate(s, J(m, 'D'))) < 0.01);
  assert.ok(Math.abs(jointCoordinate(s, J(m, 'A'))) < 0.01);
});

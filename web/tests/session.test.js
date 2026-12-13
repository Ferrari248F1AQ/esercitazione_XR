// Test del modulo 4 (sessione e revisione). Esegui da web/:  node --test tests/session.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { transformPoint, invertAffine, cadToScene, sceneToCad, measureMm, scaleCheck, makeAnnotation, exportAnnotations, FrameStats } from '../src/session/session.js';

const cat = JSON.parse(readFileSync(new URL('../../data/morsetto/axes.json', import.meta.url)));
const M = cat.cad_to_scene;
const close = (a, b, e = 1e-9) => a.every((v, i) => Math.abs(v - b[i]) < e);
const ZUP = [[0.001, 0, 0, 0], [0, 0, 0.001, 0], [0, -0.001, 0, 0], [0, 0, 0, 1]]; // CAD con Z in alto

test('CAD con Z in alto: la quota verticale finisce su Y della scena, in metri', () => {
  assert.ok(close(cadToScene(ZUP, [10, 20, 300]), [0.01, 0.3, -0.02]));
});

test('andata e ritorno CAD -> scena -> CAD', () => {
  for (const MM of [M, ZUP, [[0, -0.002, 0, 1], [0.002, 0, 0, 2], [0, 0, 0.002, 3], [0, 0, 0, 1]]]) {
    const p = [12.5, -40, 36];
    assert.ok(close(sceneToCad(MM, cadToScene(MM, p)), p, 1e-9));
  }
});

test('inversa affine: M per inversa = identità', () => {
  const MM = [[0, -0.002, 0, 1], [0.002, 0, 0, 2], [0, 0, 0.002, 3], [0, 0, 0, 1]], Mi = invertAffine(MM);
  const p = [1, 2, 3];
  assert.ok(close(transformPoint(Mi, transformPoint(MM, p)), p));
});

test('misura dell\'interasse dei fulcri: 40,00 mm', () => {
  assert.equal(measureMm(M, cadToScene(M, [0, 36, 0]), cadToScene(M, [-40, 36, 0])), 40);
});

test('verifica di scala', () => {
  assert.equal(scaleCheck(40.2, 40).ok, true);
  assert.equal(scaleCheck(40000, 40).ok, false);    // tipico errore mm/m
});

test('annotazione in coordinate CAD e con versione', () => {
  const meta = { modello: cat.modello, versione: 'v1', cad_to_scene: M };
  const a = makeAnnotation({ parte: 'Tampone:1', puntoScena: cadToScene(M, [85, 10.004, 0]), testo: 'gioco eccessivo' }, meta, new Date(0));
  assert.deepEqual(a.punto_cad_mm, [85, 10, 0]);
  assert.equal(a.versione, 'v1'); assert.equal(a.ora, '1970-01-01T00:00:00.000Z');
  const out = JSON.parse(exportAnnotations([a], meta));
  assert.equal(out.unita, 'mm'); assert.equal(out.annotazioni.length, 1);
  assert.throws(() => exportAnnotations([{ ...a, versione: 'v0' }], meta));
});

test('statistiche dei fotogrammi', () => {
  const s = new FrameStats(2000);
  for (let k = 0; k < 200; k++) s.push(1000 / 72);          // 13,89 ms: visore a 72 Hz
  assert.ok(Math.abs(s.fps() - 72) < 0.5);
  s.push(2000 / 72);                                         // un fotogramma perso: dura due periodi, 27,78 ms
  assert.ok(Math.abs(s.minFps() - 36) < 1e-9);
  assert.ok(s.samples.reduce((a, v) => a + v, 0) < 2000 + 2000 / 72);
});

test('stati: passaggio da aperto a serrato con segnale di vibrazione', async () => {
  const { updateState } = await import('../src/session/session.js');
  const desc = JSON.parse(readFileSync(new URL('../../data/morsetto/descriptor.json', import.meta.url)));
  let r = updateState(desc.stati, { D: 40 }, null);
  assert.deepEqual(r, { state: 'aperto', entered: 'aperto', signal: null });
  r = updateState(desc.stati, { D: 30 }, 'aperto');
  assert.equal(r.entered, null);
  r = updateState(desc.stati, { D: 3 }, 'aperto');
  assert.deepEqual(r, { state: 'serrato', entered: 'serrato', signal: 'vibrazione' });
  assert.equal(updateState(desc.stati, { D: 120 }, 'serrato').state, null);
});

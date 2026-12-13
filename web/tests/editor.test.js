// Test del modulo 2 (editor del descrittore). Esegui da web/:  node --test tests/editor.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newDescriptor, addMember, assignPart, coaxialAxes, membersOnAxis, addJoint, loopCount, validate, memberOfPart } from '../src/editor/descriptor.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../data/morsetto/${f}`, import.meta.url)));
const cat = load('axes.json'), ref = load('descriptor.json');

test('il descrittore di riferimento è valido: nessun errore, un anello, tutto assegnato', () => {
  const v = validate(ref, cat);
  assert.deepEqual(v.errors, []);
  assert.equal(v.loops, 1);
  assert.deepEqual(v.unassigned, []);
});

test('assegnare una parte la toglie dal membro precedente', () => {
  const d = newDescriptor(cat); addMember(d, 'a', true); addMember(d, 'b');
  assignPart(d, 'Base:1', 'a'); assignPart(d, 'Base:1', 'b');
  assert.deepEqual(d.membri[0].parti, []); assert.deepEqual(d.membri[1].parti, ['Base:1']);
});

test('le piastrine appartengono al membro che contiene il sottoassieme Biella', () => {
  assert.equal(memberOfPart(ref, 'Piastrina_biella:2', cat), 'biella');
});

test('assi coassiali al foro A: perno, braccio, boccole, anello', () => {
  const parts = coaxialAxes(cat, 'Base:1#6').map((a) => a.parte);
  for (const p of ['Braccio:1', 'Perno_con_testa_D6x27_con_gola_per_DIN_6799:1', 'Boccola_distanziale_D10-D6x5,3:1'])
    assert.ok(parts.includes(p), `manca ${p}`);
  assert.ok(!parts.includes('Leva:1'));
});

test('sull\'asse del foro B stanno braccio e biella', () => {
  assert.deepEqual(membersOnAxis(ref, cat, 'Braccio:1#1').sort(), ['biella', 'braccio']);
});

test('una sola coppia azionata: aggiungerne un secondo sposta l\'azionamento', () => {
  const d = structuredClone(ref); d.coppie = [];
  addJoint(d, { nome: 'X', membri: ['telaio', 'leva'], asse: 'Base:1#5', azionato: true });
  addJoint(d, { nome: 'Y', membri: ['telaio', 'braccio'], asse: 'Base:1#6', azionato: true });
  assert.equal(d.coppie.filter((g) => g.azionato).length, 1);
  assert.equal(d.coppie.find((g) => g.azionato).nome, 'Y');
});

test('errori: due membri fissi, parte inesistente, asse inesistente, meccanismo non connesso', () => {
  const d = structuredClone(ref);
  d.membri[1].fisso = true;
  d.membri[2].parti.push('Pezzo_fantasma:1');
  d.coppie[0].asse = 'Nessuno#0';
  d.coppie = d.coppie.filter((g) => g.nome !== 'B' && g.nome !== 'C');
  const e = validate(d, cat).errors.join(' | ');
  for (const k of ['fisso', 'Pezzo_fantasma', 'Nessuno#0', 'connesso']) assert.ok(e.includes(k), `manca errore su ${k}: ${e}`);
});

test('conteggio degli anelli', () => {
  const d = structuredClone(ref);
  assert.equal(loopCount(d), 1);
  d.coppie = d.coppie.filter((g) => g.nome !== 'B');
  assert.equal(loopCount(d), 0);
});

test('comportamento: le sezioni del descrittore di riferimento sono valide', async () => {
  const { validateBehaviour } = await import('../src/editor/descriptor.js');
  assert.deepEqual(validateBehaviour(ref, cat), []);
});

test('comportamento: errori su parte afferrabile fissa, stato e moto non validi', async () => {
  const { validateBehaviour } = await import('../src/editor/descriptor.js');
  const d = structuredClone(ref);
  d.interazione.afferrabili.push({ parte: 'Base:1', presa: 'diretta' });
  d.stati.push({ nome: 'serrato', coppia: 'D', intervallo: [5, 1] });
  d.moti.push({ nome: 'troppo', coppia: 'D', a: 150, durata_s: 0, legge: 'sinusoidale' });
  const e = validateBehaviour(d, cat).join(' | ');
  for (const k of ['Base:1', 'ripetuto', 'intervallo', 'durata', 'sinusoidale', 'limiti']) assert.ok(e.includes(k), `manca errore su ${k}: ${e}`);
});

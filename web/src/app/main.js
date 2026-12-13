// Applicazione: scena three.js, collegamento WebXR, presa della mano, misura e annotazioni.
// Modulo fornito: collega i moduli (editor, solutore, sessione) alla scena.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import * as S from '../solver/solver.js';
import { sceneToCad, cadToScene, measureMm, scaleCheck, makeAnnotation, exportAnnotations, FrameStats, updateState } from '../session/session.js';
import { initEditor } from './editor-ui.js';

const DATA = new URLSearchParams(location.search).get('dati') || '../data/morsetto/';
const $ = (id) => document.getElementById(id);
const view = $('view');

// ----------------------------------------------------------------------------- scena
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.xr.enabled = true;
view.prepend(renderer.domElement);
const scene = new THREE.Scene();
const BG = new THREE.Color(0xffffff);
scene.background = BG;
const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 50);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8a8a, 2.2));
const sun = new THREE.DirectionalLight(0xffffff, 2.0); sun.position.set(0.6, 2.5, 1.2); scene.add(sun);
const floor = new THREE.GridHelper(2, 40, 0xd0d0d0, 0xe6e6e6); scene.add(floor);
const placement = new THREE.Group(); placement.position.set(0, 1.0, -0.45); scene.add(placement); // il modello sul "banco"
camera.position.set(0.12, 1.12, -0.18);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.02, 1.04, -0.45); controls.update();

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view); resize();

const xrb = $('xrbuttons');
xrb.append(VRButton.createButton(renderer));
xrb.append(ARButton.createButton(renderer, { optionalFeatures: ['local-floor'] }));
renderer.xr.addEventListener('sessionstart', () => {
  const s = renderer.xr.getSession();
  if (s.environmentBlendMode && s.environmentBlendMode !== 'opaque') { scene.background = null; floor.visible = false; }
});
renderer.xr.addEventListener('sessionend', () => { scene.background = BG; floor.visible = true; });

// ----------------------------------------------------------------------------- stato
const app = { catalog: null, meta: null, root: null, nodes: new Map(), orig: new Map(), groups: [],
  desc: null, model: null, state: null, grab: null, tool: 'grab', mode: 'editor', pending: null,
  notes: [], hud: { msg: '' }, solve: { it: 0, err: NaN }, motion: null, mech: null };
const stats = new FrameStats(2000);

async function load() {
  const [cat, gltf] = await Promise.all([
    fetch(DATA + 'axes.json').then((r) => r.json()),
    new GLTFLoader().loadAsync(DATA + 'model.glb')]);
  app.catalog = cat;
  app.meta = { modello: cat.modello, versione: cat.versione, cad_to_scene: cat.cad_to_scene };
  placement.add(gltf.scene);
  app.root = gltf.scene.getObjectByName('CAD');
  gltf.scene.traverse((o) => {
    const name = o.userData.nome;                                    // nome originale dell'occorrenza (extras del glTF)
    if (name) { o.userData.part = name; app.nodes.set(name, o); app.orig.set(name, o.parent); }
  });
  app.desc = { modello: cat.modello, versione: cat.versione, unita: 'mm', membri: [], coppie: [] };
  editor.refresh();
  $('occ').textContent = `${cat.modello.replace(/_/g, ' ')} · versione ${cat.versione} · ${cat.occorrenze.length} occorrenze · ${cat.assi.length} assi`;
  setMsg('Modello caricato.');
}

async function loadReference() {
  const d = await fetch(DATA + 'descriptor.json').then((r) => r.json());
  setDescriptor(d);
}

// Costruisce i gruppi dei membri e il modello del solutore a partire dal descrittore
function setDescriptor(d) {
  app.desc = d;
  for (const [name, o] of app.nodes) { const p = app.orig.get(name); if (o.parent !== p) p.attach(o); }
  for (const g of app.groups) g.removeFromParent();
  app.groups = []; app.model = null; app.state = null;
  try { app.model = S.createModel(d, app.catalog); app.state = S.initialState(app.model); }
  catch (e) { setMsg('Descrittore non utilizzabile dal solutore: ' + e.message); editor.refresh(); return; }
  app.model.members.forEach((m, i) => {
    const g = new THREE.Group(); g.name = 'membro:' + m.name; g.userData.member = i; g.matrixAutoUpdate = false;
    app.root.add(g);
    for (const p of m.parts) { const o = app.nodes.get(p); if (o) g.attach(o); }
    app.groups.push(g);
  });
  renderMotions();
  editor.refresh();
}

function applyState() {
  if (!app.model) return;
  app.groups.forEach((g, i) => {
    const M = S.memberMatrix(app.state, i);
    g.matrix.set(...M[0], ...M[1], ...M[2], ...M[3]); g.matrixWorldNeedsUpdate = true;
  });
}

function drivenJoint() { return app.model?.joints.find((j) => j.driven) || null; }

// Azionamento dal cursore dell'editor: passi di al più 5 gradi (continuazione del ramo)
function driveTo(value) {
  try { driveSteps(value); } catch (e) { setMsg(e.message); }
}
function driveSteps(value) {
  const j = drivenJoint(); if (!j) return;
  let cur = S.jointCoordinate(app.state, j);
  while (Math.abs(value - cur) > 1e-9) {
    const next = cur + Math.sign(value - cur) * Math.min(5, Math.abs(value - cur));
    const r = S.solve(app.model, app.state, { drive: { joint: j.name, value: next } });
    app.state = r.state; app.solve = { it: r.iterations, err: r.error }; cur = next;
  }
  applyState();
}

const editor = initEditor({
  get catalog() { return app.catalog; }, get desc() { return app.desc; }, get model() { return app.model; }, get state() { return app.state; },
  setDescriptor, loadReference, driveTo, drivenJoint, highlight, showAxis,
});

// ----------------------------------------------------------------------------- selezione e assi
const highlightMat = new THREE.MeshStandardMaterial({ color: 0x2f6db5, emissive: 0x112244 });
let highlighted = null;
function highlight(part) {
  if (highlighted) { highlighted.traverse((o) => { if (o.isMesh && o.userData.mat) { o.material = o.userData.mat; delete o.userData.mat; } }); }
  highlighted = part ? app.nodes.get(part) : null;
  if (highlighted) highlighted.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; o.material = highlightMat; } });
}
const axisLine = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1, 12), new THREE.MeshBasicMaterial({ color: 0xb00020 }));
axisLine.visible = false;
function showAxis(ax) {
  if (!app.root) return;
  if (axisLine.parent !== app.root) app.root.add(axisLine);
  if (!ax) { axisLine.visible = false; return; }
  const d = new THREE.Vector3(...ax.direzione), L = ax.lunghezza + 30;
  axisLine.position.set(...ax.centro); axisLine.scale.set(1, L, 1);
  axisLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); axisLine.visible = true;
}

// ----------------------------------------------------------------------------- interazione
const ray = new THREE.Raycaster();
const pickables = () => [app.root];
function partOf(o) { while (o && !o.userData.part) o = o.parent; return o?.userData.part || null; }
function memberOf(o) { while (o && o.userData.member === undefined) o = o.parent; return o ? o.userData.member : null; }
const sceneLocal = (pWorld) => placement.worldToLocal(pWorld.clone()).toArray();   // coordinate della scena glTF

function pick(hit) {
  if (!hit) return;
  const part = partOf(hit.object);
  if (app.mode === 'editor' && app.tool === 'grab' && !app.grab) editor.selectPart(part);
  if (app.tool === 'measure') {
    const p = sceneLocal(hit.point);
    if (!app.pending) { app.pending = p; setMsg('Misura: secondo punto…'); }
    else {
      const mm = measureMm(app.meta.cad_to_scene, app.pending, p);
      app.lastMeasure = mm; app.lastCheck = Math.abs(mm - 40) < 4 ? scaleCheck(mm, 40, 1) : null;
      setMsg(`Distanza ${mm.toFixed(2).replace('.', ',')} mm`);
      app.pending = null;
    }
  }
  if (app.tool === 'note' && part) {
    const testo = renderer.xr.isPresenting ? 'nota dal visore' : (prompt(`Annotazione su ${part}`) ?? '');
    const a = makeAnnotation({ parte: part, puntoScena: sceneLocal(hit.point), testo }, app.meta);
    app.notes.push(a); addMarker(hit.point); listNotes();
    setMsg(`Annotazione su ${part} in [${a.punto_cad_mm.map((v) => num(v)).join('; ')}] mm (CAD)`);
  }
}

function startGrab(hit, source) {
  const aff = app.desc?.interazione?.afferrabili;
  if (aff && aff.length) {                                     // interazione: si afferrano solo le parti dichiarate
    let o = hit.object, ok = false;
    for (; o; o = o.parent) if (o.userData.part && aff.some((a) => a.parte === o.userData.part)) { ok = true; break; }
    if (!ok) { setMsg(`Parte non afferrabile: si afferra ${aff.map((a) => a.parte).join(' o ')}`); return false; }
  }
  if (app.motion) return false;
  const m = memberOf(hit.object);
  if (m === null || !app.model || app.model.members[m].fixed) return false;
  const p = sceneToCad(app.meta.cad_to_scene, sceneLocal(hit.point));
  const { R, t } = app.state.poses[m];
  const d = [p[0] - t[0], p[1] - t[1], p[2] - t[2]];
  const local = [0, 1, 2].map((k) => R[0][k] * d[0] + R[1][k] * d[1] + R[2][k] * d[2]);   // R^T (p - t)
  app.grab = { member: m, local, target: p, source, dist: hit.distance,
    plane: new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), hit.point) };
  controls.enabled = false;
  return true;
}
function endGrab() { app.grab = null; controls.enabled = true; }

const ndc = (e) => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!app.root) return;
  ray.setFromCamera(ndc(e), camera);
  const hit = ray.intersectObjects(pickables(), true).find((h) => h.object.isMesh && h.object !== axisLine);
  if (!hit) return;
  if (app.tool === 'grab' && startGrab(hit, 'mouse')) return;
  pick(hit);
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!app.grab || app.grab.source !== 'mouse') return;
  ray.setFromCamera(ndc(e), camera);
  const p = new THREE.Vector3();
  if (ray.ray.intersectPlane(app.grab.plane, p)) app.grab.target = sceneToCad(app.meta.cad_to_scene, sceneLocal(p));
});
addEventListener('pointerup', () => { if (app.grab?.source === 'mouse') endGrab(); });

// Controller WebXR: raggio, grilletto per presa / misura / annotazione
for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  c.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xfcc941 })));
  c.children[0].scale.z = 0.6;
  c.addEventListener('selectstart', () => {
    ray.setFromXRController(c);
    const hit = ray.intersectObjects(pickables(), true).find((h) => h.object.isMesh && h.object !== axisLine);
    if (!hit) return;
    if (app.tool === 'grab' && startGrab(hit, c)) return;
    pick(hit);
  });
  c.addEventListener('selectend', () => { if (app.grab?.source === c) endGrab(); });
  scene.add(c);
}

// ----------------------------------------------------------------------------- moti automatici e stati
function renderMotions() {
  const el = $('moti'); if (!el) return;
  el.innerHTML = '';
  for (const mo of app.desc?.moti || []) {
    const b = document.createElement('button'); b.textContent = mo.nome.charAt(0).toUpperCase() + mo.nome.slice(1);
    b.onclick = () => {
      const j = app.model?.joints.find((x) => x.name === mo.coppia); if (!j) return;
      try { app.motion = { moto: mo, start: S.jointCoordinate(app.state, j), t0: performance.now() }; endGrab(); }
      catch (e) { setMsg(e.message); }
    };
    el.append(b);
  }
}
function stepMotion(now) {
  const { moto, start, t0 } = app.motion, t = (now - t0) / 1000;
  const r = S.solve(app.model, app.state, { drive: { joint: moto.coppia, value: S.motionValue(moto, start, Math.min(t, moto.durata_s)) }, iterations: 6 });
  app.state = r.state; app.solve = { it: r.iterations, err: r.error }; applyState(); editor.syncDrive();
  if (t >= moto.durata_s) { app.motion = null; setMsg(`${moto.nome}: completata`); }
}
function stepStates() {
  const stati = app.desc?.stati; if (!stati?.length || !app.model) return;
  const coords = {};
  for (const j of app.model.joints) coords[j.name] = S.jointCoordinate(app.state, j);
  const r = updateState(stati, coords, app.mech);
  app.mech = r.state;
  if (r.entered) setMsg(`Stato: ${r.entered}`);
  if (r.signal === 'vibrazione') {
    const ses = renderer.xr.getSession();
    for (const src of ses?.inputSources || []) src.gamepad?.hapticActuators?.[0]?.pulse?.(0.8, 120);
  }
}

// ----------------------------------------------------------------------------- annotazioni
const markers = new THREE.Group(); scene.add(markers);
function addMarker(p) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.003), new THREE.MeshBasicMaterial({ color: 0xb00020 })); s.position.copy(p); markers.add(s); }
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const num = (v, d = 2) => v.toFixed(d).replace('.', ',');
function listNotes() {
  $('notes').innerHTML = app.notes.map((a) => `<tr><td>${esc(a.parte)}</td><td class="mono">${a.punto_cad_mm.map((v) => num(v)).join('; ')}</td><td>${esc(a.testo || '—')}</td></tr>`).join('')
    || '<tr><td colspan="3" class="vuoto">nessuna annotazione</td></tr>';
}
const badge = (ok) => ok === null ? '<span class="na">—</span>' : ok ? '<span class="ok">soddisfatto</span>' : '<span class="no">non soddisfatto</span>';
let frame = 0;
function updateStatus(safe) {
  if (frame++ % 15 || app.mode !== 'session') return;        // aggiornamento del pannello 4 volte al secondo circa
  const j = drivenJoint();
  const fps = safe(() => stats.fps(), null), fmin = safe(() => stats.minFps(), null);
  const coord = j ? safe(() => S.jointCoordinate(app.state, j), null) : null;
  const unit = j?.type === 'prismatico' ? ' mm' : '°';
  const rows = [
    ['Coppia azionata' + (j ? ' ' + esc(j.name) : ''), coord === null ? '—' : num(coord, 1) + unit, j?.limits ? `${j.limits[0]}…${j.limits[1]}${unit}` : '—', badge(coord === null || !j?.limits ? null : coord >= j.limits[0] - 0.05 && coord <= j.limits[1] + 0.05)],
    ['Fotogrammi al secondo', fps === null ? '—' : `${fps.toFixed(0)} (minimo ${fmin.toFixed(0)})`, 'minimo ≥ 65: nessun fotogramma perso a 72 Hz', badge(fmin === null ? null : fmin >= 65)],
    ['Errore di chiusura', Number.isFinite(app.solve.err) ? `${app.solve.err.toExponential(1).replace('.', ',')} mm` : '—', '≤ 0,001 mm', badge(Number.isFinite(app.solve.err) ? app.solve.err <= 1e-3 : null)],
    ['Stato del meccanismo', app.mech ? esc(app.mech) : '—', 'dal descrittore', '<span class="na">—</span>'],
    ['Ultima misura', app.lastMeasure === undefined ? '—' : num(app.lastMeasure) + ' mm', app.lastCheck ? '40,00 mm ± 1%' : '—', badge(app.lastCheck ? app.lastCheck.ok : null)]];
  $('stato').innerHTML = rows.map((r) => `<tr><td>${r[0]}</td><td class="mono">${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td></tr>`).join('');
}
$('exportNotes').onclick = () => {
  try { download(`annotazioni_${app.meta.modello}_${app.meta.versione}.json`, exportAnnotations(app.notes, app.meta)); }
  catch (e) { setMsg(e.message); }
};
export function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; a.click();
}

// ----------------------------------------------------------------------------- modi e strumenti
function setMode(m) {
  app.mode = m; $('modo').value = m;
  $('panelEditor').hidden = m !== 'editor'; $('panelSession').hidden = m !== 'session';
  if (m === 'session') { highlight(null); showAxis(null); if (!app.model) { loadReference(); setMsg('Nessun descrittore valido: caricato quello di riferimento.'); } }
}
$('modo').onchange = (e) => { setMode(e.target.value); resize(); };
const HELP = { grab: 'Trascina l\'impugnatura con il mouse o con il controller (grilletto): il solutore richiude l\'anello a ogni fotogramma.',
  measure: 'Due clic: distanza in mm. Sui fulcri della base l\'interasse deve essere 40,00 mm.',
  note: 'Clic su una parte: l\'annotazione registra parte, punto in coordinate CAD e versione del modello.' };
$('toolHelp').textContent = HELP.grab;
for (const [id, t] of [['toolGrab', 'grab'], ['toolMeasure', 'measure'], ['toolNote', 'note']]) {
  $(id).onclick = () => { app.tool = t; app.pending = null; $('toolHelp').textContent = HELP[t]; for (const k of ['toolGrab', 'toolMeasure', 'toolNote']) $(k).classList.toggle('on', k === id); };
}
function setMsg(s) { app.hud.msg = s; const el = $('msg'); if (el) el.textContent = s; }

// ----------------------------------------------------------------------------- ciclo per fotogramma
let last = performance.now();
renderer.setAnimationLoop((time) => {
  const now = performance.now(); const dt = now - last; last = now;
  const safe = (f, d = '—') => { try { return f(); } catch { return d; } };   // un modulo non ancora implementato non blocca la scena
  safe(() => stats.push(dt));
  if (app.motion && app.model) safe(() => stepMotion(now));
  safe(() => stepStates());
  if (app.grab && app.model) safe(() => {
    if (app.grab.source !== 'mouse') {                      // controller: punto lungo il raggio
      const c = app.grab.source, o = new THREE.Vector3(), q = new THREE.Quaternion();
      c.getWorldPosition(o); c.getWorldQuaternion(q);
      const p = o.add(new THREE.Vector3(0, 0, -1).applyQuaternion(q).multiplyScalar(app.grab.dist));
      app.grab.target = sceneToCad(app.meta.cad_to_scene, sceneLocal(p));
    }
    const r = S.solve(app.model, app.state, { hand: { member: app.grab.member, local: app.grab.local, target: app.grab.target, k: 1 }, iterations: 4 });
    app.state = r.state; app.solve = { it: r.iterations, err: r.error };
    applyState(); editor.syncDrive();
  });
  updateStatus(safe);
  renderer.render(scene, camera);
});

window.__app = app; window.__cam = camera;   // per le prove dalla console del browser
listNotes();
load().catch((e) => setMsg('Errore di caricamento: ' + e.message));

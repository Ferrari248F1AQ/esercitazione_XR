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
import { newDescriptor, addMember, validate } from '../editor/descriptor.js';
import { createPanel, createHelpCard } from './xr-panel.js';
import { createBenchFinder } from './xr-bench.js';
import { createBeam, createCursor, makeBadge, createPlacePreview, createDimension, stick } from './xr-visuals.js';

const PARAMS = new URLSearchParams(location.search);
const DATA = PARAMS.get('dati') || '../data/morsetto/';
// Prova guidata nel visore: che cosa si chiude, che cosa si misura, dove si lascia la nota.
// Si legge dalla sezione facoltativa "prova" del descrittore; i parametri dell'indirizzo la sostituiscono
// (?stato=serrato&misura=Tampone:1&quota=11&nota=Tampone:1). Senza nulla valgono i valori del morsetto.
function prova() {
  const p = app.desc?.prova || {}, m = p.misura || {};
  const q = Number(PARAMS.get('quota') ?? m.quota_mm ?? 11);
  return { stato: PARAMS.get('stato') || p.stato || 'serrato',
    parte: PARAMS.get('misura') || m.parte || 'Tampone:1', quota: Number.isFinite(q) ? q : 11,
    cosa: m.descrizione || partLabel(PARAMS.get('misura') || m.parte || 'Tampone:1'),
    nota: PARAMS.get('nota') || p.nota || 'Tampone:1' };
}
const NOTE_TEXTS = ['Interferenza o contatto', 'Difficile da afferrare', 'Da modificare nel CAD', 'Va bene così'];
const $ = (id) => document.getElementById(id);
const gruppoEl = $('gruppo');
gruppoEl.value = PARAMS.get('gruppo') || localStorage.getItem('pac_xr_gruppo') || '';
gruppoEl.addEventListener('input', () => localStorage.setItem('pac_xr_gruppo', gruppoEl.value.trim()));
const gruppo = () => gruppoEl.value.trim();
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
// modelRoot contiene la scena glTF; la alza o la abbassa perché il punto più basso del modello stia sul banco (y = 0)
const modelRoot = new THREE.Group(); modelRoot.name = 'appoggio'; placement.add(modelRoot);
camera.position.set(0.12, 1.12, -0.18);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(-0.02, 1.04, -0.45); controls.update();

function resize() {
  const w = view.clientWidth, h = view.clientHeight;
  renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(view); resize();

const xrb = $('xrbuttons');
// Sul Quest Browser VRButton e ARButton userebbero navigator.xr.offerSession: due offerte si annullano
// a vicenda e il browser apre la VR anche quando si vuole l'AR. Si disattiva l'offerta: ogni sessione
// parte solo dal clic sul suo pulsante.
if (navigator.xr && 'offerSession' in navigator.xr) Object.defineProperty(navigator.xr, 'offerSession', { value: undefined });
// La revisione si fa in realtà mista: AR è il primo pulsante, grande; VR resta come alternativa, più piccolo.
// Funzioni AR chieste al browser (tutte facoltative): servono a trovare il banco (piani, mesh, hit test, profondità,
// telecamera) e a fissarlo (ancore). Quelle concesse si leggono in session.enabledFeatures.
// Niente 'depth-sensing': three.js userebbe la profondità per l'occlusione, che vicino al controller è rumorosa e taglia la leva.
const AR_FEATURES = ['local-floor', 'hit-test', 'plane-detection', 'mesh-detection', 'anchors'];
const arBtn = ARButton.createButton(renderer, { optionalFeatures: AR_FEATURES });
arBtn.classList.add('xr-ar');
const vrBtn = VRButton.createButton(renderer); vrBtn.classList.add('xr-vr');
xrb.append(arBtn, vrBtn);
renderer.xr.addEventListener('sessionstart', () => {
  const s = renderer.xr.getSession();
  if (s.environmentBlendMode && s.environmentBlendMode !== 'opaque') { scene.background = null; floor.visible = false; }
  placeAhead = true;   // l'origine della sessione non è garantita sul pavimento: si posa il modello rispetto alla testa
  if (app.mode !== 'session') setMode('session');      // nel visore si fa la revisione, non l'editor
  resetSession();                                     // ogni ingresso è una prova nuova (il visore passa di mano nel gruppo)
  panel.mesh.visible = true;
  setMsg('Benvenuti! Girate il polso sinistro: lì trovate i comandi.');
  diagnoseAR(s);
  benchFinder.start(s); xr.bench = null; xr.placeRequest = null;
});

// DIAGNOSTICA (provvisoria): quali funzioni AR concede il browser e che cosa vede della stanza.
// Il risultato va nella console e, come richiesta GET, nel log del server locale (python -m http.server lo stampa).
function diagnoseAR(s) {
  const report = (what) => { console.info('[diagnosi XR]', what); fetch('/__diagnosi?' + encodeURIComponent(what)).catch(() => {}); };
  report(`modo=${s.environmentBlendMode} funzioni=${[...(s.enabledFeatures || ['(enabledFeatures non disponibile)'])].join(',')}`
    + ` depth=${s.depthUsage || '-'}/${s.depthDataFormat || '-'}`);
  let n = 0;
  const look = (t, frame) => {
    if (++n === 216) {                                                     // dopo circa 3 s: piani e mesh della stanza
      const planes = frame.detectedPlanes ? [...frame.detectedPlanes].map((p) => `${p.semanticLabel || '?'}:${p.orientation}`) : null;
      const meshes = frame.detectedMeshes ? [...frame.detectedMeshes].map((m) => m.semanticLabel || '?') : null;
      report(`piani=${planes ? planes.length + ' [' + planes.join(' ') + ']' : 'non disponibili'} mesh=${meshes ? meshes.length + ' [' + meshes.join(' ') + ']' : 'non disponibili'}`);
      return;
    }
    if (renderer.xr.isPresenting) s.requestAnimationFrame(look);
  };
  s.requestAnimationFrame(look);
}
renderer.xr.addEventListener('sessionend', () => {
  if (Object.keys(xr.done).length) saveResults();
  scene.background = BG; floor.visible = true; panel.mesh.visible = false; xrHighlight([], 0); updateMeasureAids(false);
  placement.position.copy(HOME); placement.rotation.set(0, 0, 0);
});

// Posa del modello nella sessione XR (provvisoria, finché non c'è l'appoggio sul banco con hit test e ancora):
// all'avvio 0,45 m davanti agli occhi e 0,30 m più in basso, girato verso l'utente;
// con lo strumento «posa» il grilletto sposta il modello dove si trova il controller.
const HOME = placement.position.clone();
let placeAhead = false;
function faceUser(from) {                       // il davanti del modello è +Z: lo si gira verso la testa
  const head = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
  placement.rotation.set(0, Math.atan2(head.x - from.x, head.z - from.z), 0);
}
function placeInFrontOfHead() {
  const cam = renderer.xr.getCamera(), p = cam.getWorldPosition(new THREE.Vector3());
  if (p.lengthSq() === 0) return false;          // posa della testa non ancora disponibile
  const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
  d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
  placement.position.set(p.x + 0.45 * d.x, p.y - 0.30, p.z + 0.45 * d.z);
  faceUser(placement.position);
  return true;
}
function placeAtController(c) {
  c.getWorldPosition(placement.position);
  faceUser(placement.position);
  setMsg('Morsetto appoggiato.');
}

// Appoggio sul banco vero: ricerca del piano lungo il raggio (xr-bench.js), posa, ancora
const benchFinder = createBenchFinder(renderer);
const benchMark = createPlacePreview();          // impronta della base e morsetto in trasparenza dove verrà posato
scene.add(benchMark);
const controllerRay = (c) => {
  const o = c.getWorldPosition(new THREE.Vector3());
  return { o, d: new THREE.Vector3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion())) };
};
// Richiesta di posa (grilletto con lo strumento POSA), servita nel fotogramma XR
function servePlaceRequest(frame) {
  const c = xr.placeRequest; xr.placeRequest = null;
  const { o, d } = controllerRay(c);
  const found = benchFinder.probe(frame, c.userData.src, o, d) || benchFinder.ransac(frame, o, d);
  if (found) {
    placement.position.copy(found.point); faceUser(found.point);
    xr.bench = found.method;
    benchFinder.anchorAt(frame, placement.position, placement.quaternion)
      .then((ok) => { if (ok) xr.bench = found.method + ' · ancorato'; });
    setMsg('Morsetto appoggiato sul tavolo.');
  } else {
    placeAtController(c);
    xr.bench = 'punta del controller (banco non riconosciuto)';
    benchFinder.anchorAt(frame, placement.position, placement.quaternion);
  }
  mark('posa'); pulse(c);
}

// Banco virtuale: il piano su cui appoggia la base (y = 0 nel CAD). Coincide con il banco vero dopo la posa
// e serve da secondo punto per la misura della prova (morsetto: tampone–banco, 11 mm nel CAD).
const bench = new THREE.Mesh(new THREE.PlaneGeometry(0.30, 0.20),
  new THREE.MeshBasicMaterial({ color: 0x2f6db5, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }));
bench.rotation.x = -Math.PI / 2; bench.position.set(-0.02, 0, 0); bench.name = 'banco';
placement.add(bench);

// Pannello del visore, accanto al modello e girato verso la testa
const panel = createPanel();
panel.mesh.visible = false; scene.add(panel.mesh);
const xr = { t0: 0, done: {}, buttons: {}, measure: null, note: null, bench: null, probe: null, placeRequest: null };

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
  modelRoot.add(gltf.scene);
  app.root = gltf.scene.getObjectByName('CAD');
  groundModel();
  gltf.scene.traverse((o) => {
    const name = o.userData.nome;                                    // nome originale dell'occorrenza (extras del glTF)
    if (name) { o.userData.part = name; app.nodes.set(name, o); app.orig.set(name, o.parent); }
  });
  app.desc = { modello: cat.modello, versione: cat.versione, unita: 'mm', membri: [], coppie: [] };
  editor.refresh();
  $('occ').textContent = `${cat.modello.replace(/_/g, ' ')} · versione ${cat.versione} · ${cat.occorrenze.length} occorrenze · ${cat.assi.length} assi`;
  setMsg('Modello caricato.');
}

// Appoggio: il punto più basso del modello va sul piano del banco (y = 0 di placement), e l'impronta della posa
// e il banco virtuale si adattano all'ingombro del modello. Per il morsetto lo spostamento è nullo.
function groundModel() {
  placement.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(gltf_scene());
  const inv = placement.matrixWorld.clone().invert(); box.applyMatrix4(inv);
  if (box.isEmpty()) return;
  modelRoot.position.y -= box.min.y; box.translate(new THREE.Vector3(0, -box.min.y, 0));
  app.footprint = [box.min.x, box.max.x, box.min.z, box.max.z];
  benchMark.userData.setFootprint?.(app.footprint);
  const m = 0.08, w = box.max.x - box.min.x + 2 * m, d = box.max.z - box.min.z + 2 * m;
  bench.geometry.dispose(); bench.geometry = new THREE.PlaneGeometry(w, d);
  bench.position.set((box.min.x + box.max.x) / 2, 0, (box.min.z + box.max.z) / 2);
  const c = placement.localToWorld(box.getCenter(new THREE.Vector3()));
  controls.target.copy(c); controls.update();
}
const gltf_scene = () => modelRoot.children[0];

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
  setPartVisible, showAllParts, isPartHidden: (p) => hiddenParts.has(p),
});

// ----------------------------------------------------------------------------- selezione e assi
const highlightMat = new THREE.MeshStandardMaterial({ color: 0x2f6db5, emissive: 0x112244 });
let highlighted = null;
function highlight(part) {
  if (highlighted) { highlighted.traverse((o) => { if (o.isMesh && o.userData.mat) { o.material = o.userData.mat; delete o.userData.mat; } }); }
  highlighted = part ? app.nodes.get(part) : null;
  if (highlighted) highlighted.traverse((o) => { if (o.isMesh) { o.userData.mat = o.material; o.material = highlightMat; } });
}
// Parti nascoste nell'editor: non si disegnano e il clic le attraversa (serve per le parti coperte da altre).
// Si nascondono solo le mesh proprie della parte, non quelle delle sottoparti.
const hiddenParts = new Set();
function setPartVisible(part, vis) {
  const n = app.nodes.get(part); if (!n) return;
  n.traverse((o) => { if (o.isMesh && partOf(o) === part) o.visible = vis; });
  if (vis) hiddenParts.delete(part); else hiddenParts.add(part);
}
function showAllParts() { for (const p of [...hiddenParts]) setPartVisible(p, true); }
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
const pickables = (tool = app.tool) => (tool === 'measure' ? [app.root, bench] : [app.root]);
const firstHit = (tool) => ray.intersectObjects(pickables(tool), true).find((h) => h.object.isMesh && h.object.visible && h.object !== axisLine);
function partOf(o) { while (o && !o.userData.part) o = o.parent; return o?.userData.part || null; }
function memberOf(o) { while (o && o.userData.member === undefined) o = o.parent; return o ? o.userData.member : null; }
const sceneLocal = (pWorld) => modelRoot.worldToLocal(pWorld.clone()).toArray();   // coordinate della scena glTF
const sceneWorld = (p) => modelRoot.localToWorld(new THREE.Vector3(...p));          // e ritorno nella stanza

function pick(hit, tool = app.tool) {
  if (!hit) return;
  const part = partOf(hit.object);
  if (app.mode === 'editor' && tool === 'grab' && !app.grab) editor.selectPart(part);
  if (tool === 'measure') {
    const p = sceneLocal(hit.point);
    if (!app.pending) { app.pending = p; addMarker(hit.point, 0x2f6db5); setMsg('Misura: ora il secondo punto…'); }
    else {
      const p0 = app.pending, mm = measureMm(app.meta.cad_to_scene, p0, p);
      app.lastMeasure = mm; app.lastCheck = Math.abs(mm - 40) < 4 ? scaleCheck(mm, 40, 1) : null;
      addMarker(hit.point, 0x2f6db5);
      setMsg(`Distanza ${num(mm)} mm`);
      app.pending = null;
      if (renderer.xr.isPresenting) {
        xr.measure = { mm, check: scaleCheck(mm, prova().quota, 1) };
        xr.dim = { a: p0, b: p, mm, ok: Math.abs(xr.measure.check.errPct) <= 5 }; mark('misura');
      }
    }
  }
  if (tool === 'note' && part) {
    if (renderer.xr.isPresenting) { xr.noteDraft = { part, point: hit.point.clone() }; return; }   // il testo si sceglie sul pannello
    const testo = prompt(`Annotazione su ${part}`) ?? '';
    addNote(part, hit.point, testo);
  }
}
function addNote(part, point, testo) {
  const a = makeAnnotation({ parte: part, puntoScena: sceneLocal(point), testo, autore: gruppo() }, app.meta);
  app.notes.push(a); addMarker(point); listNotes();
  setMsg(`Annotazione su ${part} in [${a.punto_cad_mm.map((v) => num(v)).join('; ')}] mm (CAD)`);
  return a;
}
// Prova della sessione nel visore: si registra il tempo dall'ingresso in XR (slide «La prova finale nel visore») e si salva sul PC
function mark(k) { if (!xr.done[k]) { xr.done[k] = (performance.now() - xr.t0) / 1000; saveResults(); } }
async function saveResults() {
  if (!app.meta || !xr.id) return;
  const fmin = (() => { try { return stats.minFps(); } catch { return null; } })();
  const rec = {
    gruppo: gruppo() || 'senza_gruppo', id: xr.id, inizio: xr.inizio, salvato: new Date().toISOString(),
    modello: app.meta.modello, versione: app.meta.versione, unita: 'mm', riferimento: 'CAD',
    completata: STEPS.every((st) => xr.done[st.k] !== undefined),
    tempi_s: Object.fromEntries(STEPS.map((st) => [st.k, xr.done[st.k] === undefined ? null : Math.round(xr.done[st.k] * 10) / 10])),
    banco: xr.bench, misura: xr.measure ? { mm: Math.round(xr.measure.mm * 100) / 100, cad_mm: prova().quota, scarto_pct: Math.round(xr.measure.check.errPct * 100) / 100 } : null,
    fps_minimo: fmin, moduli: moduleStatus,
    annotazioni: app.notes.filter((a) => xrNotes.has(a)) };
  try {
    const r = await fetch('/__consegna', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) });
    if (!r.ok) throw new Error(r.status === 501 ? 'il server non è serve.py' : 'errore ' + r.status);
    xr.saved = { file: (await r.json()).file, ok: true };
  } catch (e) { xr.saved = { ok: false, err: e.message }; }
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
  if (source !== 'mouse') { source.updateMatrixWorld(); app.grab.ctrlLocal = source.worldToLocal(hit.point.clone()); }   // il punto di presa segue il controller
  controls.enabled = false;
  return true;
}
// La mano trascina il meccanismo (1 grado di libertà). Si cerca la coordinata azionata che porta il punto di presa
// il più vicino possibile alla mano: Newton su una variabile, e ogni valutazione chiude l'anello con solve(drive).
// Il risultato è lo stesso del vincolo cedevole opts.hand a convergenza, ma ci si arriva in un fotogramma:
// con opts.hand e 4 iterazioni la leva avanzava di circa 0,3° a fotogramma e sembrava avere inerzia.
function followHand(g) {
  const j = drivenJoint();
  if (!j) {                                                   // descrittore senza coppia azionata: vincolo cedevole
    const r = S.solve(app.model, app.state, { hand: { member: g.member, local: g.local, target: g.target, k: 1 }, iterations: 8 });
    app.state = r.state; app.solve = { it: r.iterations, err: r.error }; return;
  }
  const lo = j.limits?.[0] ?? -Infinity, hi = j.limits?.[1] ?? Infinity, H = 0.5;
  const grip = (st) => S.placePoint(st.poses[g.member], g.local);
  let s = app.state, th = S.jointCoordinate(s, j), it = 0, r = null;
  for (let k = 0; k < 2; k++) {
    const p0 = grip(s), e = g.target.map((v, i) => v - p0[i]);
    if (Math.hypot(...e) < 0.2 && k > 0) break;               // già sulla mano entro 0,2 mm
    const th1 = th + H > hi ? th - H : th + H;
    const p1 = grip(S.solve(app.model, s, { drive: { joint: j.name, value: th1 }, iterations: 3 }).state);
    const dp = p1.map((v, i) => (v - p0[i]) / (th1 - th)), dd = dp.reduce((a, v) => a + v * v, 0);
    if (dd < 1e-12) break;
    const dth = Math.max(-15, Math.min(15, dp.reduce((a, v, i) => a + v * e[i], 0) / dd));
    th = Math.max(lo, Math.min(hi, th + dth));
    r = S.solve(app.model, s, { drive: { joint: j.name, value: th }, iterations: 4 });
    s = r.state; it += r.iterations;
  }
  app.state = s; if (r) app.solve = { it, err: r.error };
  const p = grip(s); g.gap = Math.hypot(...g.target.map((v, i) => v - p[i]));   // mm fra mano e punto di presa
}
function endGrab() { app.grab = null; controls.enabled = true; }

const ndc = (e) => { const r = renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); };
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!app.root) return;
  ray.setFromCamera(ndc(e), camera);
  const hit = firstHit(app.tool);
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

// Controller WebXR: la sessione nel visore è una PROCEDURA GUIDATA a quattro passi (slide «La prova finale nel visore»).
// Il pannello dice una cosa sola alla volta; il grilletto fa l'azione del passo corrente; la parte da toccare lampeggia.
//   grilletto (indice)    l'azione del passo: posa sul tavolo, presa della leva, misura, nota
//   tasto laterale (grip) afferra la leva, in qualunque passo (da vicino entro 6 cm, o lungo il raggio)
//   A / X                 ricomincia dal passo 1      B / Y   apre o chiude la leva da sola (moto cicloidale)
const REACH = 0.06;                                             // m: raggio della sfera di presa
const STEPS = [
  { k: 'posa', tool: 'place', breve: 'Posa sul tavolo', colore: '#2E7D32', hex: 0x2e7d32, tasto: 'GRILLETTO  (dito indice)' },
  { k: 'serrato', tool: 'grab', breve: 'Chiudi la leva', colore: '#C79100', hex: 0xfcc941, tasto: 'TASTO LATERALE  (dito medio)' },
  { k: 'misura', tool: 'measure', breve: 'Misura la quota', colore: '#2F6DB5', hex: 0x2f6db5, tasto: 'GRILLETTO  (dito indice)' },
  { k: 'nota', tool: 'note', breve: 'Lascia una nota', colore: '#B00020', hex: 0xb00020, tasto: 'GRILLETTO  (dito indice)' }];
const stepIndex = () => { const i = STEPS.findIndex((s) => !xr.done[s.k]); return i < 0 ? STEPS.length : i; };
const currentTool = () => (STEPS[stepIndex()] || { tool: 'measure' }).tool;
const pulse = (c, v = 0.4, ms = 40) => c.userData.src?.gamepad?.hapticActuators?.[0]?.pulse?.(v, ms);
function grabbableParts() {
  const aff = app.desc?.interazione?.afferrabili;
  if (aff?.length) return aff.map((a) => a.parte);
  return app.model ? app.model.members.filter((m) => !m.fixed).flatMap((m) => m.parts) : [];
}
// Punto afferrabile più vicino al controller entro REACH: si cercano i vertici delle parti afferrabili
function nearestGrabbable(c) {
  const o = c.getWorldPosition(new THREE.Vector3()), v = new THREE.Vector3();
  let best = null, bestD = REACH;
  for (const part of grabbableParts()) app.nodes.get(part)?.traverse((m) => {
    if (!m.isMesh) return;
    const pos = m.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
      const d = v.distanceTo(o);
      if (d < bestD) { bestD = d; best = { object: m, point: v.clone(), distance: d }; }
    }
  });
  return best;
}
function tryGrab(c) {
  if (app.grab) return;
  const hit = nearestGrabbable(c);                              // solo da vicino: la mano deve stare sulla leva
  if (!hit) { setMsg('Avvicina il controller alla leva: quando si illumina, premi.'); return; }
  if (startGrab(hit, c)) { pulse(c, 0.6, 60); setMsg('Presa! Muovi la mano: la leva segue.'); }
}
const reticle = createCursor(); scene.add(reticle);   // dove il raggio tocca: punto e anello sulla superficie

for (let i = 0; i < 2; i++) {
  const c = renderer.xr.getController(i);
  const beam = createBeam(); c.add(beam);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfcc941, transparent: true, opacity: 0.7 }));
  c.add(tip);                                                    // la punta del controller: è il punto della presa vicina
  c.userData.beam = beam; c.userData.tip = tip;
  c.addEventListener('connected', (e) => { c.userData.src = e.data; c.userData.hand = e.data.handedness; });
  c.addEventListener('disconnected', () => { c.userData.src = null; if (app.grab?.source === c) endGrab(); });
  c.addEventListener('selectstart', () => {                      // grilletto: l'azione del passo corrente
    if (!renderer.xr.isPresenting) return;
    const tool = currentTool();
    if (tool === 'place') { xr.placeRequest = c; return; }      // servita nel ciclo, dove il fotogramma XR è attivo
    if (tool === 'grab') { tryGrab(c); return; }
    ray.setFromXRController(c);
    if (xr.noteDraft) {                                          // nota: si sceglie la frase puntandola sul pannello
      const k = panelChoice();
      if (k >= 0) {
        const d = xr.noteDraft; xr.noteDraft = null;
        addNote(d.part, d.point, NOTE_TEXTS[k]); xrNotes.add(app.notes[app.notes.length - 1]);
        xr.note = d.part; pulse(c, 0.5, 60); mark('nota'); return;
      }
    }
    const hit = tool === 'measure' ? snapMeasure(firstHit(tool)) : firstHit(tool);
    if (tool === 'measure' && !hit?.snapped) {                   // nella prova guidata valgono solo i due bersagli
      setMsg(`Non sei sul cerchio ${app.pending ? 2 : 1}: avvicina il raggio finché il cursore diventa verde.`); pulse(c, 0.2, 20); return;
    }
    if (tool === 'note' && hit && partOf(hit.object) !== prova().nota) {   // la nota va sulla parte indicata dal docente
      setMsg(`Questa è ${partLabel(partOf(hit.object))}: punta ${partLabel(prova().nota)}, che lampeggia.`); pulse(c, 0.2, 20); return;
    }
    if (!hit) { setMsg('Il raggio non tocca il morsetto.'); return; }
    pick(hit, tool); pulse(c);
  });
  c.addEventListener('selectend', () => { if (app.grab?.source === c) endGrab(); });
  c.addEventListener('squeezestart', () => { if (renderer.xr.isPresenting) tryGrab(c); });   // grip: afferra, sempre
  c.addEventListener('squeezeend', () => { if (app.grab?.source === c) endGrab(); });
  scene.add(c);
}
const controllers = [renderer.xr.getController(0), renderer.xr.getController(1)];

// Scheda dei comandi sul polso sinistro (spazio dell'impugnatura del controller): basta girare il polso per leggerla
const helpCard = createHelpCard([
  ['Grilletto', "fa l'azione del passo (indice)"],
  ['Tasto laterale', 'prende la leva (dito medio)'],
  ['A / X tenuto', 'ricomincia da capo'],
  ['Stick premuto', 'riporta il morsetto davanti a te'],
  ['B / Y', 'apre o chiude la leva, a prova finita']],
[['Non vedo il morsetto', 'premi lo stick: torna davanti a te'],
 ['Il tavolo non si colora di verde', 'avvicinati e punta il piano; o premi il grilletto lo stesso'],
 ['Ho sbagliato o voglio ricominciare', 'tieni premuto A o X finché la barra si riempie'],
 ['Voglio uscire', 'tasto Meta (il logo) sul controller destro']]);
helpCard.visible = false;
for (let i = 0; i < 2; i++) {
  const grip = renderer.xr.getControllerGrip(i); scene.add(grip);
  grip.addEventListener('connected', (e) => {
    const left = e.data.handedness === 'left';
    if (left || !helpCard.parent || helpCard.parent === scene) {
      grip.add(helpCard); helpCard.position.set(0, 0.07, 0.035); helpCard.rotation.set(-1.0, 0, 0); helpCard.visible = true;
    }
  });
  grip.addEventListener('disconnected', () => { if (helpCard.parent === grip) helpCard.visible = false; });
}

// Stick premuto: il morsetto torna davanti alla testa e si rifà la posa (gli altri passi restano fatti)
function recallModel() {
  benchFinder.dropAnchor(); endGrab();
  if (!placeInFrontOfHead()) return;
  delete xr.done.posa; xr.bench = null;
  setMsg('Morsetto davanti a te. Punta il tavolo e premi il grilletto per riposarlo.');
}

// Tasti A/X e B/Y: si leggono dal gamepad a ogni fotogramma (fronte di salita)
// A/X va tenuto premuto HOLD_MS per ricominciare: un tocco involontario non cancella la prova.
const HOLD_MS = 1500;
function pollButtons() {
  const now = performance.now(); xr.hold = 0;
  for (const c of controllers) {
    const gp = c.userData.src?.gamepad; if (!gp) continue;
    const id = c.userData.hand;
    const ax = !!gp.buttons[4]?.pressed, by = !!gp.buttons[5]?.pressed;
    if (ax) {
      if (!xr.buttons[id + 'ax']) xr.buttons[id + 'ax'] = { t: now, fired: false };
      const b = xr.buttons[id + 'ax'];
      if (!b.fired) {
        xr.hold = Math.min(1, (now - b.t) / HOLD_MS);
        if (xr.hold >= 1) { b.fired = true; resetSession(); pulse(c, 0.8, 80); setMsg('Prova azzerata: si ricomincia dal passo 1.'); }
      }
    } else xr.buttons[id + 'ax'] = null;
    if (by && !xr.buttons[id + 'by']) {                         // solo a prova finita: altrimenti farebbe il passo 2 al posto vostro
      if (stepIndex() >= STEPS.length) autoMotion(); else setMsg('B/Y muove la leva da sola solo a prova finita.');
      pulse(c, 0.3, 30);
    }
    xr.buttons[id + 'by'] = by;
    const st3 = !!gp.buttons[3]?.pressed;
    if (st3 && !xr.buttons[id + 'st']) { recallModel(); pulse(c, 0.5, 50); }
    xr.buttons[id + 'st'] = st3;
  }
}
// Prova nuova: passi, misura, note e segni del visore, leva nella configurazione dello STEP, posa davanti alla testa
function resetSession() {
  xr.done = {}; xr.measure = null; xr.note = null; xr.bench = null; xr.noteDraft = null; xr.saved = null; xr.dim = null;
  xr.t0 = performance.now(); xr.inizio = new Date().toISOString(); xr.id = xr.inizio.replace(/[-:]/g, '').slice(0, 15);
  app.pending = null; app.motion = null; endGrab();
  app.notes = app.notes.filter((a) => !xrNotes.has(a)); listNotes();
  markers.clear();
  if (app.model) { app.state = S.initialState(app.model); applyState(); editor.syncDrive(); }
  app.mech = null;                                   // lo stato iniziale non conta come chiusura
  if (app.root) benchMark.userData.setModel(modelRoot);   // anteprima della posa: copia del modello com'è all'inizio
  stats.reset?.();
  setMsg('');
}
const xrNotes = new WeakSet();                       // annotazioni fatte nel visore
function autoMotion() {
  const j = drivenJoint(); if (!j || !app.desc?.moti?.length) return;
  const cur = S.jointCoordinate(app.state, j);
  const mo = app.desc.moti.find((m) => (cur > 50 ? m.a <= 50 : m.a > 50)) || app.desc.moti[0];
  endGrab(); app.motion = { moto: mo, start: cur, t0: performance.now() };
  setMsg(`${mo.nome.charAt(0).toUpperCase() + mo.nome.slice(1)}…`);
}

// La parte da toccare nel passo corrente lampeggia in giallo
const hlMat = new THREE.MeshStandardMaterial({ color: 0xfcc941, emissive: 0xfcc941, emissiveIntensity: 0.5 });
let hlParts = '';
function xrHighlight(parts, t) {
  const key = parts.join('|');
  if (key !== hlParts) {
    for (const o of app.nodes.values()) o.traverse((m) => { if (m.isMesh && m.userData.xrMat) { m.material = m.userData.xrMat; delete m.userData.xrMat; } });
    for (const p of parts) app.nodes.get(p)?.traverse((m) => { if (m.isMesh) { m.userData.xrMat = m.material; m.material = hlMat; } });
    hlParts = key;
  }
  hlMat.emissiveIntensity = app.grab ? 1.0 : xr.hover ? 0.85 : 0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t / 180));
}

// Aspetto dei controller e del bersaglio, a ogni fotogramma
// Misura nel visore: due bersagli numerati (1 = fondo del tampone, 2 = banco sotto il tampone), aggancio entro 15 mm,
// e durante la misura una linea dal primo punto al raggio con la distanza in diretta (sempre attraverso M^-1).
const SNAP = 0.02;                                 // m: entro questa distanza dal bersaglio il punto si aggancia
const mTargets = [1, 2].map((n) => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.006, 0.009, 32), new THREE.MeshBasicMaterial({ color: 0x2f6db5, side: THREE.DoubleSide, depthTest: false, transparent: true }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 12; ring.visible = false; scene.add(ring);
  const lab = makeBadge(String(n)); scene.add(lab);
  return { ring, lab };
});
const dimension = createDimension(); scene.add(dimension);   // quota della misura, come nel disegno tecnico
function measurePoints() {                         // nella stanza: fondo del tampone e banco sotto di esso
  const n = app.nodes.get(prova().parte); if (!n) return null;
  const b = new THREE.Box3().setFromObject(n), c = b.getCenter(new THREE.Vector3());
  const p1 = new THREE.Vector3(c.x, b.min.y, c.z);
  const p2 = placement.worldToLocal(p1.clone()); p2.y = 0; placement.localToWorld(p2);
  return [p1, p2];
}
function snapMeasure(hit) {
  const pts = measurePoints(); if (!pts) return hit;
  const want = pts[app.pending ? 1 : 0];
  const o = ray.ray.origin, d = ray.ray.direction;   // anche senza toccare la mesh: basta passare vicino al bersaglio
  const t = Math.max(0, want.clone().sub(o).dot(d)), closest = o.clone().addScaledVector(d, t);
  if (closest.distanceTo(want) < SNAP) {
    const obj = app.pending ? bench : (app.nodes.get(prova().parte) || hit?.object);
    return { point: want.clone(), object: obj, distance: t, snapped: true };
  }
  return hit;
}
function updateMeasureAids(on, hitPoint, t) {
  const pts = on ? measurePoints() : null;
  mTargets.forEach((m, i) => {
    const vis = !!pts && (i === 0 || !!app.pending);
    m.ring.visible = m.lab.visible = vis; if (!vis) return;
    const cur = (i === 1) === !!app.pending;
    m.ring.position.copy(pts[i]).y += i === 1 ? 0.001 : -0.001;
    m.ring.scale.setScalar(cur ? 1 + 0.25 * Math.sin(t / 150) : 0.8); m.lab.scale.setScalar(cur ? 0.02 : 0.014);
    m.ring.material.opacity = cur ? 1 : 0.4;
    const eye = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
    const away = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), eye.clone().sub(pts[i])).normalize();
    m.lab.position.copy(pts[i]).addScaledVector(away, -0.02).add(new THREE.Vector3(0, i === 0 ? 0.01 : 0.004, 0));   // a sinistra, sfalsati: la quota sta a destra
  });
  const eye = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
  if (on && app.pending && hitPoint) {                        // quota in diretta dal primo punto al raggio
    const a = sceneWorld(app.pending);
    const mm = measureMm(app.meta.cad_to_scene, app.pending, sceneLocal(hitPoint));
    dimension.userData.update(a, hitPoint, `${num(mm, 1)} mm`, eye);
  } else if (xr.dim) {                                        // misura fatta: la quota resta sul modello
    const a = sceneWorld(xr.dim.a), b = sceneWorld(xr.dim.b);
    dimension.userData.update(a, b, `${num(xr.dim.mm)} mm`, eye, xr.dim.ok ? '#2E7D32' : '#B00020');
  } else dimension.userData.hide();
}
const band = stick(0.0012, new THREE.MeshBasicMaterial({ color: 0xfcc941, depthTest: false }));
band.visible = false; scene.add(band);       // elastico fra mano e punto di presa
const GAP_LOST = 80;                                               // mm: oltre, la presa si perde
function gripWorld(g) {
  const p = cadToScene(app.meta.cad_to_scene, S.placePoint(app.state.poses[g.member], g.local));
  return sceneWorld(p);
}
function panelChoice() {                                          // scelta del pannello sotto il raggio, o -1
  const h = ray.intersectObject(panel.mesh, false)[0];
  return h?.uv ? panel.choiceAt(h.uv) : -1;
}
function updatePointers(frame) {
  xr.choiceHover = -1;
  for (const c of controllers) c.userData.onChoice = false;
  if (xr.noteDraft) for (const c of controllers) {                  // il raggio sulle frasi della nota
    if (!c.userData.src) continue;
    ray.setFromXRController(c);
    const h = ray.intersectObject(panel.mesh, false)[0];
    if (h?.uv) { const k = panel.choiceAt(h.uv); if (k >= 0) { xr.choiceHover = k; c.userData.onChoice = h.distance; } }
  }
  reticle.visible = false; benchMark.visible = false; xr.probe = null; band.visible = false;
  const g = app.grab;
  if (g && g.source !== 'mouse') {                                  // durante la presa
    if ((g.gap ?? 0) > GAP_LOST) {
      const c = g.source; endGrab(); pulse(c, 1.0, 150);
      setMsg('Presa persa: la mano si è allontanata dalla leva. Riavvicinati e riprendila.');
    } else if ((g.gap ?? 0) > 5) {
      const a = g.source.getWorldPosition(new THREE.Vector3()), b = gripWorld(g);
      band.userData.between(a, b);
      band.material.color.setHex(g.gap > 40 ? 0xb00020 : 0xfcc941);
    }
  }
  const was = xr.hover; xr.hover = null;
  if (!app.grab) for (const c of controllers) if (c.userData.src && nearestGrabbable(c)) { xr.hover = c; break; }
  if (xr.hover && xr.hover !== was) pulse(xr.hover, 0.15, 15);     // la mano entra sulla leva: piccolo tocco
  for (const c of controllers) c.userData.tip.scale.setScalar(c === xr.hover ? 2.2 : 1);
  const st = STEPS[stepIndex()], tool = currentTool();
  for (const c of controllers) {
    if (!c.userData.src) continue;
    const col = app.grab?.source === c ? 0xfcc941 : (st ? st.hex : 0x2f6db5);
    c.userData.beam.material.color.setHex(col); c.userData.tip.material.color.setHex(col);
    c.userData.beam.visible = !app.grab || app.grab.source !== c;
    if (tool === 'place' && !app.grab && !benchMark.visible) {       // anteprima del tavolo: cerchio verde sul piano trovato
      const { o, d } = controllerRay(c);
      const found = benchFinder.probe(frame, c.userData.src, o, d);
      c.userData.beam.scale.z = found ? found.point.distanceTo(o) : 0.6;
      if (found) {
        const eye = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
        benchMark.visible = true; benchMark.position.copy(found.point);
        benchMark.rotation.set(0, Math.atan2(eye.x - found.point.x, eye.z - found.point.z), 0);   // come la posa: davanti verso la testa
        benchMark.userData.pulse(performance.now());
        xr.probe = found.method;
      }
      continue;
    }
    if (c.userData.onChoice) { c.userData.beam.scale.z = c.userData.onChoice; continue; }
    if (app.grab || tool === 'place' || reticle.visible) continue;
    ray.setFromXRController(c);
    const hit = tool === 'measure' ? snapMeasure(firstHit(tool)) : firstHit(tool === 'grab' ? 'grab' : tool);
    c.userData.beam.scale.z = hit ? hit.distance : 0.6;
    if (hit) {
      const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : null;
      reticle.visible = true; reticle.userData.set(hit.snapped ? 0x2e7d32 : col, !!hit.snapped);
      reticle.userData.place(hit.point, n, renderer.xr.getCamera().getWorldPosition(new THREE.Vector3()));
      if (tool === 'measure') xr.aim = hit.point.clone();
    }
  }
  updateMeasureAids(tool === 'measure', xr.aim, performance.now()); xr.aim = null;
}

// Contenuto del pannello: il passo corrente, in una frase
const partLabel = (p) => ({ 'Tampone:1': 'il tampone', 'Leva:1': 'la leva', 'Impugnatura:1': 'l\'impugnatura', 'Base:1': 'la base' }[p] || p);
// Che cosa impedisce di completare il passo corrente (moduli incompleti, descrittore senza stati): null se niente
function blockingIssue(st) {
  if (!app.model) return 'Il descrittore non è caricato o il solutore lo rifiuta: guarda la pagina sul PC.';
  const ko = (n) => moduleStatus[n] === false;
  if (!st) return null;
  if (st.k === 'serrato' && ko(3)) return 'Il modulo 3 (solutore) non è completo: la leva non si muove.';
  if (st.k === 'serrato' && !app.desc?.stati?.some((x) => x.nome === prova().stato)) return `Il descrittore non ha lo stato «${prova().stato}»: questo passo non si chiude.`;
  if ((st.k === 'serrato' || st.k === 'misura' || st.k === 'nota') && ko(4)) return 'Il modulo 4 (sessione) non è completo: presa, misura e note non funzionano.';
  return null;
}
function updatePanel(safe, t) {
  const i = stepIndex(), st = STEPS[i];
  const j = drivenJoint();
  const lev = j ? safe(() => S.jointCoordinate(app.state, j), null) : null;
  let istruzione, dettaglio = '', coloreDettaglio, scelte = null, sceltaEvid = -1;
  const sv = xr.saved;
  if (!st) {
    istruzione = 'Prova completata. Grazie!';
    dettaglio = sv?.ok ? `Risultati salvati sul PC: ${sv.file}. Per un altro gruppo: tieni premuto A o X.`
      : sv ? `Salvataggio sul PC non riuscito (${sv.err}). Avvisa il docente prima di uscire.`
      : 'Salvataggio dei risultati sul PC in corso…';
    coloreDettaglio = sv && !sv.ok ? '#B00020' : undefined;
  } else if (st.k === 'posa') {
    istruzione = xr.probe ? 'Il tavolo è riconosciuto: premi il grilletto.' : 'Punta il tavolo con il raggio verde.';
    dettaglio = xr.probe ? `trovato con: ${xr.probe}` : 'Quando sul tavolo compare il cerchio verde, premi. Senza cerchio, il morsetto va sulla punta del controller.';
  } else if (st.k === 'serrato') {
    const pr = prova(), sd = app.desc?.stati?.find((x) => x.nome === pr.stato);
    const sj = sd ? app.model?.joints.find((x) => x.name === sd.coppia) : null;
    const v = sj ? safe(() => S.jointCoordinate(app.state, sj), null) : lev;
    const [a, b] = sd?.intervallo || [0, 7.13], unit = sj?.type === 'prismatico' ? ' mm' : '°';
    const fuori = v !== null && (v < a || v > b);
    const cosa = partLabel(grabbableParts()[0] || 'Leva:1');
    istruzione = app.grab ? (fuori ? `Ora riporta ${cosa} nello stato «${pr.stato}».` : `Bene. Ora porta ${cosa} fuori da «${pr.stato}», poi riportala.`)
      : xr.hover ? 'Ci sei: tieni premuto il tasto laterale.'
      : `Avvicina il controller a ${cosa}, gialla, finché si illumina.`;
    dettaglio = `${sd?.coppia || 'coppia'} a ${v === null ? '—' : num(v, 1) + unit}: «${pr.stato}» vale fra ${num(a, 2)} e ${num(b, 2)}${unit}. Uscite e rientrate: al rientro il controller vibra.`;
  } else if (st.k === 'misura') {
    const pr = prova();
    istruzione = app.pending ? 'Misura 2 di 2: punta il cerchio 2, sul banco, e premi.' : `Misura 1 di 2: punta il cerchio 1, sotto ${pr.cosa} (in giallo), e premi.`;
    dettaglio = app.pending ? `La linea blu mostra la distanza in diretta. Nel CAD è ${num(pr.quota, 2)} mm.`
      : `Si misura quanto ${pr.cosa} sta sopra il banco. Vicino al cerchio il punto si aggancia (diventa verde).`;
  } else if (xr.noteDraft) {
    istruzione = `Nota per ${partLabel(xr.noteDraft.part)}: punta una frase e premi.`;
    scelte = NOTE_TEXTS; sceltaEvid = xr.choiceHover ?? -1;
  } else {
    istruzione = `Punta ${partLabel(prova().nota)}, che lampeggia, e premi il grilletto.`;
    const m = xr.measure;
    if (m) {
      const ok = Math.abs(m.check.errPct) <= 5;
      dettaglio = `Misura: ${num(m.mm)} mm, scarto ${m.check.errPct > 0 ? '+' : ''}${num(m.check.errPct, 1)} % dai ${num(prova().quota, 2)} mm del CAD: ${ok ? 'entro' : 'fuori'} ±5 %.`;
      coloreDettaglio = ok ? '#2E7D32' : '#B00020';
    }
  }
  panel.draw({
    passo: st ? i + 1 : 0, totale: STEPS.length, istruzione, dettaglio, coloreDettaglio, scelte, sceltaEvid,
    avviso: blockingIssue(st), hold: xr.hold || 0,
    tasto: st && !scelte ? st.tasto : '', coloreTasto: st ? st.colore : '',
    passi: STEPS.map((s) => ({ testo: s.breve, fatto: !!xr.done[s.k] })),
    messaggio: performance.now() - (app.hud.t || 0) < 6000 ? app.hud.msg : '' });   // gli esiti brevi scadono dopo 6 s
  xrHighlight(!st ? [] : st.k === 'serrato' ? grabbableParts() : st.k === 'misura' ? [prova().parte] : st.k === 'nota' ? [prova().nota] : [], t);
  // il pannello sta a sinistra del modello, poco sopra, girato verso la testa
  const head = renderer.xr.getCamera().getWorldPosition(new THREE.Vector3());
  const side = new THREE.Vector3(-0.36, 0.20, -0.10).applyQuaternion(placement.quaternion);   // lontano dalle mani
  panel.mesh.position.copy(placement.position).add(side);
  panel.mesh.lookAt(head);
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
  const prev = app.mech;
  const r = updateState(stati, coords, prev);
  app.mech = r.state;
  if (r.entered === prova().stato && prev && renderer.xr.isPresenting) mark('serrato');   // chiusura oltre il punto morto, non lo stato iniziale
  if (r.entered) setMsg(`Stato: ${r.entered}`);
  if (r.signal === 'vibrazione') {
    const ses = renderer.xr.getSession();
    for (const src of ses?.inputSources || []) src.gamepad?.hapticActuators?.[0]?.pulse?.(0.8, 120);
  }
}

// ----------------------------------------------------------------------------- annotazioni
const markers = new THREE.Group(); placement.add(markers);
function addMarker(p, color = 0xb00020) {   // p nella stanza; il segno segue il modello se lo si sposta
  const s = new THREE.Mesh(new THREE.SphereGeometry(0.003), new THREE.MeshBasicMaterial({ color }));
  s.position.copy(placement.worldToLocal(p.clone())); markers.add(s);
}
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
  if (m === 'session') { highlight(null); showAxis(null); showAllParts(); editor.refresh(); if (!app.model) { loadReference(); setMsg('Nessun descrittore valido: caricato quello di riferimento.'); } }
}
$('modo').onchange = (e) => { setMode(e.target.value); resize(); };
const HELP = { grab: 'Trascina l\'impugnatura con il mouse o con il controller (grilletto): il solutore richiude l\'anello a ogni fotogramma.',
  measure: 'Due clic: distanza in mm. Sui fulcri della base l\'interasse deve essere 40,00 mm.',
  note: 'Clic su una parte: l\'annotazione registra parte, punto in coordinate CAD e versione del modello.' };
$('toolHelp').textContent = HELP.grab;
for (const [id, t] of [['toolGrab', 'grab'], ['toolMeasure', 'measure'], ['toolNote', 'note']]) {
  $(id).onclick = () => { app.tool = t; app.pending = null; $('toolHelp').textContent = HELP[t]; for (const k of ['toolGrab', 'toolMeasure', 'toolNote']) $(k).classList.toggle('on', k === id); };
}
function setMsg(s) { app.hud.msg = s; app.hud.t = performance.now(); const el = $('msg'); if (el) el.textContent = s; }

// ----------------------------------------------------------------------------- ciclo per fotogramma
let last = performance.now();
const _scale = new THREE.Vector3();
renderer.setAnimationLoop((time, frame) => {
  const now = performance.now(); const dt = now - last; last = now;
  if (frame) {                                             // XR: posa richiesta col grilletto e ancora del modello
    if (xr.placeRequest) { try { servePlaceRequest(frame); } catch (e) { setMsg('Posa non riuscita: ' + e.message); } }
    const A = benchFinder.anchorPose(frame);
    if (A) A.decompose(placement.position, placement.quaternion, _scale);
  }
  const safe = (f, d = '—') => { try { return f(); } catch { return d; } };   // un modulo non ancora implementato non blocca la scena
  safe(() => stats.push(dt));
  if (app.motion && app.model) safe(() => stepMotion(now));
  safe(() => stepStates());
  if (app.grab && app.model) safe(() => {
    if (app.grab.source !== 'mouse') {                      // controller: il punto di presa è solidale al controller
      const p = app.grab.source.localToWorld(app.grab.ctrlLocal.clone());
      app.grab.target = sceneToCad(app.meta.cad_to_scene, sceneLocal(p));
    }
    followHand(app.grab);
    applyState(); editor.syncDrive();
  });
  updateStatus(safe);
  if (renderer.xr.isPresenting) { safe(pollButtons); safe(() => updatePointers(frame)); safe(() => updatePanel(safe, now)); }
  renderer.render(scene, camera);
  if (placeAhead && renderer.xr.isPresenting && placeInFrontOfHead()) placeAhead = false;   // dopo il render la posa della testa è aggiornata
});

window.__app = app; window.__cam = camera;   // per le prove dalla console del browser
listNotes();
load().then(probeModules).catch((e) => { setMsg('Errore di caricamento: ' + e.message); showModules(); });

// Quali moduli funzionano: una prova minima per modulo, con i dati di riferimento. Si mostra nell'intestazione
// e nel visore, così un gruppo sa subito se un problema viene da un modulo incompleto (e quale).
const moduleStatus = { 1: null, 2: null, 3: null, 4: null };
async function probeModules() {
  const ok = (f) => { try { return f() !== false; } catch { return false; } };
  const cat = app.catalog;
  moduleStatus[1] = !!(cat?.assi?.length && app.root);          // convertitore: axes.json e model.glb caricati
  moduleStatus[2] = ok(() => { const d = newDescriptor(cat); addMember(d, 'prova', true); validate(d, cat); });
  let ref = null;
  try { ref = await fetch(DATA + 'descriptor.json').then((r) => r.json()); } catch { /* resta null */ }
  moduleStatus[3] = !!ref && ok(() => {
    const m = S.createModel(ref, cat), j = m.joints.find((x) => x.driven);
    const r = S.solve(m, S.initialState(m), { drive: { joint: j.name, value: 30 }, iterations: 20 });
    return Math.abs(S.jointCoordinate(r.state, j) - 30) < 0.1;
  });
  moduleStatus[4] = ok(() => {
    const mm = measureMm(app.meta.cad_to_scene, cadToScene(app.meta.cad_to_scene, [0, 0, 0]), cadToScene(app.meta.cad_to_scene, [11, 0, 0]));
    makeAnnotation({ parte: 'Base:1', puntoScena: [0, 0, 0], testo: '' }, app.meta);
    if (ref?.stati) updateState(ref.stati, {}, null);
    return Math.abs(mm - 11) < 1e-6;
  });
  showModules();
}
function showModules() {
  const el = $('moduli'); if (!el) return;
  const mark = (v) => (v === null ? '?' : v ? '✓' : '✗');
  el.textContent = 'Moduli ' + [1, 2, 3, 4].map((n) => `${n} ${mark(moduleStatus[n])}`).join('  ');
  el.classList.toggle('ko', Object.values(moduleStatus).some((v) => v === false));
}

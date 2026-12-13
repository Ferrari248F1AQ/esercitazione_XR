// Grafica dei puntatori nel visore: raggio sfumato, cursore sulla superficie, anteprima della posa, quota della misura.
// Modulo fornito. Le linee WebGL sono larghe 1 pixel in ogni caso: qui tutto è fatto di piccoli solidi e sprite.
import * as THREE from 'three';

const FONT = "'Atkinson Hyperlegible', Arial, sans-serif";
const Y = new THREE.Vector3(0, 1, 0);

// Sfumatura lungo il raggio: piena vicino al controller, quasi trasparente in fondo
function fadeTexture() {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128;
  const x = cv.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#222'); g.addColorStop(0.7, '#aaa'); g.addColorStop(1, '#fff');   // in alto (v = 1) il fondo del raggio
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(cv);
}
const FADE = fadeTexture();

/** Raggio del controller: tronco di cono lungo -Z, 1,6 mm alla base, 0,5 mm in punta, sfumato.
 *  La lunghezza si imposta con scale.z (m), come per una linea. */
export function createBeam() {
  const g = new THREE.CylinderGeometry(0.0005, 0.0016, 1, 12, 1, true);
  g.rotateX(-Math.PI / 2); g.translate(0, 0, -0.5);                // da 0 a -1 lungo Z; la punta (v = 1) in fondo
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfcc941, transparent: true, alphaMap: FADE, depthWrite: false }));
  m.renderOrder = 9; m.scale.z = 0.6;
  return m;
}

/** Cursore dove il raggio tocca: punto pieno e anello, appoggiati sulla superficie (normale) o rivolti alla testa. */
export function createCursor() {
  const grp = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color: 0xfcc941, depthTest: false, transparent: true, side: THREE.DoubleSide });
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0022, 24), mat);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.0045, 0.0062, 40), mat);
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.0062, 0.0075, 40), new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
  for (const o of [halo, ring, dot]) { o.renderOrder = 14; grp.add(o); }
  grp.visible = false;
  grp.userData.set = (color, snapped) => {
    mat.color.setHex(color);
    ring.scale.setScalar(snapped ? 1.6 : 1); halo.scale.setScalar(snapped ? 1.6 : 1);
  };
  /** p: punto, n: normale della superficie (o null), eye: posizione della testa */
  grp.userData.place = (p, n, eye) => {
    grp.position.copy(p);
    if (n) grp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n.clone().normalize());
    else grp.lookAt(eye);
    grp.position.addScaledVector(n || eye.clone().sub(p).normalize(), 0.0008);   // appena fuori dalla superficie
  };
  return grp;
}

/** Etichetta sempre rivolta alla testa: testo scuro su fondo chiaro con bordo colorato, leggibile sul passthrough.
 *  width: larghezza in m. set(testo, colore del bordo). */
export function makeLabel(width = 0.05) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192;
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false })); sp.scale.set(width, width * 192 / 512, 1); sp.renderOrder = 15;
  let last = '';
  sp.userData.set = (t, edge = '#2F6DB5') => {
    if (t + edge === last) return; last = t + edge; const x = cv.getContext('2d');
    x.clearRect(0, 0, 512, 192);
    x.fillStyle = edge; x.beginPath(); x.roundRect(6, 6, 500, 180, 44); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.roundRect(20, 20, 472, 152, 32); x.fill();
    x.fillStyle = '#000'; x.font = `700 104px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
    let z = 104; while (x.measureText(t).width > 440 && z > 50) { z -= 6; x.font = `700 ${z}px ${FONT}`; }
    x.fillText(t, 256, 102); tex.needsUpdate = true;
  };
  sp.visible = false;
  return sp;
}

/** Bollino numerato (bersagli della misura): cerchio colorato con la cifra bianca. size: diametro in m. */
export function makeBadge(text, color = '#2F6DB5', size = 0.016) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 62, 0, 2 * Math.PI); x.fill();
  x.fillStyle = color; x.beginPath(); x.arc(64, 64, 54, 0, 2 * Math.PI); x.fill();
  x.fillStyle = '#fff'; x.font = `700 80px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 64, 70);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false })); sp.scale.set(size, size, 1); sp.renderOrder = 15;
  sp.visible = false;
  return sp;
}

// Asta fra due punti: cilindro unitario lungo Y, scalato e orientato
export function stick(r, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 10), mat); m.renderOrder = 13;
  m.userData.between = (a, b) => {
    const d = b.clone().sub(a), L = d.length();
    m.visible = L > 1e-5; if (!m.visible) return;
    m.position.copy(a).addScaledVector(d, 0.5); m.scale.set(1, L, 1);
    m.quaternion.setFromUnitVectors(Y, d.divideScalar(L));
  };
  return m;
}

/** Anteprima della posa: impronta del modello sul tavolo e il modello in trasparenza, verde.
 *  source: il modello da copiare (la copia condivide le geometrie). footprint: [xmin, xmax, zmin, zmax] in m, nel riferimento del modello;
 *  setFootprint la ricalcola sull'ingombro del modello caricato. */
export function createPlacePreview(footprint = [-0.062, 0.015, -0.022, 0.022]) {
  const grp = new THREE.Group(); grp.visible = false;
  const green = 0x2e7d32, pad = 0.008;
  const edgeMat = new THREE.MeshBasicMaterial({ color: green });
  const padMat = new THREE.MeshBasicMaterial({ color: green, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
  const marks = new THREE.Group(); grp.add(marks);
  let pad2 = null;
  function build([x0, x1, z0, z1]) {                // impronta e freccia, rifatte quando cambia il modello
    marks.clear();
    const w = x1 - x0, d = z1 - z0;
    pad2 = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * pad, d + 2 * pad), padMat);
    pad2.rotation.x = -Math.PI / 2; pad2.position.set((x0 + x1) / 2, 0.001, (z0 + z1) / 2);
    const corners = [[x0 - pad, z0 - pad], [x1 + pad, z0 - pad], [x1 + pad, z1 + pad], [x0 - pad, z1 + pad]].map(([x, z]) => new THREE.Vector3(x, 0.0015, z));
    for (let i = 0; i < 4; i++) { const s = stick(0.0012, edgeMat); s.userData.between(corners[i], corners[(i + 1) % 4]); s.renderOrder = 0; marks.add(s); }
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.018, 3), edgeMat);   // verso dell'utente: il davanti del modello
    arrow.rotation.x = Math.PI / 2; arrow.position.set((x0 + x1) / 2, 0.002, z1 + pad + 0.016);
    marks.add(pad2, arrow);
  }
  build(footprint);
  grp.userData.setFootprint = build;
  let ghost = null;
  const ghostMat = new THREE.MeshBasicMaterial({ color: 0x66bb6a, transparent: true, opacity: 0.32, depthWrite: false });
  grp.userData.setModel = (source) => {           // copia del modello com'è ora, con un solo materiale trasparente
    if (ghost) grp.remove(ghost);
    ghost = source.clone(true);
    ghost.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.renderOrder = 1; } });
    grp.add(ghost);
  };
  grp.userData.hasModel = () => !!ghost;
  grp.userData.pulse = (t) => { pad2.material.opacity = 0.2 + 0.15 * (0.5 + 0.5 * Math.sin(t / 200)); };
  return grp;
}

/** Quota come nel disegno tecnico: linee di richiamo, linea di misura con frecce, testo a lato.
 *  update(a, b, testo, eye): a, b nella stanza; la quota si scosta di lato, verso destra rispetto alla testa. */
export function createDimension(color = 0x2f6db5) {
  const grp = new THREE.Group(); grp.visible = false;
  const mat = new THREE.MeshBasicMaterial({ color, depthTest: false });
  const thin = new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.7 });
  const ext1 = stick(0.0006, thin), ext2 = stick(0.0006, thin), line = stick(0.0011, mat);
  const head = () => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.0028, 0.008, 12), mat); m.renderOrder = 13; return m; };
  const h1 = head(), h2 = head();
  const dots = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 12, 8), mat); m.renderOrder = 13; return m; });
  const label = makeLabel(0.075);
  grp.add(ext1, ext2, line, h1, h2, label, ...dots);
  grp.userData.label = label;
  grp.userData.update = (a, b, text, eye, edge = '#2F6DB5') => {
    grp.visible = true;
    const view = a.clone().lerp(b, 0.5).sub(eye), dir = b.clone().sub(a);
    let side = new THREE.Vector3().crossVectors(dir, view);          // perpendicolare alla misura e allo sguardo
    if (side.lengthSq() < 1e-10) side = new THREE.Vector3().crossVectors(Y, view);
    side.normalize(); if (side.dot(new THREE.Vector3().crossVectors(view, Y)) < 0) side.negate();   // a destra di chi guarda
    const off = side.multiplyScalar(0.022), A = a.clone().add(off), B = b.clone().add(off);
    ext1.userData.between(a, A.clone().addScaledVector(off, 0.15)); ext2.userData.between(b, B.clone().addScaledVector(off, 0.15));
    const L = dir.length(), u = L > 1e-6 ? dir.clone().divideScalar(L) : Y.clone();
    const hl = Math.min(0.008, L / 2.5);                              // frecce più corte se la quota è piccola
    line.userData.between(A.clone().addScaledVector(u, hl * 0.6), B.clone().addScaledVector(u, -hl * 0.6));
    h1.scale.set(1, hl / 0.008, 1); h2.scale.set(1, hl / 0.008, 1);
    h1.position.copy(A).addScaledVector(u, hl / 2); h1.quaternion.setFromUnitVectors(Y, u.clone().negate());
    h2.position.copy(B).addScaledVector(u, -hl / 2); h2.quaternion.setFromUnitVectors(Y, u);
    dots[0].position.copy(a); dots[1].position.copy(b);
    label.userData.set(text, edge); label.visible = true;
    label.position.copy(A).lerp(B, 0.5).addScaledVector(off.clone().normalize(), 0.044);
  };
  grp.userData.hide = () => { grp.visible = false; };
  return grp;
}

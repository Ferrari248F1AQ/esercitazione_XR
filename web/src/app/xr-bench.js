// Ricerca del banco nel visore e ancora del modello (slide «Il banco e l'ancora»; in appendice «Il metodo RANSAC» e «L'ancora»). Modulo fornito.
// Usa, se il browser le concede, le funzioni WebXR della stanza, dalla più affidabile:
//   1  piani della stanza (plane-detection): il piano «table» segnato in Space Setup, o un piano orizzontale;
//   2  hit test: il visore interseca il raggio con la sua ricostruzione della stanza (sensore di profondità);
//   3  RANSAC sui vertici della mesh della stanza (mesh-detection) vicini al raggio (slide «Il metodo RANSAC»);
//   4  ripiego: la punta del controller.
// La posa si fissa con un'ancora (anchors): il visore la aggiorna quando corregge la mappa (slide «L'ancora»).
import * as THREE from 'three';
import { ransacPlane } from '../lib/ransac.js';

const UP = new THREE.Vector3(0, 1, 0);
const HORIZONTAL = 0.9;            // coseno minimo fra la normale e la verticale (circa 25°)

export function createBenchFinder(renderer) {
  const hitSources = new Map();    // XRInputSource -> XRHitTestSource
  let session = null, anchor = null, pendingAnchor = 0;

  function start(s) {
    session = s; anchor = null; hitSources.clear();
    if (!s.enabledFeatures?.includes('hit-test')) return;
    const add = (src) => {
      if (!src.targetRaySpace || hitSources.has(src)) return;
      s.requestHitTestSource?.({ space: src.targetRaySpace }).then((h) => hitSources.set(src, h)).catch(() => {});
    };
    for (const src of s.inputSources) add(src);
    s.addEventListener('inputsourceschange', (e) => {
      for (const src of e.added) add(src);
      for (const src of e.removed) { hitSources.get(src)?.cancel?.(); hitSources.delete(src); }
    });
  }
  const ref = () => renderer.xr.getReferenceSpace();
  const has = (f) => !!session?.enabledFeatures?.includes(f);

  /** Funzioni concesse, per il pannello. */
  function capabilities() {
    return ['plane-detection', 'hit-test', 'mesh-detection', 'anchors'].filter(has);
  }

  /** Ricerca leggera, a ogni fotogramma: piani e hit test lungo il raggio del controller.
   *  Ritorna { point, normal, method } (Vector3 nella stanza) o null. */
  function probe(frame, src, origin, dir) {
    return planeHit(frame, origin, dir) || hitTest(frame, src);
  }

  function planeHit(frame, origin, dir) {
    if (!frame?.detectedPlanes?.size) return null;
    let best = null;
    const M = new THREE.Matrix4(), Mi = new THREE.Matrix4();
    for (const plane of frame.detectedPlanes) {
      const pose = frame.getPose(plane.planeSpace, ref()); if (!pose) continue;
      M.fromArray(pose.transform.matrix); Mi.copy(M).invert();
      const n = UP.clone().transformDirection(M);
      if (n.dot(UP) < HORIZONTAL) continue;                          // solo superfici orizzontali rivolte verso l'alto
      const o = origin.clone().applyMatrix4(Mi), d = dir.clone().transformDirection(Mi);
      if (Math.abs(d.y) < 1e-6) continue;
      const t = -o.y / d.y; if (t <= 0) continue;                     // nel riferimento del piano: y = 0
      const x = o.x + t * d.x, z = o.z + t * d.z;
      if (!insidePolygon(plane.polygon, x, z)) continue;
      const label = plane.semanticLabel || '';
      const score = t - (/table|desk/i.test(label) ? 10 : 0);         // il tavolo di Space Setup ha la precedenza
      if (!best || score < best.score) {
        best = { score, point: origin.clone().addScaledVector(dir, t), normal: n,
          method: label ? `piano «${label}» della stanza` : 'piano orizzontale della stanza' };
      }
    }
    return best;
  }

  function hitTest(frame, src) {
    const h = src && hitSources.get(src); if (!h || !frame) return null;
    const r = frame.getHitTestResults(h)[0]; if (!r) return null;
    const pose = r.getPose(ref()); if (!pose) return null;
    const M = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const n = UP.clone().transformDirection(M);                       // la y del risultato è la normale della superficie
    if (n.dot(UP) < HORIZONTAL) return null;
    return { point: new THREE.Vector3().setFromMatrixPosition(M), normal: n, method: 'hit test sulla stanza' };
  }

  /** Ricerca pesante, solo alla pressione: RANSAC sui vertici della mesh della stanza attorno al punto puntato. */
  function ransac(frame, origin, dir) {
    if (!frame?.detectedMeshes?.size) return null;
    const pts = [], M = new THREE.Matrix4(), v = new THREE.Vector3();
    for (const mesh of frame.detectedMeshes) {
      const pose = frame.getPose(mesh.meshSpace, ref()); if (!pose) continue;
      M.fromArray(pose.transform.matrix);
      const a = mesh.vertices;
      for (let k = 0; k < a.length; k += 3) { v.set(a[k], a[k + 1], a[k + 2]).applyMatrix4(M); pts.push(v.clone()); }
    }
    // seme: il vertice più vicino all'origine fra quelli entro 3 cm dal raggio
    let seed = null, tSeed = Infinity;
    for (const p of pts) {
      const t = p.clone().sub(origin).dot(dir); if (t <= 0 || t > 3) continue;
      const dist = p.distanceTo(origin.clone().addScaledVector(dir, t));
      if (dist < 0.03 && t < tSeed) { tSeed = t; seed = p; }
    }
    if (!seed) return null;
    const near = pts.filter((p) => p.distanceTo(seed) < 0.25).map((p) => [p.x, p.y, p.z]);
    const res = ransacPlane(near, { tol: 0.01, hint: [0, 1, 0] });
    if (!res || res.inliers.length < 20) return null;
    const n = new THREE.Vector3(...res.n);
    if (n.dot(UP) < HORIZONTAL) return null;
    const den = n.dot(dir); if (Math.abs(den) < 1e-6) return null;
    const t = (res.d - n.dot(origin)) / den; if (t <= 0) return null;
    return { point: origin.clone().addScaledVector(dir, t), normal: n,
      method: `RANSAC: ${res.inliers.length} punti su ${near.length}, ${res.trials} tentativi` };
  }

  /** Fissa il modello: ancora nella posa (position, quaternion). Se le ancore mancano, la posa resta fissa. */
  function anchorAt(frame, position, quaternion) {
    anchor?.delete?.(); anchor = null;
    if (!has('anchors') || !frame?.createAnchor) return Promise.resolve(false);
    const id = ++pendingAnchor;
    const tr = new XRRigidTransform({ x: position.x, y: position.y, z: position.z },
      { x: quaternion.x, y: quaternion.y, z: quaternion.z, w: quaternion.w });
    return frame.createAnchor(tr, ref()).then((a) => {
      if (id !== pendingAnchor) { a.delete?.(); return false; }       // nel frattempo è stata chiesta un'altra posa
      anchor = a; return true;
    }).catch(() => false);
  }

  /** A ogni fotogramma: posa dell'ancora nella stanza (Matrix4) o null. */
  function anchorPose(frame) {
    if (!anchor || !frame?.trackedAnchors?.has(anchor)) return null;
    const pose = frame.getPose(anchor.anchorSpace, ref());
    return pose ? new THREE.Matrix4().fromArray(pose.transform.matrix) : null;
  }

  function dropAnchor() { anchor?.delete?.(); anchor = null; pendingAnchor++; }   // il modello torna libero
  return { start, capabilities, probe, ransac, anchorAt, anchorPose, dropAnchor, get anchored() { return !!anchor; } };
}

// Punto (x, z) dentro il poligono del piano (vertici nel riferimento del piano, y = 0): regola dei raggi
function insidePolygon(poly, x, z) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

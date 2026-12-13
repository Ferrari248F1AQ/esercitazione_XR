// Pannello del visore: testo disegnato su un canvas e mostrato su un piano 3D (in XR il pannello HTML non si vede).
// Modulo fornito. Non contiene logica: riceve i dati già pronti e li disegna.
// Impostazione: UNA istruzione alla volta, grande, con il tasto da usare; sotto, i passi fatti e lo stato.
import * as THREE from 'three';

const W = 1024, H = 1040;                // pixel del canvas
const SIZE_M = 0.26;                     // larghezza del pannello nella stanza (m)
// Fascia dei loghi sopra il pannello: banner di ateneo e dipartimento (alta risoluzione, dal deck) e laboratorio
// [file, altezza relativa, ritaglio orizzontale in pixel della sorgente]: il banner del deck si divide nei due loghi
const LOGHI = [['logo_univaq_diiie.png', 1, [0, 1100]], ['logo_univaq_diiie.png', 1, [1340, 1370]], ['logo_prodeslab.png', 0.9]];
const C = { fondo: 'rgba(255,255,255,0.95)', testo: '#000', grigio: '#595959', giallo: '#FCC941', blu: '#2F6DB5', verde: '#2E7D32', rosso: '#B00020' };
const FONT = "'Atkinson Hyperlegible', Arial, sans-serif";

export function createPanel() {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(SIZE_M, SIZE_M * H / W),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  mesh.renderOrder = 10; mesh.name = 'pannello';
  let lastKey = '';
  mesh.add(createLogoStrip(SIZE_M * H / W));

  let rects = [];                                     // riquadri delle scelte, in pixel del canvas

  /** d = { passo, totale, istruzione, avviso, tasto, coloreTasto, dettaglio, coloreDettaglio,
   *        scelte: [testo], sceltaEvid: indice, passi: [{ testo, fatto }], messaggio, hold: 0..1 } */
  function draw(d) {
    const key = JSON.stringify(d); if (key === lastKey) return; lastKey = key;   // ridisegna solo se cambia qualcosa
    ctx.clearRect(0, 0, W, H); rects = [];
    round(ctx, 0, 0, W, H, 40, C.fondo); ctx.fillStyle = C.giallo; ctx.fillRect(0, 0, W, 16);
    if (d.hold > 0) {                                 // A/X tenuto premuto: barra che si riempie
      round(ctx, 40, 40, W - 80, 64, 16, '#FCE4E8'); round(ctx, 40, 40, Math.max(32, (W - 80) * d.hold), 64, 16, '#F28B9B');
      text(ctx, 'Tieni premuto per ricominciare da capo…', 64, 84, 34, 700, '#5A0010');
    } else text(ctx, d.passo ? `Passo ${d.passo} di ${d.totale}` : 'Prova completata', 48, 90, 38, 700, C.grigio);

    let y = 126;
    if (d.avviso) {                                   // problema che blocca la prova: riquadro rosso, sempre visibile
      const lines = fit(ctx, d.avviso, 34, 28, 700, W - 128, 3);
      round(ctx, 40, y, W - 80, lines.n * lines.size * 1.3 + 40, 16, '#FCE4E8');
      for (const l of lines.l) { text(ctx, l, 64, y + 16 + lines.size, lines.size, 700, C.rosso); y += lines.size * 1.3; }
      y += 60;
    }
    const ins = fit(ctx, d.istruzione, 64, 46, 700, W - 96, 3);
    y += ins.size;
    for (const l of ins.l) { text(ctx, l, 48, y, ins.size, 700); y += ins.size * 1.22; }

    if (d.scelte?.length) {                           // scelte da puntare con il raggio
      y += 4;
      d.scelte.forEach((t, i) => {
        const r = { x: 40, y, w: W - 80, h: 80 }; rects.push(r);
        const on = d.sceltaEvid === i;
        round(ctx, r.x, r.y, r.w, r.h, 18, on ? C.rosso : '#F2F2F2');
        text(ctx, t, 72, y + 54, 40, 700, on ? '#fff' : C.testo);
        y += 92;
      });
    } else {
      if (d.tasto) {                                  // il tasto da premere, in un riquadro colorato
        y += 6;
        round(ctx, 40, y - 62, W - 80, 104, 24, d.coloreTasto || C.blu);
        text(ctx, d.tasto, 72, y + 8, 50, 700, '#fff');
        y += 90;
      }
      if (d.dettaglio) {
        const det = fit(ctx, d.dettaglio, 36, 28, 400, W - 96, 3);
        for (const l of det.l) { text(ctx, l, 48, y + 16, det.size, 400, d.coloreDettaglio || C.grigio); y += det.size * 1.28; }
      }
    }

    // i quattro passi, piccoli, in fondo
    const yy = H - 250;
    ctx.fillStyle = '#DDD'; ctx.fillRect(40, yy - 50, W - 80, 3);
    d.passi.forEach((p, i) => {
      const px = 48 + (i % 2) * (W / 2 - 20), row = yy + Math.floor(i / 2) * 52;
      round(ctx, px, row - 30, 36, 36, 8, p.fatto ? C.verde : (d.passo === i + 1 ? C.giallo : '#DDD'));
      if (p.fatto) text(ctx, '✓', px + 6, row + 2, 30, 700, '#fff');
      text(ctx, p.testo, px + 50, row, 30, d.passo === i + 1 ? 700 : 400, p.fatto ? C.grigio : C.testo, W / 2 - 90);
    });
    if (d.messaggio) {                                // ultimo esito, fino a due righe
      const m = fit(ctx, d.messaggio, 32, 26, 400, W - 96, 2);
      let my = H - 120;
      for (const l of m.l) { text(ctx, l, 48, my, m.size, 400, C.blu); my += m.size * 1.3; }
    }
    ctx.fillStyle = '#F2F2F2'; ctx.fillRect(0, H - 50, W, 50);   // aiuto sempre visibile
    text(ctx, 'Bloccato? Guarda i comandi sul polso sinistro.', 48, H - 16, 28, 700, C.grigio);
    tex.needsUpdate = true;
  }
  /** Indice della scelta sotto il punto uv del pannello (dall'intersezione del raggio), o -1. */
  function choiceAt(uv) {
    const px = uv.x * W, py = (1 - uv.y) * H;
    return rects.findIndex((r) => px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h);
  }
  return { mesh, draw, choiceAt };
}

// Fascia bianca con i loghi, appena sopra il pannello (panelH: altezza del pannello in m)
function createLogoStrip(panelH) {
  const LW = 2400, LH = 400, SW = 0.34;               // la fascia è più larga del pannello
  const cv = document.createElement('canvas'); cv.width = LW; cv.height = LH;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(SW, SW * LH / LW), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false }));
  m.renderOrder = 10; m.position.y = panelH / 2 + SW * LH / LW / 2 + 0.005;
  const ims = LOGHI.map(([f]) => { const im = new Image(); im.onload = draw; im.src = new URL(`../../assets/${f}`, import.meta.url).href; return im; });
  function draw() {
    ctx.clearRect(0, 0, LW, LH); round(ctx, 0, 0, LW, LH, 40, C.fondo);
    let x = 50;
    ims.forEach((im, i) => {
      if (!im.complete || !im.naturalWidth) return;
      const [sx, sw] = LOGHI[i][2] || [0, im.naturalWidth];
      const h = (LH - 60) * LOGHI[i][1], w = h * sw / im.naturalHeight;
      ctx.drawImage(im, sx, 0, sw, im.naturalHeight, x, (LH - h) / 2, w, h); x += w + 60;
    });
    tex.needsUpdate = true;
  }
  draw();
  return m;
}

// Testo a capo in al più maxLines righe: si riduce il corpo da size fino a min, poi si tronca l'ultima riga.
function fit(ctx, s, size, min, weight, maxW, maxLines) {
  let z = size, l = wrap(ctx, s, z, weight, maxW);
  while (l.length > maxLines && z > min) { z -= 2; l = wrap(ctx, s, z, weight, maxW); }
  if (l.length > maxLines) { l = l.slice(0, maxLines); l[maxLines - 1] += ' …'; }
  return { l, size: z, n: l.length };
}
function wrap(ctx, s, size, weight, maxW) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const out = []; let line = '';
  for (const w of String(s || '').split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function text(ctx, s, x, y, size, weight = 400, color = C.testo, maxW = W - x - 30) {
  ctx.font = `${weight} ${size}px ${FONT}`; ctx.fillStyle = color;
  let t = String(s);
  while (t.length > 3 && ctx.measureText(t).width > maxW) t = t.slice(0, -2);
  if (t !== String(s)) t = t.slice(0, -1) + '…';
  ctx.fillText(t, x, y);
}
function round(ctx, x, y, w, h, r, fill) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
}

/** Scheda dei comandi da tenere sul polso sinistro: sempre a portata, risponde a «prof, come si fa?».
 *  righe: [[tasto, cosa fa]], aiuti: [[problema, rimedio]]. Larga 0,13 m. */
export function createHelpCard(righe, aiuti) {
  const CW = 1024, CH = 1200, WIDTH = 0.16;
  const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(WIDTH, WIDTH * CH / CW), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, side: THREE.DoubleSide }));
  mesh.renderOrder = 10; mesh.name = 'comandi';
  const draw = () => {
    ctx.clearRect(0, 0, CW, CH); round(ctx, 0, 0, CW, CH, 40, C.fondo);
    ctx.fillStyle = C.giallo; ctx.fillRect(0, 0, CW, 14);
    text(ctx, 'Comandi', 44, 86, 54, 700);
    let y = 160;
    for (const [k, v] of righe) {
      round(ctx, 40, y - 44, 330, 62, 14, '#333'); text(ctx, k, 58, y, 34, 700, '#fff', 300);
      const l = fit(ctx, v, 34, 28, 400, CW - 430, 2);
      l.l.forEach((t, i) => text(ctx, t, 392, y + i * 38 - (l.n - 1) * 16, l.size, 400));
      y += 96;
    }
    y += 6; ctx.fillStyle = '#DDD'; ctx.fillRect(40, y - 40, CW - 80, 3);
    text(ctx, 'Se qualcosa non va', 44, y + 18, 44, 700, C.rosso); y += 84;
    for (const [q, a] of aiuti) {
      text(ctx, q, 44, y, 32, 700, C.testo, CW - 88);
      text(ctx, '→ ' + a, 64, y + 40, 32, 400, C.grigio, CW - 108);
      y += 94;
    }
    tex.needsUpdate = true;
  };
  document.fonts?.ready.then(draw); draw();
  return mesh;
}

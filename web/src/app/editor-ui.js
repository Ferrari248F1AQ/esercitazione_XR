// Interfaccia dell'editor del descrittore. Modulo fornito: chiama le funzioni del modulo 2
// (src/editor/descriptor.js) e, per i gradi di libertà, il solutore del modulo 3.
import { addMember, assignPart, axesOfPart, coaxialAxes, membersOnAxis, addJoint, validate, validateBehaviour, memberOfPart } from '../editor/descriptor.js';
import { dof, jointCoordinate } from '../solver/solver.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

export function initEditor(ctx) {
  let part = null, axis = null;
  const work = () => structuredClone(ctx.desc);          // si modifica una copia, poi la si applica
  const apply = (d) => ctx.setDescriptor(d);
  const guard = (fn) => { try { fn(); } catch (e) { report(`<div class="riga"><span class="no">errore</span> ${esc(e.message)}</div>`); } };
  const report = (h) => { $('report').innerHTML = h; };

  function refresh() {
    const d = ctx.desc; if (!d) return;
    const opts = d.membri.map((m) => `<option>${esc(m.nome)}</option>`).join('');
    for (const id of ['assignTo', 'jM1', 'jM2']) { const v = $(id).value; $(id).innerHTML = opts; if (v) $(id).value = v; }
    $('members').innerHTML = d.membri.map((m) => `<tr><td><b>${esc(m.nome)}</b>${m.fisso ? ' <span class="na">fisso</span>' : ''}</td><td class="nota">${m.parti.map(esc).join(', ') || '—'}</td></tr>`).join('')
      || '<tr><td colspan="2" class="vuoto">nessun membro</td></tr>';
    $('joints').innerHTML = d.coppie.map((g) => `<tr><td><b>${esc(g.nome)}</b>${g.azionato ? ' <span class="ok">azionata</span>' : ''}</td><td>${g.tipo}${g.inverti ? ', invertita' : ''}</td><td>${esc(g.membri.join(' – '))}</td><td class="nota">${esc(g.asse)}</td><td class="mono">${g.limiti ? g.limiti.join(' … ') : '—'}</td></tr>`).join('')
      || '<tr><td colspan="5" class="vuoto">nessuna coppia</td></tr>';
    $('jName').value = String.fromCharCode(65 + d.coppie.length);
    const j = ctx.drivenJoint();
    if (j) { const r = $('drive'); r.min = j.limits ? j.limits[0] : -180; r.max = j.limits ? j.limits[1] : 180; }
    syncDrive(); showPart(); showAxisInfo(); showParts();
  }

  // Elenco delle occorrenze: selezione per nome e visibilità, per le parti che nella vista 3D sono coperte da altre
  function showParts() {
    const cat = ctx.catalog; if (!cat) return;
    const member = (p) => { try { return memberOfPart(ctx.desc, p, cat); } catch { return null; } };
    $('parts').innerHTML = cat.occorrenze.map((p) => { const m = member(p), h = ctx.isPartHidden(p);
      return `<tr data-p="${esc(p)}" class="clic ${p === part ? 'sel' : ''} ${h ? 'nasc' : ''}"><td>${esc(p)}</td><td>${m ? esc(m) : '<span class="na">nessuno</span>'}</td>`
        + `<td><input type="checkbox" aria-label="visibile" ${h ? '' : 'checked'}></td></tr>`; }).join('');
    for (const el of $('parts').children) {
      el.onclick = () => selectPart(el.dataset.p);
      const c = el.querySelector('input'); c.onclick = (e) => e.stopPropagation();
      c.onchange = () => { ctx.setPartVisible(el.dataset.p, c.checked); showParts(); };
    }
    const n = cat.occorrenze.filter((p) => ctx.isPartHidden(p)).length;
    $('hiddenInfo').textContent = n ? `${n} ${n === 1 ? 'parte nascosta' : 'parti nascoste'}` : '';
    $('showAll').disabled = !n; $('hidePart').disabled = !part || ctx.isPartHidden(part);
  }

  function showPart() {
    if (!part) { $('partInfo').textContent = 'Clic su una parte nella vista 3D o nell\'elenco.'; $('axes').innerHTML = '<tr><td colspan="4" class="vuoto">—</td></tr>'; return; }
    const m = memberOfPart(ctx.desc, part, ctx.catalog);
    $('partInfo').innerHTML = `<b>${esc(part)}</b> · membro: ${m ? esc(m) : '<i>nessuno</i>'}`;
    const n = (v, d = 1) => v.toFixed(d).replace('.', ',');
    $('axes').innerHTML = axesOfPart(ctx.catalog, part).map((a) =>
      `<tr data-id="${esc(a.id)}" class="clic ${axis === a.id ? 'sel' : ''}"><td>#${esc(a.id.split('#')[1])}</td><td class="mono">Ø ${n(2 * a.raggio, 2)}</td><td class="mono">${n(a.lunghezza)}</td><td class="mono">${a.centro.map((v) => n(v)).join('; ')}</td></tr>`).join('')
      || '<tr><td colspan="4" class="vuoto">nessuna superficie cilindrica</td></tr>';
    for (const el of $('axes').children) el.onclick = () => selectAxis(el.dataset.id);
  }

  function showAxisInfo() {
    if (!axis) { $('axisInfo').textContent = 'Scegli un asse nella tabella della parte.'; return; }
    let co = [], mm = [];
    try { co = coaxialAxes(ctx.catalog, axis); mm = membersOnAxis(ctx.desc, ctx.catalog, axis); }
    catch (e) { $('axisInfo').innerHTML = `Asse <b>${esc(axis)}</b> · <span class="msg-err">${esc(e.message)}</span>`; return; }
    $('axisInfo').innerHTML = `<span>Asse <b>${esc(axis)}</b> · parti coassiali: ${[...new Set(co.map((a) => a.parte))].map(esc).join(', ') || '—'} · membri sull'asse: <b>${mm.map(esc).join(', ') || '—'}</b></span>`;
    if (mm.length === 2) { $('jM1').value = mm[0]; $('jM2').value = mm[1]; }
  }

  function selectPart(p) { part = p; axis = null; ctx.highlight(p); ctx.showAxis(null); showPart(); showAxisInfo(); showParts(); }
  function selectAxis(id) { axis = id; ctx.showAxis(ctx.catalog.assi.find((a) => a.id === id)); showPart(); showAxisInfo(); }

  function syncDrive() {
    const j = ctx.drivenJoint();
    if (!j || !ctx.state) { $('driveVal').textContent = '—'; return; }
    let v; try { v = jointCoordinate(ctx.state, j); } catch { $('driveVal').textContent = 'solutore da implementare'; return; }
    $('drive').value = v; $('driveVal').textContent = `${v.toFixed(1).replace('.', ',')}${j.type === 'prismatico' ? ' mm' : '°'}`;
  }

  $('addMember').onclick = () => guard(() => { const d = work(); addMember(d, $('memberName').value.trim(), $('memberFixed').checked); apply(d); $('memberName').value = ''; });
  $('assign').onclick = () => guard(() => { if (!part) throw new Error('nessuna parte selezionata'); const d = work(); assignPart(d, part, $('assignTo').value); apply(d); });
  $('addJoint').onclick = () => guard(() => {
    if (!axis) throw new Error('nessun asse selezionato');
    const lo = $('jLo').value, hi = $('jHi').value, d = work();
    addJoint(d, { nome: $('jName').value.trim(), tipo: $('jType').value, membri: [$('jM1').value, $('jM2').value], asse: axis,
      limiti: lo !== '' && hi !== '' ? [Number(lo), Number(hi)] : null, inverti: $('jInv').checked, azionato: $('jDrv').checked });
    apply(d);
  });
  $('hidePart').onclick = () => guard(() => { if (!part) throw new Error('nessuna parte selezionata'); ctx.setPartVisible(part, false); showParts(); });
  $('showAll').onclick = () => { ctx.showAllParts(); showParts(); };
  $('validate').onclick = () => guard(() => {
    const v = validate(ctx.desc, ctx.catalog);
    let g = null; try { if (ctx.model) g = dof(ctx.model, ctx.state); } catch { g = null; }
    let vb = null; try { vb = validateBehaviour(ctx.desc, ctx.catalog); } catch { vb = null; }
    const occ = ctx.catalog.occorrenze.length, ass = occ - v.unassigned.length;
    const ok = (b) => (b === null ? '<span class="na">—</span>' : b ? '<span class="ok">soddisfatto</span>' : '<span class="no">non soddisfatto</span>');
    const rows = [
      ['V1', 'coerenza con il catalogo e con lo STEP', v.errors.length ? `${v.errors.length} errori` : 'nessun errore', 'nessun errore', ok(!v.errors.length)],
      ['V2', 'occorrenze assegnate a un membro', `${ass} su ${occ}`, `${occ} su ${occ}`, ok(ass === occ)],
      ['V3', 'anelli indipendenti', String(v.loops), 'quelli del meccanismo', '<span class="na">da valutare</span>'],
      ['V4', 'gradi di libertà (rango dello jacobiano)', g === null ? '—' : String(g), '1 (azionamento a mano)', ok(g === null ? null : g === 1)],
      ['V5', `comportamento: ${(ctx.desc.interazione?.afferrabili || []).length} parti afferrabili, ${(ctx.desc.stati || []).length} stati, ${(ctx.desc.moti || []).length} moti`, vb === null ? '—' : (vb.length ? `${vb.length} errori` : 'nessun errore'), 'nessun errore', ok(vb === null ? null : !vb.length)]];
    let h = `<table><thead><tr><th></th><th>Verifica</th><th>Risultato</th><th>Atteso</th><th>Esito</th></tr></thead><tbody>${rows.map((r) => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="mono">${r[2]}</td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('')}</tbody></table>`;
    const msgs = [...v.errors.map((x) => `<span class="no">errore</span> ${esc(x)}`), ...v.warnings.map((x) => `<span class="na">avviso</span> ${esc(x)}`)];
    if (msgs.length) h += msgs.map((m) => `<div class="riga" style="font-size:13px">${m}</div>`).join('');
    report(h);
  });
  $('loadRef').onclick = () => ctx.loadReference();
  $('drive').oninput = (e) => { ctx.driveTo(Number(e.target.value)); syncDrive(); };
  $('exportDesc').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(ctx.desc, null, 2)], { type: 'application/json' }));
    a.download = 'descriptor.json'; a.click();
  };
  $('openDesc').onchange = async (e) => { const f = e.target.files[0]; if (f) guard(async () => apply(JSON.parse(await f.text()))); };

  return { refresh, selectPart, syncDrive };
}

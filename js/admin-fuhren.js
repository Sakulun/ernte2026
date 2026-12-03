import { state } from './state.js?v=185';
import { db } from './db.js?v=185';
import { getFeld, getUser, netto, kg2t, fmtDate, fmtTime, showToast, escapeHtml, sorteBadge, abfahrerName } from './helpers.js?v=185';
import { hatRecht, istVerwaltung } from './rechte.js?v=185';
import { getFruchtFarbe } from './frucht.js?v=185';
import { alleLagerOrte, lagerLabel } from './silo.js?v=185';
import { exportFuhrenCSV, exportFuhrenExcel } from './export.js?v=185';
import { isBioFuhre, bioBadge } from './bio.js?v=185';
import { getQualitaetsfelder, feuchteZuHoch } from './quality.js?v=185';

let _editOpenId = null;
// Abfahrer-Verkaufslieferungen ein-/ausklappbar (Standard eingeklappt, damit man
// direkt zu den Ernte-/Eingangsfuhren kommt; der Zähler bleibt sichtbar).
let _lieferungenOpen = false;
export function toggleLieferungen() { _lieferungenOpen = !_lieferungenOpen; renderAdminFuhren(); }
// Filter für die Fuhren-Übersicht (Lieferant/Betrieb + Tag), auch für den Export.
let _fFilterHerkunft = '';
let _fFilterDatum = '';

// Herkunft einer Fuhre: eigener Betrieb (Landgut, Viehmast …) oder Zukauf-Lieferant.
function herkunftVonFuhre(f) {
  const feld = getFeld(f.feldId);
  if((feld.typ||'schlag') === 'lieferant') return feld.name || 'Zukauf';
  if((feld.typ||'schlag') === 'umlagerung') return 'Umlagerung';
  return feld.betrieb || '(ohne Betrieb)';
}
function fuhreImFilter(f) {
  if(_fFilterHerkunft && herkunftVonFuhre(f) !== _fFilterHerkunft) return false;
  if(_fFilterDatum) {
    const d = new Date(f.zeit);
    const iso = d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
    if(iso !== _fFilterDatum) return false;
  }
  return true;
}
// Vom Filter erfasste, abgeschlossene Fuhren (für den Export)
function gefilterteFertige() {
  return state.fuhren.filter(f => f.status==='fertig' && fuhreImFilter(f))
    .sort((a,b)=>new Date(a.zeit)-new Date(b.zeit));
}
export function setFuhrenFilter(feld, wert) {
  if(feld === 'herkunft') _fFilterHerkunft = wert;
  else if(feld === 'datum') _fFilterDatum = wert;
  renderAdminFuhren();
}
export function fuhrenFilterZuruecksetzen() {
  _fFilterHerkunft = ''; _fFilterDatum = '';
  renderAdminFuhren();
}
function filterDateiname() {
  const teile = ['Fuhren'];
  if(_fFilterHerkunft) teile.push(_fFilterHerkunft.replace(/[^\wäöüÄÖÜß -]/g,'').trim().replace(/\s+/g,'_'));
  if(_fFilterDatum) teile.push(_fFilterDatum);
  if(teile.length === 1) teile.push('gefiltert');
  return 'Ernte2026_' + teile.join('_');
}
export function exportGefilterteFuhrenCSV() {
  const f = gefilterteFertige();
  if(!f.length) { showToast('Keine Fuhren im Filter', 'error'); return; }
  exportFuhrenCSV(f, filterDateiname() + '.csv');
  showToast(`✓ ${f.length} Fuhre${f.length>1?'n':''} als CSV exportiert`);
}
export function exportGefilterteFuhrenExcel() {
  const f = gefilterteFertige();
  if(!f.length) { showToast('Keine Fuhren im Filter', 'error'); return; }
  exportFuhrenExcel(f, filterDateiname() + '.xlsx');
}

// Quelle/Ziel-Auswahl für Umlagerungs-Fuhren (nur im Admin-Bearbeiten-Formular).
// Ziel = silo_id der Fuhre (Einlagerung), Quelle löst die automatische Ausbuchung aus.
function lagerSelects(f) {
  if(getFeld(f.feldId).typ !== 'umlagerung') return '';
  const opts = (sel) => '<option value="">— wählen —</option>' + alleLagerOrte()
    .map(o => `<option value="${escapeHtml(o.id)}" ${o.id===sel?'selected':''}>${escapeHtml(o.label)}</option>`).join('');
  return `
    <label style="font-size:11px;color:var(--text2)">Quell-Lager (wird ausgebucht)<select id="ef-quelle-${f.id}" class="input">${opts(f.quelleLagerId)}</select></label>
    <label style="font-size:11px;color:var(--text2)">Ziel-Lager (wird eingelagert)<select id="ef-ziel-${f.id}" class="input">${opts(f.siloId)}</select></label>`;
}

// Hält die automatische Ausgangs-Buchung im Quell-Lager synchron zur Fuhre
// (verknüpft über warenbewegungen.fuhre_id): anlegen, anpassen oder zurücknehmen.
async function syncUmlagerungsAusbuchung(f) {
  const n = netto(f) || 0;
  const zielTxt = f.siloId ? lagerLabel(f.siloId) : '';
  const notiz = 'Umlagerung ' + f.nr + (zielTxt ? ' → ' + zielTxt : '');
  try {
    const vorhanden = state.warenbewegungen.find(w => w.fuhre_id === f.id);
    const passt = vorhanden && vorhanden.silo_von_id === f.quelleLagerId
      && parseFloat(vorhanden.menge_kg) === n && vorhanden.notiz === notiz;
    if(passt) return;
    if(vorhanden) await db.deleteWarenbewegung(vorhanden.id);
    if(f.quelleLagerId && n > 0) {
      await db.insertWarenbewegung({
        typ: 'ausgang', siloVonId: f.quelleLagerId, mengeKg: n,
        notiz, fuhreId: f.id, erstelltVon: state.currentUser?.id || null
      });
      showToast('✓ ' + kg2t(n) + ' aus ' + lagerLabel(f.quelleLagerId) + ' ausgebucht');
    }
    state.warenbewegungen = await db.getWarenbewegungen();
  } catch(e) { showToast('⚠ Ausbuchung: ' + e.message, 'error'); }
}

// Sorte/Partie-Auswahl (Konsum + Vermehrungssorten des Feldes) für die Bearbeiten-Formulare
function sorteEditFeld(f) {
  const verms = state.vermehrungen.filter(v => v.feld_id === f.feldId);
  if(!verms.length && !f.sorte) return '';
  const opts = '<option value=""'+(!f.sorte?' selected':'')+'>Konsum</option>'
    + verms.map(v=>`<option ${v.sorte===f.sorte?'selected':''}>${escapeHtml(v.sorte)}</option>`).join('')
    + (f.sorte && !verms.some(v=>v.sorte===f.sorte) ? `<option selected>${escapeHtml(f.sorte)}</option>` : '');
  return `<label style="font-size:11px;color:var(--text2)">Sorte/Partie<select id="ef-sorte-${f.id}" class="input">${opts}</select></label>`;
}

// ── Abfahrer-Selbstlieferungen auf Verkaufskontrakt ──────────────────────────
// Diese werden als warenbewegung (typ 'ausgang', kontrakt_id) OHNE Herkunfts-Silo
// gebucht. Hier im Fuhren-Tab kann der Admin die Quelle (Silo) nachtragen –
// dadurch wird der Bestand ausgebucht. Ohne Quelle zuerst.
function abfahrerLieferungen() {
  const abfIds = new Set(state.users.filter(u => hatRecht(u, 'abfahrer')).map(u => u.id));
  return state.warenbewegungen
    .filter(w => w.typ === 'ausgang' && w.kontrakt_id && abfIds.has(w.erstellt_von))
    .sort((a,b) => (a.silo_von_id?1:0) - (b.silo_von_id?1:0)
                || new Date(b.erstellt_am||0) - new Date(a.erstellt_am||0));
}

function lieferungRow(w) {
  const k     = state.kontrakte.find(x => x.id === w.kontrakt_id);
  const kunde = state.kontakte.find(c => c.id === (k?.kontakt_id));
  const art   = state.artikel.find(a => a.id === w.artikel_id);
  const abf   = getUser(w.erstellt_von);
  const nettoKg = Number(w.menge_kg) || 0;
  const d = w.erstellt_am ? new Date(w.erstellt_am) : null;
  const datum = d ? d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}) + ' ' + d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}) : '';
  const hasQuelle = !!w.silo_von_id;
  const opts = '<option value="">— Quelle wählen —</option>' + alleLagerOrte()
    .map(o => `<option value="${escapeHtml(o.id)}" ${o.id===w.silo_von_id?'selected':''}>${escapeHtml(o.label)}</option>`).join('');
  const border = hasQuelle ? 'var(--green)' : 'var(--amber)';
  return `<div class="card" style="margin-bottom:10px;border-color:${border};border-left:4px solid ${border}">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
      <div style="min-width:0">
        <div style="font-size:12px;font-weight:600;color:var(--text)">🡒 Verkauf${w.lieferschein_nr?' · LS '+escapeHtml(w.lieferschein_nr):''} · ${escapeHtml(datum)}${k?.bio?bioBadge(true):''}</div>
        <div style="font-size:11px;color:var(--text2);margin-top:2px">${escapeHtml(kunde?.name||w.empfaenger||'–')}${k?' · Kontrakt '+escapeHtml(k.nummer):''}</div>
        <div style="font-size:11px;color:var(--text3)">${escapeHtml(art?.name||'–')}${w.kennzeichen?' · 🚚 '+escapeHtml(w.kennzeichen):''} · erfasst von ${escapeHtml(abf.name||'?')}</div>
      </div>
      <div style="flex-shrink:0;text-align:right">
        <div style="font-family:var(--serif);font-size:16px;font-weight:600;color:var(--text)">${kg2t(nettoKg)}</div>
        <div style="font-size:10px;color:var(--text2)">netto</div>
      </div>
    </div>
    <div style="display:flex;gap:8px;align-items:flex-end;margin-top:10px;flex-wrap:wrap">
      <label style="font-size:11px;color:var(--text2);flex:1;min-width:170px">Quelle (Silo/Lager)${hasQuelle?'':' <span style="color:var(--amber);font-weight:700">– bitte angeben</span>'}
        <select id="lief-quelle-${w.id}" class="input">${opts}</select></label>
      <button class="btn btn-sm" style="background:var(--green);color:#fff;border:none" onclick="setLieferungQuelle(${w.id})">💾 Quelle speichern</button>
    </div>
  </div>`;
}

// Quelle-Silo einer Abfahrer-Lieferung setzen (bucht den Bestand aus).
export async function setLieferungQuelle(id) {
  const sel = document.getElementById('lief-quelle-'+id);
  const w = state.warenbewegungen.find(x => x.id === id);
  if(!sel || !w) return;
  const siloVonId = sel.value || null;
  const prev = w.silo_von_id;
  w.silo_von_id = siloVonId;   // optimistisch
  renderAdminFuhren();
  try {
    await db.updateWarenbewegungQuelle(id, siloVonId);
    showToast(siloVonId ? '✓ Quelle gesetzt · ' + lagerLabel(siloVonId) + ' (ausgebucht)' : 'Quelle entfernt');
  } catch(e) {
    w.silo_von_id = prev;
    renderAdminFuhren();
    showToast('⚠ ' + e.message, 'error');
  }
}

export function renderAdminFuhren() {
  const fertig = state.fuhren.filter(f=>f.status==='fertig'&&fuhreImFilter(f)).sort((a,b)=>new Date(b.zeit)-new Date(a.zeit));
  const offen = state.fuhren.filter(f=>f.status==='offen'&&fuhreImFilter(f));
  const pending = fertig.filter(f=>!f.verifiziert);
  const verified = fertig.filter(f=>f.verifiziert);
  const lieferungen = abfahrerLieferungen();
  const lieferungenOffen = lieferungen.filter(w => !w.silo_von_id).length;
  const filterAktiv = !!(_fFilterHerkunft || _fFilterDatum);
  // Herkünfte für die Auswahl (alle Fuhren, alphabetisch)
  const herkuenfte = [...new Set(state.fuhren.map(herkunftVonFuhre))].sort((a,b)=>a.localeCompare(b,'de'));
  const herkunftOpts = herkuenfte.map(h=>`<option value="${escapeHtml(h)}" ${h===_fFilterHerkunft?'selected':''}>${escapeHtml(h)}</option>`).join('');

  // Kompakte Tabellenzeile je Fuhre (Layout per CSS-Grid in index.html, .fz-*):
  // am PC eine Zeile, unter 900 px Breite eine kleine Karte.
  const fuhreRow = (f) => {
    const feld = getFeld(f.feldId);
    const n = netto(f);
    const offen = f.status === 'offen';
    const bio = isBioFuhre(f);
    const fr = getFruchtFarbe(f.fruchtart);
    const kg = x => x != null ? x.toLocaleString('de-DE') : '–';
    const fahrer = (getUser(f.drescherId).name ? escapeHtml(getUser(f.drescherId).name) + ' → ' : '') + escapeHtml(abfahrerName(f));
    const ort = feld.typ === 'umlagerung'
      ? `🔄 ${f.quelleLagerId ? lagerLabel(f.quelleLagerId) : '<span style="color:var(--amber)">Quelle fehlt</span>'} → ${f.siloId ? lagerLabel(f.siloId) : '<span style="color:var(--amber)">Ziel fehlt</span>'}`
      : (f.siloId ? `🏭 ${lagerLabel(f.siloId)}` : '');
    const standort = f.lat != null && window.standortText ? `📍 ${window.standortText(f.lat, f.lon)}` : '';
    const sub = [fahrer, ort, standort].filter(Boolean).join(' · ');
    const akt = offen
      ? `<button class="fz-btn" style="background:var(--blue);border-color:var(--blue);color:#fff" onclick="adminAbschliessen(${f.id})" title="Abschließen (wiegen)">⚖</button>`
      : f.verifiziert
        ? `<button class="fz-btn" onclick="verifiziereFuhre(${f.id})" title="Bestätigung zurücknehmen">↺</button>`
        : `<button class="fz-btn ok" onclick="verifiziereFuhre(${f.id})" title="Bestätigen">✓</button>`;
    return `<div class="fz-item">
      <div class="fz-row" style="--fz-farbe:${bio ? 'var(--color-success)' : fr.dot}">
        <div class="fz-id"><b>${f.nr}</b>${offen ? ' <span class="badge badge-offen">OFFEN</span>' : ''}<span>${fmtDate(f.zeit)} ${fmtTime(f.zeit)}</span></div>
        <div class="fz-herk">
          <div class="fz-titel"><span class="fz-dot" style="background:${fr.dot}"></span><b style="color:${fr.dot}">${escapeHtml(f.fruchtart || '–')}</b>${bio ? bioBadge(true) : ''} <span style="color:var(--text3)">· ${escapeHtml(feld.name || '?')}</span>${sorteBadge(f)}</div>
          <div class="fz-sub" title="${sub.replace(/<[^>]+>/g, '').replace(/"/g, '&quot;')}">${sub}</div>
        </div>
        <div class="fz-num" data-l="Voll">${kg(f.vollgewicht)}</div>
        <div class="fz-num" data-l="Leer">${kg(f.leergewicht)}</div>
        <div class="fz-num fz-netto"><b>${n ? kg2t(n) : '–'}</b></div>
        <div class="fz-qual">${qualitaetHTML(f)}</div>
        <div class="fz-akt">
          <button class="fz-btn" onclick="toggleFuhreEdit(${f.id})" title="Bearbeiten">✏</button>
          ${akt}
          ${(f.vollgewicht != null && f.leergewicht != null) ? `<button class="fz-btn" onclick="fuhreLieferscheinDrucken(${f.id})" title="Lieferschein/Wiegeschein drucken">🖨</button>` : '<span class="fz-btn-platz"></span>'}
          <button class="fz-btn del" onclick="deleteFuhre(${f.id})" title="Löschen">🗑</button>
        </div>
      </div>
      <div id="edit-form-${f.id}" class="fz-edit" style="display:none"></div>
    </div>`;
  };
  const liste = (rows) => `<div class="fz-liste">
      <div class="fz-row fz-head"><div>Nr · Zeit</div><div>Frucht · Herkunft</div><div class="fz-num">Voll kg</div><div class="fz-num">Leer kg</div><div class="fz-num">Netto</div><div>Qualität</div><div></div></div>
      ${rows.map(fuhreRow).join('')}
    </div>`;
  const verifiedSichtbar = verified.slice(0, _bestaetigtLimit);

  document.getElementById('admintab').innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px">
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;flex:1;min-width:240px">
        <div class="stat-box"><div class="stat-val" style="font-size:22px;color:var(--color-warning)">${offen.length}</div><div class="stat-label">offen</div></div>
        <div class="stat-box"><div class="stat-val" style="font-size:18px;color:var(--text)">${pending.length}</div><div class="stat-label">zu prüfen</div></div>
        <div class="stat-box"><div class="stat-val" style="font-size:22px;color:var(--text)">${verified.length}</div><div class="stat-label">bestätigt</div></div>
      </div>
      <div style="display:flex;gap:8px;min-width:0;flex-wrap:wrap;align-items:center">
        <button class="btn btn-sm" style="background:var(--green);color:#fff;border:none" onclick="exportExcelAuswertung()">📊 Excel-Auswertung</button>
        <button class="btn btn-outline btn-sm" onclick="exportCSV()">⬇ CSV komplett</button>
        <button class="btn btn-outline btn-sm" onclick="exportCSVSeitLetztem()">⬇ CSV neu seit letztem</button>
        <span style="display:inline-flex;gap:4px;align-items:center;font-size:11px;color:var(--text2)">
          <input type="date" id="exp-von" class="input" style="width:auto;padding:4px 6px;font-size:12px">
          <span>–</span>
          <input type="date" id="exp-bis" class="input" style="width:auto;padding:4px 6px;font-size:12px">
          <button class="btn btn-outline btn-sm" onclick="exportCSVZeitraum(document.getElementById('exp-von').value, document.getElementById('exp-bis').value)">⬇ Zeitraum</button>
        </span>
        <button class="btn btn-outline btn-sm" onclick="exportTagesbericht()">📄 Tagesbericht</button>
      </div>
    </div>

    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--color-surface);border:1px solid var(--color-border);border-radius:var(--radius-md);padding:10px 12px;margin-bottom:14px">
      <span style="font-size:12px;font-weight:700;color:var(--text2);letter-spacing:1px;text-transform:uppercase">🔎 Filter</span>
      <label style="font-size:11px;color:var(--text2);display:inline-flex;align-items:center;gap:4px">Lieferant/Betrieb
        <select class="input" style="width:auto;padding:5px 8px;font-size:13px" onchange="setFuhrenFilter('herkunft', this.value)">
          <option value="">Alle</option>${herkunftOpts}
        </select>
      </label>
      <label style="font-size:11px;color:var(--text2);display:inline-flex;align-items:center;gap:4px">Tag
        <input type="date" class="input" style="width:auto;padding:4px 6px;font-size:13px" value="${_fFilterDatum}" onchange="setFuhrenFilter('datum', this.value)">
      </label>
      ${filterAktiv ? `<button class="btn btn-sm btn-outline" onclick="fuhrenFilterZuruecksetzen()">✕ Filter zurücksetzen</button>` : ''}
      <div style="flex:1"></div>
      <span style="font-size:12px;color:var(--text2)">${fertig.length} abgeschlossen im Filter</span>
      <button class="btn btn-sm btn-outline" onclick="exportGefilterteFuhrenCSV()">⬇ CSV (Filter)</button>
      <button class="btn btn-sm" style="background:var(--green);color:#fff;border:none" onclick="exportGefilterteFuhrenExcel()">📊 Excel (Filter)</button>
    </div>

    ${lieferungen.length ? `<div class="section-label" style="color:var(--gold);cursor:pointer;user-select:none" onclick="toggleLieferungen()" title="Ein-/ausklappen">
        ${_lieferungenOpen?'▾':'▸'} 🡒 Abfahrer-Verkaufslieferungen (${lieferungen.length}${lieferungenOffen?` · <span style="color:var(--amber)">${lieferungenOffen} ohne Quelle</span>`:''})</div>
      ${_lieferungenOpen ? `<div style="font-size:11px;color:var(--text3);margin:-4px 0 8px">Vom Abfahrer selbst zum Kunden gefahren – bitte Quelle (Silo) zuweisen; damit wird der Bestand ausgebucht.</div>
      ${lieferungen.map(lieferungRow).join('')}` : ''}` : ''}
    ${filterAktiv && !fertig.length && !offen.length ? '<div class="empty-state">Keine Fuhren für diesen Filter.</div>' : ''}
    ${pending.length ? `<div class="section-label" style="color:var(--text)">⚠ Zu bestätigen (${pending.length})</div>${liste(pending)}` : ''}
    ${offen.length ? `<div class="section-label" style="margin-top:8px;color:var(--amber)">⚠ Offene Fuhren (${offen.length})</div>${liste(offen)}` : ''}
    ${verified.length ? `<div class="section-label" style="margin-top:8px">✓ Bestätigt (${verified.length})</div>${liste(verifiedSichtbar)}
      ${verified.length > verifiedSichtbar.length ? `<div style="display:flex;gap:8px;justify-content:center;margin:-4px 0 14px">
        <button class="btn btn-sm btn-outline" onclick="mehrBestaetigteFuhren(50)">Weitere 50 anzeigen</button>
        <button class="btn btn-sm btn-outline" onclick="mehrBestaetigteFuhren(0)">Alle ${verified.length} anzeigen</button>
        <span style="align-self:center;font-size:11px;color:var(--text2)">${verifiedSichtbar.length} von ${verified.length}</span>
      </div>` : ''}` : ''}`;
}

// Bestätigte Fuhren seitenweise (1.400+ Zeilen auf einmal bremsen die Seite).
let _bestaetigtLimit = 50;
export function mehrBestaetigteFuhren(n) {
  _bestaetigtLimit = n ? _bestaetigtLimit + n : Infinity;
  renderAdminFuhren();
}

// Qualitätswerte als kurze Chips: gefüllte Werte immer, ein leeres Feld nur
// bei der Feuchte (Pflicht für jede Kultur) – keine "Protein –%" bei Sonnenblumen.
const Q_KURZ = { feuchte:['F','feuchte','%'], protein:['Prot','protein','%'], gluten:['Glu','gluten','%'], hl:['HL','hlGewicht',''], oelgehalt:['Öl','oelgehalt','%'] };
function qualitaetHTML(f) {
  const soll = Object.keys(getQualitaetsfelder(f.fruchtart));
  const keys = Object.keys(Q_KURZ).filter(k => f[Q_KURZ[k][1]] != null || (k === 'feuchte' && soll.includes(k)));
  return keys.map(k => {
    const [lbl, prop, einh] = Q_KURZ[k];
    const w = f[prop];
    const warn = k === 'feuchte' && feuchteZuHoch(f);
    return `<span class="fz-q${w == null ? ' leer' : ''}${warn ? ' warn' : ''}"${warn ? ' title="Feuchte über Grenzwert"' : ''}><i>${lbl}</i><b>${w != null ? String(w).replace('.', ',') + einh : '–'}</b></span>`;
  }).join('');
}

export function toggleFuhreEdit(fId) {
  const el = document.getElementById('edit-form-'+fId);
  if(!el) return;
  if(_editOpenId && _editOpenId !== fId) {
    const prev = document.getElementById('edit-form-'+_editOpenId);
    if(prev) { prev.style.display='none'; prev.innerHTML=''; }
  }
  if(el.style.display==='none') {
    _editOpenId = fId;
    el.style.display='block';
    renderFuhreEditForm(fId);
  } else {
    _editOpenId = null;
    el.style.display='none';
    el.innerHTML='';
  }
}

function renderFuhreEditForm(fId) {
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  const el = document.getElementById('edit-form-'+fId);
  if(!el) return;
  const feldOpts = state.felder.map(fd=>`<option value="${fd.id}" ${fd.id===f.feldId?'selected':''}>${fd.name}</option>`).join('');
  const sorten = [...new Set(state.felder.map(f=>f.fruchtart))].sort();
  const sortenOpts = sorten.map(s=>`<option ${s===f.fruchtart?'selected':''}>${s}</option>`).join('');
  const drescher = state.users.filter(u=>hatRecht(u,'drescher')||istVerwaltung(u));
  const abfahrer = state.users.filter(u=>hatRecht(u,'abfahrer')||istVerwaltung(u));
  const drOpts = drescher.map(u=>`<option value="${u.id}" ${u.id===f.drescherId?'selected':''}>${u.name}</option>`).join('');
  const abOpts = abfahrer.map(u=>`<option value="${u.id}" ${u.id===f.abfahrerId?'selected':''}>${u.name}</option>`).join('');
  el.innerHTML = `<div style="margin-top:10px;padding:12px;border:1px solid var(--border);border-radius:var(--radius);background:var(--card)">
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:11px;color:var(--text2)">Feld<select id="ef-feld-${fId}" class="input">${feldOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Fruchtart<select id="ef-fa-${fId}" class="input">${sortenOpts}</select></label>
      ${sorteEditFeld(f)}
      ${lagerSelects(f)}
      <label style="font-size:11px;color:var(--text2)">Drescher<select id="ef-dr-${fId}" class="input">${drOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Abfahrer<select id="ef-ab-${fId}" class="input">${abOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Vollgew. (kg)<input id="ef-voll-${fId}" class="input" type="number" value="${f.vollgewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Leergew. (kg)<input id="ef-leer-${fId}" class="input" type="number" value="${f.leergewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Feuchte %<input id="ef-feuchte-${fId}" class="input" type="number" step="0.1" value="${f.feuchte||''}"></label>
      ${(f.fruchtart||'').toLowerCase().includes('gerste') ? '' : `<label style="font-size:11px;color:var(--text2)">Fallzahl<input id="ef-fz-${fId}" class="input" type="number" value="${f.fallzahl||''}"></label>`}
      <label style="font-size:11px;color:var(--text2)">Protein %<input id="ef-prot-${fId}" class="input" type="number" step="0.1" value="${f.protein||''}"></label>
      <label style="font-size:11px;color:var(--text2)">HL-Gewicht<input id="ef-hl-${fId}" class="input" type="number" step="0.1" value="${f.hlGewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Gluten %<input id="ef-gluten-${fId}" class="input" type="number" step="0.1" value="${f.gluten||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Ölgehalt %<input id="ef-oel-${fId}" class="input" type="number" step="0.1" value="${f.oelgehalt||''}"></label>
    </div>
    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn btn-sm" style="background:var(--green);color:var(--text);border:none" onclick="saveFuhreEdit(${fId})">💾 Speichern</button>
      <button class="btn btn-sm btn-outline" onclick="toggleFuhreEdit(${fId})">Abbrechen</button>
    </div>
  </div>`;
}

export async function saveFuhreEdit(fId) {
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  const updates = {
    feldIdKorr: parseInt(document.getElementById('ef-feld-'+fId).value),
    fruchtartKorr: document.getElementById('ef-fa-'+fId).value,
    drescherId: parseInt(document.getElementById('ef-dr-'+fId).value),
    abfahrerId: parseInt(document.getElementById('ef-ab-'+fId).value),
    vollgewicht: parseFloat(document.getElementById('ef-voll-'+fId).value)||null,
    leergewicht: parseFloat(document.getElementById('ef-leer-'+fId).value)||null,
    feuchte: parseFloat(document.getElementById('ef-feuchte-'+fId).value)||null,
    fallzahl: parseFloat(document.getElementById('ef-fz-'+fId)?.value)||null,
    protein: parseFloat(document.getElementById('ef-prot-'+fId).value)||null,
    hlGewicht: parseFloat(document.getElementById('ef-hl-'+fId).value)||null,
    gluten: parseFloat(document.getElementById('ef-gluten-'+fId)?.value)||null,
    oelgehalt: parseFloat(document.getElementById('ef-oel-'+fId)?.value)||null,
  };
  const sorteEl = document.getElementById('ef-sorte-'+fId);
  if(sorteEl) updates.sorte = sorteEl.value || null;
  // Umlagerung: Quelle (Ausbuchung) + Ziel (Einlagerung) – nur im Admin-Formular vorhanden
  const quelleEl = document.getElementById('ef-quelle-'+fId);
  const zielEl = document.getElementById('ef-ziel-'+fId);
  if(quelleEl) updates.quelleLagerId = quelleEl.value || null;
  if(zielEl) updates.siloId = zielEl.value || null;
  Object.assign(f, updates, {fruchtart: updates.fruchtartKorr, feldId: updates.feldIdKorr});
  _editOpenId = null;
  renderAdminFuhren();
  try {
    await db.updateFuhre(fId, updates);
    if(quelleEl) await syncUmlagerungsAusbuchung(f);
    showToast('✓ Gespeichert');
  } catch(e) { showToast('⚠ '+e.message, 'error'); }
}

export async function deleteFuhre(fId) {
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  const n = netto(f);
  const info = `Fuhre ${f.nr} wirklich löschen?\n\n`
    + `${getFeld(f.feldId).name||'?'} · ${f.fruchtart||''}${f.sorte?' · '+f.sorte:''}\n`
    + `Netto: ${n?kg2t(n):'–'} · ${abfahrerName(f)}\n\n`
    + `Dies kann nicht rückgängig gemacht werden.`;
  if(!confirm(info)) return;
  const idx = state.fuhren.indexOf(f);
  state.fuhren.splice(idx, 1);
  renderAdminFuhren();
  try {
    await db.deleteFuhre(fId);
    // Automatische Umlagerungs-Ausbuchung dieser Fuhre mit zurücknehmen
    const wb = state.warenbewegungen.find(w => w.fuhre_id === fId);
    if(wb) {
      try { await db.deleteWarenbewegung(wb.id); state.warenbewegungen = state.warenbewegungen.filter(w => w.id !== wb.id); }
      catch(e2) { console.warn('Ausbuchung nicht entfernt:', e2); }
    }
    showToast('🗑 Fuhre '+f.nr+' gelöscht');
  } catch(e) {
    state.fuhren.splice(idx, 0, f); // Rollback bei Fehler
    showToast('⚠ Löschen fehlgeschlagen: '+e.message, 'error');
    renderAdminFuhren();
  }
}

export async function verifiziereFuhre(fId) {
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  f.verifiziert = !f.verifiziert;
  renderAdminFuhren();
  try {
    await db.updateFuhre(fId, {verifiziert: f.verifiziert});
    showToast(f.verifiziert ? '✓ Bestätigt' : '↺ Wieder geöffnet');
  } catch(e) { showToast('⚠ '+e.message, 'error'); }
}

export function adminAbschliessen(fId) {
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  const el = document.getElementById('edit-form-'+fId);
  if(!el) return;
  if(_editOpenId && _editOpenId !== fId) {
    const prev = document.getElementById('edit-form-'+_editOpenId);
    if(prev) { prev.style.display='none'; prev.innerHTML=''; }
  }
  _editOpenId = fId;
  el.style.display = 'block';
  const feld = getFeld(f.feldId);
  const feldOpts = state.felder.map(fd=>`<option value="${fd.id}" ${fd.id===f.feldId?'selected':''}>${fd.name}</option>`).join('');
  const sorten = [...new Set(state.felder.map(x=>x.fruchtart))].sort();
  const sortenOpts = sorten.map(s=>`<option ${s===f.fruchtart?'selected':''}>${s}</option>`).join('');
  const drescher = state.users.filter(u=>hatRecht(u,'drescher')||istVerwaltung(u));
  const abfahrer = state.users.filter(u=>hatRecht(u,'abfahrer')||istVerwaltung(u));
  const drOpts = drescher.map(u=>`<option value="${u.id}" ${u.id===f.drescherId?'selected':''}>${u.name}</option>`).join('');
  const abOpts = abfahrer.map(u=>`<option value="${u.id}" ${u.id===f.abfahrerId?'selected':''}>${u.name}</option>`).join('');
  el.innerHTML = `<div style="margin-top:10px;padding:12px;border:2px solid var(--blue);border-radius:var(--radius);background:var(--card)">
    <div style="font-size:13px;font-weight:600;color:var(--blue);margin-bottom:10px">⚖ Fuhre abschließen</div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label style="font-size:11px;color:var(--text2)">Feld<select id="ef-feld-${fId}" class="input">${feldOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Fruchtart<select id="ef-fa-${fId}" class="input">${sortenOpts}</select></label>
      ${sorteEditFeld(f)}
      ${lagerSelects(f)}
      <label style="font-size:11px;color:var(--text2)">Drescher<select id="ef-dr-${fId}" class="input">${drOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Abfahrer<select id="ef-ab-${fId}" class="input">${abOpts}</select></label>
      <label style="font-size:11px;color:var(--text2)">Vollgew. (kg) *<input id="ef-voll-${fId}" class="input" type="number" value="${f.vollgewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Leergew. (kg) *<input id="ef-leer-${fId}" class="input" type="number" value="${f.leergewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Feuchte % *<input id="ef-feuchte-${fId}" class="input" type="number" step="0.1" value="${f.feuchte||''}"></label>
      ${(f.fruchtart||'').toLowerCase().includes('gerste') ? '' : `<label style="font-size:11px;color:var(--text2)">Fallzahl<input id="ef-fz-${fId}" class="input" type="number" value="${f.fallzahl||''}"></label>`}
      <label style="font-size:11px;color:var(--text2)">Protein %<input id="ef-prot-${fId}" class="input" type="number" step="0.1" value="${f.protein||''}"></label>
      <label style="font-size:11px;color:var(--text2)">HL-Gewicht<input id="ef-hl-${fId}" class="input" type="number" step="0.1" value="${f.hlGewicht||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Gluten %<input id="ef-gluten-${fId}" class="input" type="number" step="0.1" value="${f.gluten||''}"></label>
      <label style="font-size:11px;color:var(--text2)">Ölgehalt %<input id="ef-oel-${fId}" class="input" type="number" step="0.1" value="${f.oelgehalt||''}"></label>
    </div>
    <div style="display:flex;gap:8px;margin-top:4px">
      <button class="btn btn-sm" style="background:var(--blue);color:#fff;border:none" onclick="adminFuhreAbschliessenSpeichern(${fId})">✓ Abschließen & Speichern</button>
      <button class="btn btn-outline btn-sm" onclick="toggleFuhreEdit(${fId})">Abbrechen</button>
    </div>
  </div>`;
  setTimeout(()=>el.scrollIntoView({behavior:'smooth',block:'center'}), 50);
}

export async function adminFuhreAbschliessenSpeichern(fId) {
  const v = parseFloat(document.getElementById('ef-voll-'+fId)?.value);
  const l = parseFloat(document.getElementById('ef-leer-'+fId)?.value);
  const feuchte = parseFloat(document.getElementById('ef-feuchte-'+fId)?.value);
  if(!v||!l||v<=l) { alert('Bitte gültige Gewichte eingeben (Vollgew. > Leergew.).'); return; }
  if(!feuchte) { alert('Bitte Feuchte eingeben.'); return; }
  const f = state.fuhren.find(x=>x.id===fId);
  if(!f) return;
  const updates = {
    status: 'fertig',
    feldIdKorr: parseInt(document.getElementById('ef-feld-'+fId).value),
    fruchtartKorr: document.getElementById('ef-fa-'+fId).value,
    drescherId: parseInt(document.getElementById('ef-dr-'+fId).value),
    abfahrerId: parseInt(document.getElementById('ef-ab-'+fId).value),
    vollgewicht: v, leergewicht: l, feuchte,
    fallzahl: parseFloat(document.getElementById('ef-fz-'+fId)?.value)||null,
    protein: parseFloat(document.getElementById('ef-prot-'+fId)?.value)||null,
    hlGewicht: parseFloat(document.getElementById('ef-hl-'+fId)?.value)||null,
    gluten: parseFloat(document.getElementById('ef-gluten-'+fId)?.value)||null,
    oelgehalt: parseFloat(document.getElementById('ef-oel-'+fId)?.value)||null,
  };
  const sorteElA = document.getElementById('ef-sorte-'+fId);
  if(sorteElA) updates.sorte = sorteElA.value || null;
  const quelleElA = document.getElementById('ef-quelle-'+fId);
  const zielElA = document.getElementById('ef-ziel-'+fId);
  if(quelleElA) updates.quelleLagerId = quelleElA.value || null;
  if(zielElA) updates.siloId = zielElA.value || null;
  Object.assign(f, updates, {status:'fertig', fruchtart: updates.fruchtartKorr, feldId: updates.feldIdKorr});
  _editOpenId = null;
  renderAdminFuhren();
  try {
    await db.updateFuhre(fId, updates);
    if(quelleElA) await syncUmlagerungsAusbuchung(f);
    showToast('✓ Fuhre abgeschlossen');
  } catch(e) { showToast('⚠ '+e.message, 'error'); }
}

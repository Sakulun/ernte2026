import { state } from './state.js?v=187';
import { getFeld, siloZyklusFuhren } from './helpers.js?v=187';

// Fallback-Liste der Bio-Betriebe (nur relevant für Altdaten ohne pro-Feld-Bio-Flag).
// Maßgeblich ist das bio-Feld in der felder-Tabelle (aus der Öko-Spalte der Flächenübersicht).
export const BIO_BETRIEBE = ['von Reiche Nikolaus', 'von Reiche Bernhard', 'von Reiche GbR', 'Ackerbau Beesenstedt'];

export function isBioBetrieb(betrieb) {
  return BIO_BETRIEBE.some(b => (betrieb||'').includes(b));
}

export function isBioFeld(feldId) {
  const feld = getFeld(feldId);
  if(!feld) return false;
  // Pro-Feld-Bio-Flag (aus Öko-Spalte der Flächenübersicht) ist maßgeblich;
  // Fallback auf betrieb-basierte Erkennung für Altdaten ohne Flag.
  if(feld.bio !== undefined) return !!feld.bio;
  return isBioBetrieb(feld.betrieb);
}

// Bio laut Einkaufskontrakt: Die Waage speichert den Kontrakt nur als Nummer
// (fuhren.einkaufskontrakt). Ein Lieferant kann bio und konventionell liefern –
// maßgeblich für Zukauf ist daher der Kontrakt, nicht nur das Lieferanten-Flag.
export function isBioKontrakt(nr) {
  const n = String(nr || '').trim();
  if(!n) return false;
  return state.kontrakte.some(k => (k.richtung || 'verkauf') === 'einkauf'
    && String(k.nummer || '').trim() === n && !!k.bio);
}

export function isBioFuhre(f, _seen) {
  if(isBioKontrakt(f.einkaufskontrakt)) return true;
  const feld = getFeld(f.feldId);
  // Umlagerungs-Fuhre trägt selbst kein Bio-Flag (die Umlagerungs-"Fläche" ist
  // neutral) → Bio-Status aus dem Quell-Lager ableiten: bio, wenn alle dort
  // gelagerten echten Fuhren bio sind. Reinigungsabgänge sind Nebenprodukte und
  // zählen nicht mit. _seen schützt vor Zyklen bei Ketten-Umlagerungen.
  if(feld?.typ === 'umlagerung' && f.quelleLagerId) {
    _seen = _seen || new Set();
    if(_seen.has(f.quelleLagerId)) return false;
    _seen.add(f.quelleLagerId);
    const quell = state.fuhren.filter(x => x.siloId === f.quelleLagerId
      && x.status === 'fertig' && getFeld(x.feldId)?.typ !== 'reinigung');
    return quell.length > 0 && quell.every(x => isBioFuhre(x, _seen));
  }
  return isBioFeld(f.feldId);
}

export function getSiloBioStatus(siloId) {
  // nur der aktuelle Inhalt zählt – nicht längst ausgelagerte Fuhren
  const fuhren = siloZyklusFuhren(siloId);
  if(!fuhren.length) return null;
  const bioCount = fuhren.filter(f => isBioFuhre(f)).length;
  if(bioCount === fuhren.length) return 'bio';
  if(bioCount === 0) return 'konventionell';
  return 'gemischt';
}

export function bioBadge(inline=false) {
  // Kräftig grün hinterlegt (weiße Schrift) für deutliche Kennzeichnung.
  if(inline) return '<span style="display:inline-block;background:var(--color-success);color:#fff;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px;letter-spacing:0.5px;vertical-align:middle;margin-left:4px">🌿 BIO</span>';
  return '<span style="display:inline-block;background:var(--color-success);color:#fff;font-size:11px;font-weight:800;padding:2px 8px;border-radius:6px;letter-spacing:1px">🌿 BIO</span>';
}

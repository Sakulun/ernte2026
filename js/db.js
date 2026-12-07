import { SB_URL, SB_KEY } from './config.js?v=187';
import { fahrerLabel } from './rechte.js?v=187';

export let sb = null;
export function getSb() { return sb; }

// Rechnungsrelevante Kontaktfelder (E-Rechnung). Fehlen sie im Objekt
// (z.B. Aufruf aus Altcode), bleiben die DB-Defaults erhalten.
function kontaktRechnungsFelder(k) {
  const o = {};
  if(k.kundennummer !== undefined)      o.kundennummer = k.kundennummer || null;
  if(k.ust_id !== undefined)            o.ust_id = k.ust_id || null;
  if(k.steuernummer !== undefined)      o.steuernummer = k.steuernummer || null;
  if(k.land !== undefined)              o.land = (k.land || 'DE').toUpperCase();
  if(k.rechnung_email !== undefined)    o.rechnung_email = k.rechnung_email || null;
  if(k.zahlungsziel_tage !== undefined) o.zahlungsziel_tage = k.zahlungsziel_tage ?? 14;
  if(k.ust_modus !== undefined)         o.ust_modus = k.ust_modus || 'regel';
  return o;
}

export const db = {
  async getNutzer() {
    // Nur Ernte-Nutzer – Biogas-Konten (profil='biogas') gehören zur Biogas-App (biogas/).
    const { data, error } = await sb.from('nutzer_public').select('*').eq('profil','ernte').order('id');
    if(error) throw error;
    return data.map(u => ({ id: u.id, name: u.name, rechte: u.rechte, label: fahrerLabel(u) }));
  },
  async checkPassword(name, hash, legacyHash) {
    const { data, error } = await sb.rpc('check_password', {
      p_name: name,
      p_hash: hash,
      p_legacy_hash: legacyHash || null
    });
    if(error) throw error;
    return data;
  },
  async upsertNutzer(u) {
    // Schreibzugriffe laufen über SECURITY DEFINER-Funktionen: nutzer hat (zum Schutz
    // der Passwort-Hashes) keine SELECT-Policy, wodurch direkte UPDATE/DELETE via
    // PostgREST 0 Zeilen treffen würden. pw nur übergeben, wenn vergeben (sonst behalten).
    if(u.id) {
      const { error } = await sb.rpc('admin_update_nutzer', {
        p_id: u.id, p_name: u.name, p_rechte: u.rechte, p_pw: u.pw ?? null
      });
      if(error) throw error;
    } else {
      const { error } = await sb.rpc('admin_create_nutzer', {
        p_name: u.name, p_rechte: u.rechte, p_pw: u.pw
      });
      if(error) throw error;
    }
  },
  async deleteNutzer(id) {
    const { error } = await sb.rpc('admin_delete_nutzer', { p_id: id });
    if(error) throw error;
  },
  // Zwangs-Abmeldung: Zeitpunkt, ab dem alle älteren Sessions ungültig sind.
  async getForceLogoutAt() {
    const { data, error } = await sb.from('app_control').select('force_logout_at').eq('id', 1).single();
    if(error) return null;
    return data?.force_logout_at || null;
  },
  async setForceLogoutNow() {
    const { error } = await sb.from('app_control').update({ force_logout_at: new Date().toISOString() }).eq('id', 1);
    if(error) throw error;
  },
  async getFelder() {
    const { data, error } = await sb.from('felder').select('*').order('id');
    if(error) throw error;
    return data
      // Herbst: Mais/Silomais, Sonnenblumen und Soja sind wieder eingeblendet.
      // (Früher hier temporär ausgefiltert – Daten lagen immer in der DB.)
      .map(f => ({
        id: f.id, name: f.name, flaeche: parseFloat(f.flaeche),
        fruchtart: f.fruchtart, status: f.status, betrieb: f.betrieb||'',
        bio: f.bio||false, flik: f.flik||'', nummer: f.nummer||'',
        typ: f.typ||'schlag', kontaktId: f.kontakt_id||null,
        zukaufFruchtarten: Array.isArray(f.zukauf_fruchtarten) ? f.zukauf_fruchtarten : [],
        zukaufAbfahrerId: f.zukauf_abfahrer_id||null
      }));
  },
  // Spezial-"Feld" für Zukauf von einem Lieferanten (typ 'lieferant')
  async insertFeldLieferant(name, kontaktId) {
    const { data, error } = await sb.from('felder').insert({
      name, fruchtart: '', flaeche: 0, status: 'aktiv', betrieb: 'Zukauf',
      typ: 'lieferant', kontakt_id: kontaktId
    }).select().single();
    if(error) throw error;
    return data.id;
  },
  // Spezial-"Feld" für Reinigungsabgänge (typ 'reinigung'), z.B. "Reinigungsabgang KWS Keitum".
  async insertFeldReinigung(name, fruchtart, bio = false) {
    const { data, error } = await sb.from('felder').insert({
      name, fruchtart: fruchtart || '', flaeche: 0, status: 'aktiv', betrieb: 'Reinigung',
      typ: 'reinigung', bio: !!bio
    }).select().single();
    if(error) throw error;
    return data.id;
  },
  async updateFeldStatus(id, status) {
    const { error } = await sb.from('felder').update({status}).eq('id', id);
    if(error) throw error;
  },
  // Zukauf-Konfig eines Lieferanten-Felds: erlaubte Fruchtarten + Standard-Abfahrer
  async updateFeldZukauf(id, { fruchtarten, abfahrerId }) {
    const { error } = await sb.from('felder')
      .update({ zukauf_fruchtarten: fruchtarten || [], zukauf_abfahrer_id: abfahrerId || null })
      .eq('id', id);
    if(error) throw error;
  },
  async getFuhren() {
    // PostgREST liefert max. 1000 Zeilen/Request. Ab >1000 Fuhren MUSS paginiert
    // werden – sonst fehlen die neuesten Fuhren (sie "verschwinden" ab 1000).
    const rows = [];
    const CHUNK = 1000;
    for(let from = 0; ; from += CHUNK) {
      const { data, error } = await sb.from('fuhren').select('*').order('id').range(from, from + CHUNK - 1);
      if(error) throw error;
      rows.push(...(data || []));
      if(!data || data.length < CHUNK) break;
    }
    return rows.map(mapFuhre);
  },
  // Kurze Signatur (Anzahl|max id|letzte Änderung) – zum Prüfen, ob sich Fuhren
  // geändert haben, ohne die ganze Tabelle (~800 KB) zu übertragen (Egress!).
  async getFuhrenSignatur() {
    const { data, error } = await sb.rpc('fuhren_signatur');
    if(error) throw error;
    return data;
  },
  async insertFuhre(f) {
    // nr wird serverseitig per Trigger/Sequence vergeben (nutzerunabhängig eindeutig).
    // Daher KEINE nr mitsenden – sonst würde die mitgesendete Nummer übernommen.
    const { data, error } = await sb.from('fuhren').insert({
      status: 'offen',
      drescher_id: f.drescherId, abfahrer_id: f.abfahrerId,
      feld_id: f.feldId, fruchtart: f.fruchtart, sorte: f.sorte||null,
      lat: f.lat ?? null, lon: f.lon ?? null,
      zeit: f.zeit
    }).select().single();
    if(error) throw error;
    return { id: data.id, nr: data.nr };
  },
  // Komplette Fuhre inkl. Gewichte/Qualität in einem Rutsch anlegen (Waage-Erfassung)
  async insertFuhreKomplett(f) {
    // nr wird serverseitig vergeben – siehe insertFuhre.
    const { data, error } = await sb.from('fuhren').insert({
      status: f.status || 'fertig',
      drescher_id: f.drescherId, abfahrer_id: f.abfahrerId,
      feld_id: f.feldId, fruchtart: f.fruchtart, sorte: f.sorte||null,
      vollgewicht: f.vollgewicht ?? null, leergewicht: f.leergewicht ?? null,
      feuchte: f.feuchte ?? null, protein: f.protein ?? null, gluten: f.gluten ?? null,
      hl_gewicht: f.hlGewicht ?? null, oelgehalt: f.oelgehalt ?? null, fallzahl: f.fallzahl ?? null,
      kennzeichen: f.kennzeichen || null, einkaufskontrakt: f.einkaufskontrakt || null,
      lat: f.lat ?? null, lon: f.lon ?? null,
      zeit: f.zeit
    }).select().single();
    if(error) throw error;
    return { id: data.id, nr: data.nr };
  },
  async updateFuhre(id, updates) {
    const map = {};
    if(updates.status !== undefined) map.status = updates.status;
    if(updates.vollgewicht !== undefined) map.vollgewicht = updates.vollgewicht;
    if(updates.leergewicht !== undefined) map.leergewicht = updates.leergewicht;
    if(updates.feuchte !== undefined) map.feuchte = updates.feuchte;
    if(updates.sorte !== undefined) map.sorte = updates.sorte;
    if(updates.fallzahl !== undefined) map.fallzahl = updates.fallzahl;
    if(updates.protein !== undefined) map.protein = updates.protein;
    if(updates.hlGewicht !== undefined) map.hl_gewicht = updates.hlGewicht;
    if(updates.gluten !== undefined) map.gluten = updates.gluten;
    if(updates.oelgehalt !== undefined) map.oelgehalt = updates.oelgehalt;
    if(updates.verifiziert !== undefined) map.verifiziert = updates.verifiziert;
    if(updates.verifiziertVon !== undefined) map.verifiziert_von = updates.verifiziertVon;
    if(updates.siloId !== undefined) map.silo_id = updates.siloId;
    if(updates.quelleLagerId !== undefined) map.quelle_lager_id = updates.quelleLagerId;
    if(updates.feldIdKorr !== undefined) { map.feld_id_korr = updates.feldIdKorr; map.feld_id = updates.feldIdKorr; }
    if(updates.drescherId !== undefined) map.drescher_id_korr = updates.drescherId;
    if(updates.abfahrerId !== undefined) map.abfahrer_id_korr = updates.abfahrerId;
    if(updates.fruchtartKorr !== undefined) { map.fruchtart_korr = updates.fruchtartKorr; map.fruchtart = updates.fruchtartKorr; }
    const { error } = await sb.from('fuhren').update(map).eq('id', id);
    if(error) throw error;
  },
  // Abrechnungsfelder einer Zukauf-Fuhre (Einkaufskontrakt) – wie updateWarenbewegungAbrechnung.
  async updateFuhreAbrechnung(id, u) {
    const map = {};
    if(u.gutschriftNr !== undefined) map.gutschrift_nr = u.gutschriftNr || null;
    if(u.frachtNr !== undefined)     map.fracht_nr = u.frachtNr || null;
    if(u.qualiNr !== undefined)      map.quali_nr = u.qualiNr || null;
    if(u.klaeren !== undefined)      map.klaeren = !!u.klaeren;
    if(u.bemerkung !== undefined)    map.bemerkung = u.bemerkung || null;
    const { error } = await sb.from('fuhren').update(map).eq('id', id);
    if(error) throw error;
  },
  async deleteFuhre(id) {
    const { error } = await sb.from('fuhren').delete().eq('id', id);
    if(error) throw error;
  },
  async getShapes() {
    const { data, error } = await sb.from('shapes').select('*');
    if(error) throw error;
    return data || [];
  },
  async upsertShape(feldId, betrieb, outer, holes) {
    const { error } = await sb.from('shapes').upsert({
      feld_id: feldId, betrieb, outer_coords: outer, holes: holes||[]
    }, {onConflict:'feld_id'});
    if(error) throw error;
  },
  async deleteShape(feldId) {
    const { error } = await sb.from('shapes').delete().eq('feld_id', feldId);
    if(error) throw error;
  },
  async getVermehrungen() {
    const { data, error } = await sb.from('vermehrungen').select('*');
    if(error) throw error;
    return data || [];
  },
  // Hängerzüge mit festem Leergewicht (Auswahl-Button beim Einwiegen)
  async getHaengerzuege() {
    const { data, error } = await sb.from('haengerzuege').select('*').eq('aktiv', true).order('name');
    if(error) throw error;
    return data || [];
  },
  async insertHaengerzug(name, leergewichtKg) {
    const { data, error } = await sb.from('haengerzuege').insert({ name, leergewicht_kg: leergewichtKg }).select().single();
    if(error) throw error;
    return data;
  },
  async updateHaengerzug(id, updates) {
    const { error } = await sb.from('haengerzuege').update(updates).eq('id', id);
    if(error) throw error;
  },
  async deleteHaengerzug(id) {
    const { error } = await sb.from('haengerzuege').delete().eq('id', id);
    if(error) throw error;
  },
  async getLieferungen() {
    const { data, error } = await sb.from('lieferungen').select('*').order('id', {ascending:false});
    if(error) throw error; return data || [];
  },
  async insertLieferung(obj) {
    const { data, error } = await sb.from('lieferungen').insert(obj).select().single();
    if(error) throw error; return data;
  },
  async updateLieferung(id, updates) {
    const { error } = await sb.from('lieferungen').update(updates).eq('id', id);
    if(error) throw error;
  },
  async getSilos() {
    const { data, error } = await sb.from('silos').select('*').order('id');
    if(error) throw error;
    return data || [];
  },
  async updateSilo(id, updates) {
    const { error } = await sb.from('silos').update(updates).eq('id', id);
    if(error) throw error;
  },
  async getArtikel() {
    const { data, error } = await sb.from('artikel').select('*').order('name');
    if(error) throw error;
    return data || [];
  },
  async insertArtikel(a) {
    const { data, error } = await sb.from('artikel').insert({
      name: a.name, einheit: a.einheit, kategorie: a.kategorie, aktiv: true,
      ust_satz: a.ust_satz ?? 7
    }).select().single();
    if(error) throw error;
    return data;
  },
  async updateArtikel(a) {
    const { error } = await sb.from('artikel').update({
      name: a.name, einheit: a.einheit, kategorie: a.kategorie, aktiv: a.aktiv,
      ust_satz: a.ust_satz ?? 7
    }).eq('id', a.id);
    if(error) throw error;
  },
  async getKontakte() {
    const { data, error } = await sb.from('kontakte').select('*').order('name');
    if(error) throw error; return data || [];
  },
  async insertKontakt(k) {
    const { data, error } = await sb.from('kontakte').insert({
      name:k.name, typ:k.typ,
      strasse:k.strasse||null, plz:k.plz||null, ort:k.ort||null, herkunft:k.herkunft||null,
      oeko_kontrollstelle:k.oeko_kontrollstelle||null,
      telefon:k.telefon||null,
      email:k.email||null, iban:k.iban||null, notiz:k.notiz||null, aktiv:true,
      ...kontaktRechnungsFelder(k)
    }).select().single();
    if(error) throw error; return data;
  },
  async updateKontakt(k) {
    const { error } = await sb.from('kontakte').update({
      name:k.name, typ:k.typ,
      strasse:k.strasse||null, plz:k.plz||null, ort:k.ort||null, herkunft:k.herkunft||null,
      oeko_kontrollstelle:k.oeko_kontrollstelle||null,
      telefon:k.telefon||null,
      email:k.email||null, iban:k.iban||null, notiz:k.notiz||null, aktiv:k.aktiv,
      ...kontaktRechnungsFelder(k)
    }).eq('id', k.id);
    if(error) throw error;
  },
  async getKontrakte() {
    const { data, error } = await sb.from('kontrakte').select('*').order('erstellt_am', {ascending:false});
    if(error) throw error; return data || [];
  },
  async insertKontrakt(k) {
    const { data, error } = await sb.from('kontrakte').insert({
      nummer:k.nummer, kontakt_id:k.kontaktId||null, artikel_id:k.artikelId||null,
      fruchtart_text:k.fruchtartText||null, menge_t:k.mengeT,
      preis_eur:k.preisEur||null, lieferung_von:k.lieferungVon||null,
      lieferung_bis:k.lieferungBis||null, paritaet:k.paritaet||null,
      bio:k.bio||false, zert_nachhaltig:k.zertNachhaltig||false, zert_gmp:k.zertGmp||false,
      notiz:k.notiz||null, pdf_name:k.pdfName||null,
      pdf_text:k.pdfText||null, status:'aktiv', richtung: k.richtung || 'verkauf'
    }).select().single();
    if(error) throw error; return data;
  },
  async updateKontrakt(k) {
    const { error } = await sb.from('kontrakte').update({
      nummer:k.nummer, kontakt_id:k.kontakt_id||null, artikel_id:k.artikel_id||null,
      fruchtart_text:k.fruchtart_text||null, menge_t:k.menge_t,
      preis_eur:k.preis_eur||null, lieferung_von:k.lieferung_von||null,
      lieferung_bis:k.lieferung_bis||null, paritaet:k.paritaet||null,
      bio:k.bio||false, zert_nachhaltig:k.zert_nachhaltig||false, zert_gmp:k.zert_gmp||false,
      notiz:k.notiz||null, status:k.status
    }).eq('id', k.id);
    if(error) throw error;
  },
  async deleteKontrakt(id) {
    const { error } = await sb.from('kontrakte').delete().eq('id', id);
    if(error) throw error;
  },
  // ── Original-Kontrakt-PDF (Supabase Storage, Bucket "kontrakte", privat) ──
  // Pfad: <kontraktId>/<zeitstempel>_<dateiname>. Lesen/Schreiben nur angemeldet;
  // Öffnen über eine kurzlebige signierte URL (kein öffentlicher Link).
  async uploadKontraktPdf(kontraktId, file, altPfad = null) {
    const safe = (file.name || 'kontrakt.pdf').normalize('NFKD').replace(/[^\w.\-]+/g, '_');
    const pfad = `${kontraktId}/${Date.now()}_${safe}`;
    const { error } = await sb.storage.from('kontrakte').upload(pfad, file, { contentType: 'application/pdf', upsert: false });
    if(error) throw error;
    const { error: e2 } = await sb.from('kontrakte').update({ pdf_pfad: pfad, pdf_name: file.name }).eq('id', kontraktId);
    if(e2) throw e2;
    // Vorgänger-Datei beim Ersetzen aufräumen – Fehler dabei sind unkritisch.
    if(altPfad && altPfad !== pfad) await sb.storage.from('kontrakte').remove([altPfad]);
    return pfad;
  },
  async kontraktPdfUrl(pfad) {
    const { data, error } = await sb.storage.from('kontrakte').createSignedUrl(pfad, 600);
    if(error) throw error;
    return data.signedUrl;
  },
  async removeKontraktPdf(kontraktId, pfad) {
    if(pfad) { const { error } = await sb.storage.from('kontrakte').remove([pfad]); if(error) throw error; }
    const { error: e2 } = await sb.from('kontrakte').update({ pdf_pfad: null, pdf_name: null }).eq('id', kontraktId);
    if(e2) throw e2;
  },
  // ── Eingangsbelege des Handels (Gutschrift/Quali-/Frachtabrechnung zu Verkaufskontrakten) ──
  // Angelegt von der Routine "Eingangsrechnungen sortieren" (docs/gutschriften-abgleich.md),
  // PDFs im privaten Bucket "eingangsbelege". upload_token ist für die App nicht lesbar,
  // daher explizite Spaltenliste statt '*'.
  async getEingangsbelege() {
    const { data, error } = await sb.from('eingangsbelege')
      .select('id, art, nummer, kontakt_id, kontrakt_ids, datum, menge_t, netto, ust, brutto, positionen, abzuege, abweichungen, status, pdf_pfad, erstellt_am')
      .order('datum', { ascending: false });
    if(error) throw error; return data || [];
  },
  async eingangsbelegPdfUrl(pfad) {
    const { data, error } = await sb.storage.from('eingangsbelege').createSignedUrl(pfad, 600);
    if(error) throw error;
    return data.signedUrl;
  },
  async setEingangsbelegStatus(id, status) {
    const { error } = await sb.from('eingangsbelege').update({ status }).eq('id', id);
    if(error) throw error;
  },
  // Verkaufskontrakt für die Abfahrer-Selbstlieferung freischalten (oder sperren)
  async setKontraktAbfahrerFrei(id, frei) {
    const { error } = await sb.from('kontrakte').update({ abfahrer_frei: !!frei }).eq('id', id);
    if(error) throw error;
  },
  // ── Fremdzukauf: fremde Artikel (Dünger/Kalk/Sonstiges) über die Waage ──
  async getFremdzukauf() {
    const { data, error } = await sb.from('fremdzukauf').select('*').order('erstellt_am', {ascending:false});
    if(error) throw error;
    return data || [];
  },
  async insertFremdzukauf(o) {
    const { data, error } = await sb.from('fremdzukauf').insert({
      kategorie: o.kategorie || 'duenger',
      artikel: o.artikel,
      lieferant: o.lieferant || null,
      vollgewicht: o.vollgewicht ?? null,
      leergewicht: o.leergewicht ?? null,
      menge_kg: o.mengeKg ?? null,
      kennzeichen: o.kennzeichen || null,
      notiz: o.notiz || null,
      erstellt_von: o.erstelltVon || null
    }).select().single();
    if(error) throw error;
    return data;
  },
  async deleteFremdzukauf(id) {
    const { error } = await sb.from('fremdzukauf').delete().eq('id', id);
    if(error) throw error;
  },
  async getWarenbewegungen() {
    const { data, error } = await sb.from('warenbewegungen').select('*').order('erstellt_am', {ascending:false});
    if(error) throw error;
    return data || [];
  },
  async insertWarenbewegung(w) {
    const { data, error } = await sb.from('warenbewegungen').insert({
      typ: w.typ || 'ausgang',
      artikel_id: w.artikelId || null,
      artikel_text: w.artikelText || null,
      silo_von_id: w.siloVonId || null,
      silo_nach_id: w.siloNachId || null,
      menge_kg: w.mengeKg,
      empfaenger: w.empfaenger || null,
      beleg_nr: w.belegNr || null,
      notiz: w.notiz || null,
      bio: w.bio || false,
      kontrakt_id: w.kontraktId || null,
      fuhre_id: w.fuhreId || null,
      // Lieferschein-Nr. vergibt der Server (Trigger), daher hier nicht senden
      vollgewicht: w.vollgewicht ?? null,
      leergewicht: w.leergewicht ?? null,
      spedition: w.spedition || null,
      kennzeichen: w.kennzeichen || null,
      sonstige_angaben: w.sonstigeAngaben || null,
      erstellt_von: w.erstelltVon || null
    }).select().single();
    if(error) throw error;
    return data;
  },
  async deleteWarenbewegung(id) {
    const { error } = await sb.from('warenbewegungen').delete().eq('id', id);
    if(error) throw error;
  },
  // Abrechnungsfelder einer Auslieferung (Kontrakte-Seite)
  async updateWarenbewegungAbrechnung(id, u) {
    const map = {};
    if(u.gutschriftNr !== undefined) map.gutschrift_nr = u.gutschriftNr || null;
    if(u.frachtNr !== undefined)     map.fracht_nr = u.frachtNr || null;
    if(u.qualiNr !== undefined)      map.quali_nr = u.qualiNr || null;
    if(u.klaeren !== undefined)      map.klaeren = !!u.klaeren;
    if(u.bemerkung !== undefined)    map.bemerkung = u.bemerkung || null;
    const { error } = await sb.from('warenbewegungen').update(map).eq('id', id);
    if(error) throw error;
  },
  // Quelle (Herkunfts-Silo) einer Auslieferung nachtragen – z.B. für Abfahrer-
  // Selbstlieferungen, die ohne Lager gebucht wurden. Reduziert den Silobestand.
  async updateWarenbewegungQuelle(id, siloVonId) {
    const { error } = await sb.from('warenbewegungen').update({ silo_von_id: siloVonId || null }).eq('id', id);
    if(error) throw error;
  },
  // Einzelne Warenbewegung bearbeiten (Warenbewegungen-Ansicht). Nur gesetzte
  // Felder werden geschrieben.
  async updateWarenbewegungFelder(id, u) {
    const map = {};
    const set = (k, dbk) => { if(u[k] !== undefined) map[dbk] = u[k]; };
    set('artikelId','artikel_id');   set('kontraktId','kontrakt_id'); set('siloVonId','silo_von_id');
    set('mengeKg','menge_kg');        set('vollgewicht','vollgewicht'); set('leergewicht','leergewicht');
    set('empfaenger','empfaenger');   set('belegNr','beleg_nr');       set('notiz','notiz');
    set('bio','bio');                 set('spedition','spedition');    set('kennzeichen','kennzeichen');
    set('lieferscheinNr','lieferschein_nr'); set('sonstigeAngaben','sonstige_angaben');
    const { error } = await sb.from('warenbewegungen').update(map).eq('id', id);
    if(error) throw error;
  },
  // ── Umlaufspeicher: leer verwogene Fahrzeuge, die auf Beladung warten ──
  async getUmlauf() {
    const { data, error } = await sb.from('umlauf').select('*')
      .eq('status', 'wartet').order('erstwiegung');
    if(error) throw error;
    return data || [];
  },
  async insertUmlauf(u) {
    const { data, error } = await sb.from('umlauf').insert({
      kennzeichen: u.kennzeichen,
      spedition: u.spedition || null,
      leergewicht: u.leergewicht ?? null,
      kontakt_id: u.kontaktId || null,
      kontrakt_id: u.kontraktId || null,
      silo_von_id: u.siloVonId || null,
      artikel_id: u.artikelId || null,
      sonstige_angaben: u.sonstigeAngaben || null,
      erstellt_von: u.erstelltVon || null,
      richtung: u.richtung || 'ausgang',
      erstgewicht: u.erstgewicht ?? null,
      erst_typ: u.erstTyp || null,
      payload: u.payload || null
    }).select().single();
    if(error) throw error;
    return data;
  },
  // Umlauf-Eintrag ohne Warenbewegung abschließen (z.B. Wareneingang → Fuhre).
  async umlaufErledigt(id) {
    const { error } = await sb.from('umlauf')
      .update({ status:'erledigt', erledigt_am:new Date().toISOString() }).eq('id', id);
    if(error) throw error;
  },
  // Live-Gewicht (waage_live, id=1) direkt aus der App setzen – Quelle ist die
  // Bildschirm-OCR im Browser (js/waage-ocr.js). Gleiches Schema wie die Bridge.
  async setWaageLive(gewicht_kg, status) {
    const { error } = await sb.from('waage_live').upsert({
      id: 1, gewicht_kg, status, einheit: 'kg', aktualisiert: new Date().toISOString()
    });
    if(error) throw error;
  },
  // Kein Löschen: der Eintrag bleibt als Nachweis stehen und wechselt nur den Status.
  async umlaufAbschliessen(id, warenbewegungId) {
    const { error } = await sb.from('umlauf')
      .update({ status:'erledigt', erledigt_am:new Date().toISOString(), warenbewegung_id: warenbewegungId })
      .eq('id', id);
    if(error) throw error;
  },
  async umlaufStornieren(id) {
    const { error } = await sb.from('umlauf')
      .update({ status:'storniert', erledigt_am:new Date().toISOString() }).eq('id', id);
    if(error) throw error;
  },
  // Wartenden Umlauf-Eintrag bearbeiten (ohne Abschluss). Nur gesetzte Felder.
  async updateUmlauf(id, u) {
    const map = {};
    const set = (k, dbk) => { if(u[k] !== undefined) map[dbk] = u[k]; };
    set('kennzeichen','kennzeichen');   set('spedition','spedition');   set('sonstigeAngaben','sonstige_angaben');
    set('kontaktId','kontakt_id');      set('kontraktId','kontrakt_id'); set('siloVonId','silo_von_id');
    set('artikelId','artikel_id');      set('erstgewicht','erstgewicht'); set('leergewicht','leergewicht');
    set('payload','payload');
    const { error } = await sb.from('umlauf').update(map).eq('id', id);
    if(error) throw error;
  },
  async upsertGPS(nutzerId, lat, lon) {
    const { error } = await sb.from('gps_positionen').upsert({
      nutzer_id: nutzerId, lat, lon, aktualisiert_am: new Date().toISOString()
    }, {onConflict:'nutzer_id'});
    if(error) console.warn('GPS upsert:', error.message);
  },
  // ── E-Rechnungen: Belege (Rechnungen/Gutschriften) & Abzugsregeln ──
  async getBelege() {
    const rows = [];
    for(let from = 0; ; from += 1000) {
      const { data, error } = await sb.from('belege').select('*').order('id', {ascending:false}).range(from, from + 999);
      if(error) throw error;
      rows.push(...(data || []));
      if(!data || data.length < 1000) break;
    }
    return rows;
  },
  async saveBelegEntwurf(b) {
    const row = {
      art: b.art, kontakt_id: b.kontakt_id, kontrakt_id: b.kontrakt_id || null,
      storno_von_id: b.storno_von_id || null, datum: b.datum || null,
      leistung_von: b.leistung_von || null, leistung_bis: b.leistung_bis || null,
      zahlungsziel_tage: b.zahlungsziel_tage ?? 14, empfaenger: b.empfaenger,
      positionen: b.positionen, steuern: b.steuern, netto: b.netto, ust: b.ust, brutto: b.brutto,
      ust_modus: b.ust_modus || 'regel', bemerkung: b.bemerkung || null
    };
    if(b.id) {
      const { data, error } = await sb.from('belege').update(row).eq('id', b.id).select().single();
      if(error) throw error; return data;
    }
    const { data, error } = await sb.from('belege').insert({ ...row, erstellt_von: b.erstellt_von || null }).select().single();
    if(error) throw error; return data;
  },
  async deleteBeleg(id) {
    const { error } = await sb.from('belege').delete().eq('id', id);
    if(error) throw error;
  },
  async festschreibenBeleg(id, datum) {
    const { data, error } = await sb.rpc('beleg_festschreiben', { p_id: id, p_datum: datum || null });
    if(error) throw error; return data;
  },
  async belegArchivieren(id, pfad, xml) {
    const { error } = await sb.from('belege').update({ pdf_pfad: pfad, xml }).eq('id', id);
    if(error) throw error;
  },
  async uploadBelegPdf(pfad, bytes) {
    const { error } = await sb.storage.from('belege').upload(pfad, new Blob([bytes], {type:'application/pdf'}),
      { contentType: 'application/pdf', upsert: false });
    if(error) throw error;
  },
  async downloadBelegPdf(pfad) {
    const { data, error } = await sb.storage.from('belege').download(pfad);
    if(error) throw error; return data;
  },
  // Versand erfolgt vorerst manuell über Outlook (rechnungen@) – hier nur den Status setzen.
  // Automatischer SMTP-Versand: Edge Function supabase/functions/beleg-senden (vorbereitet, noch ohne Secrets).
  async belegVersendetMarkieren(id, status, an) {
    const { error } = await sb.from('belege').update({
      status, versendet_am: new Date().toISOString(), versendet_an: an || null
    }).eq('id', id);
    if(error) throw error;
  },
  async getAbzugsregeln() {
    const { data, error } = await sb.from('abzugsregeln').select('*').order('name');
    if(error) throw error; return data || [];
  },
  async saveAbzugsregel(r) {
    const row = { name: r.name, art: r.art, feld: r.feld || null, vergleich: r.vergleich || 'ueber',
      schwelle: r.schwelle ?? null, wert: r.wert ?? 0, vorzeichen: r.vorzeichen || 'abzug',
      gilt_fuer: r.gilt_fuer || 'beide', artikel_id: r.artikel_id || null, kontakt_id: r.kontakt_id || null,
      aktiv: r.aktiv !== false };
    const { error } = r.id ? await sb.from('abzugsregeln').update(row).eq('id', r.id)
                           : await sb.from('abzugsregeln').insert(row);
    if(error) throw error;
  },
  async deleteAbzugsregel(id) {
    const { error } = await sb.from('abzugsregeln').delete().eq('id', id);
    if(error) throw error;
  },
  // Artikelstamm Rechnungsbereich (Leistungen, Erntegut, Saatgut, Betriebsmittel)
  async getRechnungsartikel() {
    const { data, error } = await sb.from('rechnungsartikel').select('*').order('sort').order('nummer');
    if(error) throw error; return data || [];
  },
  async saveRechnungsartikel(a) {
    const row = { nummer: a.nummer, bezeichnung: a.bezeichnung, gruppe: a.gruppe, einheit: a.einheit || 'C62',
      preis: a.preis ?? 0, ust_satz: a.ust_satz ?? 19, art: a.art || 'beide', bio: !!a.bio,
      bemerkung: a.bemerkung || null, aktiv: a.aktiv !== false, sort: a.sort ?? 0 };
    const { data, error } = a.id ? await sb.from('rechnungsartikel').update(row).eq('id', a.id).select().single()
                                 : await sb.from('rechnungsartikel').insert(row).select().single();
    if(error) throw error; return data;
  },
  async deleteRechnungsartikel(id) {
    const { error } = await sb.from('rechnungsartikel').delete().eq('id', id);
    if(error) throw error;
  },
  async getGPS() {
    const { data } = await sb.from('gps_positionen').select('*');
    return data || [];
  },
  subscribeAll(onChange) {
    const channelId = 'ernte-changes-' + Math.random().toString(36).slice(2,8);
    const channel = sb.channel(channelId)
      .on('postgres_changes', {event:'*', schema:'public', table:'fuhren'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'felder'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'gps_positionen'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'silos'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'warenbewegungen'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'artikel'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'kontakte'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'kontrakte'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'waage_live'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'umlauf'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'fremdzukauf'}, onChange)
      .on('postgres_changes', {event:'*', schema:'public', table:'app_control'}, onChange)
      .subscribe((status, err) => {
        const dot = document.getElementById('topbar-sync');
        if(status === 'SUBSCRIBED') {
          if(dot) { dot.style.background='#6b8f4e'; dot.title='Echtzeit aktiv'; }
        } else if(status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          if(dot) { dot.style.background='#b03030'; dot.title='Echtzeit-Fehler – neu laden'; }
          setTimeout(() => sb.removeChannel(channel).then(() => db.subscribeAll(onChange)), 3000);
        } else {
          if(dot) { dot.style.background='#b07820'; dot.title='Verbinde…'; }
        }
      });
    return channel;
  }
};

// DB-Zeile (snake_case) → App-Objekt. Auch für Realtime-Payloads (payload.new).
export function mapFuhre(f) {
  return {
    id: f.id, nr: f.nr, status: f.status,
    drescherId: f.drescher_id, abfahrerId: f.abfahrer_id,
    feldId: f.feld_id, fruchtart: f.fruchtart,
    vollgewicht: f.vollgewicht ? parseFloat(f.vollgewicht) : null,
    leergewicht: f.leergewicht != null ? parseFloat(f.leergewicht) : null,
    feuchte: f.feuchte ? parseFloat(f.feuchte) : null,
    fallzahl: f.fallzahl ? parseFloat(f.fallzahl) : null,
    protein: f.protein ? parseFloat(f.protein) : null,
    hlGewicht: f.hl_gewicht ? parseFloat(f.hl_gewicht) : null,
    gluten: f.gluten ? parseFloat(f.gluten) : null,
    oelgehalt: f.oelgehalt ? parseFloat(f.oelgehalt) : null,
    sorte: f.sorte || null,
    kennzeichen: f.kennzeichen || null,
    lat: f.lat != null ? parseFloat(f.lat) : null,
    lon: f.lon != null ? parseFloat(f.lon) : null,
    quelleLagerId: f.quelle_lager_id || null,
    einkaufskontrakt: f.einkaufskontrakt || null,
    // Belegprüfung Einkaufskontrakt (gleiche Schlüssel wie bei warenbewegungen)
    gutschrift_nr: f.gutschrift_nr || null,
    fracht_nr: f.fracht_nr || null,
    quali_nr: f.quali_nr || null,
    klaeren: !!f.klaeren,
    bemerkung: f.bemerkung || null,
    zeit: f.zeit,
    verifiziert: f.verifiziert || false,
    verifiziertVon: f.verifiziert_von || null,
    siloId: f.silo_id || null,
    feldIdKorr: f.feld_id_korr || null,
    drescherId: f.drescher_id_korr || f.drescher_id,
    abfahrerId: f.abfahrer_id_korr || f.abfahrer_id,
    feldId: f.feld_id_korr || f.feld_id,
    fruchtart: f.fruchtart_korr || f.fruchtart,
  };
}

export function initSupabase() {
  if(typeof supabase !== 'undefined' && supabase.createClient) {
    sb = supabase.createClient(SB_URL, SB_KEY);
    window.bootApp();
  } else {
    setTimeout(initSupabase, 50);
  }
}

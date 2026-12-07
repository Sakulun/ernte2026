# CLAUDE.md — Landgut Nuscheler · Nuscheler Unternehmensgruppe

## Skills

Claude verwendet folgende Skills automatisch, wenn sie relevant sind.
Direkter Aufruf auch per Slash-Command möglich (z.B. `/frontend-design`).

### Dokumente & Dateien

| Skill | Wann automatisch aktiv |
|---|---|
| `docx` | Word-Dokumente erstellen, bearbeiten, Vorlagen, Berichte, Beschlüsse |
| `xlsx` | Excel-Tabellen erstellen oder bearbeiten (.xlsx, .csv, .tsv) |
| `pdf` | PDFs lesen, erstellen, zusammenführen, Formulare ausfüllen |
| `pdf-reading` | Inhalt aus PDF-Uploads lesen und extrahieren |
| `pptx` | PowerPoint-Präsentationen erstellen oder bearbeiten |
| `file-reading` | Beliebige Datei-Uploads lesen (Router für alle Formate) |

### Frontend & Design

| Skill | Wann automatisch aktiv |
|---|---|
| `frontend-design` | Webapps, Dashboards, Landing Pages, UI-Komponenten, HTML/CSS/JS |

### Produktwissen

| Skill | Wann automatisch aktiv |
|---|---|
| `product-self-knowledge` | Fragen zu Claude Code, Claude API, Claude.ai Features/Preisen |

---

## Allgemeine Anweisungen

- Antworte auf Deutsch, wenn der Nutzer auf Deutsch schreibt
- Bevorzuge direkte, effiziente Antworten ohne unnötiges Hin-und-Her
- Bei Code: Erstelle immer vollständige, lauffähige Dateien (keine Fragmente)
- Bei Unsicherheit über Dateiinhalte: Nutze den `file-reading` Skill
- Die App ist modularisiert in **native ES-Module** (`js/`-Verzeichnis) — CSS und HTML-Skeleton bleiben in `index.html`
- JavaScript-Änderungen erfolgen in den jeweiligen Modulen unter `js/`
- Neue Funktionen, die per `onclick` aufgerufen werden, müssen in `js/app.js` auf `window` registriert werden
- Niemals Build-Tools, Frameworks oder npm-Pakete einführen — die App läuft ohne Build-Prozess
- Keine TypeScript-Migration — alles bleibt Vanilla JS

---

## Projektkontext

Dieses Repository gehört zur **Nuscheler Unternehmensgruppe** (Landwirtschaft/Agrarservice).

**Anwendungsname:** Landgut Nuscheler (vormals „Ernte 2026")
**Zweck:** Betriebs- & Ernteverwaltung — Koordination von Mähdreschern, Transportfahrzeugen, Silos und Administration während der Erntekampagne, plus betriebsübergreifendes Fruchtfolgemanagement (GAP-Agrarantrags-Import, geometrisches Jahres-Matching via PostGIS, Anbauplanung).

Typische Aufgaben: Ernte-App, Fruchtfolgeplanung, Datenverwaltung, Dokumentenerstellung, DATEV-Workflows.

---

## Repository-Struktur

```
ernteneu/
├── index.html              # CSS + HTML-Skeleton + GEO_DATA (~1.250 Zeilen)
├── js/
│   ├── app.js              # Entry Point: importiert alle Module, registriert window.*
│   ├── config.js           # Supabase-URL/Key, Firmen-Konstanten, Logo
│   ├── db.js               # Supabase-Client (sb), CRUD-Objekt (db), subscribeAll()
│   ├── state.js            # state-Objekt, bootApp(), showLoader/hideLoader
│   ├── helpers.js          # getFeld, getUser, netto, kg2t, fmtDate, showToast, escapeHtml, hashPW
│   ├── bio.js              # BIO_BETRIEBE, isBioBetrieb, isBioFeld, bioBadge
│   ├── frucht.js           # getFruchtFarbe (Kulturfarben)
│   ├── quality.js          # Qualitätsfelder, Feuchtegrenzwerte
│   ├── login.js            # Login-Flow: Benutzerauswahl, Passwort, Session
│   ├── rechte.js           # Programmbereiche (NAV), hatRecht, Ansichten
│   ├── router.js           # renderMain — routet zu rollenspezifischem Dashboard
│   ├── drescher.js         # Drescher-Dashboard: Feldwahl, Zuweisung
│   ├── abfahrer.js         # Abfahrer-Dashboard: Fuhren, Gewichte, Schlagsuche
│   ├── admin.js            # Admin-Shell: Sidebar, Tab-Navigation
│   ├── admin-dash.js       # Admin-Übersichtskacheln
│   ├── admin-fuhren.js     # Fuhrenverwaltung: Edit, Verifizierung, Abschluss
│   ├── admin-schlaege.js   # Schlagverwaltung: Suche, Statuswechsel
│   ├── admin-karte.js      # Kartenansicht: Leaflet, GPS-Tracking, Wake Lock
│   ├── admin-nutzer.js     # Nutzerverwaltung: Anlegen, Bearbeiten, Löschen
│   ├── admin-fortschritt.js# Fortschrittsanalyse
│   ├── silo.js             # Silomanagement: Bestände, Drag&Drop, Silomeister-Dashboard
│   ├── waren.js            # Warenbewegungen: Ein-/Ausgang, Waage-Widget, Lieferungen
│   ├── artikel.js          # Artikelverwaltung
│   ├── kontakte.js         # Kunden/Lieferanten-Verwaltung
│   ├── kontrakte.js        # Kontraktverwaltung, PDF-Import
│   ├── nachrichten.js      # In-App-Nachrichten, Push-Notifications
│   ├── onboarding.js       # Onboarding-Wizard für neue Benutzer
│   ├── erntejahr.js        # Neues Erntejahr: CSV/Excel/KML-Import
│   ├── export.js           # CSV-Export, Tagesbericht, Lieferungs-PDF
│   ├── rechnungen.js       # Rechnungen/Gutschriften: Abzurechnen, Beleg-Editor, Belege, Abzugsregeln, Versand (Outlook)
│   ├── erechnung.js        # Berechnung, ZUGFeRD-XML (CII EN 16931), PDF/A-3 via pdf-lib (CDN, lazy)
│   ├── fruchtfolge.js      # Fruchtfolge: Modul-Shell, ffState, Datenzugriff, Filter (nur Admin)
│   ├── ff-import-parser.js # Parser Agrarantrags-ZIP (fa:-XML, GML, XLSX, DBF/SHP-Fallback cp1252)
│   ├── ff-import.js        # Import-UI: Drag&Drop, Vorschau, NC-Quick-Add, Upsert je (Betrieb, Jahr)
│   ├── ff-karte.js         # Fruchtfolge-Karte: Jahres-Umschalter, Legende, Flag-Umrandung, Historie
│   ├── ff-matrix.js        # Fruchtfolge-Matrix: Leitjahr-Zeilen x Jahre, Zellen aus Matching
│   ├── ff-tabelle.js       # Jahres-Tabelle mit Massenbearbeitung (nur Planjahre)
│   ├── ff-dash.js          # Anbauverhältnis: Balken/Torte, Jahresvergleich, CSV
│   ├── ff-flags.js         # Flag-Übersicht: Selbstfolge/Anbaupause, akzeptieren, CSV
│   ├── ff-plan.js          # Planjahre: anlegen/löschen/neu aufbauen (RPCs)
│   └── ff-stammdaten.js    # CRUD Kulturen/Kulturgruppen/Nutzungscodes/Betriebe
├── themes/
│   ├── README.md           # Anleitung zum Theme-Wechsel
│   ├── flaechenverwaltung.css # Design der Flächenverwaltung (Olivgrün, Symbolleiste) — AKTIV
│   ├── ernte-bisher/       # Sicherung des Stands vor der Umstellung (31.10.2026)
│   ├── agrarmonitor.css    # Hell-Theme (Salbeigrün), Stand März 2026
│   ├── dark.css            # Dunkel-Theme (Neongrün), Stand März 2026
│   └── industrial.css      # Industrial-Theme (Bernstein), Stand März 2026
├── waage-bridge/
│   ├── index.js            # Node.js TCP→Supabase Bridge für Waage
│   ├── package.json        # Abhängigkeiten (nur @supabase/supabase-js v2)
│   ├── .env.example        # Konfigurationsvorlage
│   └── start.bat           # Windows-Startskript
└── .claude/
    └── launch.json         # Dev-Server: npx serve auf Port 3000
```

---

## Technologie-Stack

### Frontend
- **Vanilla JavaScript** mit **nativen ES-Modulen** (`<script type="module">`) — kein Framework, kein Build-Prozess
- **Leaflet 1.9.4** — Karten & Feldgrenzen (Polygone)
- **PDF.js 3.11.174** — PDF-Anzeige und -Import
- **Google Fonts** — Work Sans (Headlines), Inter (Body)

### Backend / Datenbank
- **Supabase** (PostgreSQL-BaaS)
  - URL: `https://fijfxmjtoexpuxxjqqbf.supabase.co`
  - Echtzeit-Subscriptions auf allen 15 Tabellen via `postgres_changes`
- **Node.js Bridge** (`waage-bridge/`) — TCP↔Supabase-Sync für Schenck Disomat Opus Waage (MinProz-Protokoll)

### Deployment
- Statischer Datei-Server (kein Backend nötig für die Hauptanwendung)
- `waage-bridge` läuft als separater Node.js-Prozess auf dem Betriebsgelände

---

## Datenbank-Schema (Supabase-Tabellen)

| Tabelle | Beschreibung |
|---|---|
| `nutzer` | Benutzerkonten mit Rechten je Programmbereich (`rechte`, text[]) |
| `felder` | Felder / Schläge |
| `fuhren` | Erntefahrten (eine Fuhre = eine Transportfahrt) |
| `lieferungen` | Lieferdatensätze |
| `silos` | Silobestände |
| `vermehrungen` | Saatgutvermehrungen |
| `shapes` | Geospatiale Feldgrenzen (GeoJSON-Polygone) |
| `gps_positionen` | Live-GPS-Positionen der Maschinen |
| `waage_live` | Live-Waagengewichte vom Bridge-Dienst |
| `artikel` | Warenkatalog (Getreide, Sorten etc.) |
| `kontakte` | Kontaktverwaltung (Lieferanten, Kunden) |
| `kontrakte` | Vertragsmanagement |
| `warenbewegungen` | Lagerzu-/abgänge (Eingang & Ausgang) |
| `nachrichten` | In-App-Benachrichtigungen |
| `betriebe` | Fruchtfolge: Betriebe der Gruppe (BNR, Farbe) |
| `jahre` | Fruchtfolge: Antrags- und Planjahre |
| `kulturen` / `kulturgruppen` | Fruchtfolge: Kulturen-Stammdaten (Farben, Anbaupausen, Selbstfolge) |
| `nutzungscodes` | Fruchtfolge: GAP-Nutzungscode → Kultur-Mapping (real verifiziert: 112=Winterdurum, 131=Wintergerste, 311=Winterraps) |
| `parzellen` | Fruchtfolge: Parzellen je Betrieb+Jahr, Geometrien in EPSG:25832 + 4326 (PostGIS, Trigger transformiert) |
| `parzellen_nebenkulturen` | Fruchtfolge: Zwischenfrüchte/Zweitkulturen |
| `parzellen_matching` | Fruchtfolge: Cache der geometrischen Jahres-Verschneidung (RPC `ff_recompute_matching`) |
| `flags` | Fruchtfolge: Selbstfolge-/Anbaupause-Konflikte (RPC `ff_recompute_flags`) |

**E-Rechnung:** Tabellen `belege` (Rechnung/Gutschrift, Status entwurf→festgeschrieben→versendet/storniert, Positionen als jsonb), `abzugsregeln`, `beleg_nummernkreise` (RE-JJJJ-NNNN / GS-JJJJ-NNNN). `warenbewegungen`/`fuhren`/`lieferungen.beleg_id` setzt ein Trigger aus den Positionen. RPC `beleg_festschreiben(id, datum)` vergibt die Nummer; Trigger `belege_schutz` sperrt festgeschriebene Belege (GoBD, nur Storno). RLS über `beleg_berechtigt()` (Recht `kontrakte` oder `rechnungen`). PDFs im privaten Bucket `belege`. Versand vorerst manuell über Outlook (rechnungen@): PDF-Download + mailto, danach „Als versendet markieren“. Für späteren SMTP-Versand ist die Edge Function `beleg-senden` deployt (Quelle `supabase/functions/beleg-senden/`, Secrets `SMTP_*` noch nicht gesetzt). Schriften/ICC-Profil für PDF/A in `assets/rechnung/`. Kontakte: `ust_id`, `steuernummer`, `land`, `rechnung_email`, `zahlungsziel_tage`, `ust_modus` (regel | pauschal24 = § 24 UStG 7,8 %); Artikel: `ust_satz`. Migration: `supabase/migrations/20261114150000_erechnung_belege.sql`.

**Artikelstamm Rechnungen:** Tabelle `rechnungsartikel` (nummer, bezeichnung, gruppe, einheit als UN/ECE-Code TNE/DTN/HAR/LTR/MTQ/C62, preis, ust_satz, art rechnung|gutschrift|beide, bio, aktiv, sort), getrennt vom Waren-`artikel` (Kontrakte/Waage). Aufgebaut aus den innerbetrieblichen Verrechnungen WJ 25/26 (Erntegut-Gutschriften, Erntekosten, Herbstbestellung, Frühjahr, Bio-DL, Betriebsmittel). Tab „Artikelstamm“ im Rechnungsbereich; im freien Beleg Artikel oder ganze Gruppe einfügen (Gutschrift an Pauschalierer → 7,8 %). Position speichert `artikel_nr`. RLS über `beleg_berechtigt()`. Migration: `supabase/migrations/20261207120000_rechnungsartikel.sql`.

**Organschaft:** SAS GmbH (Organträger), Landgut Nuscheler, Viehmast Beesenstedt GmbH und GAG bilden eine umsatzsteuerliche Organschaft (gleiche St-Nr. 110/299/41574). `kontakte.ust_modus = 'organschaft'` → Rechnungen und Gutschriften an diese Kontakte sind nicht steuerbare Innenumsätze: 0 % USt, Hinweis § 2 Abs. 2 Nr. 2 UStG, XML-Kategorie O (VATEX-EU-O) ohne USt-IdNr. (BR-O-02). Migration: `supabase/migrations/20261207140000_kontakte_organschaft.sql`.

**Händler-Gutschriften (Eingang):** Tabelle `eingangsbelege` (art gutschrift|quali|fracht, positionen/abweichungen jsonb, status ok|abweichung|unzugeordnet|erledigt, `kontrakt_ids`), PDFs im privaten Bucket `eingangsbelege`. Befüllt von der claude.ai-Routine „Eingangsrechnungen sortieren“ nach den Regeln in `docs/gutschriften-abgleich.md` (Kopie `_gutschriften_abgleich.md` im Ordner „Eingangsrechnungen aus DATEV“ – die Routine liest diese Kopie; nach Regeländerungen dorthin kopieren): ordnet Positionen den `warenbewegungen` zu (Kontrakt-Nr. + Kennzeichen + Datum ±1 Tag), trägt `gutschrift_nr`/`quali_nr`/`fracht_nr` ein, setzt bei Abweichung (Gewicht > ±40 kg, Preis ≠ Kontrakt, Abzüge) `klaeren` + `bemerkung`, setzt einen Prüfvermerk (PDF-Kommentar oben rechts, `tools/pruefvermerk/`, Kopie im DATEV-Ordner) und lädt die PDF über die Edge Function `eingangsbeleg-upload` hoch (Einmal-Token je Datensatz, verify_jwt aus). `upload_token` ist für die App per Spaltenrechten gesperrt → App liest mit expliziter Spaltenliste. Anzeige im aufgeklappten Verkaufskontrakt. Migration: `supabase/migrations/20261126120000_eingangsbelege.sql`.

**Fruchtfolge-Backend:** PostGIS aktiv; RLS aller `ff`-Tabellen über `ff_is_admin()` (Auth-E-Mail → Recht `fruchtfolge` in `nutzer.rechte`; der Funktionsname ist historisch). RPCs: `ff_recompute_matching(leitjahr)`, `ff_recompute_flags()`, `ff_create_planjahr(jahr, basis, kultur_übernehmen)`, `ff_delete_planjahr(id)`. Views: `ff_parzellen_info` (inkl. vereinfachtem GeoJSON), `ff_matching_info`, `ff_flags_info`. Überlappungs-Schwellen: <5 % der Leitparzelle UND <0,1 ha wird ignoriert. **Flags entstehen nur für Planjahre** (Vergangenheit = Fakt; Konfliktseite darf jedes Jahr sein). PostgREST liefert max. 1000 Zeilen/Request — Client lädt paginiert (`ffFetchAlle`). Parser-Tests: `tests/fruchtfolge-tests.html` (Browser).

---

## Rechte & Ansichten

Es gibt keine Rollen mehr. `nutzer.rechte` (text[]) enthält je Programmbereich einen Schlüssel, das Nutzerfenster zeigt dafür Schalter. Alles dazu steht in `js/rechte.js`.

| Rechte | Wirkung |
|---|---|
| Ein Schlüssel je Sidebar-Tab (`NAV` in `rechte.js`) | Tab sichtbar. Neue Tabs erscheinen automatisch als Schalter |
| `abfahrer`, `drescher` | Eigene Vollbild-Ansicht, Nutzer steht in den Fahrer-Auswahllisten |
| `nachrichten`, `haengerzuege`, `standort` | Nachrichten senden, Hängerzüge verwalten, GPS teilen und auf der Karte erscheinen |
| `biogas_verwaltung` | Nur Biogas-App (`profil='biogas'`): Verwaltung statt Fahrer |

Mehrere Hauptansichten (`state.ansicht`: `verwaltung`, `abfahrer`, `drescher`) lassen sich über den Knopf in der Kopfzeile umschalten. Wer `nutzer` hat, gilt in den Auswahllisten der Fuhrenbearbeitung als Verwaltung (`istVerwaltung`).

**Datenbank:** Geprüft werden nur Nutzerverwaltung (`hat_recht('nutzer')`), Biogas-Verwaltung (`hat_recht('biogas_verwaltung')`) und Fruchtfolge (`ff_is_admin()`). Alle anderen Tabellen sind für jeden Angemeldeten offen, dort blendet nur die Oberfläche aus. Der Trigger `trg_nutzer_letzte_verwaltung` hält mindestens einen Ernte-Nutzer mit `nutzer`, das eigene Recht und das eigene Konto kann niemand selbst entfernen. Migrationen: `supabase/migrations/`.

### Haupt-Render-Funktionen

```
renderLogin()          — Anmeldebildschirm
renderMain()           — Router → Ansicht passend zu den Rechten
renderDrescher()       — Drescher-Dashboard
renderAbfahrer()       — Abfahrer-Dashboard (offene Fuhren)
renderAbfahrerOffen()  — Offene Lieferungen
renderAbfahrerFertig() — Abgeschlossene Lieferungen
renderAdmin()          — Admin-Panel mit Sidebar-Navigation
renderSilomeister()    — Silomeister-Dashboard

renderAdminDash()      — Admin-Übersicht
renderAdminFuhren()    — Fuhrenverwaltung
renderAdminSchlaege()  — Schlagverwaltung
renderAdminKarte()     — Kartenansicht aller Felder
renderAdminNutzer()    — Nutzerverwaltung
renderAdminFortschritt() — Fortschrittsanalyse
```

---

## Code-Konventionen

### Supabase-Datenbankzugriff

Immer `try/catch` verwenden — **kein** `.catch()`:

```javascript
// RICHTIG
try {
  const { data, error } = await sb.from('fuhren').select('*').order('id');
  if (error) throw error;
} catch (err) {
  console.error(err);
}

// FALSCH — nicht verwenden
sb.from('fuhren').select('*').then(...).catch(...);
```

### Modul-Architektur

- Jedes Modul exportiert seine Funktionen via `export`
- `app.js` importiert alles und registriert onclick-Funktionen auf `window` via `Object.assign`
- Cross-Modul-Aufrufe erfolgen über `window.functionName()` in Template-Literals
- Mutable Exports (dTab, aTab, adminTab) nutzen Getter: `get dTab() { return dTab; }`
- `GEO_DATA` ist ein globales inline `<script>` in `index.html` (256 KB Geodaten)

### UI-Rendering-Muster

Die App rendert die gesamte UI durch DOM-String-Injection in `#app`:

```javascript
function renderBeispiel() {
  document.getElementById('app').innerHTML = `
    <div class="card">...</div>
  `;
  // Event-Listener danach binden
  document.getElementById('btn-save').addEventListener('click', speichern);
}
```

### Supabase Echtzeit-Subscriptions

```javascript
sb.channel('tabelle-changes')
  .on('postgres_changes', { event: '*', schema: 'public', table: 'fuhren' }, () => {
    renderAktuelleAnsicht();
  })
  .subscribe();
```

### Stil & CSS

- Inline-`<style>`-Block am Ende von `index.html` — hier CSS-Änderungen vornehmen
- Theme-Overrides in `themes/*.css` — für vollständige Theme-Wechsel
- Aktives Theme: **flaechenverwaltung.css** (per `<link>` nach dem Inline-`<style>`; Zeile entfernen = bisheriges Ernte-Design)
- CSS-Klassen direkt als Strings in Template-Literals — kein CSS-in-JS

---

## Waage-Bridge

Der `waage-bridge/`-Dienst verbindet eine **Schenck Disomat Opus** Waage via TCP (MinProz-Protokoll) mit Supabase.

**Konfiguration (`.env`):**
```
WAAGE_IP=192.168.1.50      # IP der Waage im Netzwerk
WAAGE_PORT=8000             # TCP-Port
POLL_CMD=SI                 # MinProz-Befehl (Stable/Instable)
POLL_MS=2000                # Abfrageintervall in ms
SUPABASE_URL=...
SUPABASE_KEY=...            # Service-Role-Key (nicht Anon-Key!)
```

**Antwortformat der Waage:** `+014500.000 kg ST` (Wert, Einheit, Status ST/US/OL/ER)

**Starten:** `cd waage-bridge && npm install && node index.js`

---

## Entwicklungsworkflow

### Lokale Entwicklung starten
```bash
npx serve . -p 3000
# Anwendung öffnen: http://localhost:3000
```

### Änderungen vornehmen
1. JavaScript: Im jeweiligen Modul unter `js/` editieren
2. Neue onclick-Funktionen: In `js/app.js` importieren und auf `window` registrieren
3. CSS: In `index.html` im `<style>`-Block editieren
4. Browser-Tab neu laden (kein Build nötig)
5. Für Datenbankänderungen: Supabase-Dashboard nutzen

### Theme wechseln
Methode A (Inline): CSS-Block am Ende des `<style>`-Tags in `index.html` durch den Inhalt eines `themes/*.css` ersetzen.
Methode B (Extern): `<link rel="stylesheet" href="themes/industrial.css">` ans Ende des `<head>` anfügen.

### Git-Branches
- `main` — Produktionszweig
- Feature-Branches nach Muster `claude/beschreibung-XXXXX`

---

## Schlüsselkennzahlen

| Kennzahl | Wert |
|---|---|
| HTML/CSS | `index.html` (~1.250 Zeilen, davon ~256 KB GEO_DATA) |
| JS-Module | 25 Dateien in `js/` (~250 Zeilen Durchschnitt) |
| JavaScript-Funktionen | 166+ |
| CSS-Klassen | 507 |
| Supabase-Tabellen | 15 |
| Datenbankoperationen | 132+ |
| Rechte je Bereich | 22 (plus `biogas_verwaltung`) |
| Externe Abhängigkeiten | 4 (Supabase JS, Leaflet, PDF.js, Google Fonts) |
| Build-Prozess | Keiner |

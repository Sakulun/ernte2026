-- Artikelstamm für den Rechnungsbereich (Leistungen, Erntegut-Gutschriften, Saatgut, Betriebsmittel).
-- Aufgebaut aus den innerbetrieblichen Verrechnungen WJ 2025/26 (Ordner „Verrechnungen Innerbetrieblich“).
-- Getrennt vom Waren-Artikelstamm (artikel), der für Kontrakte/Waage genutzt wird.
-- Einheiten als UN/ECE-Codes: TNE t, DTN dt, HAR ha, LTR l, MTQ m³, C62 Stk./pauschal.

create table if not exists rechnungsartikel (
  id          bigint generated always as identity primary key,
  nummer      text not null unique,
  bezeichnung text not null,
  gruppe      text not null,
  einheit     text not null default 'C62',
  preis       numeric(12,4) not null default 0,
  ust_satz    numeric(4,1) not null default 19,
  art         text not null default 'beide' check (art in ('rechnung','gutschrift','beide')),
  bio         boolean not null default false,
  bemerkung   text,
  aktiv       boolean not null default true,
  sort        integer not null default 0,
  erstellt_am timestamptz not null default now()
);

alter table rechnungsartikel enable row level security;
drop policy if exists rechnungsartikel_berechtigt on rechnungsartikel;
create policy rechnungsartikel_berechtigt on rechnungsartikel for all to authenticated
  using (beleg_berechtigt()) with check (beleg_berechtigt());

insert into rechnungsartikel (nummer, bezeichnung, gruppe, einheit, preis, ust_satz, art, bio, bemerkung, sort) values
-- Erntegut (Gutschrift an Betriebe), Preise = Abschlag Ernte 2025
('G101','Winterweizen Konsum','Erntegut (Gutschrift)','TNE',175,7,'gutschrift',false,null,101),
('G102','Wintergerste Konsum','Erntegut (Gutschrift)','TNE',150,7,'gutschrift',false,null,102),
('G103','Winterraps','Erntegut (Gutschrift)','TNE',450,7,'gutschrift',false,null,103),
('G104','Sonnenblumen','Erntegut (Gutschrift)','TNE',480,7,'gutschrift',false,null,104),
('G105','Hartweizen Konsum','Erntegut (Gutschrift)','TNE',240,7,'gutschrift',false,null,105),
('G106','Körnermais feucht','Erntegut (Gutschrift)','TNE',130,7,'gutschrift',false,null,106),
('G107','Silomais ab Feld','Erntegut (Gutschrift)','TNE',30,7,'gutschrift',false,null,107),
('G110','Winterweizen für Vermehrung','Erntegut (Gutschrift)','TNE',185,7,'gutschrift',false,null,110),
('G111','Sommerweizen für Vermehrung','Erntegut (Gutschrift)','TNE',185,7,'gutschrift',false,null,111),
('G112','Wintergerste für Vermehrung','Erntegut (Gutschrift)','TNE',160,7,'gutschrift',false,null,112),
('G113','Winterdurum für Vermehrung','Erntegut (Gutschrift)','TNE',250,7,'gutschrift',false,null,113),
('G114','Triticale für Vermehrung','Erntegut (Gutschrift)','TNE',160,7,'gutschrift',false,null,114),
('G120','Luzerne ab Feld','Erntegut (Gutschrift)','TNE',31.5,7,'gutschrift',false,'Grundfutter',120),
('G121','Gersten-GPS ab Feld','Erntegut (Gutschrift)','DTN',3,7,'gutschrift',false,'Grundfutter',121),
-- Bio-Erntegut
('G201','Bio Winterweizen','Bio-Erntegut (Gutschrift)','TNE',300,7,'gutschrift',true,null,201),
('G202','Bio Sojabohnen feucht und ungereinigt','Bio-Erntegut (Gutschrift)','TNE',700,7,'gutschrift',true,null,202),
('G203','Bio Körnermais feucht','Bio-Erntegut (Gutschrift)','TNE',200,7,'gutschrift',true,null,203),
('G204','Bio Sonnenblumen','Bio-Erntegut (Gutschrift)','TNE',690,7,'gutschrift',true,null,204),
('G210','Bio Winterweizen für Vermehrung','Bio-Erntegut (Gutschrift)','TNE',310,7,'gutschrift',true,null,210),
('G211','Bio Wintergerste für Vermehrung','Bio-Erntegut (Gutschrift)','TNE',210,7,'gutschrift',true,null,211),
-- Erntekosten
('E01','Ernte Druschfrüchte','Erntekosten','HAR',150,19,'rechnung',false,null,301),
('E02','Transport Ernte Druschfrüchte','Erntekosten','HAR',25,19,'rechnung',false,null,302),
('E03','Ernte Zuckerrüben','Erntekosten','HAR',330,19,'rechnung',false,null,303),
-- Herbstbestellung Saatgut (Preise Endabrechnung Herbst 2025)
('S01','Saatgut Winterraps','Herbstbestellung – Saatgut','HAR',120,7,'rechnung',false,null,401),
('S02','Saatgut Winterweizen','Herbstbestellung – Saatgut','HAR',110,7,'rechnung',false,null,402),
('S03','Saatgut Wintergerste','Herbstbestellung – Saatgut','HAR',110,7,'rechnung',false,null,403),
('S04','Saatgut Winterhartweizen','Herbstbestellung – Saatgut','HAR',120,7,'rechnung',false,null,404),
('S05','Saatgut Triticale','Herbstbestellung – Saatgut','HAR',120,7,'rechnung',false,null,405),
('S06','Saatgut Bio Winterweizen','Herbstbestellung – Saatgut','HAR',90,7,'rechnung',true,null,406),
-- Herbstbestellung Dienstleistungen
('H01','Stoppelsturz 2x','Herbstbestellung – Dienstleistungen','HAR',30,19,'rechnung',false,null,501),
('H02','Aussaat und Bestandsführung Herbst','Herbstbestellung – Dienstleistungen','HAR',180,19,'rechnung',false,'Pauschale; Landgut 25/26 aufgeteilt mit 130 €/ha + Einzelleistungen',502),
('H03','Tief Grubbern vor Winterung','Herbstbestellung – Dienstleistungen','HAR',75,19,'rechnung',false,null,503),
('H04','Saatbettbereitung Winterung','Herbstbestellung – Dienstleistungen','HAR',35,19,'rechnung',false,'Landgut 25/26: 30 €/ha',504),
('H05','Aussaat Winterung','Herbstbestellung – Dienstleistungen','HAR',60,19,'rechnung',false,null,505),
('H06','Tiefes Grubbern vor Sommerungen (Herbst)','Herbstbestellung – Dienstleistungen','HAR',60,19,'rechnung',false,null,506),
('H07','Aussaat Zwischenfrucht Herbst','Herbstbestellung – Dienstleistungen','HAR',60,19,'rechnung',false,null,507),
-- Frühjahr Saatgut
('S11','Saatgut Soja','Frühjahr – Saatgut','HAR',280,7,'rechnung',false,null,601),
('S12','Saatgut Mais','Frühjahr – Saatgut','HAR',210,7,'rechnung',false,null,602),
('S13','Saatgut Sommerweizen','Frühjahr – Saatgut','HAR',120,7,'rechnung',false,null,603),
('S14','Saatgut Luzerne','Frühjahr – Saatgut','HAR',300,7,'rechnung',false,null,604),
('S21','Saatgut Bio Sojabohne','Frühjahr – Saatgut','HAR',450,7,'rechnung',true,null,611),
('S22','Saatgut Bio Mais','Frühjahr – Saatgut','HAR',350,7,'rechnung',true,'ABB 25/26: 300 €/ha',612),
('S23','Saatgut Bio Sonnenblumen','Frühjahr – Saatgut','HAR',170,7,'rechnung',true,null,613),
-- Frühjahr Dienstleistungen (Preise je Betrieb teils abweichend)
('F01','Düngung Winterungen Frühjahr','Frühjahr – Dienstleistungen','HAR',250,19,'rechnung',false,'25/26: Landgut 250, Viehmast 230, AGH 180 €/ha + Dünger-Nachberechnung',701),
('F02','PSM Winterungen','Frühjahr – Dienstleistungen','HAR',250,19,'rechnung',false,'25/26: Landgut 250, Viehmast 300, AGH 220 €/ha',702),
('F03','Tief Grubbern vor Sommerungen','Frühjahr – Dienstleistungen','HAR',75,19,'rechnung',false,null,703),
('F04','Saatbettbereitung Sommerungen','Frühjahr – Dienstleistungen','HAR',35,19,'rechnung',false,null,704),
('F05','Aussaat Sommerungen','Frühjahr – Dienstleistungen','HAR',60,19,'rechnung',false,null,705),
('F06','Düngung Sommerungen','Frühjahr – Dienstleistungen','HAR',150,19,'rechnung',false,'Viehmast 25/26: 180 €/ha',706),
('F07','PSM Sommerungen','Frühjahr – Dienstleistungen','HAR',200,19,'rechnung',false,'Viehmast 25/26: 250 €/ha',707),
('F08','Feldrandpflege','Frühjahr – Dienstleistungen','HAR',25,19,'rechnung',false,null,708),
('F09','Erstellung Agrarantrag','Frühjahr – Dienstleistungen','HAR',50,19,'rechnung',false,null,709),
('F10','Flächenmanagement','Frühjahr – Dienstleistungen','HAR',100,19,'rechnung',false,null,710),
('F11','Pflege Brach-/Stilllegungsflächen','Frühjahr – Dienstleistungen','HAR',100,19,'rechnung',false,null,711),
('F20','Nachberechnung Dünger','Frühjahr – Dienstleistungen','HAR',0,19,'rechnung',false,'Preis je ha laut Düngerabrechnung',720),
-- Bio-Dienstleistungen (je Überfahrt: Menge = ha × Anzahl)
('B01','Striegeln (je Überfahrt)','Bio – Dienstleistungen','HAR',12,19,'rechnung',true,'ABB 25/26: 15 €/ha',801),
('B02','Hacken (je Überfahrt)','Bio – Dienstleistungen','HAR',45,19,'rechnung',true,null,802),
('B03','Falsches Saatbett vor Sommerung (je Überfahrt)','Bio – Dienstleistungen','HAR',35,19,'rechnung',true,null,803),
('B04','Pflügen vor Sojabohne','Bio – Dienstleistungen','HAR',120,19,'rechnung',true,null,804),
('B05','Unkrautbeseitigung Soja Handarbeit','Bio – Dienstleistungen','HAR',380,19,'rechnung',true,null,805),
('B06','Gülledüngung Frühjahr','Bio – Dienstleistungen','HAR',280,19,'rechnung',true,'BvR 300, ABB 200 €/ha',806),
('B07','Ausbringung Verbio Humus','Bio – Dienstleistungen','HAR',20,19,'rechnung',true,null,807),
-- Betriebsmittel
('M01','Biogas Gärrest','Betriebsmittel','MTQ',5,7,'rechnung',false,'ABB 25/26: 2,50 €/m³',901),
('M02','Verbio Humus','Betriebsmittel','TNE',12,7,'rechnung',false,null,902),
('M03','Diesel','Betriebsmittel','LTR',1.25,19,'rechnung',false,'AGH Frühjahr 25/26: 1,75 €/l',903),
('M04','Abschlag PSM Herbst','Betriebsmittel','C62',0,19,'rechnung',false,'Pauschalbetrag',904),
-- Weiterberechnung & Miete
('W01','Weiterberechnung Instandhaltung Maschinen','Weiterberechnung & Miete','C62',0,19,'rechnung',false,'Pauschalbetrag',1001),
('W02','Maschinenmiete','Weiterberechnung & Miete','C62',0,19,'beide',false,'Maschine im Zusatztext angeben',1002),
('W03','Hallenmiete Wirtschaftsjahr','Weiterberechnung & Miete','C62',0,19,'beide',false,null,1003),
('W04','GMP+ Zertifizierung anteilig','Weiterberechnung & Miete','C62',0,19,'rechnung',false,null,1004),
('W05','RED-Cert anteilig','Weiterberechnung & Miete','C62',0,19,'rechnung',false,null,1005),
('W06','Strom anteilig','Weiterberechnung & Miete','C62',0,19,'rechnung',false,null,1006),
('W07','Verwiegung und Lagerung','Weiterberechnung & Miete','TNE',6,19,'rechnung',false,'Ein-/Auslagerung, Lagern, Belüften, Gesunderhaltung',1007)
on conflict (nummer) do nothing;

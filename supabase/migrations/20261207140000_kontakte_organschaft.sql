-- Umsatzsteuerliche Organschaft: Leistungen zwischen Organträger (SAS GmbH) und Organgesellschaften
-- sind nicht steuerbare Innenumsätze (§ 2 Abs. 2 Nr. 2 UStG) → Belege mit 0 % USt.
alter table kontakte drop constraint if exists kontakte_ust_modus_check;
alter table kontakte add constraint kontakte_ust_modus_check
  check (ust_modus = any (array['regel','pauschal24','organschaft']));

-- Organkreis laut Stammblatt (gleiche St-Nr. 110/299/41574 wie die SAS GmbH)
update kontakte set ust_modus = 'organschaft', steuernummer = '110/299/41574'
 where name in ('Landgut Nuscheler', 'Viehmast Beesenstedt GmbH', 'GAG Getreideaufbereitungs GmbH Beesenstedt i. L.');

-- Production activation for the prepared online shop catalog.
--
-- The initial shop migration seeded these items as unavailable while purchase
-- and selection logic were still being prepared. At release time the catalog
-- should be buyable through the server-side purchase RPC.

update public.shop_items
set available = true,
    updated_at = now()
where id in (
  'avatar-simit',
  'avatar-lahmacun',
  'avatar-doner',
  'avatar-baklava',
  'avatar-cay',
  'frame-wood',
  'frame-bronze',
  'frame-silver',
  'frame-gold',
  'frame-diamond',
  'table-classic',
  'table-turkish-cafe',
  'table-bazaar',
  'table-istanbul'
);

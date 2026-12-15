-- Dec 15, 2026: Geminids ad over, Campsite #40 (id 60) back to Paid
-- (same as 2026-11-28-camp-40-free.undo.sql). Undo: 2026-12-15-camp-40-paid.undo.sql
update public.poi_locations set access = 'Paid', updated_at = now()
where id = 60 and access = 'Free';

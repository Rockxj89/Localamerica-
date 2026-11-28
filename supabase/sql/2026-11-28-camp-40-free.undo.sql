-- Undo: Campsite #40 (id 60) back to Paid. Run after the Geminids ad ends (Dec 14, 2026).
update public.poi_locations set access = 'Paid', updated_at = now()
where id = 60 and access = 'Free';

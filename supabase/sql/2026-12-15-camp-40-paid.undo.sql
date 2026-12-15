-- Undo: Campsite #40 (id 60) back to Free.
update public.poi_locations set access = 'Free', updated_at = now()
where id = 60 and access = 'Paid';

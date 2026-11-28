-- Nov 28, 2026: make Campsite #40 (id 60) a Free place while the Geminids ad runs
-- (owner's call: its GPS is already in the ad). Switch back to Paid after the ad
-- ends Dec 14, 2026 with 2026-11-28-camp-40-free.undo.sql.
update public.poi_locations set access = 'Free', updated_at = now()
where id = 60 and access = 'Paid';

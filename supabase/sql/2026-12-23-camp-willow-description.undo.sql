-- Undo for 2026-12-23-camp-willow-description.sql: puts Legends and Lore #2's old description back.
-- The old text has the wrong history (a boys camp from 1916), so only run this if the owner asks.
update public.poi_locations
set description = 'Camp Willow and the Tree Army, a boys camp from 1916 to about 1941. Most of the foundations are still there, so walk the grounds and picture camp life back then.',
    updated_at = now()
where id = 120 and name = 'Legends and Lore #2'
  and description = 'Camp Willow was a Civilian Conservation Corps camp (the “Tree Army”) from 1934 to 1942. Most of the foundations are still there, so walk the grounds and picture camp life back then.';

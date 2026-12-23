-- Legends and Lore #2 (place 120, Camp Willow): the owner corrected the history in chat on Dec 23, 2026.
-- It was a Civilian Conservation Corps camp (the "Tree Army") from 1934 to 1942, not a boys camp from 1916.
-- Only the first sentence changes. No coordinates in here.
-- Undo: 2026-12-23-camp-willow-description.undo.sql
do $$
declare
  n int;
begin
  update public.poi_locations
  set description = 'Camp Willow was a Civilian Conservation Corps camp (the “Tree Army”) from 1934 to 1942. Most of the foundations are still there, so walk the grounds and picture camp life back then.',
      updated_at = now()
  where id = 120 and name = 'Legends and Lore #2'
    and description = 'Camp Willow and the Tree Army, a boys camp from 1916 to about 1941. Most of the foundations are still there, so walk the grounds and picture camp life back then.';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'expected to update 1 place, updated %', n;
  end if;
end $$;

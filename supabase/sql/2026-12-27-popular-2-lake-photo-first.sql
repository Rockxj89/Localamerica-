-- Popular Location #2 (place 135, a free place): the lake photo leads the page instead of the bathhouse sign.
-- The app shows photos in row order, so the lake photo (row 65) and the sign (row 62) trade places.
-- All three photos stay; the picnic shelter (row 64) stays second. Owner's yes in chat, Dec 27, 2026.
-- Undo: 2026-12-27-popular-2-lake-photo-first.undo.sql
do $$
declare
  n int;
begin
  perform 1 from public.poi_location_photos where location_id = 135 for update;

  if exists (select 1 from public.poi_card_maker_cards where photo_id in (62, 65)) then
    raise exception 'a Card Maker card uses one of these photo rows; not swapping them';
  end if;

  if (select count(*) from public.poi_location_photos
      where location_id = 135
        and ((id = 62 and object_key = 'poi-location-photos/135/1rqM1JOWNRnXvffjjnY5Zy0Ki2Zi0dRY_')
          or (id = 65 and object_key = 'poi-location-photos/135/185ByYTFcNTYVDC8wCdlYIsZh9kU-SV3_'))) <> 2 then
    raise exception 'the two photo rows are not what this expects';
  end if;

  -- Both keys are unique, so row 65 steps aside for a moment
  update public.poi_location_photos
  set drive_file_id = 'swap-' || drive_file_id, object_key = 'swap-' || object_key
  where id = 65 and location_id = 135;

  update public.poi_location_photos
  set drive_file_id = '185ByYTFcNTYVDC8wCdlYIsZh9kU-SV3_', object_key = 'poi-location-photos/135/185ByYTFcNTYVDC8wCdlYIsZh9kU-SV3_',
      filename = '20231210_100923.jpg', byte_size = 176636
  where id = 62 and location_id = 135;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'expected to update row 62, updated %', n; end if;

  update public.poi_location_photos
  set drive_file_id = '1rqM1JOWNRnXvffjjnY5Zy0Ki2Zi0dRY_', object_key = 'poi-location-photos/135/1rqM1JOWNRnXvffjjnY5Zy0Ki2Zi0dRY_',
      filename = '20231210_101104.jpg', byte_size = 108669
  where id = 65 and location_id = 135;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'expected to update row 65, updated %', n; end if;
end $$;

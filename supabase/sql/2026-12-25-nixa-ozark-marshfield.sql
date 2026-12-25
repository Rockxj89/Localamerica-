-- Dec 25, 2026: Nixa, Ozark and Marshfield (owner's go, Dec 25). No place's coordinates in here, only town centers.
--
-- 1. The "New spots near you" sign-up takes the three towns.
-- 2. "Closest town" on every place, out of all 20 towns now: the closest within 35 straight-line miles, else none.
--    Measured from the same points as Near me's miles (poi_distances), so the two always agree.
-- Road marks (stock, easy) are not touched. Undo: the .undo.sql file next to this one.

create or replace function public.signup_new_spots(p_email text, p_town text)
returns text language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s<>"'']+@[^@\s<>"'']+\.[a-z]{2,}$' then return 'bad_email'; end if;
  -- Town list must match TOWNS in api/_site.js and TOWNS in signup.js
  if p_town is null or p_town not in ('Willow Springs','Cabool','Mountain Grove','Winona','Eminence','West Plains',
     'Gainesville','Ava','Mountain View','Mansfield','Hartville','Lebanon','Forsyth','Licking','Houston',
     'Springfield','Fordland','Nixa','Ozark','Marshfield') then return 'bad_town'; end if;
  -- flood guard: at most 100 new signups an hour site-wide, 50,000 in all
  if (select count(*) from poi_email_signups where created_at > now() - interval '1 hour') >= 100
     or (select count(*) from poi_email_signups) >= 50000 then return 'busy'; end if;
  insert into poi_email_signups (email, town) values (v_email, p_town) on conflict (email, town) do nothing;
  return 'ok';
end $$;

-- 2. (This part can be run again as it is after new places are added.)
with towns(name, lat, lng) as (values
    ('Willow Springs', 36.9923, -91.9696), ('Cabool', 37.1237, -92.1013), ('Mountain Grove', 37.1306, -92.2635),
    ('Winona', 37.0092, -91.3229), ('Eminence', 37.1506, -91.3576), ('West Plains', 36.7281, -91.8524),
    ('Gainesville', 36.6034, -92.4282), ('Ava', 36.9520, -92.6605), ('Mountain View', 36.9953, -91.7035),
    ('Mansfield', 37.1067, -92.5807), ('Hartville', 37.2506, -92.5102), ('Lebanon', 37.6806, -92.6638),
    ('Forsyth', 36.6851, -93.1199), ('Licking', 37.4995, -91.8571), ('Houston', 37.3262, -91.9560),
    ('Springfield', 37.2090, -93.2923), ('Fordland', 37.1570, -92.9402),
    ('Nixa', 37.0434, -93.2944), ('Ozark', 37.0209, -93.2060), ('Marshfield', 37.3387, -92.9071)),
spots as (
  select l.id,
    case when lower(l.access) = 'free' then l.latitude else l.latitude + degrees(l.distance_offset_north_miles / 3958.8) end as lat,
    case when lower(l.access) = 'free' then l.longitude
         else l.longitude + degrees(l.distance_offset_east_miles / (3958.8 * cos(radians(l.latitude)))) end as lng
  from public.poi_locations l where lower(l.status) <> 'archived'),
away as (
  select s.id, t.name, 3958.8 * 2 * asin(sqrt(power(sin(radians(s.lat - t.lat) / 2), 2) +
    cos(radians(t.lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - t.lng) / 2), 2))) as miles
  from spots s cross join towns t),
closest as (select distinct on (id) id, case when miles <= 35 then name end as town from away order by id, miles)
update public.poi_place_facts f set near_town = c.town, updated_at = now()
from closest c where c.id = f.location_id and f.near_town is distinct from c.town;

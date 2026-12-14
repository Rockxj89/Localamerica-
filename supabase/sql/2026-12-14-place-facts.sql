-- Dec 14, 2026: quick facts on place pages (cell signal, night sky, nearest town).
-- Worked out once from public maps (FCC 4G coverage, the 2025 World Atlas of night sky brightness, the app's town list).
-- Holds no coordinates. Readable by everyone, only for live (not archived) places.
create table if not exists public.poi_place_facts (
  location_id bigint primary key references public.poi_locations(id) on delete cascade,
  cell text not null check (cell in ('car','still','none')),
  sky text not null check (sky in ('very-dark','dark','fair','glow')),
  near_town text,
  updated_at timestamptz not null default now()
);
alter table public.poi_place_facts enable row level security;
revoke all on public.poi_place_facts from public, anon, authenticated;
grant select on public.poi_place_facts to anon, authenticated;
drop policy if exists "live places only" on public.poi_place_facts;
create policy "live places only" on public.poi_place_facts for select to anon, authenticated
  using (exists (select 1 from public.poi_public_locations p where p.id = location_id));

insert into public.poi_place_facts (location_id, cell, sky, near_town)
select substring(x from '^\d+')::bigint,
  case substring(x from '^\d+(.)') when 'c' then 'car' when 's' then 'still' else 'none' end,
  case substring(x from '^\d+.(.)') when 'v' then 'very-dark' when 'd' then 'dark' when 'f' then 'fair' else 'glow' end,
  (array['Ava','Cabool','Forsyth','Gainesville','Hartville','Lebanon','Licking','Mansfield','Mountain Grove','West Plains','Willow Springs','Winona'])[nullif(substring(x from '^\d+..(.+)$'),'-')::int + 1]
from unnest(string_to_array('2sv0 3sd3 10sd5 11nv10 12cd10 13sd5 14nv11 15nv10 16nv10 17sd5 18sd5 19nd5 20nv10 21sd5 22nd5 23sv4 24sd5 25sv11 26nv11 27nv8 28nv8 29sd5 30sv3 31cv3 32sv3 33sd6 34sd6 35sd6 36nd5 37nd5 38nd5 39sd5 40sd5 41sd5 42nd5 43nd5 44sd5 45nd5 46nv5 47sv4 48sv4 49cv4 50sv11 51nv11 52sv10 53sd9 54nv10 55sd1 56nv10 57nv8 58nv8 59sv2 60sv2 61cv2 62cv2 63sv2 64sv2 65nv0 66nv3 67nv10 68sv10 69sv10 70sv10 71nv10 72nv10 73nd5 74nd5 75nd5 76nd5 77nd5 78nv10 79nd5 80nv10 81sv2 82sv0 83nv11 84sd5 85sd5 86nd5 87sd5 88nv11 89nv11 90nv11 91sv10 92sv10 93nd5 94nd5 95sd5 96sv3 97sv0 98sd6 99nd5 100nd5 101nd5 102nd5 103sd5 104sv4 105sv4 106sv11 107nv11 108sv10 109sd10 110sv2 111nv10 112nv10 113nv10 114sv0 115sv11 116nv11 117nd5 118nv10 119cg- 120sv10 122nd5 123nd5 124nv10 125nd10 126cv2 127sv2 128sv2 129nv0 130sv0 131nv10 132sd7 133nv10 134cg2 135nv10 136nv10 137nd5 138nd5 139nd5 140sv10 141nv11 142nv8 143nv0 144nv0 145nv3 146nv0 147sd5 148cv4 149cv4 150nv10 151nd10 152nd10 153sv3 154sv10 155sv2 156cv2 157sv2 158cv2 159cv2 160sv10 161nv10 162sv0 163nv0 164nv5 165cv8 166sv0 167sv0 168nv10 169nd10 170nv10 171nv5 172nd5 173nd5 174nd5 175nv10 176nv5 177nv10 178nv10 179nv0 180nv0 181nv0 182nv3 183nf0 184nv10 185sd5 186nv11 187nv11 188sv4 189nd9 190nd5 191nd5 192sv10 193nv10 194sd1 195nv2 196sv2 197cv2 198nv11 199sv11 200nv10 201nv10 202nv9 203nv10 204sv10 205sv8 206nv10 207sv10 208cv2 209nv10 210cv0 211sv11', ' ')) as x
on conflict (location_id) do update set cell = excluded.cell, sky = excluded.sky, near_town = excluded.near_town, updated_at = now();

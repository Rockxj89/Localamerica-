-- Daily Clarity copy (Dec 4, 2026). api/clarity.js saves Clarity's daily numbers here, because
-- Clarity's own export only goes back 3 days. Private: nobody but the database owner can read it.
-- The save key's SHA-256 goes into poi_clarity_settings by hand (never in this repo).

create table if not exists public.poi_clarity_daily (
  id bigserial primary key,
  fetched_at timestamptz not null default now(),
  kind text not null,
  data jsonb not null
);
create index if not exists poi_clarity_daily_fetched_at on public.poi_clarity_daily (fetched_at);

create table if not exists public.poi_clarity_settings (
  id int primary key check (id = 1),
  key_hash text not null
);

alter table public.poi_clarity_daily enable row level security;
alter table public.poi_clarity_settings enable row level security;
revoke all on public.poi_clarity_daily, public.poi_clarity_settings from public, anon, authenticated;
revoke all on sequence public.poi_clarity_daily_id_seq from public, anon, authenticated;

create or replace function public.clarity_save(p_key text, p_kind text, p_data jsonb)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  h text;
begin
  select key_hash into h from public.poi_clarity_settings where id = 1;
  if h is null or p_key is null or length(p_key) < 16
     or encode(sha256(convert_to(p_key, 'UTF8')), 'hex') <> h then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_kind is null or p_kind !~ '^[a-z]{1,20}$' or p_data is null or octet_length(p_data::text) > 500000 then
    raise exception 'bad data' using errcode = '22023';
  end if;
  if (select count(*) from public.poi_clarity_daily where fetched_at > now() - interval '20 hours') >= 12 then
    raise exception 'too many saves today' using errcode = '54000';
  end if;
  insert into public.poi_clarity_daily (kind, data) values (p_kind, p_data);
  return true;
end;
$$;

revoke execute on function public.clarity_save(text, text, jsonb) from public, authenticated;
grant execute on function public.clarity_save(text, text, jsonb) to anon;

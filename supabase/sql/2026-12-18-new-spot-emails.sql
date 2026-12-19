-- Dec 18, 2026: "New spots near you" email signups (owner approved).
-- The public can only sign up or unsubscribe through the two functions below; nobody but the
-- database owner (Claude, as postgres) can read the list. No GPS anywhere.
create table if not exists public.poi_email_signups (
  id bigint generated always as identity primary key,
  email text not null,
  town text not null,
  unsub_token uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  unique (email, town)
);
alter table public.poi_email_signups enable row level security;
revoke all on public.poi_email_signups from public, anon, authenticated;

create or replace function public.signup_new_spots(p_email text, p_town text)
returns text language plpgsql security definer set search_path = public as $$
declare v_email text := lower(trim(coalesce(p_email, '')));
begin
  if length(v_email) > 254 or v_email !~ '^[^@\s<>"'']+@[^@\s<>"'']+\.[a-z]{2,}$' then return 'bad_email'; end if;
  -- Town list must match TOWNS in api/_site.js and TOWNS in signup.js
  if p_town is null or p_town not in ('Willow Springs','Cabool','Mountain Grove','Winona','Eminence','West Plains',
     'Gainesville','Ava','Mountain View','Mansfield','Hartville','Lebanon','Forsyth','Licking','Houston') then return 'bad_town'; end if;
  -- flood guard: at most 100 new signups an hour site-wide, 50,000 in all
  if (select count(*) from poi_email_signups where created_at > now() - interval '1 hour') >= 100
     or (select count(*) from poi_email_signups) >= 50000 then return 'busy'; end if;
  insert into poi_email_signups (email, town) values (v_email, p_town) on conflict (email, town) do nothing;
  return 'ok';
end $$;

create or replace function public.unsubscribe_new_spots(p_token uuid)
returns integer language plpgsql security definer set search_path = public as $$
declare v_email text; n integer;
begin
  select email into v_email from poi_email_signups where unsub_token = p_token;
  if v_email is null then return 0; end if;
  delete from poi_email_signups where email = v_email;  -- one click removes every town for that email
  get diagnostics n = row_count; return n;
end $$;

revoke execute on function public.signup_new_spots(text, text) from public;
revoke execute on function public.unsubscribe_new_spots(uuid) from public;
grant execute on function public.signup_new_spots(text, text) to anon, authenticated;
grant execute on function public.unsubscribe_new_spots(uuid) to anon, authenticated;

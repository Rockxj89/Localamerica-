-- Pin helper (Dec 5, 2026): lets Claude list and approve emailed pins for the owner, one place at a time,
-- only after the owner says yes in chat. Same pattern as post_image_tokens:
-- a short-lived token minted only from the database (1 hour, 40 uses). Only its SHA-256 hash is stored.
-- The owner's own Pins page sign-in keeps working unchanged.

create table if not exists public.pin_review_tokens (
  token_hash text primary key,
  expires_at timestamptz not null,
  uses integer not null default 0
);
alter table public.pin_review_tokens enable row level security;
revoke all on public.pin_review_tokens from public, anon, authenticated;

create or replace function public.mint_pin_review_token()
returns text
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare t text := encode(extensions.gen_random_bytes(24), 'hex');
begin
  delete from public.pin_review_tokens where expires_at < now();
  insert into public.pin_review_tokens(token_hash, expires_at)
  values (encode(extensions.digest(t, 'sha256'), 'hex'), now() + interval '1 hour');
  return t;
end $function$;

create or replace function public.use_pin_review_token(p_hash text)
returns boolean
language sql
security definer
set search_path to 'public'
as $function$
  with u as (
    update public.pin_review_tokens set uses = uses + 1
    where token_hash = p_hash and uses < 40 and expires_at > now()
    returning 1
  ) select exists(select 1 from u);
$function$;

revoke execute on function public.mint_pin_review_token() from public, anon, authenticated, service_role;
revoke execute on function public.use_pin_review_token(text) from public, anon, authenticated;
grant execute on function public.use_pin_review_token(text) to service_role;

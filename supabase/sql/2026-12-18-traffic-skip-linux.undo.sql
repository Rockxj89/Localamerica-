-- UNDO for 2026-12-18-traffic-skip-linux.sql
-- Claude's cloud browser and most crawlers show up as "Chrome on Linux" (about 150 fake opens a month);
-- real visitors in the Ozarks on desktop Linux are close to none. Only the owner's Traffic functions
-- change; nothing about what the app records changes.
do $$
declare f text; def text;
begin
  foreach f in array array['traffic_summary','traffic_months','traffic_problems','traffic_links'] loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = f;
    if position('''Chrome on Linux''' in def) = 0 then raise exception 'pattern missing in %', f; end if;
    execute replace(def, 'coalesce(e.browser_type, '''') not in (''Bot or automation'', ''Chrome on Linux'')',
                         'coalesce(e.browser_type, '''') <> ''Bot or automation''');
  end loop;
end $$;


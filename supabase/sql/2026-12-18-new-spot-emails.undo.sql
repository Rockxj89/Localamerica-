-- UNDO for 2026-12-18-new-spot-emails.sql (deletes every signup)
drop function if exists public.signup_new_spots(text, text);
drop function if exists public.unsubscribe_new_spots(uuid);
drop table if exists public.poi_email_signups;

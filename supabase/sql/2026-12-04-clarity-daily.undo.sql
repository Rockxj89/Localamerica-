-- Undo for 2026-12-04-clarity-daily.sql: removes the daily Clarity copy (saved numbers included).
drop function if exists public.clarity_save(text, text, jsonb);
drop table if exists public.poi_clarity_daily;
drop table if exists public.poi_clarity_settings;

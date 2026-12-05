-- Undo the pin helper tokens. Also redeploy pin-review without the token check (the Pins page sign-in still works either way).
drop function if exists public.use_pin_review_token(text);
drop function if exists public.mint_pin_review_token();
drop table if exists public.pin_review_tokens;

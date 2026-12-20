-- crônicas: em que tempo e onde a história se passa
alter table public.cronicas add column if not exists quando text, add column if not exists onde text;

-- Ficha de criatura: tempo médio de vida e do que se alimenta
alter table public.personagens
  add column if not exists tempo_vida text,
  add column if not exists alimentacao text;

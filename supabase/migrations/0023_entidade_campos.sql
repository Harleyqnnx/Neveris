-- Ficha de entidade: conceito, função e quem a criou
alter table public.personagens
  add column if not exists conceito text,
  add column if not exists funcao text,
  add column if not exists criado_por text;

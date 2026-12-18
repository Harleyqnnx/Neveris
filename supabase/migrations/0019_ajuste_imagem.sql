-- Imagem original e o ajuste escolhido (posição e zoom), para poder reajustar o recorte depois
alter table public.personagens
  add column if not exists imagem_original text,
  add column if not exists imagem_ajuste jsonb;
alter table public.cronicas
  add column if not exists capa_original text,
  add column if not exists capa_ajuste jsonb;

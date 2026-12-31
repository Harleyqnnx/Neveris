-- Corvo: fotos nos posts e bio/capa do perfil (por história e personagem)
alter table public.corvo_posts add column if not exists imagem_url text;
alter table public.corvo_posts drop constraint if exists corvo_posts_texto_check;
alter table public.corvo_posts alter column texto set default '';
alter table public.corvo_posts add constraint corvo_posts_texto_check check (char_length(texto) <= 500 and (char_length(texto) > 0 or imagem_url is not null));
alter table public.celular_perfis add column if not exists corvo_bio text;
alter table public.celular_perfis add column if not exists corvo_capa_url text;
alter table public.celular_perfis alter column apelido drop not null;

-- Bestiário: tags livres (ex.: Demônio) para agrupar criaturas e entidades
alter table public.personagens add column if not exists categorias text[] not null default '{}';

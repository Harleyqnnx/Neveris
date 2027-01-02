-- Bestiário: deuses, cada um criado por uma Entidade
alter table public.personagens drop constraint personagens_tipo_check;
alter table public.personagens add constraint personagens_tipo_check check (tipo = any (array['escolhido','personagem','criatura','entidade','deus','triade']));
alter table public.personagens add column if not exists entidade_id uuid references public.personagens(id) on delete set null;
create index if not exists personagens_entidade_idx on public.personagens(entidade_id);

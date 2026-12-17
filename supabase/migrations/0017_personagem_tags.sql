-- Criaturas e entidades do Bestiário funcionam como tags de Escolhidos e personagens
-- (ex.: a Calista tem a tag "Kitsune").
create table public.personagem_tags (
  personagem_id uuid not null references public.personagens(id) on delete cascade,
  tag_id uuid not null references public.personagens(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (personagem_id, tag_id),
  check (personagem_id <> tag_id)
);
create index on public.personagem_tags (tag_id);

alter table public.personagem_tags enable row level security;
create policy "todos veem as tags" on public.personagem_tags for select to anon, authenticated using (true);
create policy "admin cria tags" on public.personagem_tags for insert to authenticated with check ((select public.sou_admin()));
create policy "admin tira tags" on public.personagem_tags for delete to authenticated using ((select public.sou_admin()));

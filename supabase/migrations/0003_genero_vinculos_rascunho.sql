-- Gênero e sexualidade na ficha
alter table public.personagens add column genero text, add column sexualidade text;

-- "Lore" passa a se chamar "Rascunho"
alter table public.cronicas drop constraint cronicas_categoria_check;
update public.cronicas set categoria = 'rascunho' where categoria = 'lore';
alter table public.cronicas add constraint cronicas_categoria_check
  check (categoria in ('historia', 'rascunho', 'ideia', 'sessao'));

-- Vínculos entre personagens (ex.: "Irmã", "Rival", "Mentor")
create table public.personagem_vinculos (
  id uuid primary key default gen_random_uuid(),
  de_id uuid not null references public.personagens (id) on delete cascade,
  para_id uuid not null references public.personagens (id) on delete cascade,
  relacao text,
  created_at timestamptz not null default now(),
  check (de_id <> para_id),
  unique (de_id, para_id)
);
create index on public.personagem_vinculos (para_id);
alter table public.personagem_vinculos enable row level security;

create policy "ler vinculos" on public.personagem_vinculos for select to anon, authenticated
  using (
    (select public.sou_admin()) or (
      exists (select 1 from public.personagens p where p.id = de_id and p.publico)
      and exists (select 1 from public.personagens p where p.id = para_id and p.publico)
    )
  );
create policy "admin escreve vinculos" on public.personagem_vinculos for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

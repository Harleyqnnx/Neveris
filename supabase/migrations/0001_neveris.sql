-- ============ Neveris: esquema inicial ============

-- Admins: só quem está nesta tabela pode editar
create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.sou_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = (select auth.uid()));
$$;
revoke execute on function public.sou_admin() from public;
grant execute on function public.sou_admin() to anon, authenticated;

create policy "admin vê admins" on public.admins for select to authenticated using ((select public.sou_admin()));

-- Atualiza updated_at automaticamente
create or replace function public.tocar_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end; $$;

-- Personagens (Escolhidos e Galeria)
create table public.personagens (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  nome text not null,
  tipo text not null default 'personagem' check (tipo in ('escolhido', 'personagem', 'criatura', 'entidade')),
  epiteto text,
  resumo text,
  historia text,
  jogador text,
  especie text,
  academia text,
  origem text,
  afiliacao text,
  idade text,
  pronomes text,
  imagem_url text,
  imagens text[] not null default '{}',
  publico boolean not null default false,
  ordem int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.personagens (tipo, publico);
create trigger personagens_updated before update on public.personagens
  for each row execute function public.tocar_updated_at();

-- Crônicas (histórias, lore, ideias, diários de sessão)
create table public.cronicas (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titulo text not null,
  categoria text not null default 'historia' check (categoria in ('historia', 'lore', 'ideia', 'sessao')),
  resumo text,
  conteudo text,
  capa_url text,
  publico boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.cronicas (publico, created_at desc);
create trigger cronicas_updated before update on public.cronicas
  for each row execute function public.tocar_updated_at();

-- Ligação crônica <-> personagem
create table public.cronica_personagens (
  cronica_id uuid not null references public.cronicas (id) on delete cascade,
  personagem_id uuid not null references public.personagens (id) on delete cascade,
  primary key (cronica_id, personagem_id)
);
create index on public.cronica_personagens (personagem_id);

-- ============ Regras de acesso ============
alter table public.personagens enable row level security;
alter table public.cronicas enable row level security;
alter table public.cronica_personagens enable row level security;

-- Visitantes veem só o que é público; admins veem tudo
create policy "ler personagens" on public.personagens for select to anon, authenticated
  using (publico or (select public.sou_admin()));
create policy "ler cronicas" on public.cronicas for select to anon, authenticated
  using (publico or (select public.sou_admin()));
create policy "ler ligacoes" on public.cronica_personagens for select to anon, authenticated
  using (
    (select public.sou_admin()) or (
      exists (select 1 from public.cronicas c where c.id = cronica_id and c.publico)
      and exists (select 1 from public.personagens p where p.id = personagem_id and p.publico)
    )
  );

-- Só admins escrevem
create policy "admin escreve personagens" on public.personagens for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy "admin escreve cronicas" on public.cronicas for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy "admin escreve ligacoes" on public.cronica_personagens for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

-- ============ Imagens ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('neveris', 'neveris', true, 10485760, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

create policy "admin envia imagens" on storage.objects for insert to authenticated
  with check (bucket_id = 'neveris' and (select public.sou_admin()));
create policy "admin altera imagens" on storage.objects for update to authenticated
  using (bucket_id = 'neveris' and (select public.sou_admin()));
create policy "admin apaga imagens" on storage.objects for delete to authenticated
  using (bucket_id = 'neveris' and (select public.sou_admin()));

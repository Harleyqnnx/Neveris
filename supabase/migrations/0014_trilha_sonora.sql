-- Trilha sonora do Tabletop: o mestre controla uma playlist do YouTube Music
-- e todos que estão na página ouvem a mesma música, no mesmo ponto.

-- Estado único da trilha (uma linha só)
create table public.trilha_estado (
  id int primary key default 1 check (id = 1),
  list_id text,                 -- ID da playlist do YouTube Music
  playlist_nome text,
  indice int not null default 0, -- faixa atual dentro da playlist
  posicao double precision not null default 0, -- segundos na faixa no instante base_em
  tocando boolean not null default false,
  base_em timestamptz not null default now(),
  controlador uuid,             -- admin que fez o último comando
  updated_at timestamptz not null default now()
);
insert into public.trilha_estado (id) values (1);

-- Playlists salvas pelo mestre
create table public.trilha_playlists (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(trim(nome)) between 1 and 60),
  list_id text not null check (length(list_id) between 10 and 80),
  ordem int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.trilha_estado enable row level security;
alter table public.trilha_playlists enable row level security;
-- qualquer pessoa no Tabletop ouve; só admins controlam
create policy "todos leem a trilha" on public.trilha_estado for select to anon, authenticated using (true);
create policy "admin controla a trilha" on public.trilha_estado for update to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));
create policy "todos leem playlists" on public.trilha_playlists for select to anon, authenticated using (true);
create policy "admin escreve playlists" on public.trilha_playlists for all to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

-- Comando do mestre: grava o estado com a hora do servidor
create or replace function public.trilha_comando(
  p_list_id text, p_nome text, p_indice int, p_posicao double precision, p_tocando boolean
) returns public.trilha_estado language plpgsql set search_path = '' as $$
declare v public.trilha_estado;
begin
  update public.trilha_estado set
    list_id = p_list_id, playlist_nome = p_nome, indice = greatest(p_indice, 0),
    posicao = greatest(p_posicao, 0), tocando = p_tocando,
    base_em = now(), controlador = auth.uid(), updated_at = now()
  where id = 1
  returning * into v;
  if v.id is null then raise exception 'sem permissão para controlar a trilha'; end if;
  return v;
end; $$;
revoke execute on function public.trilha_comando(text, text, int, double precision, boolean) from public, anon;
grant execute on function public.trilha_comando(text, text, int, double precision, boolean) to authenticated;

-- Hora do servidor, para todos calcularem o mesmo ponto da música
create or replace function public.hora_servidor() returns timestamptz
language sql stable set search_path = '' as $$ select now() $$;
grant execute on function public.hora_servidor() to anon, authenticated;

alter publication supabase_realtime add table public.trilha_estado, public.trilha_playlists;

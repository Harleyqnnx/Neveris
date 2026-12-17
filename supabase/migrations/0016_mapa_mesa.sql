-- Mapa compartilhado no Tabletop: qual mapa está aberto e onde o mestre está olhando
create table public.mapa_mesa (
  id int primary key default 1 check (id = 1),
  mapa_id uuid references public.mapas(id) on delete set null,
  escala double precision not null default 1,
  x double precision not null default 0, -- deslocamento em frações da largura da imagem
  y double precision not null default 0, -- deslocamento em frações da altura da imagem
  autor text,
  updated_at timestamptz not null default now()
);
insert into public.mapa_mesa (id) values (1);

alter table public.mapa_mesa enable row level security;
create policy "todos veem o mapa da mesa" on public.mapa_mesa for select to anon, authenticated using (true);
create policy "admin move o mapa da mesa" on public.mapa_mesa for update to authenticated
  using ((select public.sou_admin())) with check ((select public.sou_admin()));

alter publication supabase_realtime add table public.mapa_mesa;

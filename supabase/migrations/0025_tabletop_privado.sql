-- Tabletop privado: só admins leem a trilha e o mapa da mesa
drop policy if exists "todos veem o mapa da mesa" on public.mapa_mesa;
create policy "admin vê o mapa da mesa" on public.mapa_mesa for select using ((select sou_admin()));
drop policy if exists "todos leem a trilha" on public.trilha_estado;
create policy "admin lê a trilha" on public.trilha_estado for select using ((select sou_admin()));
drop policy if exists "todos leem playlists" on public.trilha_playlists;
create policy "admin lê playlists" on public.trilha_playlists for select using ((select sou_admin()));

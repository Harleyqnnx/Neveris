-- Bestiário: novas divisões Profanus, Sacrilos e Liberus
alter table public.personagens drop constraint personagens_tipo_check;
alter table public.personagens add constraint personagens_tipo_check check (tipo = any (array['escolhido','personagem','criatura','entidade','profanus','sacrilos','liberus']));

-- Profanus, Sacrilos e Liberus viram tags dentro de uma única divisão: Tríade
alter table public.personagens drop constraint personagens_tipo_check;
update public.personagens
   set categorias = array_append(coalesce(categorias, '{}'), initcap(tipo)), tipo = 'triade'
 where tipo in ('profanus','sacrilos','liberus')
   and not (initcap(tipo) = any(coalesce(categorias, '{}')));
update public.personagens set tipo = 'triade' where tipo in ('profanus','sacrilos','liberus');
alter table public.personagens add constraint personagens_tipo_check check (tipo = any (array['escolhido','personagem','criatura','entidade','triade']));

import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { CartaoPersonagem, Carregando, Vazio } from '../components/Comuns'
import { TIPOS_PLURAL, TIPOS_BESTIARIO, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'
import { SeletorOrdem, organizar, useOrdem } from '../components/Ordenacao'

const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const TEXTOS = {
  escolhido: {
    sobre: 'A mesa',
    titulo: 'Os Escolhidos',
    texto: 'Os Escolhidos que jogam Neveris e os personagens que cruzam o caminho deles. Cada ficha guarda quem são, de onde vieram e o que carregam.',
    vazio: 'Nenhum Escolhido revelado ainda.',
    tipos: ['escolhido', 'personagem'],
    novos: [['escolhido', '+ Adicionar Escolhido'], ['personagem', '+ Adicionar personagem']],
    busca: 'Buscar por nome, tag, crônica, academia, jogador…',
    ordens: ['alfabetica', 'recentes', 'historias', 'tags'],
  },
  bestiario: {
    sobre: 'Habitantes',
    titulo: 'Bestiário',
    texto: 'Criaturas além do humano e entidades que caminham pela Terra de Neveris. Cada uma também serve de tag nas fichas dos personagens.',
    vazio: 'O bestiário ainda está vazio.',
    tipos: TIPOS_BESTIARIO,
    novos: [['criatura', '+ Adicionar criatura'], ['entidade', '+ Adicionar entidade'], ['profanus', '+ Profanus'], ['sacrilos', '+ Sacrilos'], ['liberus', '+ Liberus']],
    busca: 'Buscar por nome, tag, resumo ou crônica…',
    ordens: ['alfabetica', 'recentes', 'historias', 'categorias', 'tipo'],
  },
}

export default function ListaPersonagens({ tipo }) {
  const t = TEXTOS[tipo]
  const { admin } = useAuth()
  const [filtro, setFiltro] = useState('todos')
  // ?busca=Demônio (vindo de uma tag na ficha) já abre pesquisado
  const [params] = useSearchParams()
  const [busca, setBusca] = useState(() => params.get('busca') || '')
  useEffect(() => { const q = params.get('busca'); if (q !== null) setBusca(q) }, [params])
  const [ordem, setOrdem] = useOrdem(`neveris-ordem-${tipo}`)

  // As regras do banco já escondem o que é privado para quem não é admin
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('personagens')
      .select('*, cronica_personagens(cronicas(id, titulo, categoria)), tags:personagem_tags!personagem_tags_personagem_id_fkey(tag:personagens!personagem_tags_tag_id_fkey(id, nome, slug, tipo))')
      .in('tipo', t.tipos).order('ordem').order('nome'), [tipo, admin])

  const todos = useMemo(() => (dados || []).map((p) => ({
    ...p,
    tags: (p.tags || []).map((x) => x.tag).filter(Boolean),
    historias: (p.cronica_personagens || []).map((x) => x.cronicas).filter((c) => c && c.categoria === 'historia'),
    // todas as crônicas em que aparece (para a busca)
    cronicas: (p.cronica_personagens || []).map((x) => x.cronicas).filter(Boolean),
  })), [dados])

  const lista = useMemo(() => {
    const termo = semAcento(busca.trim())
    return todos.filter((p) =>
      (filtro === 'todos' || p.tipo === filtro) &&
      (!termo || [p.nome, p.epiteto, p.resumo, p.academia, p.jogador, ...p.tags.map((tg) => tg.nome), ...(p.categorias || []), ...p.cronicas.map((c) => c.titulo)].some((v) => semAcento(v).includes(termo))))
  }, [todos, filtro, busca])

  const ordemValida = t.ordens.includes(ordem) ? ordem : 'alfabetica'
  const grupos = useMemo(() => organizar(lista, ordemValida, {
    grupos: {
      historias: (p) => p.historias.map((c) => ({ id: c.id, nome: c.titulo })),
      tags: (p) => p.tags.map((tg) => ({ id: tg.id, nome: tg.nome })),
      categorias: (p) => (p.categorias || []).map((c) => ({ id: c.toLowerCase(), nome: c })),
      tipo: (p) => [{ id: p.tipo, nome: TIPOS_PLURAL[p.tipo] }],
    }[ordemValida],
    semGrupo: { historias: 'Sem história', tags: 'Sem tag', categorias: 'Sem tag' }[ordemValida],
  }), [lista, ordemValida])

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> {t.sobre}</div>
        <h1>{t.titulo}</h1>
        <p>{t.texto}</p>
        {admin && (
          <div className="botoes-topo">
            {t.novos.map(([tp, rotulo], i) => (
              <Link key={tp} to={`/admin/personagem/novo?tipo=${tp}`} className={`botao ${i ? 'secundario' : ''}`}>{rotulo}</Link>
            ))}
          </div>
        )}
      </header>

      {todos.length > 0 && (
        <>
          <div className="busca-linha">
            <div className="busca">
              <input type="search" placeholder={t.busca} value={busca}
                onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
            </div>
            <SeletorOrdem valor={ordemValida} onMudar={setOrdem} opcoes={t.ordens} />
          </div>
          <div className="filtros">
            {['todos', ...t.tipos].map((f) => (
              <button key={f} className={`filtro ${filtro === f ? 'ativo' : ''}`} onClick={() => setFiltro(f)}>
                {f === 'todos' ? 'Todos' : TIPOS_PLURAL[f]}
              </button>
            ))}
          </div>
        </>
      )}

      <div style={{ paddingBottom: 90 }}>
        {carregando ? <Carregando /> :
          lista.length === 0 ? <Vazio titulo={todos.length ? 'Ninguém encontrado.' : t.vazio} /> : (
            grupos.map((g) => (
              <section key={g.id} className={`grupo-lista ${g.sem ? 'sem' : ''}`}>
                {g.titulo && <h2>{g.titulo} <small>{g.itens.length}</small></h2>}
                <div className="grade">
                  {g.itens.map((p) => <CartaoPersonagem key={`${g.id}-${p.id}`} p={p} mostrarPrivado={admin} />)}
                </div>
              </section>
            ))
          )}
      </div>
    </div>
  )
}

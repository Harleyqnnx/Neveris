import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { CartaoPersonagem, Carregando, Vazio } from '../components/Comuns'
import { TIPOS_PLURAL, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const TEXTOS = {
  escolhido: {
    sobre: 'A mesa',
    titulo: 'Os Escolhidos',
    texto: 'Os Escolhidos que jogam Neveris e os personagens que cruzam o caminho deles. Cada ficha guarda quem são, de onde vieram e o que carregam.',
    vazio: 'Nenhum Escolhido revelado ainda.',
    tipos: ['escolhido', 'personagem'],
    novos: [['escolhido', '+ Adicionar Escolhido'], ['personagem', '+ Adicionar personagem']],
    busca: 'Buscar por nome, tag, espécie, academia…',
  },
  bestiario: {
    sobre: 'Habitantes',
    titulo: 'Bestiário',
    texto: 'Criaturas além do humano e entidades que caminham pela Terra de Neveris. Cada uma também serve de tag nas fichas dos personagens.',
    vazio: 'O bestiário ainda está vazio.',
    tipos: ['criatura', 'entidade'],
    novos: [['criatura', '+ Adicionar criatura'], ['entidade', '+ Adicionar entidade']],
    busca: 'Buscar por nome, espécie…',
  },
}

export default function ListaPersonagens({ tipo }) {
  const t = TEXTOS[tipo]
  const { admin } = useAuth()
  const [filtro, setFiltro] = useState('todos')
  const [tagAtiva, setTagAtiva] = useState(null)
  const [busca, setBusca] = useState('')

  // As regras do banco já escondem o que é privado para quem não é admin
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('personagens')
      .select('*, tags:personagem_tags!personagem_tags_personagem_id_fkey(tag:personagens!personagem_tags_tag_id_fkey(id, nome, slug, tipo))')
      .in('tipo', t.tipos).order('ordem').order('nome'), [tipo, admin])

  const todos = useMemo(() => (dados || []).map((p) => ({ ...p, tags: (p.tags || []).map((x) => x.tag).filter(Boolean) })), [dados])

  // tags em uso nesta página, para filtrar
  const tagsEmUso = useMemo(() => {
    const m = new Map()
    for (const p of todos) for (const tg of p.tags) m.set(tg.id, tg)
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome))
  }, [todos])

  const lista = useMemo(() => {
    const termo = semAcento(busca.trim())
    return todos.filter((p) =>
      (filtro === 'todos' || p.tipo === filtro) &&
      (!tagAtiva || p.tags.some((tg) => tg.id === tagAtiva)) &&
      (!termo || [p.nome, p.epiteto, p.especie, p.academia, p.jogador, ...p.tags.map((tg) => tg.nome)].some((v) => semAcento(v).includes(termo))))
  }, [todos, filtro, tagAtiva, busca])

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
          <div className="busca">
            <input type="search" placeholder={t.busca} value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
          </div>
          <div className="filtros">
            {['todos', ...t.tipos].map((f) => (
              <button key={f} className={`filtro ${filtro === f ? 'ativo' : ''}`} onClick={() => setFiltro(f)}>
                {f === 'todos' ? 'Todos' : TIPOS_PLURAL[f]}
              </button>
            ))}
          </div>
          {tagsEmUso.length > 0 && (
            <div className="filtros filtros-tags" role="group" aria-label="Filtrar por tag">
              <span className="filtros-rotulo">Tags</span>
              {tagsEmUso.map((tg) => (
                <button key={tg.id} className={`tag ${tagAtiva === tg.id ? 'ativa' : ''}`} aria-pressed={tagAtiva === tg.id}
                  onClick={() => setTagAtiva((x) => (x === tg.id ? null : tg.id))}>
                  {tg.nome}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div style={{ paddingBottom: 90 }}>
        {carregando ? <Carregando /> :
          lista.length === 0 ? <Vazio titulo={todos.length ? 'Ninguém encontrado.' : t.vazio} /> : (
            <div className="grade">
              {lista.map((p) => <CartaoPersonagem key={p.id} p={p} mostrarPrivado={admin} />)}
            </div>
          )}
      </div>
    </div>
  )
}

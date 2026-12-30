import { createContext, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Carregando, Vazio } from '../../components/Comuns'
import { CATEGORIAS, TIPOS, formatarData, useConsulta } from '../../lib/dados'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'

const OPCOES_ORDEM = {
  escolhidos: [['nome', 'Nome (A–Z)'], ['recentes', 'Mais recentes'], ['antigos', 'Mais antigos'], ['tipo', 'Escolhido / Personagem'], ['jogador', 'Jogador'], ['privados', 'Privados primeiro']],
  bestiario: [['nome', 'Nome (A–Z)'], ['recentes', 'Mais recentes'], ['antigos', 'Mais antigos'], ['tipo', 'Criatura / Entidade'], ['privados', 'Privados primeiro']],
  cronicas: [['recentes', 'Mais recentes'], ['antigos', 'Mais antigas'], ['nome', 'Título (A–Z)'], ['categoria', 'Categoria'], ['privados', 'Privadas primeiro']],
  mapas: [['nome', 'Título (A–Z)'], ['regiao', 'Região'], ['recentes', 'Mais recentes'], ['antigos', 'Mais antigos'], ['privados', 'Privados primeiro']],
}

function Visibilidade({ publico, feminino }) {
  return <span className={`estado ${publico ? 'publico' : 'privado'}`}>
    {publico ? (feminino ? 'Pública' : 'Público') : (feminino ? 'Privada' : 'Privado')}
  </span>
}

// exclusão rápida direto da lista, sempre com confirmação
const PedirExclusao = createContext(() => {})

function BotaoExcluir({ tabela, id, nome, tipo }) {
  const pedir = useContext(PedirExclusao)
  return (
    <button type="button" className="botao pequeno botao-excluir" onClick={() => pedir({ tabela, id, nome, tipo })} title={`Excluir ${nome}`} aria-label={`Excluir ${nome}`}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
      </svg>
    </button>
  )
}

function ConfirmarExclusao({ alvo, onCancelar, onExcluido }) {
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !apagando) onCancelar() }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [apagando, onCancelar])
  async function confirmar() {
    setApagando(true); setErro('')
    const { error } = await supabase.from(alvo.tabela).delete().eq('id', alvo.id)
    setApagando(false)
    if (error) { setErro('Não foi possível excluir: ' + error.message); return }
    onExcluido(alvo)
  }
  const extra = {
    personagens: alvo.tipo === 'criatura' || alvo.tipo === 'entidade'
      ? 'A ficha também sai das tags e dos vínculos das outras fichas.'
      : 'Os vínculos, referências e conversas do Celular desta ficha também serão apagados.',
    cronicas: 'As conversas do Celular desta história e os vínculos com personagens e mapas também serão apagados.',
    mapas: 'O mapa também sai das crônicas e do Tabletop.',
  }[alvo.tabela]
  return (
    <div className="confirmar-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget && !apagando) onCancelar() }}>
      <div className="confirmar-caixa" role="alertdialog" aria-modal="true" aria-labelledby="confirmar-titulo">
        <h3 id="confirmar-titulo">Excluir “{alvo.nome}”?</h3>
        <p>Isso apaga para sempre e não pode ser desfeito. {extra}</p>
        {erro && <p className="trilha-erro">{erro}</p>}
        <div className="confirmar-botoes">
          <button className="botao secundario" onClick={onCancelar} disabled={apagando} autoFocus>Cancelar</button>
          <button className="botao perigo" onClick={confirmar} disabled={apagando}>{apagando ? 'Excluindo…' : 'Excluir'}</button>
        </div>
      </div>
    </div>
  )
}

function TabelaPersonagens({ lista, escolhidos }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="tabela">
        <thead><tr><th></th><th>Nome</th><th>{escolhidos ? 'Jogador' : 'Categoria'}</th><th>Visibilidade</th><th></th></tr></thead>
        <tbody>
          {lista.map((p) => (
            <tr key={p.id}>
              <td className="col-img">{p.imagem_url ? <img className="mini" src={p.imagem_url} alt="" /> : <div className="mini" />}</td>
              <td className="col-nome"><strong>{p.nome}</strong></td>
              <td className="col-info">{escolhidos ? (p.tipo === 'personagem' ? 'Personagem' : p.jogador ? <><span className="so-celular-txt">Jogador: </span>{p.jogador}</> : '—') : TIPOS[p.tipo]}</td>
              <td className="col-estado"><Visibilidade publico={p.publico} /></td>
              <td className="col-acoes">
                <Link to={`/personagem/${p.slug}`} className="botao pequeno secundario">Ver</Link>{' '}
                <Link to={`/admin/personagem/${p.id}`} className="botao pequeno">Editar</Link>{' '}
                <BotaoExcluir tabela="personagens" id={p.id} nome={p.nome} tipo={p.tipo} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function Painel() {
  const { sessao } = useAuth()
  const [aba, setAba] = useState('escolhidos')
  const personagens = useConsulta((sb) =>
    sb.from('personagens').select('id, nome, slug, tipo, imagem_url, publico, jogador, categorias, created_at').order('ordem').order('nome'))
  const cronicas = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, publico, created_at').order('created_at', { ascending: false }))

  const mapas = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, slug, regiao, imagem_url, publico, created_at').order('ordem').order('titulo'))
  const [alvo, setAlvo] = useState(null) // o que está para ser excluído
  const [excluidos, setExcluidos] = useState(() => new Set())
  // busca do painel: vale para a aba aberta (nome, título, jogador, categoria, região)
  const [busca, setBusca] = useState('')
  const sem = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const termo = sem(busca.trim())
  const bate = (...campos) => !termo || campos.some((c) => sem(c).includes(termo))
  const vivo = (x) => !excluidos.has(x.id) && bate(x.nome, x.titulo, x.jogador, x.regiao, TIPOS[x.tipo], CATEGORIAS[x.categoria], ...(x.categorias || []))
  // ordenação por aba (guardada neste aparelho)
  const [ordens, setOrdens] = useState(() => { try { return JSON.parse(localStorage.getItem('neveris-painel-ordem') || '{}') } catch { return {} } })
  const ordemDe = (a) => ordens[a] || OPCOES_ORDEM[a][0][0]
  function mudarOrdem(v) {
    const n = { ...ordens, [aba]: v }
    setOrdens(n)
    try { localStorage.setItem('neveris-painel-ordem', JSON.stringify(n)) } catch { /* sem armazenamento */ }
  }
  const ordenar = (lista, a) => {
    const o = ordemDe(a)
    const nome = (x) => x.nome || x.titulo || ''
    const data = (x) => new Date(x.created_at || 0).getTime()
    const porNome = (x, y) => nome(x).localeCompare(nome(y))
    const cmp = {
      nome: porNome,
      recentes: (x, y) => data(y) - data(x),
      antigos: (x, y) => data(x) - data(y),
      tipo: (x, y) => (x.tipo || '').localeCompare(y.tipo || '') || porNome(x, y),
      jogador: (x, y) => (x.jogador || '\uffff').localeCompare(y.jogador || '\uffff') || porNome(x, y),
      categoria: (x, y) => (CATEGORIAS[x.categoria] || '').localeCompare(CATEGORIAS[y.categoria] || '') || porNome(x, y),
      regiao: (x, y) => (x.regiao || '\uffff').localeCompare(y.regiao || '\uffff') || porNome(x, y),
      privados: (x, y) => Number(x.publico) - Number(y.publico) || porNome(x, y),
    }[o] || porNome
    return [...lista].sort(cmp)
  }
  const escolhidos = ordenar((personagens.dados || []).filter((p) => vivo(p) && ['escolhido', 'personagem'].includes(p.tipo)), 'escolhidos')
  const bestiario = ordenar((personagens.dados || []).filter((p) => vivo(p) && ['criatura', 'entidade'].includes(p.tipo)), 'bestiario')
  const listaMapas = ordenar((mapas.dados || []).filter(vivo), 'mapas')
  const listaCronicas = ordenar((cronicas.dados || []).filter(vivo), 'cronicas')

  const ABAS = [
    ['escolhidos', 'Escolhidos', personagens.dados && escolhidos.length],
    ['bestiario', 'Bestiário', personagens.dados && bestiario.length],
    ['cronicas', 'Crônicas', cronicas.dados && listaCronicas.length],
    ['mapas', 'Mapas', mapas.dados && listaMapas.length],
  ]
  const NOVO = {
    escolhidos: ['/admin/personagem/novo?tipo=escolhido', '+ Novo Escolhido'],
    bestiario: ['/admin/personagem/novo?tipo=criatura', '+ Nova criatura ou entidade'],
    cronicas: ['/admin/cronica/novo', '+ Nova crônica'],
    mapas: ['/admin/mapa/novo', '+ Novo mapa'],
  }

  return (
    <PedirExclusao.Provider value={setAlvo}>
    {alvo && <ConfirmarExclusao alvo={alvo} onCancelar={() => setAlvo(null)}
      onExcluido={(a) => { setExcluidos((x) => new Set(x).add(a.id)); setAlvo(null) }} />}
    <div className="container painel">
      <div className="painel-topo">
        <div>
          <div className="sobretitulo">Painel</div>
          <h2 style={{ margin: 0 }}>Bastidores de Neveris</h2>
          <p className="suave" style={{ margin: 0 }}>Conectado como {sessao?.user?.email}</p>
        </div>
        <button className="botao secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
      </div>

      <div className="painel-abas">
        <div className="abas" role="tablist">
          {ABAS.map(([id, nome, n]) => (
            <button key={id} role="tab" aria-selected={aba === id} className={`aba ${aba === id ? 'ativa' : ''}`} onClick={() => setAba(id)}>
              {nome} {typeof n === 'number' && <span className="aba-n">{n}</span>}
            </button>
          ))}
        </div>
        <Link to={NOVO[aba][0]} className="botao pequeno painel-novo">{NOVO[aba][1]}</Link>
      </div>
      <div className="painel-busca">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)}
          placeholder={{ escolhidos: 'Pesquisar por nome ou jogador…', bestiario: 'Pesquisar por nome ou tag…', cronicas: 'Pesquisar por título ou categoria…', mapas: 'Pesquisar por título ou região…' }[aba]}
          aria-label="Pesquisar no painel" />
        <label className="painel-ordem">
          <span>Ordenar por</span>
          <select value={ordemDe(aba)} onChange={(e) => mudarOrdem(e.target.value)} aria-label="Ordenar por">
            {OPCOES_ORDEM[aba].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
      </div>

      {aba === 'mapas' && (mapas.carregando ? <Carregando /> :
        !listaMapas.length ? (termo ? <Vazio titulo="Nada encontrado nesta busca." /> : <Vazio titulo="Nenhum mapa ainda.">Use o botão “+ Novo mapa”.</Vazio>) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th></th><th>Título</th><th>Região</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {listaMapas.map((m) => (
                  <tr key={m.id}>
                    <td className="col-img">{m.imagem_url ? <img className="mini" src={m.imagem_url} alt="" /> : <div className="mini" />}</td>
                    <td className="col-nome"><strong>{m.titulo}</strong></td>
                    <td className="col-info">{m.regiao || '—'}</td>
                    <td className="col-estado"><Visibilidade publico={m.publico} /></td>
                    <td className="col-acoes">
                      <Link to={`/mapas/${m.slug}`} className="botao pequeno secundario">Ver</Link>{' '}
                      <Link to={`/admin/mapa/${m.id}`} className="botao pequeno">Editar</Link>{' '}
                      <BotaoExcluir tabela="mapas" id={m.id} nome={m.titulo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {(aba === 'escolhidos' || aba === 'bestiario') && (personagens.carregando ? <Carregando /> : (() => {
        const lista = aba === 'escolhidos' ? escolhidos : bestiario
        return lista.length === 0
          ? (termo ? <Vazio titulo="Nada encontrado nesta busca." /> : <Vazio titulo={aba === 'escolhidos' ? 'Nenhum Escolhido ainda.' : 'O Bestiário está vazio.'}>Use o botão “{NOVO[aba][1]}”.</Vazio>)
          : <TabelaPersonagens lista={lista} escolhidos={aba === 'escolhidos'} />
      })())}

      {aba === 'cronicas' && (cronicas.carregando ? <Carregando /> :
        !listaCronicas.length ? (termo ? <Vazio titulo="Nada encontrado nesta busca." /> : <Vazio titulo="Nenhuma crônica ainda.">Use o botão “+ Nova crônica”.</Vazio>) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th>Título</th><th>Categoria</th><th>Criada em</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {listaCronicas.map((c) => (
                  <tr key={c.id}>
                    <td className="col-nome"><strong>{c.titulo}</strong></td>
                    <td className="col-info">{CATEGORIAS[c.categoria]}</td>
                    <td className="col-data">{formatarData(c.created_at)}</td>
                    <td className="col-estado"><Visibilidade publico={c.publico} feminino /></td>
                    <td className="col-acoes">
                      <Link to={`/cronicas/${c.slug}`} className="botao pequeno secundario">Ler</Link>{' '}
                      <Link to={`/admin/cronica/${c.id}`} className="botao pequeno">Editar</Link>{' '}
                      <BotaoExcluir tabela="cronicas" id={c.id} nome={c.titulo} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </div>
    </PedirExclusao.Provider>
  )
}

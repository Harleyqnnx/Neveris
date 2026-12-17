import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Carregando, Vazio } from '../../components/Comuns'
import { CATEGORIAS, TIPOS, formatarData, useConsulta } from '../../lib/dados'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'

function Visibilidade({ publico, feminino }) {
  return <span className={`estado ${publico ? 'publico' : 'privado'}`}>
    {publico ? (feminino ? 'Pública' : 'Público') : (feminino ? 'Privada' : 'Privado')}
  </span>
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
                <Link to={`/admin/personagem/${p.id}`} className="botao pequeno">Editar</Link>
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
    sb.from('personagens').select('id, nome, slug, tipo, imagem_url, publico, jogador').order('ordem').order('nome'))
  const cronicas = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, publico, created_at').order('created_at', { ascending: false }))

  const mapas = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, slug, regiao, imagem_url, publico').order('ordem').order('titulo'))
  const escolhidos = (personagens.dados || []).filter((p) => ['escolhido', 'personagem'].includes(p.tipo))
  const bestiario = (personagens.dados || []).filter((p) => ['criatura', 'entidade'].includes(p.tipo))

  const ABAS = [
    ['escolhidos', 'Escolhidos', personagens.dados && escolhidos.length],
    ['bestiario', 'Bestiário', personagens.dados && bestiario.length],
    ['cronicas', 'Crônicas', cronicas.dados?.length],
    ['mapas', 'Mapas', mapas.dados?.length],
  ]
  const NOVO = {
    escolhidos: ['/admin/personagem/novo?tipo=escolhido', '+ Novo Escolhido'],
    bestiario: ['/admin/personagem/novo?tipo=criatura', '+ Nova criatura ou entidade'],
    cronicas: ['/admin/cronica/novo', '+ Nova crônica'],
    mapas: ['/admin/mapa/novo', '+ Novo mapa'],
  }

  return (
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

      {aba === 'mapas' && (mapas.carregando ? <Carregando /> :
        !mapas.dados?.length ? <Vazio titulo="Nenhum mapa ainda.">Use o botão “+ Novo mapa”.</Vazio> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th></th><th>Título</th><th>Região</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {mapas.dados.map((m) => (
                  <tr key={m.id}>
                    <td className="col-img">{m.imagem_url ? <img className="mini" src={m.imagem_url} alt="" /> : <div className="mini" />}</td>
                    <td className="col-nome"><strong>{m.titulo}</strong></td>
                    <td className="col-info">{m.regiao || '—'}</td>
                    <td className="col-estado"><Visibilidade publico={m.publico} /></td>
                    <td className="col-acoes">
                      <Link to={`/mapas/${m.slug}`} className="botao pequeno secundario">Ver</Link>{' '}
                      <Link to={`/admin/mapa/${m.id}`} className="botao pequeno">Editar</Link>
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
          ? <Vazio titulo={aba === 'escolhidos' ? 'Nenhum Escolhido ainda.' : 'O Bestiário está vazio.'}>Use o botão “{NOVO[aba][1]}”.</Vazio>
          : <TabelaPersonagens lista={lista} escolhidos={aba === 'escolhidos'} />
      })())}

      {aba === 'cronicas' && (cronicas.carregando ? <Carregando /> :
        !cronicas.dados?.length ? <Vazio titulo="Nenhuma crônica ainda.">Use o botão “+ Nova crônica”.</Vazio> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th>Título</th><th>Categoria</th><th>Criada em</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {cronicas.dados.map((c) => (
                  <tr key={c.id}>
                    <td className="col-nome"><strong>{c.titulo}</strong></td>
                    <td className="col-info">{CATEGORIAS[c.categoria]}</td>
                    <td className="col-data">{formatarData(c.created_at)}</td>
                    <td className="col-estado"><Visibilidade publico={c.publico} feminino /></td>
                    <td className="col-acoes">
                      <Link to={`/cronicas/${c.slug}`} className="botao pequeno secundario">Ler</Link>{' '}
                      <Link to={`/admin/cronica/${c.id}`} className="botao pequeno">Editar</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </div>
  )
}

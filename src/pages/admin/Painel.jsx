import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Carregando, Vazio } from '../../components/Comuns'
import { CATEGORIAS, TIPOS, formatarData, useConsulta } from '../../lib/dados'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../lib/auth'

export default function Painel() {
  const { sessao } = useAuth()
  const [aba, setAba] = useState('personagens')
  const personagens = useConsulta((sb) =>
    sb.from('personagens').select('id, nome, slug, tipo, imagem_url, publico, jogador, updated_at').order('tipo').order('nome'))
  const cronicas = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, publico, created_at').order('created_at', { ascending: false }))

  return (
    <div className="container painel">
      <div className="painel-topo">
        <div>
          <div className="sobretitulo">Painel</div>
          <h2 style={{ margin: 0 }}>Bastidores de Neveris</h2>
          <p className="suave" style={{ margin: 0 }}>Conectado como {sessao?.user?.email}</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link to="/admin/personagem/novo?tipo=escolhido" className="botao">+ Escolhido</Link>
          <Link to="/admin/personagem/novo?tipo=personagem" className="botao secundario">+ Bestiário</Link>
          <Link to="/admin/cronica/novo" className="botao secundario">+ Crônica</Link>
          <button className="botao secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
        </div>
      </div>

      <div className="abas" role="tablist">
        <button className={`aba ${aba === 'personagens' ? 'ativa' : ''}`} onClick={() => setAba('personagens')}>
          Personagens {personagens.dados && `(${personagens.dados.length})`}
        </button>
        <button className={`aba ${aba === 'cronicas' ? 'ativa' : ''}`} onClick={() => setAba('cronicas')}>
          Crônicas {cronicas.dados && `(${cronicas.dados.length})`}
        </button>
      </div>

      {aba === 'personagens' && (personagens.carregando ? <Carregando /> :
        !personagens.dados?.length ? <Vazio titulo="Nenhum personagem ainda.">Comece pelo botão “+ Escolhido” ou “+ Bestiário”.</Vazio> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th></th><th>Nome</th><th>Onde aparece</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {personagens.dados.map((p) => (
                  <tr key={p.id}>
                    <td>{p.imagem_url ? <img className="mini" src={p.imagem_url} alt="" /> : <div className="mini" />}</td>
                    <td><strong>{p.nome}</strong>{p.jogador && <div className="suave" style={{ fontSize: '.85rem' }}>Jogador: {p.jogador}</div>}</td>
                    <td>{p.tipo === 'escolhido' ? 'Escolhidos' : `Bestiário · ${TIPOS[p.tipo]}`}</td>
                    <td><span className={`estado ${p.publico ? 'publico' : 'privado'}`}>{p.publico ? 'Público' : 'Privado'}</span></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <Link to={`/personagem/${p.slug}`} className="botao pequeno secundario">Ver</Link>{' '}
                      <Link to={`/admin/personagem/${p.id}`} className="botao pequeno">Editar</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {aba === 'cronicas' && (cronicas.carregando ? <Carregando /> :
        !cronicas.dados?.length ? <Vazio titulo="Nenhuma crônica ainda.">Comece pelo botão “+ Crônica”.</Vazio> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tabela">
              <thead><tr><th>Título</th><th>Categoria</th><th>Criada em</th><th>Visibilidade</th><th></th></tr></thead>
              <tbody>
                {cronicas.dados.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.titulo}</strong></td>
                    <td>{CATEGORIAS[c.categoria]}</td>
                    <td>{formatarData(c.created_at)}</td>
                    <td><span className={`estado ${c.publico ? 'publico' : 'privado'}`}>{c.publico ? 'Pública' : 'Privada'}</span></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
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

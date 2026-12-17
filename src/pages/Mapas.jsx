import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela, Mapa as IconeMapa } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import { useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'
import { SeletorOrdem, organizar, useOrdem } from '../components/Ordenacao'

export default function Mapas() {
  const { admin } = useAuth()
  const [regiao, setRegiao] = useState('todas')
  const [ordem, setOrdem] = useOrdem('neveris-ordem-mapas')
  const [busca, setBusca] = useState('')
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, slug, regiao, imagem_url, publico, created_at, cronica_mapas(cronicas(id, titulo, categoria))').order('titulo'), [admin])

  const regioes = useMemo(() => [...new Set((dados || []).map((m) => m.regiao).filter(Boolean))].sort(), [dados])
  const termo = busca.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const lista = (dados || []).filter((m) => (regiao === 'todas' || m.regiao === regiao) && (!termo ||
    [m.titulo, m.regiao, ...(m.cronica_mapas || []).map((x) => x.cronicas?.titulo)]
      .some((v) => (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes(termo))))
  const grupos = useMemo(() => organizar(lista, ordem, {
    campoNome: 'titulo',
    grupos: {
      historias: (m) => (m.cronica_mapas || []).map((x) => x.cronicas).filter((c) => c && c.categoria === 'historia').map((c) => ({ id: c.id, nome: c.titulo })),
      regiao: (m) => (m.regiao ? [{ id: m.regiao, nome: m.regiao }] : []),
    }[ordem],
    semGrupo: { historias: 'Sem história', regiao: 'Sem região' }[ordem],
  }), [lista, ordem])

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> Cartografia</div>
        <h1>Mapas</h1>
        <p>A Terra de Neveris: os mesmos continentes, mas com fronteiras, academias e territórios que nenhum atlas comum registra.</p>
        {admin && <Link to="/admin/mapa/novo" className="botao" style={{ marginTop: 24 }}>+ Novo mapa</Link>}
      </header>

      {(dados?.length || 0) > 0 && (
        <div className="busca-linha">
          <div className="busca">
            <input type="search" placeholder="Buscar por nome, região, história…" value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Buscar mapa" />
          </div>
          <SeletorOrdem valor={ordem} onMudar={setOrdem} opcoes={['alfabetica', 'recentes', 'historias', 'regiao']} />
        </div>
      )}

      {regioes.length > 1 && (
        <div className="filtros">
          {['todas', ...regioes].map((r) => (
            <button key={r} className={`filtro ${regiao === r ? 'ativo' : ''}`} onClick={() => setRegiao(r)}>
              {r === 'todas' ? 'Todas as regiões' : r}
            </button>
          ))}
        </div>
      )}

      <div style={{ paddingBottom: 90 }}>
        {carregando ? <Carregando /> :
          lista.length === 0 ? <Vazio titulo={dados?.length ? 'Nenhum mapa encontrado.' : 'Nenhum mapa desenhado ainda.'} /> : (
            grupos.map((g) => (
              <section key={g.id} className={`grupo-lista ${g.sem ? 'sem' : ''}`}>
                {g.titulo && <h2>{g.titulo} <small>{g.itens.length}</small></h2>}
                <div className="lista-mapas">
                  {g.itens.map((m) => (
                <Link key={`${g.id}-${m.id}`} to={`/mapas/${m.slug}`} className="mapa-cartao">
                  <div className="mapa-capa">
                    {admin && !m.publico && <span className="selo privado">Privado</span>}
                    {m.imagem_url
                      ? <img src={m.imagem_url} alt="" loading="lazy" />
                      : <div className="sem-imagem"><IconeMapa width="48" height="48" /></div>}
                  </div>
                  <div className="cronica-corpo">
                    {m.regiao && <div className="meta"><span>{m.regiao}</span></div>}
                    <h3 style={{ margin: 0 }}>{m.titulo}</h3>
                  </div>
                </Link>
              ))}
            </div>
              </section>
            ))
          )}
      </div>
    </div>
  )
}

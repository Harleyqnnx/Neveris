import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela, Mapa as IconeMapa } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import { useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Mapas() {
  const { admin } = useAuth()
  const [regiao, setRegiao] = useState('todas')
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, slug, regiao, imagem_url, publico').order('ordem').order('titulo'), [admin])

  const regioes = useMemo(() => [...new Set((dados || []).map((m) => m.regiao).filter(Boolean))].sort(), [dados])
  const lista = (dados || []).filter((m) => regiao === 'todas' || m.regiao === regiao)

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> Cartografia</div>
        <h1>Mapas</h1>
        <p>A Terra de Neveris: os mesmos continentes, mas com fronteiras, academias e territórios que nenhum atlas comum registra.</p>
        {admin && <Link to="/admin/mapa/novo" className="botao" style={{ marginTop: 24 }}>+ Novo mapa</Link>}
      </header>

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
          lista.length === 0 ? <Vazio titulo="Nenhum mapa desenhado ainda." /> : (
            <div className="lista-mapas">
              {lista.map((m) => (
                <Link key={m.id} to={`/mapas/${m.slug}`} className="mapa-cartao">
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
          )}
      </div>
    </div>
  )
}

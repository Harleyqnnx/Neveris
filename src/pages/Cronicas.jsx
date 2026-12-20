import { useState } from 'react'
import Mosaico from '../components/Mosaico'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import { CATEGORIAS, formatarData, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Cronicas() {
  const { admin } = useAuth()
  const [filtro, setFiltro] = useState('todas')
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, resumo, capa_url, capa_original, quando, onde, publico, created_at')
      .order('created_at', { ascending: false }), [admin])

  const lista = (dados || []).filter((c) => filtro === 'todas' || c.categoria === filtro)

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> Escritos</div>
        <h1>Crônicas</h1>
        <p>Histórias, rascunhos, ideias e diários de sessão. O registro de tudo o que acontece em Neveris.</p>
        {admin && <Link to="/admin/cronica/novo" className="botao" style={{ marginTop: 24 }}>+ Nova crônica</Link>}
      </header>

      {(dados?.length || 0) > 0 && (
        <div className="filtros">
          {['todas', ...Object.keys(CATEGORIAS)].map((f) => (
            <button key={f} className={`filtro ${filtro === f ? 'ativo' : ''}`} onClick={() => setFiltro(f)}>
              {f === 'todas' ? 'Todas' : CATEGORIAS[f]}
            </button>
          ))}
        </div>
      )}

      <div style={{ paddingBottom: 90 }}>
        {carregando ? <Carregando /> :
          lista.length === 0 ? <Vazio titulo="Nenhuma crônica por aqui ainda." /> : (
            <Mosaico className="lista-cronicas">
              {lista.map((c) => (
                <Link key={c.id} to={`/cronicas/${c.slug}`} className="cronica-cartao">
                  <div className="cronica-capa">
                    {admin && !c.publico && <span className="selo privado">Privado</span>}
                    {c.capa_url && <img src={c.capa_original || c.capa_url} alt="" loading="lazy" />}
                  </div>
                  <div className="cronica-corpo">
                    <div className="meta"><span>{CATEGORIAS[c.categoria]}</span><span>{formatarData(c.created_at)}</span></div>
                    <h3>{c.titulo}</h3>
                    {(c.quando || c.onde) && <p className="cenario-curto">{[c.quando, c.onde].filter(Boolean).join(' · ')}</p>}
                    {c.resumo && <p>{c.resumo}</p>}
                  </div>
                </Link>
              ))}
            </Mosaico>
          )}
      </div>
    </div>
  )
}

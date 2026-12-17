import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Carregando, Vazio } from '../components/Comuns'
import VisorMapa from '../components/VisorMapa'
import { useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Mapa() {
  const { slug } = useParams()
  const { admin } = useAuth()
  const { dados: m, carregando } = useConsulta((sb) =>
    sb.from('mapas').select('*').eq('slug', slug).maybeSingle(), [slug, admin])

  if (carregando) return <Carregando />
  if (!m) return <div className="container" style={{ padding: '80px 0' }}><Vazio titulo="Este mapa não foi encontrado." /></div>

  return (
    <div className="container" style={{ padding: '40px 0 90px' }}>
      <div className="painel-topo">
        <div>
          <Link to="/mapas" className="sobretitulo" style={{ textDecoration: 'none' }}>← Mapas</Link>
          {m.regiao && <div className="meta">{m.regiao}</div>}
          <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3rem)', margin: 0 }}>{m.titulo}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {m.imagem_url && <a href={m.imagem_url} target="_blank" rel="noreferrer" className="botao secundario">Abrir imagem original</a>}
          {admin && <Link to={`/admin/mapa/${m.id}`} className="botao">Editar mapa</Link>}
        </div>
      </div>
      {!m.publico && <div className="aviso">Este mapa está privado: só admins conseguem ver.</div>}

      {m.imagem_url
        ? <VisorMapa src={m.imagem_url} alt={m.titulo} />
        : <Vazio titulo="Este mapa ainda não tem imagem." />}

      {m.descricao && (
        <div className="texto-longo" style={{ maxWidth: 760, margin: '40px auto 0' }}>
          <ReactMarkdown>{m.descricao}</ReactMarkdown>
        </div>
      )}
    </div>
  )
}

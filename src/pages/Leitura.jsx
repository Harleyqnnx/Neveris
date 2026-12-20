import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Estrela } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import { CATEGORIAS, formatarData, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Leitura() {
  const { slug } = useParams()
  const { admin } = useAuth()
  const { dados: c, carregando } = useConsulta((sb) =>
    sb.from('cronicas')
      .select('*, cronica_personagens(personagens(id, nome, slug, imagem_url, publico))')
      .eq('slug', slug).maybeSingle(), [slug, admin])

  if (carregando) return <Carregando />
  if (!c) return <div className="container" style={{ padding: '80px 0' }}><Vazio titulo="Esta crônica não foi encontrada." /></div>

  const personagens = (c.cronica_personagens || []).map((l) => l.personagens).filter(Boolean)

  return (
    <div className="container">
      <article className="leitura">
        <header>
          <Link to="/cronicas" className="sobretitulo" style={{ textDecoration: 'none' }}>← Crônicas</Link>
          {!c.publico && <div className="aviso">Esta crônica está privada: só admins conseguem ver.</div>}
          <div className="meta" style={{ justifyContent: 'center' }}>
            <span>{CATEGORIAS[c.categoria]}</span><span>{formatarData(c.created_at)}</span>
          </div>
          <h1 style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>{c.titulo}</h1>
          {(c.quando || c.onde) && (
            <div className="cenario">
              {c.quando && <span><small>Quando</small>{c.quando}</span>}
              {c.onde && <span><small>Onde</small>{c.onde}</span>}
            </div>
          )}
          {c.resumo && <p className="epiteto" style={{ marginBottom: 0 }}>{c.resumo}</p>}
          <Estrela tamanho={18} style={{ color: 'var(--brilho)', margin: '24px auto 0' }} />
        </header>
        {(c.capa_original || c.capa_url) && <div className="leitura-capa"><img src={c.capa_original || c.capa_url} alt="" /></div>}
        <div className="texto-longo"><ReactMarkdown>{c.conteudo || ''}</ReactMarkdown></div>

        {personagens.length > 0 && (
          <div className="personagens-ligados">
            <strong style={{ marginRight: 6 }}>Personagens:</strong>
            {personagens.map((p) => (
              <Link key={p.id} to={`/personagem/${p.slug}`} className="pilula">
                {p.imagem_url ? <img src={p.imagem_url} alt="" /> : <span className="bola" />}
                {p.nome}
              </Link>
            ))}
          </div>
        )}
        {admin && (
          <div style={{ marginTop: 30 }}>
            <Link to={`/admin/cronica/${c.id}`} className="botao secundario">Editar crônica</Link>
          </div>
        )}
      </article>
    </div>
  )
}

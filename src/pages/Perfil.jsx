import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Estrela } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import Vinculos from '../components/Vinculos'
import { CATEGORIAS, TIPOS, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Perfil() {
  const { slug } = useParams()
  const { admin } = useAuth()
  const [ampliada, setAmpliada] = useState(null)

  const { dados, carregando } = useConsulta((sb) =>
    sb.from('personagens')
      .select('*, cronica_personagens(cronicas(id, titulo, slug, categoria, publico))')
      .eq('slug', slug).maybeSingle(), [slug, admin])

  if (carregando) return <Carregando />
  if (!dados) return <div className="container" style={{ padding: '80px 0' }}><Vazio titulo="Este personagem não foi encontrado." /></div>

  const p = dados
  const ficha = [
    ['Tipo', p.tipo === 'escolhido' ? null : TIPOS[p.tipo]],
    ['Jogador', p.jogador],
    ['Espécie', p.especie],
    ['Academia', p.academia],
    ['Origem', p.origem],
    ['Afiliação', p.afiliacao],
    ['Idade', p.idade],
    ['Pronomes', p.pronomes],
    ['Gênero', p.genero],
    ['Sexualidade', p.sexualidade],
  ].filter(([, v]) => v)
  const cronicas = (p.cronica_personagens || []).map((l) => l.cronicas).filter(Boolean)
  const voltar = p.tipo === 'escolhido' ? ['/escolhidos', 'Escolhidos'] : ['/bestiario', 'Bestiário']

  return (
    <div className="container">
      <div className="perfil">
        <aside className="perfil-lateral">
          <div className="perfil-retrato">
            {p.imagem_url
              ? <img src={p.imagem_url} alt={p.nome} />
              : <div className="sem-imagem"><Estrela tamanho={64} /></div>}
          </div>
          {ficha.length > 0 && (
            <div className="ficha">
              <dl>
                {ficha.map(([k, v]) => (
                  <div className="ficha-linha" key={k}><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </div>
          )}
          {admin && (
            <Link to={`/admin/personagem/${p.id}`} className="botao secundario" style={{ width: '100%', marginTop: 16 }}>
              Editar personagem
            </Link>
          )}
        </aside>

        <article className="perfil-principal">
          <Link to={voltar[0]} className="sobretitulo" style={{ textDecoration: 'none' }}>← {voltar[1]}</Link>
          {!p.publico && <div className="aviso">Este personagem está privado: só admins conseguem ver.</div>}
          <h1>{p.nome}</h1>
          {p.epiteto && <p className="epiteto">{p.epiteto}</p>}
          {p.resumo && <p className="resumo">{p.resumo}</p>}
          {p.historia
            ? <div className="texto-longo"><ReactMarkdown>{p.historia}</ReactMarkdown></div>
            : <p className="suave">A história deste personagem ainda não foi escrita.</p>}

          {p.imagens?.length > 0 && (
            <>
              <h3 style={{ marginTop: '2em' }}>Artes</h3>
              <div className="galeria-extra">
                {p.imagens.map((url) => (
                  <button key={url} onClick={() => setAmpliada(url)} aria-label="Ampliar imagem">
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </>
          )}

          <Vinculos personagem={p} admin={admin} />

          {cronicas.length > 0 && (
            <div className="personagens-ligados">
              <strong style={{ marginRight: 6 }}>Aparece em:</strong>
              {cronicas.map((c) => (
                <Link key={c.id} to={`/cronicas/${c.slug}`} className="pilula" style={{ paddingLeft: 14 }}>
                  {c.titulo} <span className="suave" style={{ fontWeight: 500 }}>· {CATEGORIAS[c.categoria]}</span>
                </Link>
              ))}
            </div>
          )}
        </article>
      </div>

      {ampliada && (
        <div className="ampliada" onClick={() => setAmpliada(null)} role="dialog" aria-label="Imagem ampliada">
          <img src={ampliada} alt="" />
        </div>
      )}
    </div>
  )
}

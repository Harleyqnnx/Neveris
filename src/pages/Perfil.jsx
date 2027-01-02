import { useState } from 'react'
import { BotaoReferencias } from '../components/Referencias'
import { Link, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Estrela } from '../components/Icones'
import { CartaoPersonagem, Carregando, Vazio } from '../components/Comuns'
import Vinculos from '../components/Vinculos'
import { CATEGORIAS, TIPOS, doBestiario, usaCamposEntidade, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

export default function Perfil() {
  const { slug } = useParams()
  const { admin } = useAuth()
  const [ampliada, setAmpliada] = useState(null)

  const { dados, carregando } = useConsulta((sb) =>
    sb.from('personagens')
      .select('*, cronica_personagens(cronicas(id, titulo, slug, categoria, publico)), tags:personagem_tags!personagem_tags_personagem_id_fkey(tag:personagens!personagem_tags_tag_id_fkey(id, nome, slug, tipo)), portadores:personagem_tags!personagem_tags_tag_id_fkey(p:personagens!personagem_tags_personagem_id_fkey(id, nome, slug, tipo, imagem_url, epiteto, jogador, academia, publico)), criadora:entidade_id(id, nome, slug), deuses:personagens!entidade_id(id, nome, slug, tipo, imagem_url, epiteto, publico)')
      .eq('slug', slug).maybeSingle(), [slug, admin])

  if (carregando) return <Carregando />
  if (!dados) return <div className="container" style={{ padding: '80px 0' }}><Vazio titulo="Este personagem não foi encontrado." /></div>

  const p = dados
  const ficha = (doBestiario(p.tipo) && !usaCamposEntidade(p.tipo) ? [
    ['Tipo', TIPOS[p.tipo]],
    ['Origem', p.origem],
    ['Tempo médio de vida', p.tempo_vida],
    ['Se alimenta de', p.alimentacao],
    ['Surgidos pelo', p.surgidos_pelo],
    ['Criado por', p.tipo === 'triade' ? p.criado_por : null],
  ] : usaCamposEntidade(p.tipo) ? [
    ['Tipo', TIPOS[p.tipo]],
    ['Origem', p.origem],
    ['Conceito', p.conceito],
    ['Função', p.funcao],
    p.tipo === 'deus'
      ? ['Criado pela Entidade', p.criadora ? <Link to={`/personagem/${p.criadora.slug}`}>{p.criadora.nome}</Link> : null]
      : ['Criado por', p.criado_por],
  ] : [
    ['Tipo', p.tipo === 'escolhido' ? null : TIPOS[p.tipo]],
    ['Jogador', p.jogador],
    ['Academia', p.academia],
    ['Origem', p.origem],
    ['Idade', p.idade],
    ['Pronomes', p.pronomes],
    ['Gênero', p.genero],
    ['Sexualidade', p.sexualidade],
  ]).filter(([, v]) => v)
  const cronicas = (p.cronica_personagens || []).map((l) => l.cronicas).filter(Boolean)
  const voltar = ['escolhido', 'personagem'].includes(p.tipo) ? ['/escolhidos', 'Escolhidos'] : ['/bestiario', 'Bestiário']
  const tags = (p.tags || []).map((x) => x.tag).filter(Boolean)
  const portadores = (p.portadores || []).map((x) => x.p).filter(Boolean)

  const temReferencias = ['escolhido', 'personagem'].includes(p.tipo)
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
          {p.categorias?.length > 0 && (
            <div className="perfil-tags">
              {p.categorias.map((c) => <Link key={c} to={`/bestiario?busca=${encodeURIComponent(c)}`} className="tag" title={`Ver tudo com a tag ${c}`}>{c}</Link>)}
            </div>
          )}
          {tags.length > 0 && (
            <div className="perfil-tags">
              {tags.map((tg) => <Link key={tg.id} to={`/personagem/${tg.slug}`} className="tag">{tg.nome}</Link>)}
            </div>
          )}
          {p.resumo && <p className="resumo">{p.resumo}</p>}
          {p.historia
            ? <div className="texto-longo"><ReactMarkdown>{p.historia}</ReactMarkdown></div>
            : <p className="suave">A história deste personagem ainda não foi escrita.</p>}

          {/* Artes + botão das Referências (em todas as fichas de Escolhidos e personagens) */}
          {(p.imagens?.length > 0 || temReferencias) && (
            <div className="artes-topo">
              {p.imagens?.length > 0 ? <h3>Artes</h3> : <span />}
              {temReferencias && <BotaoReferencias personagem={p} />}
            </div>
          )}
          {p.imagens?.length > 0 && (
            <>
              <div className="galeria-extra">
                {p.imagens.map((url) => (
                  <button key={url} onClick={() => setAmpliada(url)} aria-label="Ampliar imagem">
                    <img src={url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </>
          )}

          {portadores.length > 0 && (
            <>
              <h3 style={{ marginTop: '2em' }}>Quem é {p.nome}</h3>
              <div className="grade grade-pequena">
                {portadores.map((x) => <CartaoPersonagem key={x.id} p={x} mostrarPrivado={admin} />)}
              </div>
            </>
          )}

          {p.tipo === 'entidade' && (p.deuses || []).length > 0 && (
            <>
              <h3 style={{ marginTop: '2em' }}>Deuses criados por {p.nome}</h3>
              <div className="grade grade-pequena">
                {p.deuses.map((x) => <CartaoPersonagem key={x.id} p={x} mostrarPrivado={admin} />)}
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

import { useState } from 'react'
import { SeletorOrdem, organizar, useOrdem } from '../components/Ordenacao'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { Carregando, Vazio } from '../components/Comuns'
import { CATEGORIAS, formatarData, useConsulta, capaVisivel } from '../lib/dados'
import { useAuth } from '../lib/auth'

const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function Cronicas() {
  const { admin } = useAuth()
  const [filtro, setFiltro] = useState('todas')
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, resumo, capa_url, capa_original, capa_ajuste, quando, onde, publico, created_at, cronica_personagens(personagens(id, nome, tipo, tags:personagem_tags!personagem_tags_personagem_id_fkey(tag:personagens!personagem_tags_tag_id_fkey(nome))))')
      .order('created_at', { ascending: false }), [admin])

  const [busca, setBusca] = useState('')
  const [ordem, setOrdem] = useOrdem('neveris-ordem-cronicas', 'recentes')
  const termo = semAcento(busca.trim())

  // busca pelo nome da história, pelos personagens dela e pelas tags do Bestiário desses personagens
  const lista = (dados || [])
    .filter((c) => filtro === 'todas' || c.categoria === filtro)
    .map((c) => {
      if (!termo) return c
      if (semAcento(c.titulo).includes(termo)) return c
      const achados = []
      for (const { personagens: p } of c.cronica_personagens || []) {
        if (!p) continue
        if (semAcento(p.nome).includes(termo)) achados.push(p.nome)
        else {
          const tag = (p.tags || []).map((t) => t.tag?.nome).find((n) => n && semAcento(n).includes(termo))
          if (tag) achados.push(`${p.nome} (${tag})`)
        }
      }
      return achados.length ? { ...c, achados } : null
    })
    .filter(Boolean)

  const ORDENS_CRONICAS = ['recentes', 'alfabetica', 'personagens', 'onde', 'quando']
  const ordemValida = ORDENS_CRONICAS.includes(ordem) ? ordem : 'recentes'
  const grupos = organizar(lista, ordemValida, {
    campoNome: 'titulo',
    grupos: {
      personagens: (c) => (c.cronica_personagens || []).map((x) => x.personagens).filter(Boolean).map((p) => ({ id: p.id, nome: p.nome })),
      onde: (c) => (c.onde ? [{ id: semAcento(c.onde.trim()), nome: c.onde.trim() }] : []),
      quando: (c) => (c.quando ? [{ id: semAcento(c.quando.trim()), nome: c.quando.trim() }] : []),
    }[ordemValida],
    semGrupo: { personagens: 'Sem personagens', onde: 'Sem lugar definido', quando: 'Sem tempo definido' }[ordemValida],
  })

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> Escritos</div>
        <h1>Crônicas</h1>
        <p>Histórias, rascunhos, ideias e diários de sessão. O registro de tudo o que acontece em Neveris.</p>
        {admin && <Link to="/admin/cronica/novo" className="botao" style={{ marginTop: 24 }}>+ Nova crônica</Link>}
      </header>

      {(dados?.length || 0) > 0 && (
        <div className="busca-linha">
          <div className="busca">
            <input type="search" placeholder="Buscar por história, personagem ou tag do Bestiário…" value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Buscar crônicas" />
          </div>
          <SeletorOrdem valor={ordemValida} onMudar={setOrdem} opcoes={ORDENS_CRONICAS} />
        </div>
      )}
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
          lista.length === 0 ? <Vazio titulo={termo ? "Nenhuma crônica encontrada para essa busca." : "Nenhuma crônica por aqui ainda."} /> : (
            grupos.map((g) => (
            <section key={g.id} className={`grupo-lista ${g.sem ? 'sem' : ''}`}>
            {g.titulo && <h2>{g.titulo} <small>{g.itens.length}</small></h2>}
            {/* mesmo formato dos cartões dos Escolhidos: capa em retrato, selo e título */}
            <div className="grade">
              {g.itens.map((c) => (
                <Link key={`${g.id}-${c.id}`} to={`/cronicas/${c.slug}`} className="cartao">
                  <div className="cartao-imagem">
                    <span className="selo">{CATEGORIAS[c.categoria]}</span>
                    {admin && !c.publico && <span className="selo privado">Privado</span>}
                    {c.capa_url
                      ? <img src={capaVisivel(c)} alt="" loading="lazy" />
                      : <div className="sem-imagem"><Estrela tamanho={48} /></div>}
                  </div>
                  <div className="cartao-corpo">
                    <h3>{c.titulo}</h3>
                    <p>{formatarData(c.created_at)}</p>
                    {c.achados && <p className="cenario-curto">Com {c.achados.join(', ')}</p>}
                    {(c.quando || c.onde) && <p className="cenario-curto">{[c.quando, c.onde].filter(Boolean).join(' · ')}</p>}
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

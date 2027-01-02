import { useEffect, useRef, useState } from 'react'
import CampoTags from '../../components/CampoTags'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Carregando } from '../../components/Comuns'
import { Estrela } from '../../components/Icones'
import JanelaEscolha from '../../components/JanelaEscolha'
import CampoImagem, { prepararImagem } from '../../components/CampoImagem'
import { CATEGORIAS, TAGS_TRIADE, TIPOS, TIPOS_BESTIARIO, TIPO_NOVO, doBestiario, usaCamposEntidade } from '../../lib/dados'
import { enviarImagem, slugLivre, supabase } from '../../lib/supabase'

const VAZIO = {
  nome: '', slug: '', tipo: 'escolhido', epiteto: '', resumo: '', historia: '',
  jogador: '', especie: '', academia: '', origem: '', afiliacao: '', idade: '', pronomes: '', genero: '', sexualidade: '', tempo_vida: '', alimentacao: '', categorias: [], surgidos_pelo: '', conceito: '', funcao: '', criado_por: '',
  imagem_url: '', imagens: [], publico: true, ordem: 0,
}

export default function EditarPersonagem() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const tipoInicial = TIPOS[params.get('tipo')] ? params.get('tipo') : 'escolhido'
  const [p, setP] = useState({ ...VAZIO, tipo: tipoInicial })
  const [sugestoesCategorias, setSugestoesCategorias] = useState([])
  const [carregando, setCarregando] = useState(!novo)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState(null)
  const [opcoesTag, setOpcoesTag] = useState([]) // criaturas e entidades do Bestiário
  const [tags, setTags] = useState([]) // ids das tags desta ficha
  const [retrato, setRetrato] = useState({ url: '', original: null, ajuste: null, alterado: false })
  const [opcoesCronica, setOpcoesCronica] = useState([])
  const [cronicas, setCronicas] = useState([]) // ids das crônicas em que aparece
  const [opcoesPessoa, setOpcoesPessoa] = useState([]) // Escolhidos e personagens
  const [vinculos, setVinculos] = useState([]) // [{ outro, relacao }]
  const vinculosAntes = useRef([]) // [{ id, outro, relacao }] como estão no banco
  const inputRetrato = useRef()
  const inputGaleria = useRef()

  useEffect(() => {
    supabase.from('personagens').select('id, nome, tipo, imagem_url, resumo, epiteto').in('tipo', TIPOS_BESTIARIO).order('nome')
      .then(({ data }) => setOpcoesTag(data || []))
    supabase.from('cronicas').select('id, titulo, categoria, resumo, capa_url').order('titulo')
      .then(({ data }) => setOpcoesCronica(data || []))
    supabase.from('personagens').select('id, nome, tipo, imagem_url, resumo, epiteto').in('tipo', ['escolhido', 'personagem']).order('nome')
      .then(({ data }) => setOpcoesPessoa((data || []).filter((x) => x.id !== id)))
    supabase.from('personagens').select('categorias').in('tipo', TIPOS_BESTIARIO)
      .then(({ data }) => setSugestoesCategorias([...new Set((data || []).flatMap((x) => x.categorias || []))].sort((a, b) => a.localeCompare(b))))
    if (novo) return
    supabase.from('personagem_tags').select('tag_id').eq('personagem_id', id).then(({ data }) => setTags((data || []).map((x) => x.tag_id)))
    supabase.from('cronica_personagens').select('cronica_id').eq('personagem_id', id).then(({ data }) => setCronicas((data || []).map((x) => x.cronica_id)))
    supabase.from('personagem_vinculos').select('id, de_id, para_id, relacao').or(`de_id.eq.${id},para_id.eq.${id}`).order('created_at')
      .then(({ data }) => {
        const lista = (data || []).map((v) => ({ id: v.id, outro: v.de_id === id ? v.para_id : v.de_id, relacao: v.relacao || '' }))
        vinculosAntes.current = lista
        setVinculos(lista.map(({ outro, relacao }) => ({ outro, relacao })))
      })
  }, [id, novo])

  useEffect(() => {
    if (novo) return
    supabase.from('personagens').select('*').eq('id', id).single().then(({ data }) => {
      if (data) {
        setP({ ...VAZIO, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? VAZIO[k] ?? ''])) })
        setRetrato({ url: data.imagem_url || '', original: data.imagem_original, ajuste: data.imagem_ajuste, alterado: false })
      }
      setCarregando(false)
    })
  }, [id, novo])

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setP((atual) => {
      const prox = { ...atual, [campo]: valor }
      return prox
    })
  }

  async function adicionarArtes(arqs) {
    arqs = arqs.filter((a) => a?.type?.startsWith('image/')); if (!arqs.length) return
    setEnviando(true); setMsg(null)
    try {
      const urls = await Promise.all(arqs.map((a) => enviarImagem(a, 'galeria')))
      setP((a) => ({ ...a, imagens: [...(a.imagens || []), ...urls] }))
    } catch (err) { setMsg({ erro: true, texto: 'Não foi possível enviar: ' + err.message }) }
    setEnviando(false)
  }

  async function enviarGaleria(e) {
    await adicionarArtes([...(e.target.files || [])])
    e.target.value = ''
  }

  // Ctrl+V com o mouse sobre as artes extras (ou com elas selecionadas) vai para lá, não para o retrato
  const zonaArtes = useRef(null)
  const sobreArtes = useRef(false)
  const [soltandoArtes, setSoltandoArtes] = useState(false)
  useEffect(() => {
    const colar = (e) => {
      const zona = zonaArtes.current
      if (!zona || !(sobreArtes.current || zona.contains(document.activeElement))) return
      const arqs = []
      for (const item of e.clipboardData?.items || []) if (item.kind === 'file' && item.type.startsWith('image/')) arqs.push(item.getAsFile())
      if (!arqs.length) return
      e.preventDefault(); e.stopImmediatePropagation()
      adicionarArtes(arqs)
    }
    document.addEventListener('paste', colar, true)
    return () => document.removeEventListener('paste', colar, true)
  })

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setMsg(null)
    const { id: _id, created_at, updated_at, cronica_personagens, ...campos } = p
    let img
    try {
      img = await prepararImagem(retrato, { pasta: 'personagens', aspecto: 3 / 4, larguraMax: 1200 })
    } catch (err) {
      setSalvando(false)
      return setMsg({ erro: true, texto: 'Não foi possível preparar o retrato: ' + err.message })
    }
    const dados = {
      ...campos,
      imagem_url: img.url, imagem_original: img.original, imagem_ajuste: img.ajuste,
      // o endereço da página é criado sozinho a partir do nome e não muda depois
      slug: (!novo && campos.slug) ? campos.slug : await slugLivre('personagens', campos.nome, novo ? null : id),
      ordem: Number(campos.ordem) || 0,
      // a parte da Tríade só vale para fichas da Tríade
      categorias: (campos.categorias || []).filter((c) => campos.tipo === 'triade' || !TAGS_TRIADE.includes(c)),
      // "criado por" é usado por entidades (texto livre) e pela Tríade (Humanos ou Deuses); as outras divisões não têm
      criado_por: ['entidade', 'triade'].includes(campos.tipo) ? campos.criado_por : null,
      // a Entidade que criou o deus
      entidade_id: campos.tipo === 'deus' ? campos.entidade_id || null : null,
    }
    // campos de texto vazios viram null
    for (const k of Object.keys(dados)) if (dados[k] === '') dados[k] = null
    dados.nome = campos.nome

    const { data, error } = novo
      ? await supabase.from('personagens').insert(dados).select('id').single()
      : await supabase.from('personagens').update(dados).eq('id', id).select('id').single()
    setSalvando(false)
    if (error) {
      const texto = error.code === '23505' ? 'Já existe outra ficha com esse nome. Tente salvar de novo.' : error.message
      return setMsg({ erro: true, texto })
    }
    // tags: só Escolhidos e personagens carregam tags
    const pid = data.id
    const usar = ['escolhido', 'personagem'].includes(dados.tipo) ? tags : []
    const { data: atuais } = await supabase.from('personagem_tags').select('tag_id').eq('personagem_id', pid)
    const antes = (atuais || []).map((x) => x.tag_id)
    const tirar = antes.filter((x) => !usar.includes(x))
    const por = usar.filter((x) => !antes.includes(x))
    if (tirar.length) await supabase.from('personagem_tags').delete().eq('personagem_id', pid).in('tag_id', tirar)
    if (por.length) {
      const { error: e2 } = await supabase.from('personagem_tags').insert(por.map((tag_id) => ({ personagem_id: pid, tag_id })))
      if (e2) return setMsg({ erro: true, texto: 'A ficha foi salva, mas as tags não: ' + e2.message })
    }
    // crônicas em que aparece
    const { data: cronAtuais } = await supabase.from('cronica_personagens').select('cronica_id').eq('personagem_id', pid)
    const cronAntes = (cronAtuais || []).map((x) => x.cronica_id)
    const cronTirar = cronAntes.filter((x) => !cronicas.includes(x))
    const cronPor = cronicas.filter((x) => !cronAntes.includes(x))
    if (cronTirar.length) await supabase.from('cronica_personagens').delete().eq('personagem_id', pid).in('cronica_id', cronTirar)
    if (cronPor.length) {
      const { error: e3 } = await supabase.from('cronica_personagens').insert(cronPor.map((cronica_id) => ({ cronica_id, personagem_id: pid })))
      if (e3) return setMsg({ erro: true, texto: 'A ficha foi salva, mas as crônicas não: ' + e3.message })
    }
    // vínculos com outros personagens
    const antesV = vinculosAntes.current
    const sairam = antesV.filter((v) => !vinculos.some((n) => n.outro === v.outro))
    if (sairam.length) await supabase.from('personagem_vinculos').delete().in('id', sairam.map((v) => v.id))
    for (const v of vinculos) {
      const velho = antesV.find((x) => x.outro === v.outro)
      const relacao = v.relacao.trim() || null
      if (!velho) {
        const { error: e4 } = await supabase.from('personagem_vinculos').insert({ de_id: pid, para_id: v.outro, relacao })
        if (e4 && e4.code !== '23505') return setMsg({ erro: true, texto: 'A ficha foi salva, mas os vínculos não: ' + e4.message })
      } else if ((velho.relacao || null) !== relacao) {
        await supabase.from('personagem_vinculos').update({ relacao }).eq('id', velho.id)
      }
    }
    const { data: vNovos } = await supabase.from('personagem_vinculos').select('id, de_id, para_id, relacao').or(`de_id.eq.${pid},para_id.eq.${pid}`)
    vinculosAntes.current = (vNovos || []).map((v) => ({ id: v.id, outro: v.de_id === pid ? v.para_id : v.de_id, relacao: v.relacao || '' }))
    // depois de salvar, vai direto para a ficha
    navegar(`/personagem/${dados.slug}`)
  }

  async function excluir() {
    if (!window.confirm(`Excluir "${p.nome}" para sempre? Isso não pode ser desfeito.`)) return
    const { error } = await supabase.from('personagens').delete().eq('id', id)
    if (error) return setMsg({ erro: true, texto: error.message })
    navegar('/admin')
  }

  const ehFicha = ['escolhido', 'personagem'].includes(p.tipo)

  if (carregando) return <Carregando />

  return (
    <div className="container painel">
      <div className="painel-topo">
        <div>
          <Link to="/admin" className="sobretitulo" style={{ textDecoration: 'none' }}>← Painel</Link>
          <h2 style={{ margin: 0 }}>{novo ? TIPO_NOVO[p.tipo] : p.nome || 'Editar personagem'}</h2>
        </div>
        {!novo && <Link to={`/personagem/${p.slug}`} className="botao secundario">Ver página</Link>}
      </div>

      {msg && <div className={`aviso ${msg.erro ? '' : 'ok'}`}>{msg.texto}</div>}

      <form className="cartao-form" onSubmit={salvar}>
        <div className="form-grade">
          <div>
            <CampoImagem rotulo="Retrato" valor={retrato} onMudar={setRetrato} aspecto={3 / 4} pasta="personagens" colarNaPagina />

            <div
              className={'campo zona-artes' + (soltandoArtes ? ' soltando' : '')}
              ref={zonaArtes} tabIndex={-1}
              onMouseEnter={() => { sobreArtes.current = true }}
              onMouseLeave={() => { sobreArtes.current = false }}
              onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); setSoltandoArtes(true) }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSoltandoArtes(false) }}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setSoltandoArtes(false); adicionarArtes([...(e.dataTransfer?.files || [])]) }}
            >
              <label>Artes extras</label>
              <small>Outras artes, referências, versões. Com o mouse aqui, cole com Ctrl+V ou arraste as imagens.</small>
              <button type="button" className="botao pequeno secundario" onClick={() => inputGaleria.current.click()} disabled={enviando}>
                {enviando ? 'Enviando…' : '+ Adicionar imagens'}
              </button>
              <input ref={inputGaleria} type="file" accept="image/*" multiple hidden onChange={enviarGaleria} />
              {p.imagens?.length > 0 && (
                <div className="miniaturas">
                  {p.imagens.map((url) => (
                    <div key={url}>
                      <img src={url} alt="" />
                      <button type="button" aria-label="Remover" onClick={() => setP((a) => ({ ...a, imagens: a.imagens.filter((u) => u !== url) }))}>×</button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <label className="chave">
              <input type="checkbox" checked={p.publico} onChange={mudar('publico')} />
              {p.publico ? 'Público' : 'Privado (só admins veem)'}
            </label>
          </div>

          <div>
            <div className="linha-campos">
              <div className="campo">
                <label htmlFor="nome">Nome *</label>
                <input id="nome" required value={p.nome} onChange={mudar('nome')} />
              </div>
              <div className="campo">
                <label htmlFor="tipo">Categoria</label>
                <select id="tipo" value={p.tipo} onChange={mudar('tipo')}>
                  {ehFicha ? (
                    <>
                      <option value="escolhido">Escolhido (jogado por alguém da mesa)</option>
                      <option value="personagem">Personagem (do mestre)</option>
                    </>
                  ) : (
                    <>
                      {TIPOS_BESTIARIO.map((tp) => <option key={tp} value={tp}>{TIPOS[tp]}</option>)}
                    </>
                  )}
                </select>
              </div>
            </div>
            {!ehFicha && <p className="suave" style={{ marginTop: -6 }}>As fichas do Bestiário (criaturas, entidades e Tríade) viram tags que você pode pôr nas fichas dos Escolhidos e personagens.</p>}
            {p.tipo === 'triade' && (
              <div className="campo">
                <span className="rotulo-campo" id="parte-triade">Parte da Tríade</span>
                <div className="escolha-triade" role="radiogroup" aria-labelledby="parte-triade">
                  {TAGS_TRIADE.map((t) => {
                    const ativa = (p.categorias || []).includes(t)
                    return (
                      <button type="button" key={t} role="radio" aria-checked={ativa} className={`opcao-triade ${ativa ? 'ativa' : ''}`}
                        onClick={() => setP((a) => ({ ...a, categorias: [...(ativa ? [] : [t]), ...(a.categorias || []).filter((c) => !TAGS_TRIADE.includes(c))] }))}>
                        {t}
                      </button>
                    )
                  })}
                </div>
                <small>Funciona como tag: aparece na ficha e dá para pesquisar por ela no Bestiário. Toque de novo para desmarcar.</small>
              </div>
            )}
            {p.tipo === 'triade' && (
              <div className="campo">
                <span className="rotulo-campo" id="criado-triade">Criado por</span>
                <div className="escolha-triade" role="radiogroup" aria-labelledby="criado-triade">
                  {['Humanos', 'Deuses'].map((q) => {
                    const ativa = p.criado_por === q
                    return (
                      <button type="button" key={q} role="radio" aria-checked={ativa} className={`opcao-triade ${ativa ? 'ativa' : ''}`}
                        onClick={() => setP((a) => ({ ...a, criado_por: ativa ? '' : q }))}>
                        {q}
                      </button>
                    )
                  })}
                </div>
                <small>Toque de novo para desmarcar.</small>
              </div>
            )}
            {!ehFicha && (
              <div className="campo">
                <label htmlFor="categorias">Tags</label>
                <CampoTags id="categorias"
                  valor={(p.categorias || []).filter((c) => p.tipo !== 'triade' || !TAGS_TRIADE.includes(c))}
                  onMudar={(v) => setP((a) => ({ ...a, categorias: [...(a.tipo === 'triade' ? (a.categorias || []).filter((c) => TAGS_TRIADE.includes(c)) : []), ...v.filter((c) => a.tipo !== 'triade' || !TAGS_TRIADE.includes(c))] }))}
                  sugestoes={sugestoesCategorias.filter((c) => !TAGS_TRIADE.includes(c))} placeholder="Ex.: Demônio, e aperte Enter" />
                <small>Agrupam fichas do Bestiário diferentes entre si (ex.: vários tipos de demônio). Dá para pesquisar por elas no Bestiário.</small>
              </div>
            )}
            <div className="escolhas-linha">
              {ehFicha && (
                <JanelaEscolha
                  rotulo="Tags do Bestiário" titulo="Tags do Bestiário" ajuda="O que este personagem é."
                  busca="Pesquisar criatura ou entidade" botaoVazio="+ Escolher tags" botaoCheio="Mudar tags"
                  opcoes={opcoesTag.map((o) => ({ id: o.id, nome: o.nome, imagem: o.imagem_url, resumo: o.resumo || o.epiteto, etiqueta: TIPOS[o.tipo] }))}
                  marcadas={tags} onMudar={setTags}
                  vazio={<>Nenhuma criatura ou entidade ainda. <Link to="/admin/personagem/novo?tipo=criatura">Criar uma no Bestiário</Link>.</>}
                />
              )}
              <JanelaEscolha
                rotulo="Crônicas" titulo="Crônicas em que aparece" ajuda="Histórias, rascunhos e sessões."
                busca="Pesquisar crônica" botaoVazio="+ Escolher crônicas" botaoCheio="Mudar crônicas"
                opcoes={opcoesCronica.map((c) => ({ id: c.id, nome: c.titulo, imagem: c.capa_url, resumo: c.resumo, etiqueta: CATEGORIAS[c.categoria] || c.categoria }))}
                marcadas={cronicas} onMudar={setCronicas}
                vazio="Nenhuma crônica escrita ainda."
              />
              <JanelaEscolha
                rotulo="Vínculos"
                titulo={ehFicha ? 'Vincular a Escolhidos e personagens' : 'Vincular a criaturas e entidades'}
                ajuda={ehFicha ? 'Com quem tem ligação.' : 'Outras criaturas e entidades ligadas a esta.'}
                busca={ehFicha ? 'Pesquisar Escolhido ou personagem' : 'Pesquisar criatura ou entidade'}
                botaoVazio={ehFicha ? '+ Vincular personagens' : '+ Vincular criaturas'} botaoCheio="Mudar vínculos"
                opcoes={(ehFicha ? opcoesPessoa : opcoesTag.filter((o) => o.id !== id))
                  .map((o) => ({ id: o.id, nome: o.nome, imagem: o.imagem_url, resumo: o.resumo || o.epiteto, etiqueta: TIPOS[o.tipo] }))}
                marcadas={vinculos.map((v) => v.outro)}
                onMudar={(ids) => setVinculos((atual) => ids.map((outro) => atual.find((v) => v.outro === outro) || { outro, relacao: '' }))}
                vazio={ehFicha ? 'Nenhum outro Escolhido ou personagem ainda.' : 'Nenhuma outra criatura ou entidade ainda.'}
                escolhidasEm={(escolhidas, tirar) => escolhidas.length > 0 && (
                  <ul className="vinculos-escolhidos">
                    {escolhidas.map((o) => {
                      const v = vinculos.find((x) => x.outro === o.id)
                      return (
                        <li key={o.id}>
                          <span className="vinculo-foto">{o.imagem ? <img src={o.imagem} alt="" /> : <Estrela tamanho={14} />}</span>
                          <span className="vinculo-texto">
                            <strong>{o.nome}</strong>
                            <input placeholder="Relação (ex.: irmã, rival)" value={v?.relacao || ''} aria-label={`Relação com ${o.nome}`}
                              onChange={(e) => setVinculos((atual) => atual.map((x) => (x.outro === o.id ? { ...x, relacao: e.target.value } : x)))} />
                          </span>
                          <button type="button" className="tag-tirar" onClick={() => tirar(o.id)} aria-label={`Tirar o vínculo com ${o.nome}`}>×</button>
                        </li>
                      )
                    })}
                  </ul>
                )}
              />
            </div>
            <div className="campo">
              <label htmlFor="epiteto">Epíteto / título</label>
              <input id="epiteto" placeholder="Ex.: A Guardiã de Lisboa" value={p.epiteto} onChange={mudar('epiteto')} />
            </div>
            {p.tipo === 'escolhido' && (
              <div className="campo">
                <label htmlFor="jogador">Jogador</label>
                <input id="jogador" placeholder="Quem joga com este personagem" value={p.jogador} onChange={mudar('jogador')} />
              </div>
            )}
            {doBestiario(p.tipo) && !usaCamposEntidade(p.tipo) ? (
              <div className="linha-campos">
                <div className="campo"><label htmlFor="origem">Origem</label><input id="origem" placeholder="Onde vive, de onde vem…" value={p.origem} onChange={mudar('origem')} /></div>
                <div className="campo"><label htmlFor="tempo_vida">Tempo médio de vida</label><input id="tempo_vida" placeholder="Ex.: 300 anos" value={p.tempo_vida} onChange={mudar('tempo_vida')} /></div>
                <div className="campo"><label htmlFor="alimentacao">Se alimenta de</label><input id="alimentacao" placeholder="Ex.: sangue, sonhos, frutas silvestres" value={p.alimentacao} onChange={mudar('alimentacao')} /></div>
                <div className="campo"><label htmlFor="surgidos_pelo">Surgidos pelo</label><input id="surgidos_pelo" placeholder="Ex.: desejo de Vesperos" value={p.surgidos_pelo} onChange={mudar('surgidos_pelo')} /></div>
              </div>
            ) : usaCamposEntidade(p.tipo) ? (
              <div className="linha-campos">
                <div className="campo"><label htmlFor="origem">Origem</label><input id="origem" placeholder="De onde vem…" value={p.origem} onChange={mudar('origem')} /></div>
                <div className="campo"><label htmlFor="conceito">Conceito</label><input id="conceito" placeholder="Ex.: a luz que guia os perdidos" value={p.conceito} onChange={mudar('conceito')} /></div>
                <div className="campo"><label htmlFor="funcao">Função</label><input id="funcao" placeholder="Ex.: rege o universo de Neveris" value={p.funcao} onChange={mudar('funcao')} /></div>
                {p.tipo === 'deus' ? (
                  <div className="campo">
                    <label htmlFor="entidade_id">Criado pela Entidade</label>
                    <select id="entidade_id" value={p.entidade_id || ''} onChange={mudar('entidade_id')}>
                      <option value="">Escolha a Entidade…</option>
                      {opcoesTag.filter((o) => o.tipo === 'entidade').map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                    </select>
                    {!opcoesTag.some((o) => o.tipo === 'entidade') && <small>Nenhuma Entidade criada ainda. <Link to="/admin/personagem/novo?tipo=entidade">Criar uma</Link>.</small>}
                  </div>
                ) : (
                  <div className="campo"><label htmlFor="criado_por">Criado por</label><input id="criado_por" placeholder="Ex.: o desejo dos idealizadores" value={p.criado_por} onChange={mudar('criado_por')} /></div>
                )}
              </div>
            ) : (
              <div className="linha-campos">
                <div className="campo"><label htmlFor="academia">Academia</label><input id="academia" value={p.academia} onChange={mudar('academia')} /></div>
                <div className="campo"><label htmlFor="origem">Origem</label><input id="origem" placeholder="Cidade, país…" value={p.origem} onChange={mudar('origem')} /></div>
                <div className="campo"><label htmlFor="idade">Idade</label><input id="idade" value={p.idade} onChange={mudar('idade')} /></div>
                <div className="campo"><label htmlFor="pronomes">Pronomes</label><input id="pronomes" value={p.pronomes} onChange={mudar('pronomes')} /></div>
                <div className="campo"><label htmlFor="genero">Gênero</label><input id="genero" value={p.genero} onChange={mudar('genero')} /></div>
                <div className="campo"><label htmlFor="sexualidade">Sexualidade</label><input id="sexualidade" value={p.sexualidade} onChange={mudar('sexualidade')} /></div>
              </div>
            )}
            <div className="campo">
              <label htmlFor="resumo">Resumo</label>
              <textarea id="resumo" style={{ minHeight: 90 }} placeholder="Uma ou duas frases que apresentam o personagem." value={p.resumo} onChange={mudar('resumo')} />
            </div>
            <div className="campo">
              <label htmlFor="historia">História</label>
              <small>Dá para usar formatação: **negrito**, *itálico*, ## Subtítulo, &gt; citação, --- para separar cenas.</small>
              <textarea id="historia" className="longo" value={p.historia} onChange={mudar('historia')} />
            </div>
          </div>
        </div>

        <div className="acoes-form">
          {!novo ? <button type="button" className="botao perigo" onClick={excluir}>Excluir</button> : <span />}
          <button className="botao" disabled={salvando || enviando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}

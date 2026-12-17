import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Carregando } from '../../components/Comuns'
import { Estrela } from '../../components/Icones'
import { TIPOS } from '../../lib/dados'
import { criarSlug, enviarImagem, supabase } from '../../lib/supabase'

const VAZIO = {
  nome: '', slug: '', tipo: 'escolhido', epiteto: '', resumo: '', historia: '',
  jogador: '', especie: '', academia: '', origem: '', afiliacao: '', idade: '', pronomes: '', genero: '', sexualidade: '',
  imagem_url: '', imagens: [], publico: true, ordem: 0,
}

export default function EditarPersonagem() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const tipoInicial = TIPOS[params.get('tipo')] ? params.get('tipo') : 'escolhido'
  const [p, setP] = useState({ ...VAZIO, tipo: tipoInicial })
  const [carregando, setCarregando] = useState(!novo)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState(null)
  const [opcoesTag, setOpcoesTag] = useState([]) // criaturas e entidades do Bestiário
  const [tags, setTags] = useState([]) // ids das tags desta ficha
  const [buscaTag, setBuscaTag] = useState('')
  const slugManual = useRef(!novo)
  const inputRetrato = useRef()
  const inputGaleria = useRef()

  useEffect(() => {
    supabase.from('personagens').select('id, nome, tipo, imagem_url').in('tipo', ['criatura', 'entidade']).order('nome')
      .then(({ data }) => setOpcoesTag(data || []))
    if (!novo) supabase.from('personagem_tags').select('tag_id').eq('personagem_id', id).then(({ data }) => setTags((data || []).map((x) => x.tag_id)))
  }, [id, novo])

  useEffect(() => {
    if (novo) return
    supabase.from('personagens').select('*').eq('id', id).single().then(({ data }) => {
      if (data) setP({ ...VAZIO, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? VAZIO[k] ?? ''])) })
      setCarregando(false)
    })
  }, [id, novo])

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setP((atual) => {
      const prox = { ...atual, [campo]: valor }
      if (campo === 'nome' && !slugManual.current) prox.slug = criarSlug(valor)
      return prox
    })
  }

  async function enviarRetrato(e) {
    const arq = e.target.files?.[0]; if (!arq) return
    setEnviando(true); setMsg(null)
    try { const url = await enviarImagem(arq, 'personagens'); setP((a) => ({ ...a, imagem_url: url })) }
    catch (err) { setMsg({ erro: true, texto: 'Não foi possível enviar a imagem: ' + err.message }) }
    setEnviando(false); e.target.value = ''
  }

  async function enviarGaleria(e) {
    const arqs = [...(e.target.files || [])]; if (!arqs.length) return
    setEnviando(true); setMsg(null)
    try {
      const urls = await Promise.all(arqs.map((a) => enviarImagem(a, 'galeria')))
      setP((a) => ({ ...a, imagens: [...(a.imagens || []), ...urls] }))
    } catch (err) { setMsg({ erro: true, texto: 'Não foi possível enviar: ' + err.message }) }
    setEnviando(false); e.target.value = ''
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setMsg(null)
    const { id: _id, created_at, updated_at, cronica_personagens, ...campos } = p
    const dados = {
      ...campos,
      slug: campos.slug || criarSlug(campos.nome),
      ordem: Number(campos.ordem) || 0,
    }
    // campos de texto vazios viram null
    for (const k of Object.keys(dados)) if (dados[k] === '') dados[k] = null
    dados.nome = campos.nome

    const { data, error } = novo
      ? await supabase.from('personagens').insert(dados).select('id').single()
      : await supabase.from('personagens').update(dados).eq('id', id).select('id').single()
    setSalvando(false)
    if (error) {
      const texto = error.code === '23505' ? 'Já existe um personagem com esse endereço (slug). Troque o slug.' : error.message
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
    setMsg({ texto: 'Salvo!' })
    if (novo) navegar(`/admin/personagem/${data.id}`, { replace: true })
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
          <h2 style={{ margin: 0 }}>{novo ? ({ escolhido: 'Novo Escolhido', personagem: 'Novo personagem', criatura: 'Nova criatura', entidade: 'Nova entidade' }[p.tipo]) : p.nome || 'Editar personagem'}</h2>
        </div>
        {!novo && <Link to={`/personagem/${p.slug}`} className="botao secundario">Ver página</Link>}
      </div>

      {msg && <div className={`aviso ${msg.erro ? '' : 'ok'}`}>{msg.texto}</div>}

      <form className="cartao-form" onSubmit={salvar}>
        <div className="form-grade">
          <div>
            <div className="campo">
              <label>Retrato</label>
              <button type="button" className="envio-imagem" onClick={() => inputRetrato.current.click()}>
                {p.imagem_url ? <img src={p.imagem_url} alt="" /> :
                  <span><Estrela tamanho={28} style={{ margin: '0 auto 8px', color: 'var(--brilho)' }} />
                    {enviando ? 'Enviando…' : 'Clique para enviar a imagem'}</span>}
              </button>
              <input ref={inputRetrato} type="file" accept="image/*" hidden onChange={enviarRetrato} />
              {p.imagem_url && <button type="button" className="botao pequeno secundario" onClick={() => setP((a) => ({ ...a, imagem_url: '' }))}>Remover retrato</button>}
            </div>

            <div className="campo">
              <label>Artes extras</label>
              <small>Outras artes, referências, versões.</small>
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
                <label>Onde aparece</label>
                <div className="filtros" style={{ justifyContent: 'flex-start', margin: 0 }}>
                  <button type="button" className={`filtro ${ehFicha ? 'ativo' : ''}`}
                    onClick={() => setP((a) => ({ ...a, tipo: ['escolhido', 'personagem'].includes(a.tipo) ? a.tipo : 'escolhido' }))}>Escolhidos</button>
                  <button type="button" className={`filtro ${!ehFicha ? 'ativo' : ''}`}
                    onClick={() => setP((a) => ({ ...a, tipo: ['criatura', 'entidade'].includes(a.tipo) ? a.tipo : 'criatura' }))}>Bestiário</button>
                </div>
              </div>
            </div>
            <div className="campo">
              <label htmlFor="tipo">{ehFicha ? 'Categoria em Escolhidos' : 'Categoria no Bestiário'}</label>
              <select id="tipo" value={p.tipo} onChange={mudar('tipo')}>
                {ehFicha ? (
                  <>
                    <option value="escolhido">Escolhido (jogado por alguém da mesa)</option>
                    <option value="personagem">Personagem (do mestre)</option>
                  </>
                ) : (
                  <>
                    <option value="criatura">Criatura</option>
                    <option value="entidade">Entidade</option>
                  </>
                )}
              </select>
              {!ehFicha && <small>Criaturas e entidades viram tags que você pode pôr nas fichas dos Escolhidos e personagens.</small>}
            </div>
            {ehFicha && (
              <div className="campo">
                <label>Tags do Bestiário</label>
                <small>Marque o que este personagem é. Ex.: a Calista tem a tag Kitsune.</small>
                {opcoesTag.length === 0 ? (
                  <p className="suave" style={{ margin: '6px 0 0' }}>
                    Nenhuma criatura ou entidade ainda. <Link to="/admin/personagem/novo?tipo=criatura">Criar uma no Bestiário</Link>.
                  </p>
                ) : (
                  <>
                    {opcoesTag.length > 12 && (
                      <input type="search" placeholder="Procurar tag" value={buscaTag} onChange={(e) => setBuscaTag(e.target.value)} aria-label="Procurar tag" style={{ marginTop: 6 }} />
                    )}
                    <div className="tags-escolha">
                      {opcoesTag
                        .filter((o) => tags.includes(o.id) || !buscaTag.trim() || o.nome.toLowerCase().includes(buscaTag.trim().toLowerCase()))
                        .map((o) => {
                          const marcada = tags.includes(o.id)
                          return (
                            <button key={o.id} type="button" className={`tag ${marcada ? 'ativa' : ''}`} aria-pressed={marcada}
                              onClick={() => setTags((x) => (marcada ? x.filter((y) => y !== o.id) : [...x, o.id]))}>
                              {marcada ? '✓ ' : '+ '}{o.nome}
                            </button>
                          )
                        })}
                    </div>
                  </>
                )}
              </div>
            )}
            <div className="linha-campos">
              <div className="campo">
                <label htmlFor="epiteto">Epíteto / título</label>
                <input id="epiteto" placeholder="Ex.: A Guardiã de Lisboa" value={p.epiteto} onChange={mudar('epiteto')} />
              </div>
              <div className="campo">
                <label htmlFor="slug">Endereço (slug)</label>
                <input id="slug" value={p.slug} onChange={(e) => { slugManual.current = true; mudar('slug')(e) }} />
                <small>#/personagem/{p.slug || '…'}</small>
              </div>
            </div>
            {p.tipo === 'escolhido' && (
              <div className="campo">
                <label htmlFor="jogador">Jogador</label>
                <input id="jogador" placeholder="Quem joga com este personagem" value={p.jogador} onChange={mudar('jogador')} />
              </div>
            )}
            <div className="linha-campos">
              <div className="campo"><label htmlFor="especie">Espécie</label><input id="especie" value={p.especie} onChange={mudar('especie')} /></div>
              <div className="campo"><label htmlFor="academia">Academia</label><input id="academia" value={p.academia} onChange={mudar('academia')} /></div>
              <div className="campo"><label htmlFor="origem">Origem</label><input id="origem" placeholder="Cidade, país…" value={p.origem} onChange={mudar('origem')} /></div>
              <div className="campo"><label htmlFor="afiliacao">Afiliação</label><input id="afiliacao" value={p.afiliacao} onChange={mudar('afiliacao')} /></div>
              <div className="campo"><label htmlFor="idade">Idade</label><input id="idade" value={p.idade} onChange={mudar('idade')} /></div>
              <div className="campo"><label htmlFor="pronomes">Pronomes</label><input id="pronomes" value={p.pronomes} onChange={mudar('pronomes')} /></div>
              <div className="campo"><label htmlFor="genero">Gênero</label><input id="genero" value={p.genero} onChange={mudar('genero')} /></div>
              <div className="campo"><label htmlFor="sexualidade">Sexualidade</label><input id="sexualidade" value={p.sexualidade} onChange={mudar('sexualidade')} /></div>
            </div>
            <div className="campo">
              <label htmlFor="resumo">Resumo</label>
              <textarea id="resumo" style={{ minHeight: 90 }} placeholder="Uma ou duas frases que apresentam o personagem." value={p.resumo} onChange={mudar('resumo')} />
            </div>
            <div className="campo">
              <label htmlFor="historia">História</label>
              <small>Dá para usar formatação: **negrito**, *itálico*, ## Subtítulo, &gt; citação, --- para separar cenas.</small>
              <textarea id="historia" className="longo" value={p.historia} onChange={mudar('historia')} />
            </div>
            <div className="campo" style={{ maxWidth: 200 }}>
              <label htmlFor="ordem">Ordem na lista</label>
              <input id="ordem" type="number" value={p.ordem} onChange={mudar('ordem')} />
              <small>Menor aparece primeiro.</small>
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

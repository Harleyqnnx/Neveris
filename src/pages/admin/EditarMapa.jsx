import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Carregando } from '../../components/Comuns'
import { Mapa as IconeMapa } from '../../components/Icones'
import { enviarImagem, slugLivre, supabase } from '../../lib/supabase'

const VAZIO = { titulo: '', slug: '', regiao: '', descricao: '', imagem_url: '', publico: true, ordem: 0 }

export default function EditarMapa() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navegar = useNavigate()
  const [m, setM] = useState(VAZIO)
  const [regioes, setRegioes] = useState([])
  const [carregando, setCarregando] = useState(!novo)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState(null)
  const inputImagem = useRef()
  const [historias, setHistorias] = useState([])
  const [ligadas, setLigadas] = useState([])

  useEffect(() => {
    supabase.from('mapas').select('regiao').then(({ data }) =>
      setRegioes([...new Set((data || []).map((r) => r.regiao).filter(Boolean))].sort()))
    supabase.from('cronicas').select('id, titulo').eq('categoria', 'historia').order('titulo').then(({ data }) => setHistorias(data || []))
    if (novo) return
    supabase.from('cronica_mapas').select('cronica_id').eq('mapa_id', id).then(({ data }) => setLigadas((data || []).map((x) => x.cronica_id)))
    supabase.from('mapas').select('*').eq('id', id).single().then(({ data }) => {
      if (data) setM({ ...VAZIO, ...Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v ?? VAZIO[k] ?? ''])) })
      setCarregando(false)
    })
  }, [id, novo])

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setM((a) => {
      const prox = { ...a, [campo]: valor }
      return prox
    })
  }

  async function enviar(e) {
    const arq = e.target.files?.[0]; if (!arq) return
    if (arq.size > 25 * 1024 * 1024) { setMsg({ erro: true, texto: 'A imagem passa de 25 MB. Exporte numa resolução menor ou em JPG/WebP.' }); return }
    setEnviando(true); setMsg(null)
    try { const url = await enviarImagem(arq, 'mapas'); setM((a) => ({ ...a, imagem_url: url })) }
    catch (err) { setMsg({ erro: true, texto: 'Não foi possível enviar a imagem: ' + err.message }) }
    setEnviando(false); e.target.value = ''
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setMsg(null)
    const dados = {
      titulo: m.titulo, slug: (!novo && m.slug) ? m.slug : await slugLivre('mapas', m.titulo, novo ? null : id), regiao: m.regiao.trim() || null,
      descricao: m.descricao || null, imagem_url: m.imagem_url || null, publico: m.publico, ordem: Number(m.ordem) || 0,
    }
    const { data, error } = novo
      ? await supabase.from('mapas').insert(dados).select('id').single()
      : await supabase.from('mapas').update(dados).eq('id', id).select('id').single()
    setSalvando(false)
    if (error) return setMsg({ erro: true, texto: error.code === '23505' ? 'Já existe outro mapa com esse nome. Tente salvar de novo.' : error.message })
    // histórias em que o mapa aparece
    const { data: atuais } = await supabase.from('cronica_mapas').select('cronica_id').eq('mapa_id', data.id)
    const antes = (atuais || []).map((x) => x.cronica_id)
    const tirar = antes.filter((x) => !ligadas.includes(x))
    const por = ligadas.filter((x) => !antes.includes(x))
    if (tirar.length) await supabase.from('cronica_mapas').delete().eq('mapa_id', data.id).in('cronica_id', tirar)
    if (por.length) {
      const { error: e2 } = await supabase.from('cronica_mapas').insert(por.map((cronica_id) => ({ cronica_id, mapa_id: data.id })))
      if (e2) return setMsg({ erro: true, texto: 'O mapa foi salvo, mas as histórias não: ' + e2.message })
    }
    setMsg({ texto: 'Salvo!' })
    if (novo) navegar(`/admin/mapa/${data.id}`, { replace: true })
  }

  async function excluir() {
    if (!window.confirm(`Excluir o mapa "${m.titulo}" para sempre? Isso não pode ser desfeito.`)) return
    const { error } = await supabase.from('mapas').delete().eq('id', id)
    if (error) return setMsg({ erro: true, texto: error.message })
    navegar('/admin')
  }

  if (carregando) return <Carregando />

  return (
    <div className="container painel">
      <div className="painel-topo">
        <div>
          <Link to="/admin" className="sobretitulo" style={{ textDecoration: 'none' }}>← Painel</Link>
          <h2 style={{ margin: 0 }}>{novo ? 'Novo mapa' : m.titulo || 'Editar mapa'}</h2>
        </div>
        {!novo && <Link to={`/mapas/${m.slug}`} className="botao secundario">Ver mapa</Link>}
      </div>

      {msg && <div className={`aviso ${msg.erro ? '' : 'ok'}`}>{msg.texto}</div>}

      <form className="cartao-form" onSubmit={salvar}>
        <div className="campo">
          <label>Imagem do mapa</label>
          <small>PNG, JPG ou WebP, até 25 MB. Quanto maior a resolução, mais dá para aproximar.</small>
          <button type="button" className="envio-imagem mapa" onClick={() => inputImagem.current.click()}>
            {m.imagem_url ? <img src={m.imagem_url} alt="" /> :
              <span><IconeMapa width="32" height="32" style={{ margin: '0 auto 8px', color: 'var(--brilho)' }} />
                {enviando ? 'Enviando…' : 'Clique para enviar o mapa'}</span>}
          </button>
          <input ref={inputImagem} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={enviar} />
          {m.imagem_url && (
            <button type="button" className="botao pequeno secundario" onClick={() => inputImagem.current.click()} disabled={enviando}>
              {enviando ? 'Enviando…' : 'Trocar imagem'}
            </button>
          )}
        </div>

        <div className="linha-campos">
          <div className="campo">
            <label htmlFor="titulo">Título *</label>
            <input id="titulo" required placeholder="Ex.: Europa sob o Véu" value={m.titulo} onChange={mudar('titulo')} />
          </div>
          <div className="campo">
            <label htmlFor="regiao">Região</label>
            <input id="regiao" list="regioes" placeholder="Ex.: Mundo, Europa, Brasil" value={m.regiao} onChange={mudar('regiao')} />
            <datalist id="regioes">{regioes.map((r) => <option key={r} value={r} />)}</datalist>
            <small>Mapas com a mesma região ficam agrupados no filtro.</small>
          </div>
        </div>
        <div className="campo">
          <label htmlFor="descricao">Descrição</label>
          <small>O que este mapa mostra, legendas, lugares importantes. Aceita **negrito**, *itálico*, ## Subtítulo.</small>
          <textarea id="descricao" value={m.descricao} onChange={mudar('descricao')} />
        </div>
        <div className="campo">
          <label>Histórias</label>
          <small>Em quais histórias este mapa aparece. Serve para agrupar os mapas por história.</small>
          {historias.length === 0
            ? <p className="suave" style={{ margin: '6px 0 0' }}>Nenhuma crônica do tipo História ainda.</p>
            : (
              <div className="tags-escolha">
                {historias.map((h) => {
                  const marcada = ligadas.includes(h.id)
                  return (
                    <button key={h.id} type="button" className={`tag ${marcada ? 'ativa' : ''}`} aria-pressed={marcada}
                      onClick={() => setLigadas((x) => (marcada ? x.filter((y) => y !== h.id) : [...x, h.id]))}>
                      {marcada ? '✓ ' : '+ '}{h.titulo}
                    </button>
                  )
                })}
              </div>
            )}
        </div>
        <label className="chave">
          <input type="checkbox" checked={m.publico} onChange={mudar('publico')} />
          {m.publico ? 'Público' : 'Privado (só admins veem)'}
        </label>

        <div className="acoes-form">
          {!novo ? <button type="button" className="botao perigo" onClick={excluir}>Excluir</button> : <span />}
          <button className="botao" disabled={salvando || enviando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        </div>
      </form>
    </div>
  )
}

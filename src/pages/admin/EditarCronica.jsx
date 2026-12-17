import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Carregando } from '../../components/Comuns'
import { Estrela } from '../../components/Icones'
import { CATEGORIAS } from '../../lib/dados'
import { criarSlug, enviarImagem, supabase } from '../../lib/supabase'

const VAZIO = { titulo: '', slug: '', categoria: 'historia', resumo: '', conteudo: '', capa_url: '', publico: true }

export default function EditarCronica() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navegar = useNavigate()
  const [c, setC] = useState(VAZIO)
  const [ligados, setLigados] = useState([])
  const [todos, setTodos] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [previa, setPrevia] = useState(false)
  const [msg, setMsg] = useState(null)
  const slugManual = useRef(!novo)
  // numa crônica nova, a visibilidade segue a categoria até alguém mexer na chave
  const publicoManual = useRef(!novo)
  const inputCapa = useRef()
  const inputImagemTexto = useRef()

  useEffect(() => {
    const pedidos = [supabase.from('personagens').select('id, nome').order('nome')]
    if (!novo) pedidos.push(supabase.from('cronicas').select('*, cronica_personagens(personagem_id)').eq('id', id).single())
    Promise.all(pedidos).then(([pers, cron]) => {
      setTodos(pers.data || [])
      if (cron?.data) {
        const { cronica_personagens, ...resto } = cron.data
        setC({ ...VAZIO, ...Object.fromEntries(Object.entries(resto).map(([k, v]) => [k, v ?? ''])) })
        setLigados(cronica_personagens.map((l) => l.personagem_id))
      }
      setCarregando(false)
    })
  }, [id, novo])

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setC((a) => {
      const prox = { ...a, [campo]: valor }
      if (campo === 'titulo' && !slugManual.current) prox.slug = criarSlug(valor)
      if (campo === 'publico') publicoManual.current = true
      if (campo === 'categoria' && !publicoManual.current) prox.publico = valor !== 'rascunho'
      return prox
    })
  }

  async function enviarCapa(e) {
    const arq = e.target.files?.[0]; if (!arq) return
    setEnviando(true)
    try { const url = await enviarImagem(arq, 'cronicas'); setC((a) => ({ ...a, capa_url: url })) }
    catch (err) { setMsg({ erro: true, texto: err.message }) }
    setEnviando(false); e.target.value = ''
  }

  // Envia uma imagem e coloca no fim do texto
  async function inserirImagem(e) {
    const arq = e.target.files?.[0]; if (!arq) return
    setEnviando(true)
    try {
      const url = await enviarImagem(arq, 'cronicas')
      setC((a) => ({ ...a, conteudo: `${a.conteudo}\n\n![](${url})\n` }))
    } catch (err) { setMsg({ erro: true, texto: err.message }) }
    setEnviando(false); e.target.value = ''
  }

  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setMsg(null)
    const dados = {
      titulo: c.titulo, slug: c.slug || criarSlug(c.titulo), categoria: c.categoria,
      resumo: c.resumo || null, conteudo: c.conteudo || null, capa_url: c.capa_url || null, publico: c.publico,
    }
    const { data, error } = novo
      ? await supabase.from('cronicas').insert(dados).select('id').single()
      : await supabase.from('cronicas').update(dados).eq('id', id).select('id').single()
    if (error) {
      setSalvando(false)
      return setMsg({ erro: true, texto: error.code === '23505' ? 'Já existe uma crônica com esse endereço (slug).' : error.message })
    }
    // atualiza os personagens ligados
    await supabase.from('cronica_personagens').delete().eq('cronica_id', data.id)
    if (ligados.length) {
      await supabase.from('cronica_personagens').insert(ligados.map((pid) => ({ cronica_id: data.id, personagem_id: pid })))
    }
    setSalvando(false)
    setMsg({ texto: 'Salvo!' })
    if (novo) navegar(`/admin/cronica/${data.id}`, { replace: true })
  }

  async function excluir() {
    if (!window.confirm(`Excluir "${c.titulo}" para sempre? Isso não pode ser desfeito.`)) return
    const { error } = await supabase.from('cronicas').delete().eq('id', id)
    if (error) return setMsg({ erro: true, texto: error.message })
    navegar('/admin')
  }

  if (carregando) return <Carregando />

  return (
    <div className="container painel">
      <div className="painel-topo">
        <div>
          <Link to="/admin" className="sobretitulo" style={{ textDecoration: 'none' }}>← Painel</Link>
          <h2 style={{ margin: 0 }}>{novo ? 'Nova crônica' : c.titulo || 'Editar crônica'}</h2>
        </div>
        {!novo && <Link to={`/cronicas/${c.slug}`} className="botao secundario">Ler</Link>}
      </div>

      {msg && <div className={`aviso ${msg.erro ? '' : 'ok'}`}>{msg.texto}</div>}

      <form className="cartao-form" onSubmit={salvar}>
        <div className="form-grade">
          <div>
            <div className="campo">
              <label>Capa</label>
              <button type="button" className="envio-imagem largo" onClick={() => inputCapa.current.click()}>
                {c.capa_url ? <img src={c.capa_url} alt="" /> :
                  <span><Estrela tamanho={24} style={{ margin: '0 auto 6px', color: 'var(--brilho)' }} />{enviando ? 'Enviando…' : 'Enviar capa (opcional)'}</span>}
              </button>
              <input ref={inputCapa} type="file" accept="image/*" hidden onChange={enviarCapa} />
              {c.capa_url && <button type="button" className="botao pequeno secundario" onClick={() => setC((a) => ({ ...a, capa_url: '' }))}>Remover capa</button>}
            </div>
            <div className="campo">
              <label htmlFor="categoria">Categoria</label>
              <select id="categoria" value={c.categoria} onChange={mudar('categoria')}>
                {Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div className="campo">
              <label>Personagens nesta crônica</label>
              <div className="marcar-personagens">
                {todos.length === 0 && <small>Nenhum personagem criado ainda.</small>}
                {todos.map((p) => (
                  <label key={p.id}>
                    <input type="checkbox" checked={ligados.includes(p.id)}
                      onChange={(e) => setLigados((l) => e.target.checked ? [...l, p.id] : l.filter((x) => x !== p.id))} />
                    <span>{p.nome}</span>
                  </label>
                ))}
              </div>
            </div>
            <label className="chave">
              <input type="checkbox" checked={c.publico} onChange={mudar('publico')} />
              {c.publico ? 'Pública' : 'Privada (só admins veem)'}
            </label>
          </div>

          <div>
            <div className="linha-campos">
              <div className="campo">
                <label htmlFor="titulo">Título *</label>
                <input id="titulo" required value={c.titulo} onChange={mudar('titulo')} />
              </div>
              <div className="campo">
                <label htmlFor="slug">Endereço (slug)</label>
                <input id="slug" value={c.slug} onChange={(e) => { slugManual.current = true; mudar('slug')(e) }} />
              </div>
            </div>
            <div className="campo">
              <label htmlFor="resumo">Resumo</label>
              <input id="resumo" placeholder="Uma linha que aparece na lista" value={c.resumo} onChange={mudar('resumo')} />
            </div>
            <div className="campo">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <label htmlFor="conteudo">Texto</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="botao pequeno secundario" onClick={() => inputImagemTexto.current.click()} disabled={enviando}>Inserir imagem</button>
                  <button type="button" className="botao pequeno secundario" onClick={() => setPrevia((v) => !v)}>{previa ? 'Editar' : 'Pré-visualizar'}</button>
                </div>
                <input ref={inputImagemTexto} type="file" accept="image/*" hidden onChange={inserirImagem} />
              </div>
              <small>**negrito**, *itálico*, ## Subtítulo, &gt; citação, --- separa cenas.</small>
              {previa
                ? <div className="texto-longo" style={{ border: '1px solid var(--borda)', borderRadius: 12, padding: 20, minHeight: 380 }}><ReactMarkdown>{c.conteudo}</ReactMarkdown></div>
                : <textarea id="conteudo" className="longo" value={c.conteudo} onChange={mudar('conteudo')} />}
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

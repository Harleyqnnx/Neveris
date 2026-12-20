import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ReactMarkdown from 'react-markdown'
import { Carregando } from '../../components/Comuns'
import { Estrela } from '../../components/Icones'
import { CATEGORIAS, TIPOS } from '../../lib/dados'
import JanelaEscolha from '../../components/JanelaEscolha'
import CampoImagem, { prepararImagem } from '../../components/CampoImagem'
import { enviarImagem, slugLivre, supabase } from '../../lib/supabase'

const VAZIO = { titulo: '', slug: '', categoria: 'historia', resumo: '', quando: '', onde: '', conteudo: '', capa_url: '', publico: true }

export default function EditarCronica() {
  const { id } = useParams()
  const novo = id === 'novo'
  const navegar = useNavigate()
  const [c, setC] = useState(VAZIO)
  const [ligados, setLigados] = useState([])
  const [capa, setCapa] = useState({ url: '', original: null, ajuste: null, alterado: false })
  const [todos, setTodos] = useState([])
  const [lugares, setLugares] = useState([]) // sugestões para "Onde": mapas, regiões e lugares já usados
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [previa, setPrevia] = useState(false)
  const [msg, setMsg] = useState(null)
  // numa crônica nova, a visibilidade segue a categoria até alguém mexer na chave
  const publicoManual = useRef(!novo)
  const inputCapa = useRef()
  const inputImagemTexto = useRef()

  useEffect(() => {
    const pedidos = [supabase.from('personagens').select('id, nome, tipo, imagem_url, resumo, epiteto').order('nome')]
    if (!novo) pedidos.push(supabase.from('cronicas').select('*, cronica_personagens(personagem_id)').eq('id', id).single())
    Promise.all([supabase.from('mapas').select('titulo, regiao'), supabase.from('cronicas').select('onde')]).then(([m, cr]) =>
      setLugares([...new Set([...(m.data || []).flatMap((x) => [x.titulo, x.regiao]), ...(cr.data || []).map((x) => x.onde)].filter(Boolean))].sort((a, b) => a.localeCompare(b))))
    Promise.all(pedidos).then(([pers, cron]) => {
      setTodos(pers.data || [])
      if (cron?.data) {
        const { cronica_personagens, ...resto } = cron.data
        setC({ ...VAZIO, ...Object.fromEntries(Object.entries(resto).map(([k, v]) => [k, v ?? ''])) })
        setLigados(cronica_personagens.map((l) => l.personagem_id))
        // posicionada à mão: abre com o ajuste salvo; senão, automático (imagem original inteira)
        const manual = resto.capa_ajuste?.formato && resto.capa_ajuste.formato !== 'auto'
        setCapa(manual
          ? { url: resto.capa_url || '', original: resto.capa_original, ajuste: resto.capa_ajuste, alterado: false }
          : { url: resto.capa_original || resto.capa_url || '', original: resto.capa_original, ajuste: { x: 0.5, y: 0.5, zoom: 1, formato: 'auto' }, alterado: false })
      }
      setCarregando(false)
    })
  }, [id, novo])

  const mudar = (campo) => (e) => {
    const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setC((a) => {
      const prox = { ...a, [campo]: valor }
      if (campo === 'publico') publicoManual.current = true
      if (campo === 'categoria' && !publicoManual.current) prox.publico = valor !== 'rascunho'
      return prox
    })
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
    let img
    try {
      img = await prepararImagem(capa, { pasta: 'cronicas', aspecto: 'livre', larguraMax: 2000 })
    } catch (err) {
      setSalvando(false)
      return setMsg({ erro: true, texto: 'Não foi possível preparar a capa: ' + err.message })
    }
    const dados = {
      capa_original: img.original, capa_ajuste: img.ajuste,
      titulo: c.titulo, slug: (!novo && c.slug) ? c.slug : await slugLivre('cronicas', c.titulo, novo ? null : id), categoria: c.categoria,
      resumo: c.resumo || null, quando: c.quando.trim() || null, onde: c.onde.trim() || null, conteudo: c.conteudo || null, capa_url: img.url, publico: c.publico,
    }
    const { data, error } = novo
      ? await supabase.from('cronicas').insert(dados).select('id').single()
      : await supabase.from('cronicas').update(dados).eq('id', id).select('id').single()
    if (error) {
      setSalvando(false)
      return setMsg({ erro: true, texto: error.code === '23505' ? 'Já existe outra crônica com esse título. Tente salvar de novo.' : error.message })
    }
    // atualiza os personagens ligados
    await supabase.from('cronica_personagens').delete().eq('cronica_id', data.id)
    if (ligados.length) {
      await supabase.from('cronica_personagens').insert(ligados.map((pid) => ({ cronica_id: data.id, personagem_id: pid })))
    }
    setSalvando(false)
    // depois de salvar, abre a crônica pronta
    navegar(`/cronicas/${dados.slug}`)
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
            <CampoImagem rotulo="Capa (opcional)" valor={capa} onMudar={setCapa} aspecto="livre" pasta="cronicas" colarNaPagina />
            <div className="campo">
              <label htmlFor="categoria">Categoria</label>
              <select id="categoria" value={c.categoria} onChange={mudar('categoria')}>
                {Object.entries(CATEGORIAS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <JanelaEscolha
              rotulo="Personagens nesta crônica" titulo="Personagens nesta crônica"
              busca="Pesquisar personagem, criatura ou entidade" botaoVazio="+ Escolher personagens" botaoCheio="Mudar personagens"
              opcoes={todos.map((p) => ({ id: p.id, nome: p.nome, imagem: p.imagem_url, resumo: p.resumo || p.epiteto, etiqueta: TIPOS[p.tipo] }))}
              marcadas={ligados} onMudar={setLigados}
              vazio="Nenhum personagem criado ainda."
            />
            <label className="chave">
              <input type="checkbox" checked={c.publico} onChange={mudar('publico')} />
              {c.publico ? 'Pública' : 'Privada (só admins veem)'}
            </label>
          </div>

          <div>
            <div className="campo">
              <label htmlFor="titulo">Título *</label>
              <input id="titulo" required value={c.titulo} onChange={mudar('titulo')} />
            </div>
            <div className="campo">
              <label htmlFor="resumo">Resumo</label>
              <input id="resumo" placeholder="Uma linha que aparece na lista" value={c.resumo} onChange={mudar('resumo')} />
            </div>
            <div className="linha-campos">
              <div className="campo">
                <label htmlFor="quando">Quando se passa</label>
                <input id="quando" placeholder="Ex.: Outono de 1892, três anos antes da queda" value={c.quando} onChange={mudar('quando')} />
              </div>
              <div className="campo">
                <label htmlFor="onde">Onde se passa</label>
                <input id="onde" list="lugares-cronica" placeholder="Ex.: Palácio de Vesperos" value={c.onde} onChange={mudar('onde')} />
                <datalist id="lugares-cronica">{lugares.map((l) => <option key={l} value={l} />)}</datalist>
              </div>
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

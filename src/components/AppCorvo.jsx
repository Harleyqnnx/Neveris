import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { enviarImagem, supabase } from '../lib/supabase'

// Corvo: app de posts (parecido com o Twitter) do Celular.
// Abas: Início (todos os posts da história), Pessoas (personagens da história) e Perfil (o seu).
// A IA (Gemini, Edge Function corvo-responder) responde aos posts com perfis inventados de moradores de Neveris.

const LIMITE = 280

function tempo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'agora'
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

export const handleDe = (nome) => (nome || 'perfil').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'perfil'

// chave de perfil: id do personagem, ou "ia:usuario" para os moradores inventados
const chaveDe = (p) => (p.autor_personagem_id ? p.autor_personagem_id : `ia:${p.autor_usuario}`)

function Foto({ img, nome, cor, tamanho = 38, onClick }) {
  const estilo = { width: tamanho, height: tamanho }
  const conteudo = img
    ? <img className="corvo-foto" src={img} alt="" style={estilo} />
    : <span className="corvo-foto letra" style={{ ...estilo, background: cor || '#7A6D7F', fontSize: tamanho * 0.42 }}>{(nome || '?').trim().charAt(0).toUpperCase()}</span>
  return onClick
    ? <button type="button" className="corvo-foto-botao" onClick={onClick} aria-label={`Ver o perfil de ${nome}`}>{conteudo}</button>
    : <span className="corvo-foto-botao">{conteudo}</span>
}

// campo de escrever (post novo ou resposta), com foto por botão, colar (Ctrl+V) ou arrastar
function Escrever({ placeholder, rotulo, botao, comOpcaoIa, rotuloIa = 'Respostas da IA', comIa, setComIa, enviar, enviando, alvo, limparAlvo, contas = [] }) {
  const [texto, setTexto] = useState('')
  const textoRef = useRef(null)
  const [busca, setBusca] = useState(null) // { termo, inicio } da @ sendo digitada
  const [sel, setSel] = useState(0)
  const semAcento = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  // quem começa com o que foi digitado vem primeiro
  const pontos = (c) => (c.usuario.startsWith(busca.termo) ? 0 : semAcento(c.nome).split(/\s+/).some((w) => w.startsWith(busca.termo)) ? 1 : 2)
  const sugestoes = busca ? contas.filter((c) => c.usuario.includes(busca.termo) || semAcento(c.nome).includes(busca.termo))
    .sort((a, b) => pontos(a) - pontos(b) || a.nome.localeCompare(b.nome)).slice(0, 5) : []
  function olharArroba(el) {
    const ate = el.value.slice(0, el.selectionStart)
    const m = ate.match(/(^|\s)@([a-z0-9_.]*)$/i)
    setBusca(m ? { termo: m[2].toLowerCase(), inicio: ate.length - m[2].length - 1 } : null)
    setSel(0)
  }
  function marcar(c) {
    const el = textoRef.current
    const fim = el.selectionStart
    const novo = (texto.slice(0, busca.inicio) + '@' + c.usuario + ' ' + texto.slice(fim)).slice(0, LIMITE)
    setTexto(novo); setBusca(null)
    const pos = Math.min(busca.inicio + c.usuario.length + 2, novo.length)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
  }
  useEffect(() => { if (alvo) textoRef.current?.focus() }, [alvo])
  const [foto, setFoto] = useState(null) // { arquivo, url }
  const inputRef = useRef(null)
  const escolher = (arquivo) => {
    if (!arquivo || !arquivo.type.startsWith('image/')) return
    setFoto((f) => { if (f) URL.revokeObjectURL(f.url); return { arquivo, url: URL.createObjectURL(arquivo) } })
  }
  async function mandar(e) {
    e.preventDefault()
    if ((!texto.trim() && !foto) || enviando) return
    const ok = await enviar(texto.trim(), foto?.arquivo)
    if (ok) { setTexto(''); if (foto) URL.revokeObjectURL(foto.url); setFoto(null) }
  }
  return (
    <form className="corvo-escrever" onSubmit={(e) => { setBusca(null); mandar(e) }}
      onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); escolher(e.dataTransfer.files?.[0]) }}>
      {alvo && (
        <div className="corvo-alvo">
          <span>Respondendo a <b>@{alvo.usuario}</b></span>
          <button type="button" onClick={limparAlvo} aria-label="Responder ao post, não ao comentário">✕</button>
        </div>
      )}
      {sugestoes.length > 0 && (
        <div className="corvo-sugestoes" role="listbox" aria-label="Marcar conta">
          {sugestoes.map((c, i) => (
            <button type="button" key={c.usuario} role="option" aria-selected={i === sel} className={i === sel ? 'ativa' : ''}
              onMouseDown={(e) => { e.preventDefault(); marcar(c) }}>
              <Foto img={c.img} nome={c.nome} cor={c.cor} tamanho={26} />
              <span><b>{c.nome}</b><small>@{c.usuario}{c.ia ? ' · morador' : ''}</small></span>
            </button>
          ))}
        </div>
      )}
      <textarea ref={textoRef} value={texto} rows={2}
        onChange={(e) => { setTexto(e.target.value.slice(0, LIMITE)); olharArroba(e.target) }}
        onClick={(e) => olharArroba(e.target)} onBlur={() => setTimeout(() => setBusca(null), 150)}
        onKeyDown={(e) => {
          if (!sugestoes.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel((x) => (x + 1) % sugestoes.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((x) => (x - 1 + sugestoes.length) % sugestoes.length) }
          else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); marcar(sugestoes[sel]) }
          else if (e.key === 'Escape') { e.stopPropagation(); setBusca(null) }
        }}
        placeholder={placeholder} aria-label={rotulo}
        onPaste={(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); escolher(f) } }} />
      {foto && (
        <div className="corvo-foto-pendente">
          <img src={foto.url} alt="Foto escolhida" />
          <button type="button" onClick={() => { URL.revokeObjectURL(foto.url); setFoto(null) }} aria-label="Tirar a foto">✕</button>
        </div>
      )}
      <div className="corvo-escrever-linha">
        <button type="button" className="corvo-icone-botao" onClick={() => inputRef.current?.click()} aria-label="Adicionar foto" title="Adicionar foto">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5" /><circle cx="9" cy="10" r="1.6" /><path d="M21 16l-5-5-8 8" /></svg>
        </button>
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { escolher(e.target.files?.[0]); e.target.value = '' }} />
        {comOpcaoIa && <label className="corvo-ia-opcao"><input type="checkbox" checked={comIa} onChange={(e) => setComIa(e.target.checked)} /> {rotuloIa}</label>}
        <span className="corvo-contador">{LIMITE - texto.length}</span>
        <button className="botao pequeno" disabled={enviando || (!texto.trim() && !foto)}>{enviando ? '…' : botao}</button>
      </div>
    </form>
  )
}

const TONS = ['Neutro', 'Notícia', 'Alarmado', 'Fofoca', 'Engraçado', 'Misterioso']

// aba do mestre: pede para a IA postar, de contas inventadas, sobre um assunto
function PedirPost({ historia, aoCriar, setErro, pedirRespostas }) {
  const [assunto, setAssunto] = useState('')
  const [tom, setTom] = useState('Neutro')
  const [qtd, setQtd] = useState(1)
  const [comRespostas, setComRespostas] = useState(false)
  const [gerando, setGerando] = useState(false)
  const [feito, setFeito] = useState(null)
  async function pedir(e) {
    e.preventDefault()
    if (!assunto.trim() || gerando) return
    setGerando(true); setErro(''); setFeito(null)
    const { data, error } = await supabase.functions.invoke('corvo-responder', {
      body: { modo: 'post', cronica_id: historia.id, assunto: assunto.trim(), tom: tom === 'Neutro' ? '' : tom, quantidade: qtd },
    })
    setGerando(false)
    if (error) {
      let info = null
      try { info = await error.context?.json?.() } catch { /* sem corpo */ }
      setErro(info?.erro === 'sem_chave' ? 'A IA ainda não está ligada: falta colocar a chave do Gemini no Supabase.'
        : info?.erro === 'lotado' ? info.mensagem : 'A IA não conseguiu postar agora' + (info?.mensagem ? `: ${info.mensagem}` : '.'))
      return
    }
    const novos = data?.posts || []
    setFeito(novos.length)
    aoCriar(novos)
    if (comRespostas) for (const p of novos) await pedirRespostas(p.id, 2)
  }
  return (
    <div className="corvo-feed">
      <form className="corvo-pedir" onSubmit={pedir}>
        <p className="corvo-pedir-intro">✦ A IA posta de uma conta inventada de Neveris sobre o assunto que você escrever. Só o mestre vê esta aba.</p>
        <label htmlFor="corvo-assunto">Assunto</label>
        <textarea id="corvo-assunto" rows={4} maxLength={600} value={assunto} onChange={(e) => setAssunto(e.target.value)}
          placeholder="Ex.: uma luz estranha foi vista sobre o lago de Estige ontem à noite" />
        <span className="corvo-rotulo">Tom</span>
        <div className="corvo-chips">
          {TONS.map((t) => <button type="button" key={t} className={tom === t ? 'ativo' : ''} onClick={() => setTom(t)}>{t}</button>)}
        </div>
        <span className="corvo-rotulo">Quantos posts</span>
        <div className="corvo-chips">
          {[1, 2, 3].map((n) => <button type="button" key={n} className={qtd === n ? 'ativo' : ''} onClick={() => setQtd(n)}>{n === 1 ? '1 conta' : `${n} contas`}</button>)}
        </div>
        <label className="corvo-ia-opcao"><input type="checkbox" checked={comRespostas} onChange={(e) => setComRespostas(e.target.checked)} /> Outros moradores também respondem</label>
        <button className="botao" disabled={gerando || !assunto.trim()}>{gerando ? '✦ A IA está escrevendo…' : '✦ Pedir post à IA'}</button>
        {feito !== null && <p className="corvo-pedir-ok">{feito === 1 ? 'Post publicado no Início.' : `${feito} posts publicados no Início.`}</p>}
      </form>
    </div>
  )
}

function EditarPerfil({ historia, pessoa, info, onSalvo, onCancelar }) {
  const [bio, setBio] = useState(info?.corvo_bio || '')
  const [capa, setCapa] = useState(info?.corvo_capa_url || null)
  const [arquivo, setArquivo] = useState(null)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState('')
  const inputRef = useRef(null)
  const previa = useMemo(() => (arquivo ? URL.createObjectURL(arquivo) : null), [arquivo])
  async function salvar(e) {
    e.preventDefault()
    setSalvando(true); setMsg('')
    let url = capa
    try { if (arquivo) url = await enviarImagem(arquivo, 'corvo') } catch (er) { setSalvando(false); setMsg('Falha ao enviar a capa: ' + (er.message || er)); return }
    const linha = { cronica_id: historia.id, personagem_id: pessoa.id, corvo_bio: bio.trim() || null, corvo_capa_url: url, updated_at: new Date().toISOString() }
    const { error } = await supabase.from('celular_perfis').upsert(linha, { onConflict: 'cronica_id,personagem_id' })
    setSalvando(false)
    if (error) { setMsg('Não foi possível salvar: ' + error.message); return }
    onSalvo(linha)
  }
  return (
    <form className="corvo-editar-form" onSubmit={salvar}>
      <label htmlFor="corvo-bio">Bio</label>
      <textarea id="corvo-bio" rows={3} maxLength={160} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Fale um pouco sobre você…" />
      <small className="corvo-contador">{160 - bio.length}</small>
      <span className="corvo-rotulo">Capa</span>
      <div className="corvo-capa-acoes">
        {(previa || capa) && <img src={previa || capa} alt="Capa" />}
        <button type="button" className="botao pequeno secundario" onClick={() => inputRef.current?.click()}>{previa || capa ? 'Trocar capa' : 'Escolher capa'}</button>
        {(previa || capa) && <button type="button" className="botao pequeno secundario" onClick={() => { setArquivo(null); setCapa(null) }}>Tirar</button>}
        <input ref={inputRef} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setArquivo(f); e.target.value = '' }} />
      </div>
      <small className="suave">A foto do perfil é a imagem da ficha, e o nome segue o apelido do Sussurro.</small>
      {msg && <p className="corvo-erro">{msg}</p>}
      <div className="corvo-editar-botoes">
        <button type="button" className="botao pequeno secundario" onClick={onCancelar}>Cancelar</button>
        <button className="botao pequeno" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
      </div>
    </form>
  )
}

export default function AppCorvo({ historia, eu, nomeDe, mestre }) {
  const [posts, setPosts] = useState(null)
  const [perfis, setPerfis] = useState({}) // personagem_id -> { corvo_bio, corvo_capa_url }
  const [curtidas, setCurtidas] = useState([]) // { post_id, personagem_id, created_at }
  const [aba, setAba] = useState('inicio')
  const [pilha, setPilha] = useState([]) // telas por cima da aba: {tipo:'post', id} | {tipo:'perfil', chave}
  const [secao, setSecao] = useState('posts') // seção do perfil aberto
  const [comIa, setComIa] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [gerando, setGerando] = useState(null)
  const [erro, setErro] = useState('')
  const [falhou, setFalhou] = useState(null)
  const [apagar, setApagar] = useState(null) // post a confirmar
  const [ampliada, setAmpliada] = useState(null) // url da foto em tela cheia
  const [editando, setEditando] = useState(false)
  const [alvo, setAlvo] = useState(null) // comentário que está sendo respondido
  const [replicaIa, setReplicaIa] = useState(true)

  const personagens = useMemo(() => historia?.personagens || [], [historia])
  const porId = useMemo(() => Object.fromEntries(personagens.map((p) => [p.id, p])), [personagens])

  const carregar = useCallback(async () => {
    if (!historia) return
    const [{ data }, { data: ps }, { data: cs }] = await Promise.all([
      supabase.from('corvo_posts').select('*').eq('cronica_id', historia.id).order('created_at', { ascending: false }).limit(500),
      supabase.from('celular_perfis').select('personagem_id, corvo_bio, corvo_capa_url').eq('cronica_id', historia.id),
      supabase.from('corvo_curtidas').select('post_id, personagem_id, created_at').eq('cronica_id', historia.id),
    ])
    setCurtidas(cs || [])
    setPosts(data || [])
    setPerfis(Object.fromEntries((ps || []).map((x) => [x.personagem_id, x])))
  }, [historia])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    if (!historia) return
    const ch = supabase.channel('corvo-' + historia.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'corvo_posts', filter: `cronica_id=eq.${historia.id}` }, () => carregar())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'corvo_curtidas' }, () => carregar())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [historia, carregar])

  // ESC fecha a foto, a confirmação, a edição ou a tela de cima
  useEffect(() => {
    const f = (e) => {
      if (e.key !== 'Escape') return
      if (ampliada) setAmpliada(null)
      else if (apagar) setApagar(null)
      else if (editando) setEditando(false)
      else if (pilha.length) setPilha((p) => p.slice(0, -1))
      else return
      e.stopPropagation()
    }
    window.addEventListener('keydown', f, true)
    return () => window.removeEventListener('keydown', f, true)
  }, [ampliada, apagar, editando, pilha.length])

  const lista = posts || []
  const principais = lista.filter((p) => !p.resposta_a)
  const respostasDe = (id) => lista.filter((p) => p.resposta_a === id).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const postPorId = (id) => lista.find((p) => p.id === id)
  // o post principal de uma resposta (sobe pelos comentários de comentários)
  const raizDe = (p) => { let x = p; let i = 0; while (x?.resposta_a && i++ < 50) { const pai = postPorId(x.resposta_a); if (!pai) break; x = pai } return x }
  const descendem = (id) => lista.filter((x) => x.id !== id && x.resposta_a && (() => { let y = x; let i = 0; while (y?.resposta_a && i++ < 50) { if (y.resposta_a === id) return true; y = postPorId(y.resposta_a) } return false })())

  function autor(p) {
    const pessoa = p.autor_personagem_id ? porId[p.autor_personagem_id] : null
    return { nome: pessoa ? nomeDe(pessoa) : p.autor_nome, usuario: pessoa ? handleDe(nomeDe(pessoa)) : p.autor_usuario, img: pessoa?.imagem_url, cor: p.autor_cor }
  }
  // cada um apaga o que escreveu (jogador ou mestre); o mestre também apaga o resto, como as respostas da IA
  const podeApagar = (p) => p.autor_personagem_id === eu?.id || mestre

  // contas que podem ser marcadas: personagens da história e moradores da IA que já apareceram
  const meuUsuario = eu ? handleDe(nomeDe(eu)) : ''
  const contas = useMemo(() => {
    const m = new Map()
    personagens.forEach((pe) => { const u = handleDe(nomeDe(pe)); m.set(u, { usuario: u, nome: nomeDe(pe), img: pe.imagem_url, chave: pe.id }) })
    ;(posts || []).forEach((p) => { if (p.ia && p.autor_usuario && !m.has(p.autor_usuario)) m.set(p.autor_usuario, { usuario: p.autor_usuario, nome: p.autor_nome, cor: p.autor_cor, chave: `ia:${p.autor_usuario}`, ia: true }) })
    return [...m.values()]
  }, [personagens, posts, nomeDe])
  const contaPor = (u) => contas.find((c) => c.usuario === u.toLowerCase())
  const mencoes = (t) => [...new Set([...(t || '').matchAll(/@([a-z0-9_.]+)/gi)].map((x) => x[1].toLowerCase().replace(/\.+$/, '')))]
  function textoComMarcas(t) {
    const partes = t.split(/(@[a-z0-9_.]*[a-z0-9_])/gi)
    return partes.map((x, i) => {
      const c = x.startsWith('@') && contaPor(x.slice(1))
      return c ? <button type="button" key={i} className="corvo-marca" onClick={(e) => { e.stopPropagation(); abrirPerfil(c.chave) }}>{x}</button> : x
    })
  }

  // notificações do personagem em uso: menções, respostas e curtidas de outros
  const chaveVisto = historia && eu ? `corvo-visto-${historia.id}-${eu.id}` : null
  const [visto, setVisto] = useState(() => (chaveVisto ? localStorage.getItem(chaveVisto) || '' : ''))
  useEffect(() => { setVisto(chaveVisto ? localStorage.getItem(chaveVisto) || '' : '') }, [chaveVisto])
  const notificacoes = useMemo(() => {
    if (!eu) return []
    const lst = posts || []
    const meus = new Set(lst.filter((p) => p.autor_personagem_id === eu.id).map((p) => p.id))
    const itens = []
    lst.forEach((p) => {
      if (p.autor_personagem_id === eu.id) return
      if (p.resposta_a && meus.has(p.resposta_a)) itens.push({ tipo: 'resposta', post: p, em: p.created_at })
      else if (mencoes(p.texto).includes(meuUsuario)) itens.push({ tipo: 'mencao', post: p, em: p.created_at })
    })
    curtidas.forEach((c) => { if (meus.has(c.post_id) && c.personagem_id !== eu.id) itens.push({ tipo: 'curtida', post: lst.find((p) => p.id === c.post_id), quem: c.personagem_id, em: c.created_at }) })
    return itens.filter((x) => x.post).sort((a, b) => b.em.localeCompare(a.em))
  }, [posts, curtidas, eu, meuUsuario])
  const novas = notificacoes.filter((n) => n.em > visto).length
  function abrirNotificacoes() {
    const agora = new Date().toISOString()
    try { localStorage.setItem(chaveVisto, agora) } catch { /* sem armazenamento */ }
    setTimeout(() => setVisto(agora), 1500) // deixa as novas destacadas por um instante
    setEditando(false); setAlvo(null); setPilha((p) => [...p, { tipo: 'notificacoes' }])
  }

  const curtidasDe = (id) => curtidas.filter((c) => c.post_id === id)
  const curti = (id) => curtidas.some((c) => c.post_id === id && c.personagem_id === eu?.id)
  async function curtir(p) {
    const ja = curti(p.id)
    // muda na hora e desfaz se o banco recusar
    setCurtidas((cs) => (ja ? cs.filter((c) => !(c.post_id === p.id && c.personagem_id === eu.id))
      : [...cs, { post_id: p.id, personagem_id: eu.id, created_at: new Date().toISOString() }]))
    const { error } = ja
      ? await supabase.from('corvo_curtidas').delete().eq('post_id', p.id).eq('personagem_id', eu.id)
      : await supabase.from('corvo_curtidas').insert({ post_id: p.id, personagem_id: eu.id, cronica_id: historia.id })
    if (error) { setErro('Não foi possível curtir: ' + error.message); carregar() }
  }

  const topo = pilha[pilha.length - 1]
  const abrirPerfil = (chave) => { setEditando(false); setSecao(String(chave).startsWith('ia:') ? 'respostas' : 'posts'); setPilha((p) => [...p, { tipo: 'perfil', chave }]) }
  const abrirPost = (id) => { setAlvo(null); setPilha((p) => [...p, { tipo: 'post', id }]) }
  const irPara = (a) => { setAba(a); setPilha([]); setAlvo(null); setEditando(false); setSecao('posts') }

  async function pedirRespostas(postId, quantidade = 3, replica = false, voz = null) {
    setGerando(postId); setErro(''); setFalhou(null)
    const { data, error } = await supabase.functions.invoke('corvo-responder', { body: { post_id: postId, quantidade, replica, voz } })
    setGerando(null)
    if (error) {
      let info = null
      try { info = await error.context?.json?.() } catch { /* sem corpo */ }
      if (info?.erro !== 'sem_chave') setFalhou(postId)
      setErro(info?.erro === 'sem_chave'
        ? 'A IA ainda não está ligada: falta colocar a chave do Gemini no Supabase.'
        : info?.erro === 'lotado' ? info.mensagem
          : 'A IA não conseguiu responder agora' + (info?.mensagem ? `: ${info.mensagem}` : '.'))
      return
    }
    if (data?.respostas) carregar()
  }

  async function postar(texto, arquivo, respostaA = null, replica = false) {
    if (!eu) return false
    setEnviando(true); setErro('')
    let imagem_url = null
    if (arquivo) {
      try { imagem_url = await enviarImagem(arquivo, 'corvo') } catch (e) {
        setEnviando(false); setErro('Não foi possível enviar a foto: ' + (e.message || e)); return false
      }
    }
    const { data, error } = await supabase.from('corvo_posts').insert({
      cronica_id: historia.id, resposta_a: respostaA, autor_personagem_id: eu.id,
      autor_nome: nomeDe(eu), autor_usuario: handleDe(nomeDe(eu)), texto: texto.slice(0, LIMITE), imagem_url,
    }).select().single()
    setEnviando(false)
    if (error) { setErro('Não foi possível postar: ' + error.message); return false }
    setPosts((ps) => [data, ...(ps || []).filter((x) => x.id !== data.id)])
    if (!respostaA && comIa) pedirRespostas(data.id)
    if (replica) pedirRespostas(data.id, 1, true)
    // moradores da IA marcados com @ respondem (até 2, sem repetir quem já vai replicar)
    const jaVai = replica && alvo ? alvo.usuario : null
    mencoes(texto).map(contaPor).filter((c) => c?.ia && c.usuario !== jaVai).slice(0, 2)
      .forEach((c, i) => setTimeout(() => pedirRespostas(data.id, 1, false, c.usuario), i * 400))
    setAlvo(null)
    return true
  }

  async function confirmarApagar() {
    const p = apagar
    setApagar(null)
    const { error } = await supabase.from('corvo_posts').delete().eq('id', p.id)
    if (error) { setErro('Não foi possível apagar: ' + error.message); return }
    const sair = new Set([p.id, ...descendem(p.id).map((x) => x.id)])
    setPosts((ps) => (ps || []).filter((x) => !sair.has(x.id)))
    setPilha((pl) => pl.filter((t) => !(t.tipo === 'post' && t.id === p.id)))
  }

  // ---------- peças (chamadas como funções, para os campos de texto não perderem o que foi digitado) ----------
  function post(p, { destaque = false, contexto = false, responder = false, aninhada = false } = {}) {
    const a = autor(p)
    const n = descendem(p.id).length
    const pai = contexto && p.resposta_a ? postPorId(p.resposta_a) : null
    const verPerfil = (e) => { e.stopPropagation(); abrirPerfil(chaveDe(p)) }
    return (
      <article key={p.id} className={`corvo-post ${destaque ? 'destaque' : ''} ${aninhada ? 'aninhada' : ''}`}
        onClick={() => { if (!destaque && !responder) abrirPost(raizDe(p).id) }}>
        <Foto img={a.img} nome={a.nome} cor={a.cor} onClick={verPerfil} />
        <div className="corvo-post-corpo">
          <div className="corvo-post-topo">
            <button type="button" className="corvo-nome" onClick={verPerfil}>{a.nome}</button>
            <span>@{a.usuario}</span>
            <span>· {tempo(p.created_at)}</span>
          </div>
          {pai && (contexto === true || pai.resposta_a) && <small className="corvo-respondendo">respondendo a <b>@{autor(pai).usuario}</b></small>}
          {p.texto && <p>{textoComMarcas(p.texto)}</p>}
          {p.imagem_url && (
            <button type="button" className="corvo-imagem" onClick={(e) => { e.stopPropagation(); setAmpliada(p.imagem_url) }} aria-label="Ver a foto">
              <img src={p.imagem_url} alt="" loading="lazy" />
            </button>
          )}
          <div className="corvo-post-acoes">
            {!p.resposta_a && <span title="Respostas">💬 {n}</span>}
            {responder && (
              <button type="button" className="corvo-responder" onClick={(e) => { e.stopPropagation(); setAlvo({ id: p.id, usuario: a.usuario, ia: p.ia }) }}>
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M9 7L4 12l5 5" /><path d="M4 12h10a6 6 0 0 1 6 6v1" /></svg>
                Responder{n > 0 ? ` · ${n}` : ''}
              </button>
            )}
            {(() => {
              const nc = curtidasDe(p.id).length
              const ativo = curti(p.id)
              const quem = curtidasDe(p.id).map((c) => porId[c.personagem_id]).filter(Boolean).map((x) => nomeDe(x))
              return (
                <button type="button" className={`corvo-curtir ${ativo ? 'ativo' : ''}`} onClick={(e) => { e.stopPropagation(); curtir(p) }}
                  aria-label={ativo ? 'Descurtir' : 'Curtir'} aria-pressed={ativo} title={quem.length ? `Curtido por ${quem.join(', ')}` : 'Curtir'}>
                  <svg viewBox="0 0 24 24" width="15" height="15" fill={ativo ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round"><path d="M12 20.5s-7.5-4.6-9.2-9.3C1.6 7.8 3.8 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.4 0 5.6 3.3 4.4 6.7-1.7 4.7-9.2 9.3-9.2 9.3z" /></svg>
                  {nc > 0 && <span>{nc}</span>}
                </button>
              )
            })()}
            {p.ia && <span className="corvo-ia" title="Perfil gerado pela IA">perfil gerado</span>}
            {podeApagar(p) && (
              <button type="button" className="corvo-lixeira" onClick={(e) => { e.stopPropagation(); setApagar(p) }} aria-label="Apagar post" title="Apagar">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg>
              </button>
            )}
          </div>
        </div>
      </article>
    )
  }
  const escrevendoIa = (id) => gerando === id && <div className="corvo-gerando">✦ A IA está escrevendo respostas…</div>

  function telaInicio() {
    return (
      <>
        <Escrever key="novo" contas={contas} placeholder="O que está acontecendo em Neveris?" rotulo="Novo post" botao="Postar"
          comOpcaoIa comIa={comIa} setComIa={setComIa} enviando={enviando} enviar={(t, f) => postar(t, f)} />
        <div className="corvo-feed">
          {posts === null && <div className="app-vazio">Carregando…</div>}
          {posts && principais.length === 0 && <div className="app-vazio">Nenhum post ainda nesta história.<br />Escreva o primeiro!</div>}
          {principais.map((p) => <Fragment key={p.id}>{post(p)}{escrevendoIa(p.id)}</Fragment>)}
        </div>
      </>
    )
  }

  function telaPost(id) {
    const p = postPorId(id)
    if (!p) return <div className="app-vazio">{posts === null ? 'Carregando…' : 'Este post foi apagado.'}</div>
    const ordem = (x, y) => x.created_at.localeCompare(y.created_at)
    const gerandoAqui = gerando && (gerando === p.id || raizDe(postPorId(gerando))?.id === p.id)
    return (
      <div className="corvo-feed">
        {post(p, { destaque: true })}
        {respostasDe(p.id).map((c) => (
          <Fragment key={c.id}>
            {post(c, { responder: true })}
            {descendem(c.id).sort(ordem).map((r) => post(r, { responder: true, aninhada: true, contexto: 'aninhada' }))}
          </Fragment>
        ))}
        {gerandoAqui && <div className="corvo-gerando">✦ A IA está escrevendo…</div>}
        <div className="corvo-fio-acoes">
          <button className="botao pequeno secundario" disabled={gerando === p.id} onClick={() => pedirRespostas(p.id)}>✦ Gerar mais respostas</button>
        </div>
        <Escrever key={'resp-' + p.id} contas={contas} placeholder={alvo ? `Responder @${alvo.usuario} como ${nomeDe(eu)}…` : `Responder como ${nomeDe(eu)}…`}
          rotulo="Responder" botao="Responder" enviando={enviando} alvo={alvo} limparAlvo={() => setAlvo(null)}
          comOpcaoIa={Boolean(alvo?.ia)} rotuloIa={`@${alvo?.usuario} responde de volta`} comIa={replicaIa} setComIa={setReplicaIa}
          enviar={(t, f) => postar(t, f, alvo?.id || p.id, Boolean(alvo?.ia && replicaIa))} />
      </div>
    )
  }

  function telaNotificacoes() {
    if (!notificacoes.length) return <div className="corvo-feed"><div className="app-vazio">Nada por aqui ainda.<br />Quando marcarem, responderem ou curtirem {nomeDe(eu)}, aparece aqui.</div></div>
    return (
      <div className="corvo-feed">
        {notificacoes.map((n, i) => {
          const a = autor(n.post)
          const quemCurtiu = n.tipo === 'curtida' ? porId[n.quem] : null
          const nome = quemCurtiu ? nomeDe(quemCurtiu) : a.nome
          const acao = n.tipo === 'curtida' ? 'curtiu seu post' : n.tipo === 'resposta' ? 'respondeu você' : 'marcou você'
          const icone = n.tipo === 'curtida' ? '♥' : n.tipo === 'resposta' ? '↩' : '@'
          return (
            <button key={i} className={`corvo-notificacao ${n.em > visto ? 'nova' : ''}`} onClick={() => abrirPost(raizDe(n.post).id)}>
              <span className={`corvo-notif-icone ${n.tipo}`}>{icone}</span>
              <span className="corvo-notif-corpo">
                <span className="corvo-notif-linha">
                  <Foto img={quemCurtiu ? quemCurtiu.imagem_url : a.img} nome={nome} cor={a.cor} tamanho={30} />
                  <span><b>{nome}</b> {acao} <small>· {tempo(n.em)}</small></span>
                </span>
                {n.post.texto && <span className="corvo-notif-texto">{n.post.texto}</span>}
              </span>
            </button>
          )
        })}
      </div>
    )
  }

  function telaPessoas() {
    const contagem = (id) => principais.filter((p) => p.autor_personagem_id === id).length
    return (
      <div className="corvo-feed">
        <p className="corvo-secao">Personagens de “{historia.titulo}”</p>
        {personagens.map((pe) => (
          <button key={pe.id} className="corvo-pessoa" onClick={() => abrirPerfil(pe.id)}>
            <Foto img={pe.imagem_url} nome={nomeDe(pe)} tamanho={44} />
            <span className="corvo-pessoa-info">
              <strong>{nomeDe(pe)}{pe.id === eu.id && <small> · você</small>}</strong>
              <small>@{handleDe(nomeDe(pe))} · {pe.tipo === 'escolhido' ? 'Escolhido' : 'Personagem'}</small>
              {perfis[pe.id]?.corvo_bio && <span className="corvo-pessoa-bio">{perfis[pe.id].corvo_bio}</span>}
            </span>
            <span className="corvo-pessoa-num">{contagem(pe.id)}<small>posts</small></span>
          </button>
        ))}
      </div>
    )
  }

  function telaPerfil(chave) {
    const ia = String(chave).startsWith('ia:')
    const pessoa = ia ? null : porId[chave]
    const deles = lista.filter((p) => chaveDe(p) === chave)
    const exemplo = deles[0]
    if (!pessoa && !exemplo) return <div className="app-vazio">Perfil não encontrado.</div>
    const nome = pessoa ? nomeDe(pessoa) : exemplo.autor_nome
    const usuario = pessoa ? handleDe(nome) : exemplo.autor_usuario
    const meu = pessoa?.id === eu.id
    const info = pessoa ? perfis[pessoa.id] : null
    const nPosts = deles.filter((p) => !p.resposta_a).length
    const nResp = deles.filter((p) => p.resposta_a).length
    const nFotos = deles.filter((p) => p.imagem_url).length
    const curtidosIds = pessoa ? curtidas.filter((c) => c.personagem_id === pessoa.id).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((c) => c.post_id) : []
    const itens = secao === 'posts' ? deles.filter((p) => !p.resposta_a) : secao === 'respostas' ? deles.filter((p) => p.resposta_a)
      : secao === 'curtidas' ? curtidosIds.map(postPorId).filter(Boolean) : deles.filter((p) => p.imagem_url)
    return (
      <div className="corvo-feed">
        <div className={`corvo-capa ${info?.corvo_capa_url ? 'com-imagem' : ''}`}
          style={info?.corvo_capa_url ? { backgroundImage: `url("${info.corvo_capa_url}")` } : undefined}
          onClick={() => info?.corvo_capa_url && setAmpliada(info.corvo_capa_url)} />
        <div className="corvo-perfil-cabeca">
          <span className="corvo-perfil-foto">
            <Foto img={pessoa?.imagem_url} nome={nome} cor={exemplo?.autor_cor} tamanho={72}
              onClick={pessoa?.imagem_url ? () => setAmpliada(pessoa.imagem_url) : undefined} />
          </span>
          {meu && !editando && <button className="botao pequeno secundario corvo-editar" onClick={() => setEditando(true)}>Editar perfil</button>}
        </div>
        {editando && meu ? (
          <EditarPerfil key={'ed-' + pessoa.id} historia={historia} pessoa={pessoa} info={info} onCancelar={() => setEditando(false)}
            onSalvo={(linha) => { setPerfis((p) => ({ ...p, [pessoa.id]: { ...(p[pessoa.id] || {}), ...linha } })); setEditando(false) }} />
        ) : (
          <div className="corvo-perfil-info">
            <strong>{nome}</strong>
            <small>@{usuario}{pessoa ? ` · ${pessoa.tipo === 'escolhido' ? 'Escolhido' : 'Personagem'}` : ' · morador de Neveris'}</small>
            {info?.corvo_bio ? <p>{info.corvo_bio}</p> : pessoa?.epiteto ? <p className="suave">{pessoa.epiteto}</p> : null}
            {ia && <span className="corvo-ia">perfil gerado pela IA</span>}
            <div className="corvo-perfil-numeros">
              {[[nPosts, 'post', 'posts'], [nResp, 'resposta', 'respostas'], [nFotos, 'foto', 'fotos'],
                [deles.reduce((t, p) => t + curtidasDe(p.id).length, 0), 'curtida recebida', 'curtidas recebidas']].map(([v, um, varios]) => (
                <span key={um}><b>{v}</b> {v === 1 ? um : varios}</span>
              ))}
            </div>
          </div>
        )}
        <div className="corvo-abas-perfil" role="tablist">
          {[['posts', 'Posts'], ['respostas', 'Respostas'], ['midia', 'Mídia'], ...(pessoa ? [['curtidas', 'Curtidas']] : [])].map(([id, r]) => (
            <button key={id} role="tab" aria-selected={secao === id} className={secao === id ? 'ativa' : ''} onClick={() => setSecao(id)}>{r}</button>
          ))}
        </div>
        {secao === 'midia' ? (
          itens.length ? (
            <div className="corvo-grade-midia">
              {itens.map((p) => <button key={p.id} onClick={() => setAmpliada(p.imagem_url)} aria-label="Ver a foto"><img src={p.imagem_url} alt="" loading="lazy" /></button>)}
            </div>
          ) : <div className="app-vazio">Nenhuma foto ainda.</div>
        ) : itens.length ? itens.map((p) => post(p, { contexto: true }))
          : <div className="app-vazio">{secao === 'posts' ? 'Nenhum post ainda.' : secao === 'curtidas' ? 'Nenhuma curtida ainda.' : 'Nenhuma resposta escrita ainda.'}</div>}
      </div>
    )
  }

  if (!historia || !eu) return null

  const nomeDoPerfil = (chave) => { const pe = porId[chave]; if (pe) return nomeDe(pe); return lista.find((p) => chaveDe(p) === chave)?.autor_nome || 'Perfil' }
  const titulo = topo?.tipo === 'notificacoes' ? 'Notificações' : topo?.tipo === 'post' ? 'Post' : topo?.tipo === 'perfil' ? nomeDoPerfil(topo.chave)
    : aba === 'pessoas' ? 'Pessoas' : aba === 'ia' ? 'Pedir à IA' : aba === 'perfil' ? 'Seu perfil' : 'Corvo'

  return (
    <div className="app corvo">
      <div className="corvo-topo">
        {topo
          ? <button className="chat-voltar" onClick={() => { setEditando(false); setAlvo(null); setSecao('posts'); setPilha((p) => p.slice(0, -1)) }} aria-label="Voltar">‹</button>
          : <span className="corvo-logo" aria-hidden="true">{ICONE_CORVO}</span>}
        <strong>{titulo}</strong>
        <small>{nomeDe(eu)}</small>
        {topo?.tipo !== 'notificacoes' && (
          <button className="corvo-sino" onClick={abrirNotificacoes} aria-label={novas ? `Notificações, ${novas} novas` : 'Notificações'} title="Notificações">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20.5a2 2 0 0 0 4 0" /></svg>
            {novas > 0 && <span className="corvo-sino-num">{novas > 9 ? '9+' : novas}</span>}
          </button>
        )}
      </div>

      {erro && (
        <div className="corvo-erro">
          <span>{erro}</span>
          <span className="corvo-erro-botoes">
            {falhou && <button className="botao pequeno secundario" disabled={Boolean(gerando)} onClick={() => pedirRespostas(falhou)}>Tentar de novo</button>}
            <button className="botao pequeno secundario" onClick={() => { setErro(''); setFalhou(null) }}>Fechar</button>
          </span>
        </div>
      )}

      <div className="corvo-corpo">
        {topo?.tipo === 'notificacoes' ? telaNotificacoes()
          : topo?.tipo === 'post' ? telaPost(topo.id)
          : topo?.tipo === 'perfil' ? telaPerfil(topo.chave)
            : aba === 'pessoas' ? telaPessoas()
              : aba === 'ia' && mestre ? (
                <PedirPost historia={historia} setErro={setErro} pedirRespostas={pedirRespostas}
                  aoCriar={(novos) => setPosts((ps) => [...novos.filter((n) => !(ps || []).some((x) => x.id === n.id)), ...(ps || [])].sort((a, b) => b.created_at.localeCompare(a.created_at)))} />
              )
              : aba === 'perfil' ? telaPerfil(eu.id)
                : telaInicio()}
      </div>

      <nav className="corvo-abas" aria-label="Seções do Corvo">
        {[
          ['inicio', 'Início', <path key="i" d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />],
          ['pessoas', 'Pessoas', <g key="p"><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><circle cx="17" cy="9" r="2.4" /><path d="M16.5 14.6c2.3.3 4 2 4.5 4.6" /></g>],
          ...(mestre ? [['ia', 'Pedir à IA', <path key="a" d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8zM18.5 15l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />]] : []),
          ['perfil', 'Perfil', <g key="u"><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20.5c.8-4 3.8-6.4 7.5-6.4s6.7 2.4 7.5 6.4" /></g>],
        ].map(([id, rotulo, desenho]) => (
          <button key={id} className={aba === id && !pilha.length ? 'ativa' : ''} onClick={() => irPara(id)} aria-label={rotulo}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{desenho}</svg>
            <span>{rotulo}</span>
          </button>
        ))}
      </nav>

      {apagar && (
        <div className="corvo-modal" onClick={() => setApagar(null)}>
          <div className="corvo-modal-caixa" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Apagar post">
            <strong>Apagar {apagar.resposta_a ? 'esta resposta' : 'este post'}?</strong>
            <p>{apagar.resposta_a ? (descendem(apagar.id).length ? 'Ela e as respostas dela somem para todos.' : 'Ela some para todos.') : 'O post e as respostas dele somem para todos.'} Não dá para desfazer.</p>
            <div>
              <button className="botao pequeno secundario" onClick={() => setApagar(null)}>Cancelar</button>
              <button className="botao pequeno perigo" onClick={confirmarApagar}>Apagar</button>
            </div>
          </div>
        </div>
      )}
      {ampliada && (
        <div className="corvo-ampliada" onClick={() => setAmpliada(null)}>
          <img src={ampliada} alt="" />
          <button aria-label="Fechar">✕</button>
        </div>
      )}
    </div>
  )
}

export const ICONE_CORVO = (
  <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true">
    {/* corvo pousado, desenho próprio */}
    <path d="M15.6 4.2c-1.7 0-3 1.1-3.4 2.6L9.4 9.2C6.7 10.2 4.6 12.6 4 15.6l-1.6 3.2 3.4-1.4c.8.5 1.7.8 2.7.9l-.9 2.5h1.3l1-2.5h1.4l-.6 2.5h1.3l.8-2.7c3.2-.9 5.4-3.8 5.4-7.1V8.8l2.9-1.1-2.6-1.3c-.5-1.3-1.7-2.2-3.4-2.2z" />
    <circle cx="16" cy="6.9" r=".8" fill="#120E18" />
  </svg>
)

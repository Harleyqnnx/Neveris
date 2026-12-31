import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'

// Corvo: app de posts (parecido com o Twitter) do Celular.
// Posts e respostas são da história escolhida; a IA (Gemini) responde aos posts com perfis inventados.

const LIMITE = 280

function tempo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'agora'
  if (s < 3600) return `${Math.floor(s / 60)} min`
  if (s < 86400) return `${Math.floor(s / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })
}

const handleDe = (p) => (p?.slug || p?.nome || 'perfil').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

function Foto({ post, pessoa }) {
  if (pessoa?.imagem_url) return <img className="corvo-foto" src={pessoa.imagem_url} alt="" />
  const nome = post.autor_nome || pessoa?.nome || '?'
  return <span className="corvo-foto letra" style={{ background: post.autor_cor || '#7A6D7F' }}>{nome.trim().charAt(0).toUpperCase()}</span>
}

export default function AppCorvo({ historia, eu, nomeDe, podeApagar }) {
  const [posts, setPosts] = useState(null)
  const [aberto, setAberto] = useState(null) // id do post com a conversa aberta
  const [texto, setTexto] = useState('')
  const [comIa, setComIa] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [gerando, setGerando] = useState(null) // id do post que está recebendo respostas
  const [erro, setErro] = useState('')
  const [falhou, setFalhou] = useState(null) // post cujas respostas da IA falharam

  const porId = useMemo(() => Object.fromEntries((historia?.personagens || []).map((p) => [p.id, p])), [historia])

  const carregar = useCallback(async () => {
    if (!historia) return
    const { data } = await supabase.from('corvo_posts').select('*').eq('cronica_id', historia.id).order('created_at', { ascending: false }).limit(300)
    setPosts(data || [])
  }, [historia])

  useEffect(() => { carregar() }, [carregar])
  useEffect(() => {
    if (!historia) return
    const ch = supabase.channel('corvo-' + historia.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'corvo_posts', filter: `cronica_id=eq.${historia.id}` }, () => carregar())
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [historia, carregar])

  const principais = (posts || []).filter((p) => !p.resposta_a)
  const respostasDe = (id) => (posts || []).filter((p) => p.resposta_a === id).sort((a, b) => a.created_at.localeCompare(b.created_at))
  const postAberto = aberto && (posts || []).find((p) => p.id === aberto)

  async function pedirRespostas(postId) {
    setGerando(postId); setErro(''); setFalhou(null)
    const { data, error } = await supabase.functions.invoke('corvo-responder', { body: { post_id: postId, quantidade: 3 } })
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

  async function postar(e, respostaA = null) {
    e?.preventDefault()
    const t = texto.trim()
    if (!t || !eu) return
    setEnviando(true); setErro('')
    const { data, error } = await supabase.from('corvo_posts').insert({
      cronica_id: historia.id, resposta_a: respostaA, autor_personagem_id: eu.id,
      autor_nome: nomeDe(eu), autor_usuario: handleDe(eu), texto: t.slice(0, LIMITE),
    }).select().single()
    setEnviando(false)
    if (error) { setErro('Não foi possível postar: ' + error.message); return }
    setTexto('')
    setPosts((ps) => [data, ...(ps || [])])
    if (!respostaA && comIa) pedirRespostas(data.id)
  }

  async function apagar(p) {
    if (!window.confirm('Apagar este post' + (p.resposta_a ? '' : ' e as respostas dele') + '?')) return
    await supabase.from('corvo_posts').delete().eq('id', p.id)
    if (aberto === p.id) setAberto(null)
    carregar()
  }

  function Post({ p, destaque }) {
    const pessoa = p.autor_personagem_id ? porId[p.autor_personagem_id] : null
    const n = respostasDe(p.id).length
    return (
      <article className={`corvo-post ${destaque ? 'destaque' : ''}`} onClick={() => { if (!p.resposta_a && !destaque) setAberto(p.id) }}>
        <Foto post={p} pessoa={pessoa} />
        <div className="corvo-post-corpo">
          <div className="corvo-post-topo">
            <strong>{p.autor_nome || pessoa?.nome}</strong>
            <span>@{p.autor_usuario}</span>
            <span>· {tempo(p.created_at)}</span>
          </div>
          <p>{p.texto}</p>
          <div className="corvo-post-acoes">
            {!p.resposta_a && <span title="Respostas">💬 {n}</span>}
            {p.ia && <span className="corvo-ia" title="Perfil gerado pela IA">perfil gerado</span>}
            {podeApagar && <button onClick={(e) => { e.stopPropagation(); apagar(p) }} aria-label="Apagar post" title="Apagar">🗑</button>}
          </div>
        </div>
      </article>
    )
  }

  if (!historia || !eu) return null

  return (
    <div className="app corvo">
      <div className="corvo-topo">
        {postAberto
          ? <button className="chat-voltar" onClick={() => setAberto(null)} aria-label="Voltar">‹</button>
          : <span className="corvo-logo" aria-hidden="true">{ICONE_CORVO}</span>}
        <strong>{postAberto ? 'Post' : 'Corvo'}</strong>
        <small>{nomeDe(eu)}</small>
      </div>

      {erro && (
        <div className="corvo-erro">
          <span>{erro}</span>
          {falhou && <button className="botao pequeno secundario" disabled={Boolean(gerando)} onClick={() => pedirRespostas(falhou)}>Tentar de novo</button>}
        </div>
      )}

      {!postAberto ? (
        <>
          <form className="corvo-escrever" onSubmit={postar}>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, LIMITE))} rows={2}
              placeholder="O que está acontecendo em Neveris?" aria-label="Novo post" />
            <div className="corvo-escrever-linha">
              <label className="corvo-ia-opcao"><input type="checkbox" checked={comIa} onChange={(e) => setComIa(e.target.checked)} /> Respostas da IA</label>
              <span className="corvo-contador">{LIMITE - texto.length}</span>
              <button className="botao pequeno" disabled={enviando || !texto.trim()}>{enviando ? '…' : 'Postar'}</button>
            </div>
          </form>
          <div className="corvo-feed">
            {posts === null && <div className="app-vazio">Carregando…</div>}
            {posts && principais.length === 0 && <div className="app-vazio">Nenhum post ainda nesta história.<br />Escreva o primeiro!</div>}
            {principais.map((p) => (
              <div key={p.id}>
                <Post p={p} />
                {gerando === p.id && <div className="corvo-gerando">✦ A IA está escrevendo respostas…</div>}
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="corvo-feed">
          <Post p={postAberto} destaque />
          {respostasDe(postAberto.id).map((r) => <Post key={r.id} p={r} />)}
          {gerando === postAberto.id && <div className="corvo-gerando">✦ A IA está escrevendo respostas…</div>}
          <div className="corvo-fio-acoes">
            <button className="botao pequeno secundario" disabled={gerando === postAberto.id} onClick={() => pedirRespostas(postAberto.id)}>✦ Gerar mais respostas</button>
          </div>
          <form className="corvo-escrever resposta" onSubmit={(e) => postar(e, postAberto.id)}>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value.slice(0, LIMITE))} rows={2}
              placeholder={`Responder como ${nomeDe(eu)}…`} aria-label="Responder" />
            <div className="corvo-escrever-linha">
              <span className="corvo-contador">{LIMITE - texto.length}</span>
              <button className="botao pequeno" disabled={enviando || !texto.trim()}>Responder</button>
            </div>
          </form>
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

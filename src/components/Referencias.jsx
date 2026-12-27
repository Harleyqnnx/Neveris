import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { supabase, enviarImagem } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import Mosaico from './Mosaico'

// Arquivo de referências de uma ficha (fotos e vídeos), em pastas e subpastas, como no Pinterest.
// Admin cria pastas, adiciona (escolher, arrastar ou colar) e remove; visitante só navega e vê.

const ehVideo = (f) => f?.type?.startsWith('video/')
const ehMidia = (f) => f?.type?.startsWith('image/') || ehVideo(f)
const LIMITE = 50 * 1024 * 1024

export function BotaoReferencias({ personagem }) {
  const [aberta, setAberta] = useState(false)
  return (
    <>
      <button className="botao secundario pequeno botao-referencias" onClick={() => setAberta(true)}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
        Referências
      </button>
      {aberta && <JanelaReferencias personagem={personagem} onFechar={() => setAberta(false)} />}
    </>
  )
}

function JanelaReferencias({ personagem, onFechar }) {
  const { admin } = useAuth()
  const [itens, setItens] = useState(null)
  const [pastaId, setPastaId] = useState(null)
  const [vendo, setVendo] = useState(null) // índice na lista de mídias da pasta
  const [enviando, setEnviando] = useState(0)
  const [erro, setErro] = useState('')
  const [soltando, setSoltando] = useState(false)
  const [novaPasta, setNovaPasta] = useState(null) // texto do nome enquanto cria
  const [renomeando, setRenomeando] = useState(null) // { id, nome }
  const arquivo = useRef(null)

  // ---------- histórico: o "voltar" do celular e o Esc sobem uma pasta; na raiz, fecham ----------
  // cada nível (pasta aberta ou foto ampliada) é uma entrada no histórico do navegador
  const nivel = useRef(0)
  const fechado = useRef(false)
  function empilhar(estado) {
    nivel.current += 1
    window.history.pushState({ ...(window.history.state || {}), neverisRef: { ...estado, nivel: nivel.current } }, '')
  }
  useEffect(() => {
    empilhar({ pasta: null, vendo: null })
    const voltar = () => {
      const st = window.history.state?.neverisRef
      if (!st) { nivel.current = 0; fechado.current = true; onFechar(); return }
      nivel.current = st.nivel
      setPastaId(st.pasta)
      setVendo(st.vendo)
    }
    window.addEventListener('popstate', voltar)
    return () => {
      window.removeEventListener('popstate', voltar)
      // fechou por outro caminho (×, clique fora): tira as entradas que sobraram
      if (!fechado.current && nivel.current > 0) window.history.go(-nivel.current)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const abrirPasta = (id) => { setPastaId(id); setVendo(null); empilhar({ pasta: id, vendo: null }) }
  const abrirMidia = (i) => { setVendo(i); empilhar({ pasta: pastaId, vendo: i }) }
  const voltarUm = () => window.history.back()
  // pelo caminho no topo: volta quantos níveis forem preciso
  function irPara(id) {
    if (id === pastaId) return
    const alvo = id === null ? 1 : caminho.findIndex((p) => p.id === id) + 2
    const passos = nivel.current - alvo
    if (passos > 0) window.history.go(-passos)
  }
  function fechar() {
    fechado.current = true
    const n = nivel.current
    nivel.current = 0
    if (n > 0) window.history.go(-n)
    else onFechar()
  }

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from('referencias').select('*').eq('personagem_id', personagem.id).order('created_at')
    if (error) setErro('Não foi possível carregar as referências: ' + error.message)
    setItens(data || [])
  }, [personagem.id])
  useEffect(() => { carregar() }, [carregar])

  // trava a rolagem da página enquanto a janela está aberta
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = antes }
  }, [])

  const todos = itens || []
  const filhos = (id) => todos.filter((i) => (i.pasta_id || null) === id)
  const pastas = filhos(pastaId).filter((i) => i.tipo === 'pasta')
  const midias = filhos(pastaId).filter((i) => i.tipo !== 'pasta')

  // caminho até a pasta atual
  const caminho = useMemo(() => {
    const c = []
    let p = todos.find((i) => i.id === pastaId)
    while (p) { c.unshift(p); p = todos.find((i) => i.id === p.pasta_id) }
    return c
  }, [todos, pastaId])

  // conta tudo dentro de uma pasta (inclusive subpastas) e acha uma capa
  function resumoPasta(id) {
    let total = 0, capa = null
    const fila = [id]
    while (fila.length) {
      const atual = fila.shift()
      for (const f of filhos(atual)) {
        if (f.tipo === 'pasta') fila.push(f.id)
        else { total++; if (!capa) capa = f }
      }
    }
    return { total, capa }
  }

  // ---------- teclado ----------
  useEffect(() => {
    const tecla = (e) => {
      if (vendo !== null) {
        if (e.key === 'Escape') voltarUm()
        if (e.key === 'ArrowRight') setVendo((v) => (v + 1) % midias.length)
        if (e.key === 'ArrowLeft') setVendo((v) => (v - 1 + midias.length) % midias.length)
        return
      }
      if (e.key === 'Escape' && novaPasta === null && !renomeando) voltarUm()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [vendo, midias.length, novaPasta, renomeando]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- ações do admin ----------
  async function adicionar(arquivos) {
    const lista = [...arquivos].filter(ehMidia)
    if (!lista.length) return
    const grandes = lista.filter((f) => f.size > LIMITE)
    if (grandes.length) setErro(`${grandes.length === 1 ? 'Um arquivo passou' : `${grandes.length} arquivos passaram`} de 50 MB e ficou de fora.`)
    else setErro('')
    const ok = lista.filter((f) => f.size <= LIMITE)
    setEnviando((n) => n + ok.length)
    await Promise.all(ok.map(async (f) => {
      try {
        const url = await enviarImagem(f, 'referencias')
        const { data, error } = await supabase.from('referencias')
          .insert({ personagem_id: personagem.id, pasta_id: pastaId, tipo: ehVideo(f) ? 'video' : 'imagem', nome: f.name, url })
          .select().single()
        if (error) throw error
        setItens((a) => [...(a || []), data])
      } catch (e) {
        setErro('Não foi possível enviar "' + f.name + '": ' + (e.message || e))
      } finally {
        setEnviando((n) => n - 1)
      }
    }))
  }

  const ocupado = useRef(false) // Enter e perder o foco não criam duas vezes
  async function criarPasta(e) {
    e.preventDefault()
    if (ocupado.current || novaPasta === null) return
    const nome = (novaPasta || '').trim()
    if (!nome) { setNovaPasta(null); return }
    ocupado.current = true
    const { data, error } = await supabase.from('referencias')
      .insert({ personagem_id: personagem.id, pasta_id: pastaId, tipo: 'pasta', nome }).select().single()
    ocupado.current = false
    if (error) { setErro('Não foi possível criar a pasta: ' + error.message); return }
    setItens((a) => [...(a || []), data])
    setNovaPasta(null)
  }

  async function renomear(e) {
    e.preventDefault()
    if (!renomeando || ocupado.current) return
    const { id, nome } = renomeando
    if (!nome.trim()) { setRenomeando(null); return }
    ocupado.current = true
    const { error } = await supabase.from('referencias').update({ nome: nome.trim() }).eq('id', id)
    ocupado.current = false
    if (error) { setErro('Não foi possível renomear: ' + error.message); return }
    setItens((a) => a.map((i) => (i.id === id ? { ...i, nome: nome.trim() } : i)))
    setRenomeando(null)
  }

  async function remover(item) {
    if (item.tipo === 'pasta') {
      const { total } = resumoPasta(item.id)
      const sub = todos.filter((i) => i.pasta_id === item.id && i.tipo === 'pasta').length
      if (!window.confirm(`Excluir a pasta "${item.nome}"${total || sub ? ` e tudo o que está dentro dela (${total} ${total === 1 ? 'arquivo' : 'arquivos'})` : ''}? Isso não pode ser desfeito.`)) return
    } else if (!window.confirm('Remover esta referência?')) return
    // junta os arquivos para apagar do armazenamento
    const apagar = [item]
    for (let k = 0; k < apagar.length; k++) apagar.push(...todos.filter((i) => i.pasta_id === apagar[k].id))
    const { error } = await supabase.from('referencias').delete().eq('id', item.id)
    if (error) { setErro('Não foi possível remover: ' + error.message); return }
    const caminhos = apagar.filter((i) => i.url?.includes('/neveris/')).map((i) => decodeURIComponent(i.url.split('/neveris/')[1]))
    if (caminhos.length) supabase.storage.from('neveris').remove(caminhos).catch(() => {})
    const ids = new Set(apagar.map((i) => i.id))
    setItens((a) => a.filter((i) => !ids.has(i.id)))
    if (vendo !== null) voltarUm()
  }

  // colar (Ctrl+V) e arrastar arquivos para dentro da janela
  useEffect(() => {
    if (!admin) return
    const colar = (e) => {
      if (e.target.closest?.('input, textarea')) return
      const fs = [...(e.clipboardData?.files || [])].filter(ehMidia)
      if (fs.length) { e.preventDefault(); e.stopImmediatePropagation(); adicionar(fs) }
    }
    document.addEventListener('paste', colar, true)
    return () => document.removeEventListener('paste', colar, true)
  })

  const atualMidia = vendo !== null ? midias[vendo] : null

  return createPortal(
    <div className="ref-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <div
        className={`ref-janela ${soltando ? 'soltando' : ''}`} role="dialog" aria-modal="true" aria-label={`Referências de ${personagem.nome}`}
        onDragOver={admin ? (e) => { e.preventDefault(); setSoltando(true) } : undefined}
        onDragLeave={admin ? (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setSoltando(false) } : undefined}
        onDrop={admin ? (e) => { e.preventDefault(); setSoltando(false); adicionar(e.dataTransfer?.files || []) } : undefined}
      >
        <header className="ref-topo">
          <div className="ref-titulo">
            <span className="rotulo-mini">Referências</span>
            <nav className="ref-caminho" aria-label="Pastas">
              <button onClick={() => irPara(null)} className={pastaId ? '' : 'atual'}>{personagem.nome}</button>
              {caminho.map((p) => (
                <span key={p.id}><i>›</i><button onClick={() => irPara(p.id)} className={p.id === pastaId ? 'atual' : ''}>{p.nome}</button></span>
              ))}
            </nav>
          </div>
          <div className="ref-acoes">
            {admin && (
              <>
                <button className="botao secundario pequeno" onClick={() => setNovaPasta('')}>+ Pasta</button>
                <button className="botao pequeno" onClick={() => arquivo.current?.click()}>+ Fotos e vídeos</button>
                <input ref={arquivo} type="file" accept="image/*,video/mp4,video/webm,video/quicktime" multiple hidden
                  onChange={(e) => { adicionar(e.target.files); e.target.value = '' }} />
              </>
            )}
            <button className="ref-fechar" onClick={fechar} aria-label="Fechar">×</button>
          </div>
        </header>

        <div className="ref-corpo">
          {erro && <p className="trilha-erro">{erro}</p>}
          {enviando > 0 && <p className="ref-enviando">Enviando {enviando} {enviando === 1 ? 'arquivo' : 'arquivos'}…</p>}
          {itens === null && <p className="suave">Carregando…</p>}

          {(pastas.length > 0 || novaPasta !== null) && (
            <div className="ref-pastas">
              {novaPasta !== null && (
                <form className="ref-pasta nova" onSubmit={criarPasta}>
                  <span className="ref-pasta-capa vazia"><IconePasta /></span>
                  <input autoFocus placeholder="Nome da pasta" value={novaPasta} onChange={(e) => setNovaPasta(e.target.value)}
                    onBlur={criarPasta} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setNovaPasta(null) } }} />
                </form>
              )}
              {pastas.map((p) => {
                const { total, capa } = resumoPasta(p.id)
                const subs = filhos(p.id).filter((i) => i.tipo === 'pasta').length
                return (
                  <div key={p.id} className="ref-pasta">
                    <button className="ref-pasta-abrir" onClick={() => abrirPasta(p.id)}>
                      <span className={`ref-pasta-capa ${capa ? '' : 'vazia'}`}>
                        {capa ? (capa.tipo === 'video' ? <video src={capa.url} muted preload="metadata" /> : <img src={capa.url} alt="" loading="lazy" />) : <IconePasta />}
                      </span>
                      {renomeando?.id === p.id ? null : (
                        <span className="ref-pasta-texto">
                          <strong>{p.nome}</strong>
                          <small>{total} {total === 1 ? 'item' : 'itens'}{subs ? ` · ${subs} ${subs === 1 ? 'pasta' : 'pastas'}` : ''}</small>
                        </span>
                      )}
                    </button>
                    {renomeando?.id === p.id && (
                      <form onSubmit={renomear} className="ref-renomear">
                        <input autoFocus value={renomeando.nome} onChange={(e) => setRenomeando({ id: p.id, nome: e.target.value })}
                          onBlur={renomear} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setRenomeando(null) } }} />
                      </form>
                    )}
                    {admin && renomeando?.id !== p.id && (
                      <div className="ref-item-acoes">
                        <button onClick={() => setRenomeando({ id: p.id, nome: p.nome })} title="Renomear" aria-label="Renomear pasta">✎</button>
                        <button onClick={() => remover(p)} title="Excluir pasta" aria-label="Excluir pasta">×</button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}

          {midias.length > 0 && (
            <Mosaico larguraMin={190} espaco={12}>
              {midias.map((m, i) => (
                <div key={m.id} className="ref-midia">
                  <button className="ref-midia-abrir" onClick={() => abrirMidia(i)} aria-label={`Abrir ${m.nome || 'referência'}`}>
                    {m.tipo === 'video'
                      ? <><video src={m.url} muted preload="metadata" playsInline /><span className="ref-play" aria-hidden="true">▶</span></>
                      : <img src={m.url} alt={m.nome || ''} loading="lazy" />}
                  </button>
                  {admin && (
                    <div className="ref-item-acoes">
                      <button onClick={() => remover(m)} title="Remover" aria-label="Remover referência">×</button>
                    </div>
                  )}
                </div>
              ))}
            </Mosaico>
          )}

          {itens !== null && !pastas.length && !midias.length && novaPasta === null && (
            <div className="ref-vazio">
              <IconePasta tamanho={34} />
              <p>{pastaId ? 'Esta pasta está vazia.' : 'Nenhuma referência ainda.'}</p>
              {admin && <small>Crie uma pasta, escolha arquivos, arraste para cá ou cole com Ctrl+V.</small>}
            </div>
          )}
        </div>

        {admin && soltando && <div className="ref-soltar">Solte para adicionar {caminho.length ? `em "${caminho.at(-1).nome}"` : 'aqui'}</div>}

        {atualMidia && (
          <div className="ref-visor" onMouseDown={(e) => { if (e.target === e.currentTarget) voltarUm() }}>
            {atualMidia.tipo === 'video'
              ? <video key={atualMidia.id} src={atualMidia.url} controls autoPlay playsInline />
              : <img key={atualMidia.id} src={atualMidia.url} alt={atualMidia.nome || ''} />}
            {midias.length > 1 && (
              <>
                <button className="ref-seta esq" onClick={() => setVendo((v) => (v - 1 + midias.length) % midias.length)} aria-label="Anterior">‹</button>
                <button className="ref-seta dir" onClick={() => setVendo((v) => (v + 1) % midias.length)} aria-label="Próxima">›</button>
              </>
            )}
            <div className="ref-visor-topo">
              <span>{vendo + 1} / {midias.length}</span>
              <a href={atualMidia.url} target="_blank" rel="noreferrer">Abrir original</a>
              {admin && <button onClick={() => remover(atualMidia)}>Remover</button>}
              <button onClick={voltarUm} aria-label="Fechar">×</button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

function IconePasta({ tamanho = 22 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z" />
    </svg>
  )
}

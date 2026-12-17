import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Estrela } from '../components/Icones'
import { supabase } from '../lib/supabase'

const NOME_APP = 'Sussurro'

function ler(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v === null ? padrao : JSON.parse(v) } catch { return padrao }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* sem armazenamento */ }
}

function hora(iso) {
  const d = new Date(iso)
  const hoje = new Date()
  if (d.toDateString() === hoje.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function Avatar({ p, nome, tamanho = 44 }) {
  const texto = (p?.nome || nome || '?').trim()
  return p?.imagem_url
    ? <img className="cel-avatar" src={p.imagem_url} alt="" style={{ width: tamanho, height: tamanho }} />
    : <span className="cel-avatar cel-letra" style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}>{texto[0]?.toUpperCase()}</span>
}

function Relogio() {
  const [agora, setAgora] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 15000); return () => clearInterval(t) }, [])
  return <span>{agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
}

export default function Celular() {
  const [modo, setModo] = useState(() => ler('neveris-celular-modo', 'jogador')) // jogador | mestre
  const [quem, setQuem] = useState(() => ler('neveris-celular-quem', { id: null, nome: '' })) // identidade do jogador
  const [personagens, setPersonagens] = useState([])
  const [conversas, setConversas] = useState([])
  const [naoLidas, setNaoLidas] = useState({})
  const [aberta, setAberta] = useState(null) // { conversa?, contato, remetente }
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const fim = useRef(null)
  const abertaRef = useRef(null)
  abertaRef.current = aberta

  useEffect(() => guardar('neveris-celular-modo', modo), [modo])
  useEffect(() => guardar('neveris-celular-quem', quem), [quem])

  const escolhidos = personagens.filter((p) => p.tipo === 'escolhido')
  const temIdentidade = Boolean(quem.id || quem.nome.trim())

  useEffect(() => {
    supabase.from('personagens').select('id, nome, tipo, imagem_url, epiteto').order('nome')
      .then(({ data }) => setPersonagens(data || []))
  }, [])

  const carregarConversas = useCallback(async () => {
    const { data, error } = await supabase.from('conversas')
      .select('*, contato:personagens!conversas_contato_id_fkey(id, nome, imagem_url), remetente:personagens!conversas_remetente_personagem_id_fkey(id, nome, imagem_url), mensagens(texto, lado, created_at)')
      .order('ultima_em', { ascending: false })
      .order('created_at', { referencedTable: 'mensagens', ascending: false })
      .limit(1, { referencedTable: 'mensagens' })
    if (error) { setErro(error.message); return }
    setConversas(data || [])
    // conta as não lidas de cada lado
    const ids = (data || []).map((c) => c.id)
    if (!ids.length) { setNaoLidas({}); return }
    const { data: msgs } = await supabase.from('mensagens').select('conversa_id, lado, created_at')
      .in('conversa_id', ids).order('created_at', { ascending: false }).limit(3000)
    const mapa = {}
    for (const c of data) mapa[c.id] = { jogador: 0, mestre: 0 }
    for (const m of msgs || []) {
      const c = data.find((x) => x.id === m.conversa_id)
      if (m.lado === 'jogador' && m.created_at > c.visto_mestre_em) mapa[c.id].mestre++
      if (m.lado === 'contato' && m.created_at > c.visto_jogador_em) mapa[c.id].jogador++
    }
    setNaoLidas(mapa)
  }, [])

  useEffect(() => {
    carregarConversas()
    const t = setInterval(carregarConversas, 20000) // reserva, caso o tempo real caia
    return () => clearInterval(t)
  }, [carregarConversas])

  const marcarVisto = useCallback(async (conversaId, lado) => {
    await supabase.from('conversas').update({ [lado === 'mestre' ? 'visto_mestre_em' : 'visto_jogador_em']: new Date().toISOString() }).eq('id', conversaId)
  }, [])

  // tempo real: mensagens novas chegam sozinhas
  useEffect(() => {
    const canal = supabase.channel('celular-neveris')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, (ev) => {
        const m = ev.new
        const a = abertaRef.current
        if (a?.conversa?.id === m.conversa_id) {
          setMensagens((lista) => (lista.some((x) => x.id === m.id) ? lista : [...lista, m]))
          const meuLado = ler('neveris-celular-modo', 'jogador')
          if ((meuLado === 'mestre' && m.lado === 'jogador') || (meuLado === 'jogador' && m.lado === 'contato')) marcarVisto(m.conversa_id, meuLado)
        }
        carregarConversas()
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'conversas' }, () => carregarConversas())
      .subscribe()
    return () => { supabase.removeChannel(canal) }
  }, [carregarConversas, marcarVisto])

  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [mensagens, aberta])

  // conversa do jogador atual com um contato (se já existir)
  function conversaDoJogador(contatoId) {
    return conversas.find((c) => c.contato_id === contatoId &&
      (quem.id ? c.remetente_personagem_id === quem.id : !c.remetente_personagem_id && c.remetente_nome.toLowerCase() === quem.nome.trim().toLowerCase()))
  }

  async function abrir(contato, conversa) {
    setErro(''); setTexto('')
    const remetente = conversa
      ? (conversa.remetente || { nome: conversa.remetente_nome })
      : (quem.id ? personagens.find((p) => p.id === quem.id) : { nome: quem.nome.trim() })
    setAberta({ contato, conversa, remetente })
    setMensagens([])
    if (conversa) {
      const { data } = await supabase.from('mensagens').select('*').eq('conversa_id', conversa.id).order('created_at')
      setMensagens(data || [])
      await marcarVisto(conversa.id, modo)
      carregarConversas()
    }
  }

  async function enviar(e) {
    e?.preventDefault()
    const t = texto.trim()
    if (!t || !aberta || enviando) return
    setEnviando(true); setErro('')
    let conversa = aberta.conversa
    if (!conversa) {
      const { data, error } = await supabase.from('conversas').insert({
        contato_id: aberta.contato.id,
        remetente_personagem_id: quem.id || null,
        remetente_nome: quem.id ? personagens.find((p) => p.id === quem.id)?.nome : quem.nome.trim(),
      }).select('*').single()
      if (error) { setErro(error.message); setEnviando(false); return }
      conversa = data
      setAberta((a) => ({ ...a, conversa }))
    }
    const lado = modo === 'mestre' ? 'contato' : 'jogador'
    const { data: msg, error } = await supabase.from('mensagens').insert({ conversa_id: conversa.id, lado, texto: t }).select('*').single()
    setEnviando(false)
    if (error) { setErro('Não foi possível enviar: ' + error.message); return }
    setTexto('')
    setMensagens((lista) => (lista.some((x) => x.id === msg.id) ? lista : [...lista, msg]))
    await marcarVisto(conversa.id, modo)
    carregarConversas()
  }

  async function apagarConversa() {
    if (!aberta?.conversa) return
    if (!window.confirm('Apagar esta conversa e todas as mensagens? Isso não pode ser desfeito.')) return
    await supabase.from('conversas').delete().eq('id', aberta.conversa.id)
    setAberta(null)
    carregarConversas()
  }

  function trocarModo(m) {
    setModo(m); setAberta(null); setBusca('')
    carregarConversas()
  }

  // ---- listas ----
  const termo = busca.trim().toLowerCase()
  const contatosJogador = useMemo(() => personagens
    .filter((p) => p.id !== quem.id)
    .filter((p) => !termo || p.nome.toLowerCase().includes(termo))
    .map((p) => ({ p, conversa: conversaDoJogador(p.id) }))
    .sort((a, b) => (b.conversa?.ultima_em || '').localeCompare(a.conversa?.ultima_em || '') || a.p.nome.localeCompare(b.p.nome)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [personagens, conversas, quem, termo])

  const conversasMestre = conversas.filter((c) => !termo ||
    c.contato?.nome.toLowerCase().includes(termo) || c.remetente_nome.toLowerCase().includes(termo))

  const totalNaoLidas = Object.values(naoLidas).reduce((s, n) => s + (modo === 'mestre' ? n.mestre : 0), 0)

  // ---- chat aberto ----
  const minhaMensagem = (m) => (modo === 'mestre' ? m.lado === 'contato' : m.lado === 'jogador')
  const outro = aberta ? (modo === 'mestre' ? aberta.remetente : aberta.contato) : null

  return (
    <div className="container">
      <header className="pagina-topo" style={{ paddingBottom: 24 }}>
        <div className="sobretitulo"><Estrela tamanho={12} /> Só para admins</div>
        <h1>Celular</h1>
        <p>Mande mensagens aos personagens de Neveris pelo {NOME_APP}. O mestre responde do outro lado, como o personagem.</p>
      </header>

      <div className="celular-layout">
        <aside className="celular-controles">
          <div className="cartao-lateral">
            <h3>De que lado você está?</h3>
            <div className="trio" style={{ justifyContent: 'flex-start' }}>
              <button className={`filtro ${modo === 'jogador' ? 'ativo' : ''}`} onClick={() => trocarModo('jogador')}>Jogador</button>
              <button className={`filtro ${modo === 'mestre' ? 'ativo' : ''}`} onClick={() => trocarModo('mestre')}>
                Mestre {totalNaoLidas > 0 && `(${totalNaoLidas})`}
              </button>
            </div>
            <p className="suave" style={{ margin: '12px 0 0', fontSize: '.9rem' }}>
              {modo === 'jogador'
                ? 'Você escreve como o seu personagem e conversa com quem quiser.'
                : 'Você vê todas as conversas e responde como o personagem que recebeu a mensagem.'}
            </p>
          </div>

          {modo === 'jogador' && (
            <div className="cartao-lateral">
              <h3>Quem é você?</h3>
              <select value={quem.id || (quem.nome ? '__nome' : '')} onChange={(e) => {
                const v = e.target.value
                setAberta(null)
                if (v === '__nome') setQuem({ id: null, nome: quem.id ? '' : quem.nome })
                else if (!v) setQuem({ id: null, nome: '' })
                else setQuem({ id: v, nome: '' })
              }} aria-label="Escolha quem você é">
                <option value="">Escolha…</option>
                <optgroup label="Escolhidos">
                  {escolhidos.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </optgroup>
                <option value="__nome">Outro nome…</option>
              </select>
              {!quem.id && (
                <input className="cel-nome" placeholder="Ou digite um nome" value={quem.nome}
                  onChange={(e) => { setAberta(null); setQuem({ id: null, nome: e.target.value }) }} aria-label="Seu nome" />
              )}
            </div>
          )}
        </aside>

        {/* ---------- o celular ---------- */}
        <div className="celular">
          <div className="celular-tela">
            <div className="celular-status">
              <Relogio />
              <span className="celular-entalhe" />
              <span className="celular-icones">●●●● 5G ▮</span>
            </div>

            {!aberta ? (
              <div className="app">
                <div className="app-topo">
                  <div>
                    <strong>{NOME_APP}</strong>
                    <small>{modo === 'mestre' ? 'Caixa do mestre' : temIdentidade ? `como ${quem.id ? personagens.find((p) => p.id === quem.id)?.nome || '…' : quem.nome}` : 'escolha quem você é'}</small>
                  </div>
                  <Estrela tamanho={18} />
                </div>
                <div className="app-busca">
                  <input placeholder={modo === 'mestre' ? 'Buscar conversa' : 'Buscar contato'} value={busca} onChange={(e) => setBusca(e.target.value)} />
                </div>

                <div className="app-lista">
                  {modo === 'jogador' && !temIdentidade && (
                    <div className="app-vazio">Escolha um Escolhido ou digite um nome ao lado para começar.</div>
                  )}
                  {modo === 'jogador' && temIdentidade && contatosJogador.map(({ p, conversa }) => {
                    const ult = conversa?.mensagens?.[0]
                    const n = conversa ? naoLidas[conversa.id]?.jogador : 0
                    return (
                      <button key={p.id} className="app-item" onClick={() => abrir(p, conversa)}>
                        <Avatar p={p} />
                        <span className="app-item-texto">
                          <strong>{p.nome}</strong>
                          <small>{ult ? `${ult.lado === 'jogador' ? 'Você: ' : ''}${ult.texto}` : (p.epiteto || 'Toque para conversar')}</small>
                        </span>
                        <span className="app-item-meta">
                          {ult && <small>{hora(ult.created_at)}</small>}
                          {n > 0 && <span className="app-badge">{n}</span>}
                        </span>
                      </button>
                    )
                  })}
                  {modo === 'mestre' && conversasMestre.length === 0 && (
                    <div className="app-vazio">Nenhuma conversa ainda. Quando um jogador mandar mensagem, ela aparece aqui.</div>
                  )}
                  {modo === 'mestre' && conversasMestre.map((c) => {
                    const ult = c.mensagens?.[0]
                    const n = naoLidas[c.id]?.mestre
                    return (
                      <button key={c.id} className="app-item" onClick={() => abrir(c.contato, c)}>
                        <Avatar p={c.contato} />
                        <span className="app-item-texto">
                          <strong>{c.contato?.nome}</strong>
                          <small className="de-para">com {c.remetente_nome}</small>
                          <small>{ult ? `${ult.lado === 'contato' ? 'Você: ' : ''}${ult.texto}` : '—'}</small>
                        </span>
                        <span className="app-item-meta">
                          {ult && <small>{hora(ult.created_at)}</small>}
                          {n > 0 && <span className="app-badge">{n}</span>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="app chat">
                <div className="app-topo chat-topo">
                  <button className="chat-voltar" onClick={() => { setAberta(null); carregarConversas() }} aria-label="Voltar">‹</button>
                  <Avatar p={outro?.id ? outro : null} nome={outro?.nome} tamanho={36} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong>{outro?.nome}</strong>
                    <small>{modo === 'mestre' ? `você responde como ${aberta.contato.nome}` : 'online'}</small>
                  </div>
                  {aberta.conversa && <button className="chat-apagar" onClick={apagarConversa} aria-label="Apagar conversa" title="Apagar conversa">🗑</button>}
                </div>

                <div className="chat-mensagens">
                  {mensagens.length === 0 && (
                    <div className="app-vazio">{modo === 'mestre' ? 'Sem mensagens.' : `Diga oi para ${aberta.contato.nome}.`}</div>
                  )}
                  {mensagens.map((m, i) => {
                    const minha = minhaMensagem(m)
                    const novoDia = i === 0 || new Date(m.created_at).toDateString() !== new Date(mensagens[i - 1].created_at).toDateString()
                    return (
                      <div key={m.id} style={{ display: 'contents' }}>
                        {novoDia && <div className="chat-dia">{new Date(m.created_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</div>}
                        <div className={`bolha ${minha ? 'minha' : 'dele'}`}>
                          <span>{m.texto}</span>
                          <small>{new Date(m.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={fim} />
                </div>

                {erro && <div className="chat-erro">{erro}</div>}
                <form className="chat-envio" onSubmit={enviar}>
                  <textarea rows={1} value={texto} placeholder="Mensagem" aria-label="Mensagem"
                    onChange={(e) => setTexto(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() } }} />
                  <button disabled={!texto.trim() || enviando} aria-label="Enviar">➤</button>
                </form>
              </div>
            )}
            <div className="celular-barra" />
          </div>
        </div>
      </div>
    </div>
  )
}

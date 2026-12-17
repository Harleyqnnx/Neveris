import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { Carregando } from '../components/Comuns'
import { supabase } from '../lib/supabase'

const NOME_APP = 'Sussurro'
const CONFIG_VAZIA = { modo: null, historiaId: null, euId: null }

function ler(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v === null ? padrao : JSON.parse(v) } catch { return padrao }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* sem armazenamento */ }
}

function hora(iso) {
  const d = new Date(iso)
  if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function Avatar({ p, tamanho = 44 }) {
  const texto = (p?.nome || '?').trim()
  return p?.imagem_url
    ? <img className="cel-avatar" src={p.imagem_url} alt="" style={{ width: tamanho, height: tamanho }} />
    : <span className="cel-avatar cel-letra" style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}>{texto[0]?.toUpperCase()}</span>
}

function Relogio() {
  const [agora, setAgora] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setAgora(new Date()), 15000); return () => clearInterval(t) }, [])
  return <span>{agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
}

// ---------- Tela de entrada: lado → história → personagem ----------
function Entrada({ config, setConfig, historias }) {
  const historia = historias.find((h) => h.id === config.historiaId)
  const passo = !config.modo ? 1 : !historia ? 2 : 3
  const mestre = config.modo === 'mestre'
  const opcoes = historia
    ? historia.personagens.filter((p) => p.tipo === (mestre ? 'personagem' : 'escolhido'))
    : []

  return (
    <div className="entrada-cel">
      <div className="entrada-passos" aria-label={`Passo ${passo} de 3`}>
        {[1, 2, 3].map((n) => <span key={n} className={n <= passo ? 'feito' : ''} />)}
      </div>

      {passo === 1 && (
        <>
          <h2>Como você vai entrar?</h2>
          <p className="suave">Escolha o seu lado da conversa.</p>
          <div className="entrada-lados">
            <button className="entrada-lado" onClick={() => setConfig({ ...CONFIG_VAZIA, modo: 'jogador' })}>
              <strong>Jogador</strong>
              <small>Escreve como o seu Escolhido e manda mensagem aos personagens da história.</small>
            </button>
            <button className="entrada-lado" onClick={() => setConfig({ ...CONFIG_VAZIA, modo: 'mestre' })}>
              <strong>Mestre</strong>
              <small>Recebe as mensagens e responde como um personagem da história.</small>
            </button>
          </div>
        </>
      )}

      {passo === 2 && (
        <>
          <button className="entrada-voltar" onClick={() => setConfig(CONFIG_VAZIA)}>← {mestre ? 'Mestre' : 'Jogador'}</button>
          <h2>Qual história?</h2>
          <p className="suave">Só aparecem os personagens vinculados à história escolhida.</p>
          {historias.length === 0 ? (
            <div className="aviso" style={{ textAlign: 'left' }}>
              Ainda não há nenhuma crônica da categoria <strong>História</strong>. Crie uma no Painel e marque os personagens que fazem parte dela.
              <div style={{ marginTop: 10 }}><Link to="/admin/cronica/novo" className="botao pequeno">+ Nova crônica</Link></div>
            </div>
          ) : (
            <div className="entrada-lista">
              {historias.map((h) => (
                <button key={h.id} className="entrada-historia" onClick={() => setConfig({ ...config, historiaId: h.id, euId: null })}>
                  <span className="entrada-capa">{h.capa_url ? <img src={h.capa_url} alt="" /> : <Estrela tamanho={22} />}</span>
                  <strong>{h.titulo}</strong>
                  <small>{h.personagens.length ? h.personagens.map((p) => p.nome).join(', ') : 'Nenhum personagem vinculado'}</small>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {passo === 3 && (
        <>
          <button className="entrada-voltar" onClick={() => setConfig({ ...config, historiaId: null, euId: null })}>← {historia.titulo}</button>
          <h2>{mestre ? 'Responder como quem?' : 'Qual Escolhido?'}</h2>
          <p className="suave">{mestre
            ? 'Personagens do Bestiário vinculados à história. Você recebe as mensagens enviadas a ele e responde por ele.'
            : 'Você vai conversar com os outros personagens desta história.'}</p>
          {opcoes.length === 0 ? (
            <div className="aviso" style={{ textAlign: 'left' }}>
              {mestre ? 'Nenhuma ficha com a tag Personagem (do Bestiário) está vinculada a esta história.' : 'Nenhum Escolhido está vinculado a esta história.'}{' '}
              Abra a crônica no Painel e marque os personagens em “Personagens nesta crônica”.
              <div style={{ marginTop: 10 }}><Link to={`/admin/cronica/${historia.id}`} className="botao pequeno">Editar “{historia.titulo}”</Link></div>
            </div>
          ) : (
            <div className="entrada-personagens">
              {opcoes.map((p) => (
                <button key={p.id} className="entrada-personagem" onClick={() => setConfig({ ...config, euId: p.id })}>
                  <Avatar p={p} tamanho={64} />
                  <strong>{p.nome}</strong>
                  {p.epiteto && <small>{p.epiteto}</small>}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Celular() {
  const [config, setConfigBruta] = useState(() => ({ ...CONFIG_VAZIA, ...ler('neveris-celular', {}) }))
  const [historias, setHistorias] = useState(null)
  const [conversas, setConversas] = useState([])
  const [naoLidas, setNaoLidas] = useState({})
  const [aberta, setAberta] = useState(null) // { conversa?, contato, remetente }
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false) // seletor do botão "+"
  const [perfilAberto, setPerfilAberto] = useState(false) // tela de perfil do jogador
  const [apelidos, setApelidos] = useState({}) // personagem_id -> apelido nesta história
  const [apelidoEdit, setApelidoEdit] = useState('')
  const [salvandoApelido, setSalvandoApelido] = useState(false)
  const [msgPerfil, setMsgPerfil] = useState('')
  const [fotoAmpliada, setFotoAmpliada] = useState(false)
  const fim = useRef(null)
  const abertaRef = useRef(null)
  abertaRef.current = aberta
  const configRef = useRef(config)
  configRef.current = config

  const setConfig = (c) => { setConfigBruta(c); setAberta(null); setBusca(''); setNovaAberta(false); setPerfilAberto(false); setFotoAmpliada(false) }
  useEffect(() => guardar('neveris-celular', config), [config])

  // histórias = crônicas da categoria "História", com os personagens vinculados
  useEffect(() => {
    supabase.from('cronicas')
      .select('id, titulo, capa_url, cronica_personagens(personagens(id, nome, tipo, imagem_url, epiteto))')
      .eq('categoria', 'historia').order('created_at', { ascending: false })
      .then(({ data }) => setHistorias((data || []).map((h) => ({
        ...h,
        personagens: (h.cronica_personagens || []).map((l) => l.personagens).filter(Boolean).sort((a, b) => a.nome.localeCompare(b.nome)),
      }))))
  }, [])

  const historia = historias?.find((h) => h.id === config.historiaId)
  const mestre = config.modo === 'mestre'
  // mestre só usa fichas "Personagem" do Bestiário; jogador só usa Escolhidos
  const fichasMestre = historia?.personagens.filter((p) => p.tipo === 'personagem') || []
  const fichasJogador = historia?.personagens.filter((p) => p.tipo === 'escolhido') || []
  const eu = (mestre ? fichasMestre : fichasJogador).find((p) => p.id === config.euId)
  const pronto = Boolean(config.modo && historia && eu)

  // se a história ou o personagem deixarem de existir, volta para a escolha
  useEffect(() => {
    if (!historias) return
    if (config.historiaId && !historia) setConfigBruta((c) => ({ ...c, historiaId: null, euId: null }))
    else if (config.euId && historia && !eu) setConfigBruta((c) => ({ ...c, euId: null }))
  }, [historias, historia, eu, config.historiaId, config.euId])

  const carregarConversas = useCallback(async () => {
    const c = configRef.current
    if (!c.historiaId) { setConversas([]); setApelidos({}); return }
    supabase.from('celular_perfis').select('personagem_id, apelido').eq('cronica_id', c.historiaId)
      .then(({ data: ps }) => setApelidos(Object.fromEntries((ps || []).map((x) => [x.personagem_id, x.apelido]))))
    const { data, error } = await supabase.from('conversas')
      .select('*, mensagens(texto, lado, created_at)')
      .eq('cronica_id', c.historiaId)
      .order('ultima_em', { ascending: false })
      .order('created_at', { referencedTable: 'mensagens', ascending: false })
      .limit(1, { referencedTable: 'mensagens' })
    if (error) { setErro(error.message); return }
    setConversas(data || [])
    const ids = (data || []).map((x) => x.id)
    if (!ids.length) { setNaoLidas({}); return }
    const { data: msgs } = await supabase.from('mensagens').select('conversa_id, lado, created_at')
      .in('conversa_id', ids).order('created_at', { ascending: false }).limit(3000)
    const mapa = {}
    for (const x of data) mapa[x.id] = { jogador: 0, mestre: 0 }
    for (const m of msgs || []) {
      const conv = data.find((x) => x.id === m.conversa_id)
      if (!conv) continue
      if (m.lado === 'jogador' && m.created_at > conv.visto_mestre_em) mapa[conv.id].mestre++
      if (m.lado === 'contato' && m.created_at > conv.visto_jogador_em) mapa[conv.id].jogador++
    }
    setNaoLidas(mapa)
  }, [])

  useEffect(() => {
    carregarConversas()
    const t = setInterval(carregarConversas, 20000) // reserva, caso o tempo real caia
    return () => clearInterval(t)
  }, [carregarConversas, config.historiaId])

  const marcarVisto = useCallback(async (conversaId, lado) => {
    await supabase.from('conversas').update({ [lado === 'mestre' ? 'visto_mestre_em' : 'visto_jogador_em']: new Date().toISOString() }).eq('id', conversaId)
  }, [])

  // tempo real
  useEffect(() => {
    const canal = supabase.channel('celular-neveris')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, (ev) => {
        const m = ev.new
        const a = abertaRef.current
        if (a?.conversa?.id === m.conversa_id) {
          setMensagens((lista) => (lista.some((x) => x.id === m.id) ? lista : [...lista, m]))
          const lado = configRef.current.modo
          if ((lado === 'mestre' && m.lado === 'jogador') || (lado === 'jogador' && m.lado === 'contato')) marcarVisto(m.conversa_id, lado)
        }
        carregarConversas()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversas' }, () => carregarConversas())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'celular_perfis' }, () => carregarConversas())
      .subscribe()
    return () => { supabase.removeChannel(canal) }
  }, [carregarConversas, marcarVisto])

  useEffect(() => { fim.current?.scrollIntoView({ block: 'end' }) }, [mensagens, aberta])

  const porId = (id) => historia?.personagens.find((p) => p.id === id)
  // nome usado no chat: o apelido do Escolhido, se ele tiver um
  const nomeChat = (p) => (p ? apelidos[p.id] || p.nome : '')

  function abrirPerfil() {
    setApelidoEdit(apelidos[eu.id] || '')
    setMsgPerfil('')
    setPerfilAberto(true)
  }

  async function salvarApelido(e) {
    e.preventDefault()
    const novo = apelidoEdit.trim()
    setSalvandoApelido(true); setMsgPerfil('')
    const { error } = novo
      ? await supabase.from('celular_perfis').upsert({ cronica_id: historia.id, personagem_id: eu.id, apelido: novo, updated_at: new Date().toISOString() })
      : await supabase.from('celular_perfis').delete().eq('cronica_id', historia.id).eq('personagem_id', eu.id)
    setSalvandoApelido(false)
    if (error) { setMsgPerfil('Não foi possível salvar: ' + error.message); return }
    setApelidos((a) => { const n = { ...a }; if (novo) n[eu.id] = novo; else delete n[eu.id]; return n })
    setMsgPerfil(novo ? 'Apelido salvo.' : 'Apelido removido. Vai aparecer o nome da ficha.')
  }

  async function abrir(contato, conversa, remetente) {
    setErro(''); setTexto('')
    setAberta({ contato, conversa, remetente })
    setMensagens([])
    if (conversa) {
      const { data } = await supabase.from('mensagens').select('*').eq('conversa_id', conversa.id).order('created_at')
      setMensagens(data || [])
      await marcarVisto(conversa.id, config.modo)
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
        cronica_id: historia.id,
        contato_id: aberta.contato.id,
        remetente_personagem_id: aberta.remetente.id,
        remetente_nome: aberta.remetente.nome,
      }).select('*').single()
      if (error) { setErro(error.message); setEnviando(false); return }
      conversa = data
      setAberta((a) => ({ ...a, conversa }))
    }
    const lado = mestre ? 'contato' : 'jogador'
    const { data: msg, error } = await supabase.from('mensagens').insert({ conversa_id: conversa.id, lado, texto: t }).select('*').single()
    setEnviando(false)
    if (error) { setErro('Não foi possível enviar: ' + error.message); return }
    setTexto('')
    setMensagens((lista) => (lista.some((x) => x.id === msg.id) ? lista : [...lista, msg]))
    await marcarVisto(conversa.id, config.modo)
    carregarConversas()
  }

  async function apagarConversa() {
    if (!aberta?.conversa) return
    if (!window.confirm('Apagar esta conversa e todas as mensagens? Isso não pode ser desfeito.')) return
    await supabase.from('conversas').delete().eq('id', aberta.conversa.id)
    setAberta(null)
    carregarConversas()
  }

  // ---- listas ----
  const termo = busca.trim().toLowerCase()

  // jogador: conversas do seu Escolhido com personagens do Bestiário desta história
  const conversasJogador = !mestre && eu
    ? conversas.filter((c) => c.remetente_personagem_id === eu.id && fichasMestre.some((p) => p.id === c.contato_id))
      .map((c) => ({ c, outro: porId(c.contato_id) }))
      .filter(({ outro: o }) => !termo || o.nome.toLowerCase().includes(termo))
    : []
  // mestre: conversas com o personagem que ele está interpretando
  const conversasMestre = mestre && eu
    ? conversas.filter((c) => c.contato_id === eu.id && fichasJogador.some((p) => p.id === c.remetente_personagem_id))
      .map((c) => ({ c, outro: porId(c.remetente_personagem_id) }))
      .filter(({ outro: o }) => !termo || o.nome.toLowerCase().includes(termo))
    : []
  const listaConversas = mestre ? conversasMestre : conversasJogador

  // botão "+": jogador escolhe um personagem do Bestiário, mestre escolhe um Escolhido
  const opcoesNova = mestre ? fichasJogador : fichasMestre
  function conversaCom(p) {
    return mestre
      ? conversas.find((c) => c.contato_id === eu.id && c.remetente_personagem_id === p.id)
      : conversas.find((c) => c.contato_id === p.id && c.remetente_personagem_id === eu.id)
  }
  function iniciarCom(p) {
    setNovaAberta(false)
    const c = conversaCom(p)
    if (mestre) abrir(eu, c, p)
    else abrir(p, c, eu)
  }

  // não lidas por personagem (para o mestre ver quem tem mensagem esperando)
  const naoLidasPorPersonagem = {}
  for (const c of conversas) naoLidasPorPersonagem[c.contato_id] = (naoLidasPorPersonagem[c.contato_id] || 0) + (naoLidas[c.id]?.mestre || 0)

  const naoLidasOutros = Object.entries(naoLidasPorPersonagem).reduce((s, [id, n]) => s + (id !== eu?.id ? n : 0), 0)

  const minhaMensagem = (m) => (mestre ? m.lado === 'contato' : m.lado === 'jogador')
  const outro = aberta ? (mestre ? aberta.remetente : aberta.contato) : null

  if (historias === null) return <Carregando />

  return (
    <div className="container">
      <header className="pagina-topo" style={{ paddingBottom: 24 }}>
        <div className="sobretitulo"><Estrela tamanho={12} /> Só para admins</div>
        <h1>Celular</h1>
        <p>Mande mensagens aos personagens de Neveris pelo {NOME_APP}. O mestre responde do outro lado, como o personagem.</p>
      </header>

      {!pronto ? (
        <div style={{ paddingBottom: 90 }}>
          <Entrada config={config} setConfig={setConfig} historias={historias} />
        </div>
      ) : (
        <div className="celular-layout so-celular">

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
                    <button className="foto-perfil" onClick={abrirPerfil} aria-label="Abrir o perfil" title="Perfil">
                      <Avatar p={eu} tamanho={40} />
                      {mestre && naoLidasOutros > 0 && <span className="app-badge foto-aviso">{naoLidasOutros}</span>}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{NOME_APP}</strong>
                      <small>{nomeChat(eu)}{mestre && apelidos[eu.id] ? ` · ${eu.nome}` : ''}</small>
                    </div>
                    <Estrela tamanho={18} />
                  </div>
                  <div className="app-busca">
                    <input placeholder={mestre ? 'Buscar conversa' : 'Buscar contato'} value={busca} onChange={(e) => setBusca(e.target.value)} />
                  </div>

                  <div className="app-lista">
                    {listaConversas.length === 0 && (
                      <div className="app-vazio">
                        {mestre ? `Nenhuma conversa de ${nomeChat(eu)} ainda.` : 'Nenhuma conversa ainda.'}<br />
                        Toque no <strong>+</strong> para mandar a primeira mensagem.
                      </div>
                    )}
                    {listaConversas.map(({ c, outro: o }) => {
                      const ult = c.mensagens?.[0]
                      const n = naoLidas[c.id]?.[mestre ? 'mestre' : 'jogador']
                      const meuLado = mestre ? 'contato' : 'jogador'
                      return (
                        <button key={c.id} className="app-item" onClick={() => (mestre ? abrir(eu, c, o) : abrir(o, c, eu))}>
                          <Avatar p={o} />
                          <span className="app-item-texto">
                            <strong>{nomeChat(o)}</strong>
                            {mestre && apelidos[o.id] && <small className="nome-real">{o.nome}</small>}
                            <small>{ult ? `${ult.lado === meuLado ? 'Você: ' : ''}${ult.texto}` : '—'}</small>
                          </span>
                          <span className="app-item-meta">
                            {ult && <small>{hora(ult.created_at)}</small>}
                            {n > 0 && <span className="app-badge">{n}</span>}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <button className="app-mais" onClick={() => setNovaAberta(true)} aria-label={mestre ? 'Mandar mensagem a um Escolhido' : 'Mandar mensagem a um personagem'}>+</button>

                  {novaAberta && (
                    <div className="app-folha" role="dialog" aria-label="Nova mensagem">
                      <div className="app-folha-topo">
                        <strong>Nova mensagem</strong>
                        <button onClick={() => setNovaAberta(false)} aria-label="Fechar">✕</button>
                      </div>
                      <small className="app-folha-dica">{mestre ? `Escolha um Escolhido para ${nomeChat(eu)} escrever` : 'Escolha um personagem do Bestiário'}</small>
                      <div className="app-folha-lista">
                        {opcoesNova.length === 0 && (
                          <div className="app-vazio">{mestre ? 'Nenhum Escolhido vinculado a esta história.' : 'Nenhuma ficha com a tag Personagem vinculada a esta história.'}</div>
                        )}
                        {opcoesNova.map((p) => (
                          <button key={p.id} className="app-item" onClick={() => iniciarCom(p)}>
                            <Avatar p={p} />
                            <span className="app-item-texto">
                              <strong>{nomeChat(p)}</strong>
                              <small>{mestre && apelidos[p.id] ? `${p.nome} · ` : ''}{conversaCom(p) ? 'Abrir conversa' : (p.epiteto || 'Nova conversa')}</small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {perfilAberto && fotoAmpliada && eu.imagem_url && (
                    <div className="foto-cheia" role="dialog" aria-label={`Foto de ${nomeChat(eu)}`} onClick={() => setFotoAmpliada(false)}>
                      <div className="foto-cheia-topo">
                        <strong>{nomeChat(eu)}</strong>
                        <button onClick={() => setFotoAmpliada(false)} aria-label="Fechar a foto">✕</button>
                      </div>
                      <img src={eu.imagem_url} alt={nomeChat(eu)} />
                    </div>
                  )}

                  {perfilAberto && (
                    <div className="app-folha perfil-cel" role="dialog" aria-label="Perfil">
                      <div className="app-folha-topo">
                        <strong>Perfil</strong>
                        <button onClick={() => { setPerfilAberto(false); setFotoAmpliada(false) }} aria-label="Fechar">✕</button>
                      </div>
                      <div className="perfil-cel-corpo">
                        {eu.imagem_url ? (
                          <button className="foto-ampliar" onClick={() => setFotoAmpliada(true)} aria-label="Ver a foto ampliada">
                            <Avatar p={eu} tamanho={112} />
                          </button>
                        ) : <Avatar p={eu} tamanho={112} />}
                        <strong className="perfil-cel-nome">{nomeChat(eu)}</strong>
                        <small>{mestre ? 'Mestre · ' : ''}{eu.nome} · {historia.titulo}</small>

                        <form className="perfil-cel-form" onSubmit={salvarApelido}>
                          <label htmlFor="apelido">Apelido no {NOME_APP}</label>
                          <input id="apelido" maxLength={40} value={apelidoEdit} placeholder={eu.nome}
                            onChange={(e) => { setApelidoEdit(e.target.value); setMsgPerfil('') }} />
                          <small>{mestre ? `É o nome que os jogadores veem nas mensagens de ${eu.nome}.` : 'É o nome que os outros veem nas suas mensagens.'}</small>
                          <button className="botao pequeno" disabled={salvandoApelido || apelidoEdit.trim() === (apelidos[eu.id] || '')}>
                            {salvandoApelido ? 'Salvando…' : 'Salvar apelido'}
                          </button>
                          {msgPerfil && <small className="perfil-cel-msg">{msgPerfil}</small>}
                        </form>

                        {mestre && fichasMestre.length > 1 && (
                          <div className="perfil-cel-personas">
                            <span className="rotulo-mini">Responder como</span>
                            {fichasMestre.map((p) => (
                              <button key={p.id} className={`persona ${p.id === eu.id ? 'ativa' : ''}`}
                                onClick={() => { setConfig({ ...config, euId: p.id }) }}>
                                <Avatar p={p} tamanho={30} />
                                <span className="persona-nome">{nomeChat(p)}{apelidos[p.id] && <small> · {p.nome}</small>}</span>
                                {naoLidasPorPersonagem[p.id] > 0 && <span className="app-badge">{naoLidasPorPersonagem[p.id]}</span>}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="perfil-cel-opcoes">
                          <button onClick={() => setConfig({ ...config, euId: null })}>{mestre ? 'Trocar personagem' : 'Trocar Escolhido'}</button>
                          <button onClick={() => setConfig({ ...config, historiaId: null, euId: null })}>Trocar história</button>
                          <button className="sair" onClick={() => setConfig(CONFIG_VAZIA)}>Sair do celular</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="app chat">
                  <div className="app-topo chat-topo">
                    <button className="chat-voltar" onClick={() => { setAberta(null); carregarConversas() }} aria-label="Voltar">‹</button>
                    <Avatar p={outro} tamanho={36} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{nomeChat(outro)}</strong>
                      <small>{mestre ? `${apelidos[outro?.id] ? outro.nome + ' · ' : ''}você responde como ${nomeChat(eu)}` : 'online'}</small>
                    </div>
                    {aberta.conversa && <button className="chat-apagar" onClick={apagarConversa} aria-label="Apagar conversa" title="Apagar conversa">🗑</button>}
                  </div>

                  <div className="chat-mensagens">
                    {mensagens.length === 0 && (
                      <div className="app-vazio">{mestre ? `Escreva para ${nomeChat(aberta.remetente)} como ${nomeChat(eu)}.` : `Diga oi para ${nomeChat(aberta.contato)}.`}</div>
                    )}
                    {mensagens.map((m, i) => {
                      const novoDia = i === 0 || new Date(m.created_at).toDateString() !== new Date(mensagens[i - 1].created_at).toDateString()
                      return (
                        <div key={m.id} style={{ display: 'contents' }}>
                          {novoDia && <div className="chat-dia">{new Date(m.created_at).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}</div>}
                          <div className={`bolha ${minhaMensagem(m) ? 'minha' : 'dele'}`}>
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
      )}
    </div>
  )
}

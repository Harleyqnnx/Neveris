import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { useVoz } from './voz'
import { supabase } from './supabase'
import { useAuth } from './auth'

// Transmissão de tela no Tabletop, como no Google Meet.
// O vídeo vai direto de quem transmite para cada pessoa (WebRTC); o Supabase só
// leva os recados para as conexões se acharem. A transmissão continua se o mestre
// trocar de página no site.

const Ctx = createContext(null)
export const useTela = () => useContext(Ctx)

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
const PULSO = 4000 // quem transmite avisa que está ao vivo a cada 4 s
const VALIDADE = 13000 // sem aviso por 13 s, a transmissão é dada como encerrada

function novoId() {
  try { return crypto.randomUUID() } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36) }
}

// candidatos que chegam antes da descrição remota esperam numa fila
function adicionarIce(pc, c) {
  if (pc.remoteDescription) pc.addIceCandidate(c).catch(() => {})
  else (pc.filaIce ||= []).push(c)
}
function esvaziarFila(pc) {
  for (const c of pc.filaIce || []) pc.addIceCandidate(c).catch(() => {})
  pc.filaIce = []
}

export function TelaProvider({ children }) {
  const { admin, sessao } = useAuth()
  const meuId = useRef(novoId()).current
  const canal = useRef(null)
  const [pronto, setPronto] = useState(false)

  // quem transmite
  const [local, setLocal] = useState(null) // MediaStream da minha tela
  const localRef = useRef(null)
  const conexoes = useRef(new Map()) // id de quem assiste -> RTCPeerConnection
  const [assistindo, setAssistindo] = useState(0)

  // quem assiste
  const [aoVivo, setAoVivo] = useState(null) // { host, nome, visto }
  const aoVivoRef = useRef(null)
  const [remoto, setRemoto] = useState(null) // MediaStream recebido
  const [conectando, setConectando] = useState(false)
  const querVer = useRef(0) // quantos visores do Tabletop estão abertos
  const pcVer = useRef(null)
  const pedidoEm = useRef(0)
  const [erro, setErro] = useState('')

  const enviar = useCallback((msg) => {
    canal.current?.send({ type: 'broadcast', event: 'sinal', payload: { ...msg, de: meuId } })
  }, [meuId])

  // ---------- quem assiste ----------
  const fecharVer = useCallback(() => {
    try { pcVer.current?.close() } catch { /* já fechada */ }
    pcVer.current = null
    setRemoto(null); setConectando(false)
  }, [])

  const pedir = useCallback((host) => {
    if (!querVer.current || localRef.current) return
    const pc = pcVer.current
    if (pc && pc.host === host && !['failed', 'closed', 'disconnected'].includes(pc.connectionState)) return
    if (Date.now() - pedidoEm.current < 6000 && pc?.host === host) return
    if (pc) fecharVer()
    pedidoEm.current = Date.now()
    setConectando(true)
    enviar({ tipo: 'quero', para: host })
  }, [enviar, fecharVer])

  async function receberOferta(msg) {
    if (!querVer.current || localRef.current) return
    fecharVer()
    const pc = new RTCPeerConnection({ iceServers: ICE })
    pc.host = msg.de
    pcVer.current = pc
    setConectando(true)
    pc.ontrack = (ev) => {
      const s = ev.streams[0] || new MediaStream([ev.track])
      setRemoto(s); setConectando(false)
    }
    pc.onicecandidate = (ev) => { if (ev.candidate) enviar({ tipo: 'ice', para: msg.de, candidato: ev.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => {
      if (pc !== pcVer.current) return
      if (pc.connectionState === 'failed') {
        setErro('Não foi possível receber a tela. A rede pode estar bloqueando a conexão; tentando de novo…')
        fecharVer()
      }
      if (pc.connectionState === 'connected') setErro('')
    }
    try {
      await pc.setRemoteDescription(msg.sdp)
      esvaziarFila(pc)
      const resposta = await pc.createAnswer()
      await pc.setLocalDescription(resposta)
      enviar({ tipo: 'resposta', para: msg.de, sdp: pc.localDescription.toJSON() })
    } catch (e) {
      setErro('A transmissão não abriu: ' + e.message)
      fecharVer()
    }
  }

  // ---------- quem transmite ----------
  const fecharConexao = useCallback((id) => {
    const pc = conexoes.current.get(id)
    if (!pc) return
    try { pc.close() } catch { /* já fechada */ }
    conexoes.current.delete(id)
    setAssistindo(conexoes.current.size)
  }, [])

  async function atender(msg) {
    const s = localRef.current
    if (!s) return
    fecharConexao(msg.de)
    const pc = new RTCPeerConnection({ iceServers: ICE })
    conexoes.current.set(msg.de, pc)
    setAssistindo(conexoes.current.size)
    // um transceptor de imagem e um de som, sempre: assim dá para trocar a tela ou o som
    // no meio da transmissão (replaceTrack), sem reconectar ninguém
    const v = pc.addTransceiver(s.getVideoTracks()[0], { direction: 'sendonly', streams: [fluxoEnvio] })
    const a = pc.addTransceiver(s.getAudioTracks()[0] || 'audio', { direction: 'sendonly', streams: [fluxoEnvio] })
    pc.envios = { video: v.sender, audio: a.sender }
    pc.onicecandidate = (ev) => { if (ev.candidate) enviar({ tipo: 'ice', para: msg.de, candidato: ev.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState) && conexoes.current.get(msg.de) === pc) fecharConexao(msg.de)
    }
    try {
      const oferta = await pc.createOffer()
      await pc.setLocalDescription(oferta)
      enviar({ tipo: 'oferta', para: msg.de, sdp: pc.localDescription.toJSON() })
    } catch { fecharConexao(msg.de) }
  }

  const fluxoEnvio = useRef(new MediaStream()).current
  const avisarAoVivo = useCallback(() => {
    const s = localRef.current
    if (s) enviar({ tipo: 'ativo', nome: 'O mestre', som: s.getAudioTracks().length > 0 })
  }, [enviar])

  // troca a imagem e/ou o som de todos que estão assistindo
  function aplicarFaixas(video, audio) {
    const antigo = localRef.current
    if (!antigo) return
    const novoVideo = video === undefined ? antigo.getVideoTracks()[0] : video
    const novoAudio = audio === undefined ? antigo.getAudioTracks()[0] : audio
    antigo.getTracks().forEach((t) => { if (t !== novoVideo && t !== novoAudio) t.stop() })
    for (const pc of conexoes.current.values()) {
      if (video !== undefined) pc.envios?.video.replaceTrack(novoVideo).catch(() => {})
      if (audio !== undefined) pc.envios?.audio.replaceTrack(novoAudio || null).catch(() => {})
    }
    const s = new MediaStream([novoVideo, novoAudio].filter(Boolean))
    vigiar(s)
    localRef.current = s
    setLocal(s)
    avisarAoVivo()
  }

  // a imagem terminou (parar compartilhamento) encerra tudo; o som terminou (aba fechada) só tira o som
  function vigiar(s) {
    const v = s.getVideoTracks()[0], a = s.getAudioTracks()[0]
    if (v && !v.vigiada) { v.vigiada = true; v.addEventListener('ended', () => { if (localRef.current?.getVideoTracks()[0] === v) parar() }) }
    if (a && !a.vigiada) { a.vigiada = true; a.addEventListener('ended', () => { if (localRef.current?.getAudioTracks()[0] === a) aplicarFaixas(undefined, null) }) }
  }

  const parar = useCallback(() => {
    const s = localRef.current
    if (!s) return
    localRef.current = null
    s.getTracks().forEach((t) => t.stop())
    for (const id of [...conexoes.current.keys()]) fecharConexao(id)
    setLocal(null)
    enviar({ tipo: 'fim' })
  }, [enviar, fecharConexao])

  // Som da transmissão:
  //  'tudo' – tela e som do computador inteiro (entra tudo, inclusive chamadas do Discord)
  //  'aba'  – tela sem som + o som de UMA aba do navegador, escolhida num segundo passo
  //  'mudo' – só a imagem
  const [etapa, setEtapa] = useState(null) // { video } enquanto espera escolher a aba do som
  const etapaRef = useRef(null)

  function podeComecar() {
    setErro('')
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setErro('Este navegador não consegue transmitir a tela. Use o Chrome, o Edge ou o Firefox num computador.')
      return false
    }
    if (aoVivoRef.current && Date.now() - aoVivoRef.current.visto < VALIDADE) {
      setErro('Já tem uma tela sendo transmitida. Espere ela terminar.')
      return false
    }
    return true
  }

  async function capturar(opcoes) {
    try {
      return await navigator.mediaDevices.getDisplayMedia(opcoes)
    } catch (e) {
      if (e?.name !== 'NotAllowedError') setErro('Não foi possível capturar: ' + (e?.message || e))
      return null
    }
  }

  function comecar(s) {
    vigiar(s)
    fecharVer()
    localRef.current = s
    setLocal(s)
    avisarAoVivo()
  }

  async function iniciar(modo = 'tudo') {
    if (!podeComecar()) return
    const video = { frameRate: { ideal: 30 } }
    if (modo === 'tudo') {
      const s = await capturar({ video, audio: { suppressLocalAudioPlayback: false, restrictOwnAudio: true }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
      if (s) comecar(s)
      return
    }
    const s = await capturar({ video, audio: false, systemAudio: 'exclude', selfBrowserSurface: 'exclude' })
    if (!s) return
    if (modo === 'mudo') { comecar(s); return }
    // passo 2 precisa de um novo clique (o navegador exige)
    s.getVideoTracks()[0]?.addEventListener('ended', () => { if (etapaRef.current?.video === s) cancelarSom() })
    etapaRef.current = { video: s }; setEtapa({ video: s })
  }

  function pedirAba() {
    return capturar({
      video: true, audio: { suppressLocalAudioPlayback: false },
      preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude', surfaceSwitching: 'exclude',
    }).then((aba) => {
      if (!aba) return null // cancelou
      const som = aba.getAudioTracks()[0]
      const origem = aba.getVideoTracks()[0]?.getSettings?.().displaySurface // browser = aba; monitor/window = tela inteira ou janela
      aba.getVideoTracks().forEach((t) => t.stop()) // da aba só fica o som
      // trava: som da tela inteira ou de uma janela traz tudo (inclusive o Discord)
      if (som && origem && origem !== 'browser') {
        som.stop()
        setErro('Isso traria todo o som do computador, inclusive o Discord. Para o som, escolha uma aba do navegador (na guia "Aba do Chrome").')
        return 'recusado'
      }
      return som || 'sem-som'
    })
  }

  async function escolherSomAba() {
    const ep = etapaRef.current
    if (!ep) return
    const som = await pedirAba()
    if (!som || som === 'recusado') return
    etapaRef.current = null; setEtapa(null)
    // aba sem som marcado: começa sem som mesmo, e o som pode ser escolhido depois pelo painel
    if (som === 'sem-som') setErro('A aba veio sem som, então a transmissão começou sem som. Para pôr som, use "Aba" no painel e marque "Compartilhar áudio da aba".')
    const s = new MediaStream([...ep.video.getVideoTracks(), ...(som === 'sem-som' ? [] : [som])])
    // se a aba do som for fechada, a imagem continua
    comecar(s)
  }

  // ---------- trocas rápidas durante a transmissão ----------
  const [trocando, setTrocando] = useState(false)
  async function trocarTela() {
    if (!localRef.current || trocando) return
    setTrocando(true); setErro('')
    const s = await capturar({ video: { frameRate: { ideal: 30 } }, audio: false, systemAudio: 'exclude', selfBrowserSurface: 'exclude' })
    setTrocando(false)
    if (s && localRef.current) aplicarFaixas(s.getVideoTracks()[0], undefined)
    else s?.getTracks().forEach((t) => t.stop())
  }
  async function trocarSom(modo) {
    if (!localRef.current || trocando) return
    setErro('')
    if (modo === 'mudo') { aplicarFaixas(undefined, null); return }
    setTrocando(true)
    if (modo === 'aba') {
      const som = await pedirAba()
      setTrocando(false)
      if (som === 'sem-som') setErro('Essa aba veio sem som. Marque "Compartilhar áudio da aba" ao escolher.')
      if (som instanceof MediaStreamTrack) { if (localRef.current) aplicarFaixas(undefined, som); else som.stop() }
      return
    }
    // todo o som do computador: o navegador só oferece com "Tela inteira", então a imagem também passa a ser a tela inteira
    const s = await capturar({ video: { frameRate: { ideal: 30 } }, audio: { suppressLocalAudioPlayback: false, restrictOwnAudio: true }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
    setTrocando(false)
    if (!s || !localRef.current) { s?.getTracks().forEach((t) => t.stop()); return }
    const som = s.getAudioTracks()[0]
    if (!som) setErro('Veio sem som. Escolha "Tela inteira" e marque "Compartilhar áudio do sistema".')
    aplicarFaixas(s.getVideoTracks()[0], som || null)
  }

  function semSomAgora() {
    const ep = etapaRef.current
    if (!ep) return
    etapaRef.current = null; setEtapa(null)
    comecar(ep.video)
  }

  function cancelarSom() {
    const ep = etapaRef.current
    etapaRef.current = null; setEtapa(null)
    ep?.video.getTracks().forEach((t) => t.stop())
  }

  // ---------- canal de recados ----------
  useEffect(() => {
    const ch = supabase.channel('neveris-tela', { config: { broadcast: { self: false } } })
    ch.on('broadcast', { event: 'sinal' }, ({ payload: m }) => {
      if (!m || m.de === meuId) return
      if (m.para && m.para !== meuId) return
      switch (m.tipo) {
        case 'ativo': {
          const av = { host: m.de, nome: m.nome || 'O mestre', som: Boolean(m.som), visto: Date.now() }
          aoVivoRef.current = av; setAoVivo(av)
          pedir(m.de)
          break
        }
        case 'fim':
          if (aoVivoRef.current?.host === m.de) { aoVivoRef.current = null; setAoVivo(null) }
          if (pcVer.current?.host === m.de) fecharVer()
          break
        case 'quem': avisarAoVivo(); break
        case 'quero': atender(m); break
        case 'sair': fecharConexao(m.de); break
        case 'oferta': receberOferta(m); break
        case 'resposta': {
          const pc = conexoes.current.get(m.de)
          if (pc) pc.setRemoteDescription(m.sdp).then(() => esvaziarFila(pc)).catch(() => fecharConexao(m.de))
          break
        }
        case 'ice': {
          const pc = conexoes.current.get(m.de) || (pcVer.current?.host === m.de ? pcVer.current : null)
          if (pc && m.candidato) adicionarIce(pc, m.candidato)
          break
        }
        default:
      }
    })
    ch.subscribe((st) => {
      if (st === 'SUBSCRIBED') { setPronto(true); avisarAoVivo() }
    })
    canal.current = ch
    return () => { supabase.removeChannel(ch); canal.current = null; setPronto(false) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // pulso de "ao vivo" e validade de quem assiste
  useEffect(() => {
    const t = setInterval(() => {
      avisarAoVivo()
      const av = aoVivoRef.current
      if (av && Date.now() - av.visto > VALIDADE) {
        aoVivoRef.current = null; setAoVivo(null)
        if (pcVer.current?.host === av.host) fecharVer()
      }
    }, PULSO)
    return () => clearInterval(t)
  }, [avisarAoVivo, fecharVer])

  // quem sai do site encerra a própria transmissão; quem assiste avisa que saiu
  useEffect(() => {
    const sair = () => {
      if (localRef.current) enviar({ tipo: 'fim' })
      if (pcVer.current) enviar({ tipo: 'sair', para: pcVer.current.host })
    }
    window.addEventListener('pagehide', sair)
    return () => window.removeEventListener('pagehide', sair)
  }, [enviar])

  // só administradores transmitem: ao sair da conta, para
  useEffect(() => { if (!admin && localRef.current) parar() }, [admin, parar])

  // o visor do Tabletop chama isto enquanto está aberto
  const abrirVisor = useCallback(() => {
    querVer.current += 1
    if (aoVivoRef.current) pedir(aoVivoRef.current.host)
    else enviar({ tipo: 'quem' })
    return () => {
      querVer.current = Math.max(0, querVer.current - 1)
      if (!querVer.current && pcVer.current) {
        enviar({ tipo: 'sair', para: pcVer.current.host })
        fecharVer()
      }
    }
  }, [enviar, pedir, fecharVer])

  // ao ficar pronto, pergunta se tem alguém ao vivo
  useEffect(() => { if (pronto && querVer.current && !aoVivoRef.current) enviar({ tipo: 'quem' }) }, [pronto, enviar])

  const valor = {
    admin: admin && Boolean(sessao), local, transmitindo: Boolean(local), assistindo,
    aoVivo, remoto, conectando, erro, setErro, iniciar, parar, abrirVisor,
    etapa, escolherSomAba, semSomAgora, cancelarSom, trocarTela, trocarSom, trocando,
  }

  return (
    <Ctx.Provider value={valor}>
      {children}
      <TelaMini />
    </Ctx.Provider>
  )
}

// ---------- painel rápido da transmissão ----------
// aberto, reduzido ou invisível (ESC traz de volta); pode ser arrastado e, no Chrome/Edge,
// ir para uma janelinha que fica por cima de todos os programas.
const lerLocal = (k, padrao) => { try { const v = localStorage.getItem(k); return v === null ? padrao : JSON.parse(v) } catch { return padrao } }
const gravarLocal = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* sem armazenamento */ } }
const temJanelaFlutuante = () => typeof window !== 'undefined' && 'documentPictureInPicture' in window

function copiarEstilos(destino) {
  for (const folha of document.styleSheets) {
    try {
      const st = destino.createElement('style')
      st.textContent = [...folha.cssRules].map((r) => r.cssText).join('\n')
      destino.head.appendChild(st)
    } catch {
      if (folha.href) {
        const l = destino.createElement('link'); l.rel = 'stylesheet'; l.href = folha.href
        destino.head.appendChild(l)
      }
    }
  }
}

function TelaMini() {
  const t = useContext(Ctx)
  const v = useVoz()
  const local = useLocation()
  // aparece transmitindo, ou na call fora do Tabletop
  const ativo = Boolean(t?.transmitindo || (v?.naCall && local.pathname !== '/tabletop'))
  const [modo, setModoBruto] = useState(() => lerLocal('neveris-tela-modo', 'aberto')) // aberto | reduzido | invisivel
  const [pos, setPos] = useState(() => lerLocal('neveris-tela-pos', null)) // { x, y } em px a partir do canto superior esquerdo
  const [janela, setJanela] = useState(null) // janela "por cima de tudo"
  const [aviso, setAviso] = useState(false)
  const painel = useRef(null)
  const arrasto = useRef(null)

  const setModo = (m) => { setModoBruto(m); gravarLocal('neveris-tela-modo', m) }
  // na janela por cima de tudo, reduzir também encolhe a própria janela
  const TAM_JANELA = { aberto: [330, 250], reduzido: [300, 64] }
  function mudarTamanho(m, w = janela) {
    const [l, a] = TAM_JANELA[m]
    try { w?.resizeTo(l + (w.outerWidth - w.innerWidth), a + (w.outerHeight - w.innerHeight)) } catch { /* o navegador pode recusar */ }
  }
  function reduzir() { setModo('reduzido'); mudarTamanho('reduzido') }
  function expandir() { setModo('aberto'); mudarTamanho('aberto') }

  // ESC mostra o painel de novo (no site ou na janela flutuante)
  useEffect(() => {
    if (modo !== 'invisivel') return
    const tecla = (e) => { if (e.key === 'Escape') setModo('aberto') }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [modo])

  // a transmissão acabou: fecha a janela flutuante
  useEffect(() => { if (!ativo && janela) janela.close() }, [ativo, janela])

  // mantém o painel dentro da tela ao redimensionar
  useEffect(() => {
    const ajustar = () => setPos((p) => (p ? limitarPos(p) : p))
    window.addEventListener('resize', ajustar)
    return () => window.removeEventListener('resize', ajustar)
  }, [])

  function limitarPos(p) {
    const el = painel.current
    const w = el?.offsetWidth || 320, h = el?.offsetHeight || 60
    return { x: Math.min(Math.max(8, p.x), window.innerWidth - w - 8), y: Math.min(Math.max(8, p.y), window.innerHeight - h - 8) }
  }

  function comecarArrasto(e) {
    if (janela || e.button !== 0 || e.target.closest('button, a')) return
    const r = painel.current.getBoundingClientRect()
    arrasto.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moveu: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }
  function mover(e) {
    const a = arrasto.current
    if (!a) return
    a.moveu = true
    setPos(limitarPos({ x: e.clientX - a.dx, y: e.clientY - a.dy }))
  }
  function soltar() {
    if (!arrasto.current) return
    arrasto.current = null
    setPos((p) => { if (p) gravarLocal('neveris-tela-pos', p); return p })
  }

  async function abrirPorCima() {
    try {
      const [l, a] = TAM_JANELA[modo === 'reduzido' ? 'reduzido' : 'aberto']
      const w = await window.documentPictureInPicture.requestWindow({ width: l, height: a })
      copiarEstilos(w.document)
      w.document.documentElement.dataset.tema = document.documentElement.dataset.tema || 'escuro'
      w.document.title = 'Transmissão · Neveris'
      w.document.body.className = 'tela-janela-corpo'
      w.addEventListener('pagehide', () => setJanela(null))
      w.addEventListener('keydown', (e) => { if (e.key === 'Escape') setModo('aberto') })
      if (modo === 'invisivel') setModo('aberto')
      setJanela(w)
    } catch (e) {
      t.setErro('Não foi possível abrir a janela por cima de tudo: ' + (e?.message || e))
    }
  }

  function ficarInvisivel() {
    janela?.close()
    setModo('invisivel')
    setAviso(true)
    setTimeout(() => setAviso(false), 3500)
  }

  if (!ativo) return null

  if (modo === 'invisivel') {
    return aviso ? <div className="tela-aviso-esc" role="status">Painel invisível. Aperte <kbd>Esc</kbd> para mostrar.</div> : null
  }

  const som = t.local?.getAudioTracks().length > 0
  const naCall = Object.keys(v?.pessoas || {}).length + 1
  const pessoas = t.transmitindo
    ? (t.assistindo === 1 ? '1 assistindo' : `${t.assistindo} assistindo`)
    : `${naCall} na call`
  const selo = t.transmitindo ? <span className="tela-ao-vivo"><i /> Ao vivo</span> : <span className="tela-ao-vivo voz"><i /> Call</span>
  const botaoMic = v?.naCall && (
    <button className={`tela-mini-icone ${v.mudo ? 'mudo' : ''} ${v.falando?.eu ? 'falando' : ''}`} onClick={v.alternarMudo}
      aria-label={v.mudo ? 'Ligar o microfone' : 'Desligar o microfone'} title={v.mudo ? 'Ligar o microfone' : 'Desligar o microfone'}>
      <IconeMic mudo={v.mudo} />
    </button>
  )
  const estilo = !janela && pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined
  const alca = { onPointerDown: comecarArrasto, onPointerMove: mover, onPointerUp: soltar, onPointerCancel: soltar }

  const botoesTopo = (
    <>
      {!janela && temJanelaFlutuante() && (
        <button className="tela-mini-icone" onClick={abrirPorCima} aria-label="Por cima de todos os programas" title="Por cima de todos os programas">⧉</button>
      )}
      {janela && <button className="tela-mini-icone" onClick={() => janela.close()} aria-label="Voltar para o site" title="Voltar para o site">↩</button>}
      <button className="tela-mini-icone" onClick={ficarInvisivel} aria-label="Ficar invisível (Esc mostra de novo)" title="Ficar invisível (Esc mostra de novo)">◌</button>
    </>
  )

  let conteudo
  if (modo === 'reduzido') {
    conteudo = (
      <div ref={janela ? undefined : painel} className={`tela-mini oculto ${janela ? 'na-janela' : ''}`} style={estilo} {...(janela ? {} : alca)}>
        {selo}<small>{pessoas}</small>
        {botaoMic}
        <button className="tela-mini-icone" onClick={expandir} aria-label="Mostrar opções" title="Mostrar opções">▴</button>
        {botoesTopo}
      </div>
    )
  } else {
    conteudo = (
      <div ref={janela ? undefined : painel} className={`tela-mini ${janela ? 'na-janela' : ''}`} style={estilo} role="region" aria-label="Opções da transmissão">
        <div className="tela-mini-topo" {...alca} title={janela ? undefined : 'Arraste para mover'}>
          {selo}
          <small>{pessoas}{t.transmitindo ? ` · ${som ? 'com som' : 'sem som'}` : ''}</small>
          {botoesTopo}
          <button className="tela-mini-icone" onClick={reduzir} aria-label="Reduzir" title="Reduzir">▾</button>
        </div>
        {t.transmitindo && <div className="tela-mini-linha">
          <span>Imagem</span>
          <button onClick={t.trocarTela} disabled={t.trocando}>Trocar tela</button>
        </div>}
        {t.transmitindo && <div className="tela-mini-linha">
          <span>Som</span>
          <div className="tela-mini-sons" role="group" aria-label="Som da transmissão">
            <button onClick={() => t.trocarSom('aba')} disabled={t.trocando} title="Só o som de uma aba do navegador">Aba</button>
            <button onClick={() => t.trocarSom('mudo')} disabled={t.trocando} className={som ? '' : 'ativo'} aria-pressed={!som}>Sem som</button>
            <button onClick={() => t.trocarSom('tudo')} disabled={t.trocando} title="Todo o som do computador (a call do site não entra; o Discord, sim)">Computador</button>
          </div>
        </div>}
        <div className="tela-mini-linha">
          <span>Voz</span>
          {v?.naCall ? (
            <div className="tela-mini-sons">
              {botaoMic}
              <button onClick={v.sair}>Sair da call</button>
            </div>
          ) : (
            <button onClick={v?.entrar} disabled={v?.entrando}>{v?.entrando ? 'Abrindo…' : 'Entrar na call'}</button>
          )}
        </div>
        {(t.erro || v?.erro) && <p className="tela-mini-erro">{t.erro || v.erro}</p>}
        {t.transmitindo && <div className="tela-mini-acoes">
          <button className="tela-mini-parar" onClick={t.parar}>Parar transmissão</button>
        </div>}
      </div>
    )
  }

  return janela ? createPortal(conteudo, janela.document.body) : conteudo
}

export function IconeMic({ mudo, tamanho = 14 }) {
  return (
    <svg width={tamanho} height={tamanho} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
      {mudo && <path d="M4 4l16 16" />}
    </svg>
  )
}

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

// Call de voz do Tabletop, como no Google Meet: cada pessoa fala direto com as outras (WebRTC),
// com cancelamento de eco, supressão de ruído e controle de volume do próprio navegador.
// O Supabase só leva os recados para as conexões se acharem. A call continua nas outras páginas.

const Ctx = createContext(null)
export const useVoz = () => useContext(Ctx)

const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }]
const PULSO = 4000
const VALIDADE = 13000

const lerLocal = (k, p) => { try { return localStorage.getItem(k) ?? p } catch { return p } }

function novoId() {
  try { return crypto.randomUUID() } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36) }
}

// microfone com o tratamento de áudio do navegador (o mesmo tipo de filtro do Meet)
export const FILTROS_MICROFONE = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  voiceIsolation: true, // isolamento de voz, onde o navegador oferece
  channelCount: 1,
}

function adicionarIce(pc, c) {
  if (pc.remoteDescription) pc.addIceCandidate(c).catch(() => {})
  else (pc.filaIce ||= []).push(c)
}
function esvaziarFila(pc) {
  for (const c of pc.filaIce || []) pc.addIceCandidate(c).catch(() => {})
  pc.filaIce = []
}

// nível de som (0–1) de um fluxo, para acender quem está falando
function medidor(ctx, stream) {
  const fonte = ctx.createMediaStreamSource(stream)
  const an = ctx.createAnalyser()
  an.fftSize = 512
  fonte.connect(an)
  const dados = new Uint8Array(an.fftSize)
  return {
    nivel() {
      an.getByteTimeDomainData(dados)
      let soma = 0
      for (const v of dados) { const x = (v - 128) / 128; soma += x * x }
      return Math.sqrt(soma / dados.length)
    },
    fechar() { try { fonte.disconnect() } catch { /* já desligado */ } },
  }
}

export function VozProvider({ children }) {
  const meuId = useRef(novoId()).current
  const canal = useRef(null)
  const [nome, setNomeBruto] = useState(() => lerLocal('neveris-voz-nome', ''))
  const nomeRef = useRef(nome)
  const [naCall, setNaCall] = useState(false)
  const naCallRef = useRef(false)
  const [mudo, setMudo] = useState(false)
  const mudoRef = useRef(false)
  const [entrando, setEntrando] = useState(false)
  const [erro, setErro] = useState('')
  const microfone = useRef(null)
  const conexoes = useRef(new Map()) // id -> { pc, criadaEm, audio, medidor }
  const [pessoas, setPessoas] = useState({}) // id -> { nome, mudo, visto }
  const pessoasRef = useRef({})
  const [falando, setFalando] = useState({}) // id -> bool (inclui 'eu')
  const audioCtx = useRef(null)
  const meuMedidor = useRef(null)
  const [volume, setVolumeBruto] = useState(() => Number(lerLocal('neveris-voz-volume', '1')))
  const volumeRef = useRef(volume)

  function setNome(n) {
    setNomeBruto(n); nomeRef.current = n
    try { localStorage.setItem('neveris-voz-nome', n) } catch { /* sem armazenamento */ }
  }

  const enviar = useCallback((msg) => {
    canal.current?.send({ type: 'broadcast', event: 'sinal', payload: { ...msg, de: meuId } })
  }, [meuId])

  const dizerOi = useCallback((para) => {
    if (naCallRef.current) enviar({ tipo: 'oi', nome: nomeRef.current || 'Alguém', mudo: mudoRef.current, para })
  }, [enviar])

  function atualizarPessoas(fn) {
    const novo = fn(pessoasRef.current)
    pessoasRef.current = novo
    setPessoas(novo)
  }

  const fecharConexao = useCallback((id) => {
    const c = conexoes.current.get(id)
    if (!c) return
    try { c.pc.close() } catch { /* já fechada */ }
    c.medidor?.fechar()
    if (c.audio) { c.audio.srcObject = null; c.audio.remove() }
    conexoes.current.delete(id)
  }, [])

  function criarConexao(id) {
    fecharConexao(id)
    const pc = new RTCPeerConnection({ iceServers: ICE })
    const c = { pc, criadaEm: Date.now() }
    conexoes.current.set(id, c)
    microfone.current?.getTracks().forEach((t) => pc.addTrack(t, microfone.current))
    pc.onicecandidate = (ev) => { if (ev.candidate) enviar({ tipo: 'ice', para: id, candidato: ev.candidate.toJSON() }) }
    pc.ontrack = (ev) => {
      const s = ev.streams[0] || new MediaStream([ev.track])
      if (!c.audio) {
        c.audio = document.createElement('audio')
        c.audio.autoplay = true
        c.audio.style.display = 'none'
        document.body.appendChild(c.audio)
      }
      c.audio.srcObject = s
      c.audio.volume = volumeRef.current
      c.audio.play?.().catch(() => {})
      if (audioCtx.current && !c.medidor) c.medidor = medidor(audioCtx.current, s)
    }
    pc.onconnectionstatechange = () => {
      if (conexoes.current.get(id)?.pc !== pc) return
      if (['failed', 'closed'].includes(pc.connectionState)) fecharConexao(id)
    }
    return c
  }

  async function oferecer(id) {
    const { pc } = criarConexao(id)
    try {
      await pc.setLocalDescription(await pc.createOffer())
      enviar({ tipo: 'oferta', para: id, sdp: pc.localDescription.toJSON() })
    } catch { fecharConexao(id) }
  }

  async function responder(m) {
    if (!naCallRef.current) return
    const { pc } = criarConexao(m.de)
    try {
      await pc.setRemoteDescription(m.sdp)
      esvaziarFila(pc)
      await pc.setLocalDescription(await pc.createAnswer())
      enviar({ tipo: 'resposta', para: m.de, sdp: pc.localDescription.toJSON() })
    } catch { fecharConexao(m.de) }
  }

  // quem tem o id menor liga para o outro (assim os dois não ligam ao mesmo tempo)
  function garantirConexao(id) {
    if (!naCallRef.current || meuId > id) return
    const c = conexoes.current.get(id)
    const estado = c?.pc.connectionState
    if (!c || ['failed', 'closed'].includes(estado) || (estado !== 'connected' && Date.now() - c.criadaEm > 10000)) oferecer(id)
  }

  // ---------- canal de recados ----------
  useEffect(() => {
    const ch = supabase.channel('neveris-voz', { config: { broadcast: { self: false } } })
    ch.on('broadcast', { event: 'sinal' }, ({ payload: m }) => {
      if (!m || m.de === meuId) return
      if (m.para && m.para !== meuId) return
      switch (m.tipo) {
        case 'oi': {
          const nova = !pessoasRef.current[m.de]
          atualizarPessoas((p) => ({ ...p, [m.de]: { nome: m.nome || 'Alguém', mudo: Boolean(m.mudo), visto: Date.now() } }))
          if (nova && !m.para) dizerOi(m.de) // apresenta-se para quem acabou de chegar
          garantirConexao(m.de)
          break
        }
        case 'quem': dizerOi(m.de); break
        case 'saiu':
          atualizarPessoas((p) => { const n = { ...p }; delete n[m.de]; return n })
          fecharConexao(m.de)
          break
        case 'oferta': responder(m); break
        case 'resposta': {
          const c = conexoes.current.get(m.de)
          if (c) c.pc.setRemoteDescription(m.sdp).then(() => esvaziarFila(c.pc)).catch(() => fecharConexao(m.de))
          break
        }
        case 'ice': {
          const c = conexoes.current.get(m.de)
          if (c && m.candidato) adicionarIce(c.pc, m.candidato)
          break
        }
        default:
      }
    })
    ch.subscribe((st) => { if (st === 'SUBSCRIBED') enviar({ tipo: 'quem' }) })
    canal.current = ch
    return () => { supabase.removeChannel(ch); canal.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // pulso, validade e quem está falando
  useEffect(() => {
    const t = setInterval(() => {
      dizerOi()
      const agora = Date.now()
      const vencidos = Object.entries(pessoasRef.current).filter(([, p]) => agora - p.visto > VALIDADE).map(([id]) => id)
      if (vencidos.length) {
        atualizarPessoas((p) => { const n = { ...p }; vencidos.forEach((id) => delete n[id]); return n })
        vencidos.forEach(fecharConexao)
      }
      for (const id of Object.keys(pessoasRef.current)) garantirConexao(id)
    }, PULSO)
    const f = setInterval(() => {
      if (!naCallRef.current) return
      const novo = {}
      novo.eu = !mudoRef.current && (meuMedidor.current?.nivel() || 0) > 0.04
      for (const [id, c] of conexoes.current) novo[id] = (c.medidor?.nivel() || 0) > 0.03
      setFalando((ant) => (Object.keys(novo).every((k) => ant[k] === novo[k]) && Object.keys(ant).length === Object.keys(novo).length ? ant : novo))
    }, 180)
    return () => { clearInterval(t); clearInterval(f) }
  }, [dizerOi, fecharConexao]) // eslint-disable-line react-hooks/exhaustive-deps

  // fechar a aba: avisa que saiu
  useEffect(() => {
    const sair = () => { if (naCallRef.current) enviar({ tipo: 'saiu' }) }
    window.addEventListener('pagehide', sair)
    return () => window.removeEventListener('pagehide', sair)
  }, [enviar])

  async function entrar() {
    if (naCallRef.current || entrando) return
    setErro('')
    if (!navigator.mediaDevices?.getUserMedia) { setErro('Este navegador não dá acesso ao microfone.'); return }
    setEntrando(true)
    let s
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: FILTROS_MICROFONE, video: false })
    } catch (e) {
      setEntrando(false)
      setErro(e?.name === 'NotAllowedError'
        ? 'O navegador bloqueou o microfone. Libere no cadeado ao lado do endereço do site e tente de novo.'
        : 'Não foi possível abrir o microfone: ' + (e?.message || e))
      return
    }
    microfone.current = s
    try {
      audioCtx.current = new AudioContext()
      meuMedidor.current = medidor(audioCtx.current, s)
    } catch { /* sem medidor de fala */ }
    mudoRef.current = false; setMudo(false)
    naCallRef.current = true; setNaCall(true)
    setEntrando(false)
    dizerOi()
    for (const id of Object.keys(pessoasRef.current)) garantirConexao(id)
  }

  function sair() {
    if (!naCallRef.current) return
    enviar({ tipo: 'saiu' })
    naCallRef.current = false; setNaCall(false)
    for (const id of [...conexoes.current.keys()]) fecharConexao(id)
    microfone.current?.getTracks().forEach((t) => t.stop())
    microfone.current = null
    meuMedidor.current?.fechar(); meuMedidor.current = null
    audioCtx.current?.close().catch(() => {}); audioCtx.current = null
    setFalando({})
  }

  function alternarMudo() {
    const novo = !mudoRef.current
    mudoRef.current = novo; setMudo(novo)
    microfone.current?.getAudioTracks().forEach((t) => { t.enabled = !novo })
    dizerOi()
  }

  function setVolume(v) {
    volumeRef.current = v; setVolumeBruto(v)
    for (const c of conexoes.current.values()) if (c.audio) c.audio.volume = v
    try { localStorage.setItem('neveris-voz-volume', String(v)) } catch { /* sem armazenamento */ }
  }

  // filtros que este navegador realmente aplicou no microfone
  const aplicados = microfone.current?.getAudioTracks()[0]?.getSettings?.() || {}

  const valor = {
    meuId, nome, setNome, naCall, mudo, entrando, erro, setErro, pessoas, falando, volume, setVolume, aplicados,
    entrar, sair, alternarMudo,
  }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

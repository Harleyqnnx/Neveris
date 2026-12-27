import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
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
    s.getTracks().forEach((t) => pc.addTrack(t, s))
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

  const avisarAoVivo = useCallback(() => {
    if (localRef.current) enviar({ tipo: 'ativo', nome: 'O mestre' })
  }, [enviar])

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
    // ao clicar em "Parar compartilhamento" do navegador
    s.getVideoTracks()[0]?.addEventListener('ended', () => parar())
    fecharVer()
    localRef.current = s
    setLocal(s)
    avisarAoVivo()
  }

  async function iniciar(modo = 'tudo') {
    if (!podeComecar()) return
    const video = { frameRate: { ideal: 30 } }
    if (modo === 'tudo') {
      const s = await capturar({ video, audio: { suppressLocalAudioPlayback: false }, systemAudio: 'include', selfBrowserSurface: 'exclude' })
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

  async function escolherSomAba() {
    const ep = etapaRef.current
    if (!ep) return
    const aba = await capturar({
      video: true, audio: { suppressLocalAudioPlayback: false },
      preferCurrentTab: false, selfBrowserSurface: 'exclude', systemAudio: 'exclude', monitorTypeSurfaces: 'exclude', surfaceSwitching: 'exclude',
    })
    if (!aba) return
    const sons = aba.getAudioTracks()
    aba.getVideoTracks().forEach((t) => t.stop()) // da aba só fica o som
    if (!sons.length) {
      setErro('Essa aba veio sem som. Escolha de novo e deixe marcada a opção "Compartilhar áudio da aba".')
      return
    }
    etapaRef.current = null; setEtapa(null)
    const s = new MediaStream([...ep.video.getVideoTracks(), ...sons])
    // se a aba do som for fechada, a imagem continua
    comecar(s)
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
          const av = { host: m.de, nome: m.nome || 'O mestre', visto: Date.now() }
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
    etapa, escolherSomAba, semSomAgora, cancelarSom,
  }

  return (
    <Ctx.Provider value={valor}>
      {children}
      <TelaMini />
    </Ctx.Provider>
  )
}

// aviso no canto enquanto o mestre transmite e está em outra página
function TelaMini() {
  const t = useContext(Ctx)
  const local = useLocation()
  if (!t?.transmitindo || local.pathname === '/tabletop') return null
  return (
    <div className="tela-mini" role="region" aria-label="Transmitindo sua tela">
      <span className="tela-ao-vivo"><i /> Ao vivo</span>
      <div className="tela-mini-texto">
        <strong>Transmitindo sua tela</strong>
        <small>{t.assistindo === 1 ? '1 pessoa assistindo' : `${t.assistindo} pessoas assistindo`}</small>
      </div>
      <Link to="/tabletop" className="botao secundario pequeno">Ver</Link>
      <button className="botao pequeno" onClick={t.parar}>Parar</button>
    </div>
  )
}

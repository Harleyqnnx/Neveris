import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from './supabase'
import { useAuth } from './auth'
import { ESTADO_YT, carregarApiYouTube, ehMusicaAvulsa, idDaMusica } from './youtube'

// Trilha sonora sincronizada: o mestre controla uma playlist do YouTube Music,
// e todos ouvem a mesma faixa, no mesmo ponto. O player fica no topo do app,
// então a música continua quando a pessoa sai do Tabletop.

const TOLERANCIA = 2.5 // segundos de diferença aceitos antes de corrigir
const Ctx = createContext(null)
export const useTrilha = () => useContext(Ctx)

function lerVolume() {
  try { const v = Number(localStorage.getItem('neveris-trilha-volume')); return Number.isFinite(v) && v > 0 ? v : 60 } catch { return 60 }
}

// títulos das faixas, buscados uma vez por vídeo
const cacheTitulos = new Map()
// Lista as músicas de uma playlist sem tocar nada: um player escondido só "lê" a playlist.
const cacheListas = new Map()
export async function lerPlaylist(listId) {
  if (cacheListas.has(listId)) return cacheListas.get(listId)
  const YT = await carregarApiYouTube()
  const caixa = document.createElement('div')
  caixa.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:120px;pointer-events:none;opacity:0'
  const alvo = document.createElement('div')
  caixa.appendChild(alvo); document.body.appendChild(caixa)
  try {
    const ids = await new Promise((resolve) => {
      let p
      const fim = setTimeout(() => resolve([]), 15000)
      p = new YT.Player(alvo, {
        width: '200', height: '120',
        playerVars: { enablejsapi: 1, origin: window.location.origin },
        events: {
          onReady: () => {
            p.mute?.()
            p.cuePlaylist({ list: listId, listType: 'playlist', index: 0 })
            const t = setInterval(() => {
              const l = p.getPlaylist?.()
              if (l?.length) { clearInterval(t); clearTimeout(fim); resolve(l) }
            }, 300)
            setTimeout(() => clearInterval(t), 15000)
          },
        },
      })
    })
    if (ids.length) cacheListas.set(listId, ids)
    return ids
  } finally {
    setTimeout(() => caixa.remove(), 100)
  }
}

// títulos de uma lista de vídeos, buscados aos poucos
export function useTitulos(ids) {
  const [titulos, setTitulos] = useState({})
  useEffect(() => {
    let vivo = true
    const faltam = ids.filter((id) => !cacheTitulos.has(id))
    setTitulos(Object.fromEntries(ids.filter((id) => cacheTitulos.has(id)).map((id) => [id, cacheTitulos.get(id)])))
    async function trabalhador() {
      while (vivo && faltam.length) {
        const id = faltam.shift()
        const t = await buscarTitulo(id)
        if (vivo && t) setTitulos((x) => ({ ...x, [id]: t }))
      }
    }
    for (let i = 0; i < 4; i++) trabalhador()
    return () => { vivo = false }
  }, [ids])
  return titulos
}

export async function buscarTitulo(id) {
  if (cacheTitulos.has(id)) return cacheTitulos.get(id)
  const url = `https://www.youtube.com/watch?v=${id}`
  const fontes = [
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,
    `https://noembed.com/embed?url=${encodeURIComponent(url)}`,
  ]
  for (const f of fontes) {
    try {
      const r = await fetch(f)
      if (!r.ok) continue
      const d = await r.json()
      if (d?.title) {
        const t = { titulo: d.title, autor: (d.author_name || '').replace(/ - Topic$/, '') }
        cacheTitulos.set(id, t)
        return t
      }
    } catch { /* tenta a próxima fonte */ }
  }
  return null
}

export function IconeTrilha({ nome, tamanho = 20 }) {
  const p = { width: tamanho, height: tamanho, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }
  if (nome === 'tocar') return <svg {...p}><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
  if (nome === 'pausar') return <svg {...p}><rect x="6" y="5" width="4.5" height="14" rx="1.2" /><rect x="13.5" y="5" width="4.5" height="14" rx="1.2" /></svg>
  if (nome === 'proxima') return <svg {...p}><path d="M5 6.2v11.6a.8.8 0 0 0 1.2.7l8.6-5.8a.8.8 0 0 0 0-1.4L6.2 5.5A.8.8 0 0 0 5 6.2Z" /><rect x="16.5" y="5.5" width="2.5" height="13" rx="1" /></svg>
  if (nome === 'anterior') return <svg {...p}><path d="M19 6.2v11.6a.8.8 0 0 1-1.2.7l-8.6-5.8a.8.8 0 0 1 0-1.4l8.6-5.8a.8.8 0 0 1 1.2.7Z" /><rect x="5" y="5.5" width="2.5" height="13" rx="1" /></svg>
  if (nome === 'parar') return <svg {...p}><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
  const t = { ...p, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }
  if (nome === 'aleatorio') return <svg {...t}><path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21" /><path d="M3 17h3.5c1.4 0 2.4-.5 3.2-1.3M13.3 8.3c.8-.8 1.8-1.3 3.2-1.3H21" /><path d="m18 4 3 3-3 3M18 14l3 3-3 3" /></svg>
  if (nome === 'repetir' || nome === 'repetir1') return (
    <svg {...t}>
      <path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19" /><path d="m16 3 3 3-3 3" /><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5" /><path d="m8 21-3-3 3-3" />
      {nome === 'repetir1' && <text x="12" y="14.6" textAnchor="middle" fontSize="7.5" fontWeight="800" fill="currentColor" stroke="none" fontFamily="system-ui">1</text>}
    </svg>
  )
  if (nome === 'nota') return <svg {...p}><path d="M9 17.5V6.2a1 1 0 0 1 .76-.97l9-2.25A1 1 0 0 1 20 4v10.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /><circle cx="6.5" cy="17.5" r="2.6" /><circle cx="17.5" cy="14.5" r="2.6" /></svg>
  if (nome === 'fechar') return <svg {...t}><path d="M6 6l12 12M18 6 6 18" /></svg>
  if (nome === 'abrir') return <svg {...t}><path d="M14 4h6v6M20 4l-8 8M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4" /></svg>
  return null
}

export function TrilhaProvider({ children }) {
  const { admin } = useAuth()
  const [estado, setEstado] = useState(null)
  const [playlists, setPlaylists] = useState([])
  const [entrou, setEntrou] = useState(false)
  const [carregandoPlayer, setCarregandoPlayer] = useState(false)
  const [info, setInfo] = useState({ titulo: '', autor: '', faixa: 0, total: 0, tocando: false })
  const [volume, setVolume] = useState(lerVolume)
  const [erro, setErro] = useState('')
  const [faixas, setFaixas] = useState([])
  const [titulos, setTitulos] = useState({})
  const [espaco, setEspaco] = useState(null) // caixa do Tabletop onde o vídeo aparece

  const host = useRef(null)
  const player = useRef(null)
  const pronto = useRef(false)
  const estadoRef = useRef(null)
  const adminRef = useRef(admin)
  const listaCarregada = useRef(null)
  const desvioServidor = useRef(0)
  const meuUltimoComando = useRef(null)
  const vigiaCarga = useRef(null)
  const bloqueadas = useRef(new Set())
  const tocadas = useRef(new Set()) // faixas já tocadas no modo aleatório
  const historico = useRef([]) // para voltar no modo aleatório
  const tratandoFim = useRef(false)
  const gravarTimer = useRef(null)
  estadoRef.current = estado
  adminRef.current = admin

  // ---------- dados ----------
  const carregarPlaylists = useCallback(async () => {
    const { data } = await supabase.from('trilha_playlists').select('*').order('ordem').order('created_at')
    setPlaylists(data || [])
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.from('trilha_estado').select('*').eq('id', 1).maybeSingle().then(({ data }) => setEstado(data))
    carregarPlaylists()
    const t0 = Date.now()
    supabase.rpc('hora_servidor').then(({ data }) => {
      if (!data) return
      desvioServidor.current = new Date(data).getTime() - (t0 + Date.now()) / 2
    })
    const canal = supabase.channel('trilha-neveris')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trilha_estado' }, (ev) => setEstado(ev.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trilha_playlists' }, () => carregarPlaylists())
      .subscribe()
    const t = setInterval(() => {
      supabase.from('trilha_estado').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
        const e = estadoRef.current
        if (data && (data.updated_at !== e?.updated_at || data.repetir !== e?.repetir || data.aleatorio !== e?.aleatorio)) setEstado(data)
      })
    }, 10000)
    return () => { supabase.removeChannel(canal); clearInterval(t) }
  }, [carregarPlaylists])

  const souControlador = () => adminRef.current && Boolean(meuUltimoComando.current) && estadoRef.current?.updated_at === meuUltimoComando.current

  function posicaoAlvo(est) {
    if (!est) return 0
    if (!est.tocando) return est.posicao
    const agoraServidor = Date.now() + desvioServidor.current
    return est.posicao + Math.max(0, (agoraServidor - new Date(est.base_em).getTime()) / 1000)
  }

  // ---------- aplica o estado do mestre no player deste aparelho ----------
  const aplicar = useCallback((est) => {
    const p = player.current
    if (!p || !pronto.current) return
    if (!est?.list_id) {
      if (listaCarregada.current) { p.stopVideo(); listaCarregada.current = null; setFaixas([]) }
      return
    }
    const alvo = posicaoAlvo(est)
    const indiceAtual = p.getPlaylistIndex?.()
    if (listaCarregada.current !== est.list_id) {
      listaCarregada.current = est.list_id
      // se a lista nova não carregar, o player continuaria na antiga: para antes e confere depois
      const antes = (p.getPlaylist?.() || []).join(',')
      p.stopVideo?.()
      if (ehMusicaAvulsa(est.list_id)) p.loadPlaylist([idDaMusica(est.list_id)], 0, alvo) // música avulsa: uma faixa só
      else p.loadPlaylist({ list: est.list_id, listType: 'playlist', index: est.indice, startSeconds: alvo })
      clearTimeout(vigiaCarga.current)
      vigiaCarga.current = setTimeout(() => {
        if (listaCarregada.current !== est.list_id) return
        const agora = p.getPlaylist?.() || []
        if (!agora.length || (antes && agora.join(',') === antes)) {
          p.stopVideo?.()
          setFaixas([])
          setErro(ehMusicaAvulsa(est.list_id)
            ? `A música "${est.playlist_nome || 'escolhida'}" não carregou. Ela pode ser privada ou não ter permissão para tocar fora do YouTube Music.`
            : `A playlist "${est.playlist_nome || 'escolhida'}" não carregou. Ou ela está como privada, ou as músicas dela só existem dentro do YouTube Music e não podem tocar em outros sites. Abra o link em youtube.com: se aparecer "vídeos indisponíveis estão ocultos", é isso.`)
        }
      }, 8000)
      if (!est.tocando) setTimeout(() => { if (!estadoRef.current?.tocando) p.pauseVideo() }, 1200)
      return
    }
    if (indiceAtual !== est.indice && indiceAtual !== -1 && !bloqueadas.current.has(est.indice)) {
      p.playVideoAt(est.indice)
      setTimeout(() => {
        const e2 = estadoRef.current
        if (!e2 || e2.indice !== est.indice) return
        if (Math.abs((p.getCurrentTime?.() || 0) - posicaoAlvo(e2)) > TOLERANCIA) p.seekTo(posicaoAlvo(e2), true)
        if (!e2.tocando) p.pauseVideo()
      }, 900)
      return
    }
    const st = p.getPlayerState?.()
    const atual = p.getCurrentTime?.() || 0
    if (est.tocando) {
      if (Math.abs(atual - alvo) > TOLERANCIA) p.seekTo(alvo, true)
      if (st !== ESTADO_YT.TOCANDO && st !== ESTADO_YT.CARREGANDO) p.playVideo()
    } else {
      if (st === ESTADO_YT.TOCANDO || st === ESTADO_YT.CARREGANDO) p.pauseVideo()
      if (st !== ESTADO_YT.FIM && Math.abs(atual - alvo) > TOLERANCIA) p.seekTo(alvo, true)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (entrou) aplicar(estado) }, [estado, entrou, aplicar])

  useEffect(() => {
    if (!entrou) return
    const t = setInterval(() => { if (!souControlador()) aplicar(estadoRef.current) }, 4000)
    return () => clearInterval(t)
  }, [entrou, aplicar]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- comandos do mestre ----------
  async function comando({ list_id, nome, indice, posicao, tocando }) {
    setErro('')
    const anterior = estadoRef.current
    if (list_id !== anterior?.list_id) { tocadas.current.clear(); historico.current = []; bloqueadas.current.clear() }
    if (list_id) tocadas.current.add(indice)
    const { data, error } = await supabase.rpc('trilha_comando', {
      p_list_id: list_id, p_nome: nome, p_indice: indice, p_posicao: posicao, p_tocando: tocando,
    })
    if (error) { setErro('Não foi possível controlar a trilha: ' + error.message); return }
    if (data) { meuUltimoComando.current = data.updated_at; setEstado(data) }
  }

  async function mudarModo(mudanca) {
    const est = estadoRef.current
    if (!est) return
    const novo = { repetir: est.repetir || 'lista', aleatorio: Boolean(est.aleatorio), ...mudanca }
    setEstado({ ...est, ...novo }) // resposta imediata na tela
    if (novo.aleatorio && !est.aleatorio) { tocadas.current.clear(); tocadas.current.add(est.indice) }
    const { data, error } = await supabase.rpc('trilha_modo', { p_repetir: novo.repetir, p_aleatorio: novo.aleatorio })
    if (error) { setErro('Não foi possível mudar o modo: ' + error.message); setEstado(est); return }
    if (data) setEstado((e) => ({ ...e, repetir: data.repetir, aleatorio: data.aleatorio }))
  }

  function totalFaixas() { return player.current?.getPlaylist?.()?.length || 0 }

  // qual faixa vem depois, conforme o modo (null = parar)
  function proximoIndice(est, automatico) {
    const total = totalFaixas()
    const i = est.indice
    if (!total) return automatico ? null : i
    if (automatico && est.repetir === 'faixa') return i
    if (est.aleatorio && total > 1) {
      const livres = (usar) => [...Array(total).keys()].filter((k) => k !== i && !bloqueadas.current.has(k) && (!usar || !tocadas.current.has(k)))
      let opcoes = livres(true)
      if (!opcoes.length) {
        if (automatico && est.repetir === 'nao') return null
        tocadas.current.clear(); tocadas.current.add(i)
        opcoes = livres(false)
      }
      return opcoes.length ? opcoes[Math.floor(Math.random() * opcoes.length)] : i
    }
    let n = i + 1
    while (n < total && bloqueadas.current.has(n)) n++
    if (n >= total) {
      if (automatico && est.repetir === 'nao') return null
      n = 0
    }
    return n
  }

  // a faixa terminou: só quem controla decide a próxima, e todos seguem
  async function fimDeFaixa() {
    const p = player.current, est = estadoRef.current
    if (!p || !est?.list_id || !souControlador() || tratandoFim.current) return
    tratandoFim.current = true
    const n = proximoIndice(est, true)
    if (n === null) {
      await comando({ list_id: est.list_id, nome: est.playlist_nome, indice: est.indice, posicao: p.getCurrentTime() || 0, tocando: false })
    } else {
      historico.current.push(est.indice)
      await comando({ list_id: est.list_id, nome: est.playlist_nome, indice: n, posicao: 0, tocando: true })
      if (n === est.indice) { p.seekTo(0, true); p.playVideo() }
    }
    setTimeout(() => { tratandoFim.current = false }, 2500)
  }

  function gravarDoPlayer() {
    clearTimeout(gravarTimer.current)
    gravarTimer.current = setTimeout(() => {
      const p = player.current, est = estadoRef.current
      if (!p || !est?.list_id || !souControlador() || tratandoFim.current) return
      const st = p.getPlayerState()
      const tocando = st === ESTADO_YT.TOCANDO || st === ESTADO_YT.CARREGANDO
      const indice = Math.max(0, p.getPlaylistIndex())
      const posicao = p.getCurrentTime() || 0
      const total = totalFaixas()
      // o próprio YouTube passou para a faixa seguinte: aplica o modo escolhido
      if (indice !== est.indice && total && indice === (est.indice + 1) % total && posicao < 4 && (est.aleatorio || est.repetir !== 'lista')) {
        fimDeFaixa()
        return
      }
      const igual = indice === est.indice && tocando === est.tocando && Math.abs(posicao - posicaoAlvo(est)) < TOLERANCIA
      if (!igual) comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao, tocando })
    }, 500)
  }

  function lerInfo() {
    const p = player.current
    if (!p) return
    const d = p.getVideoData?.() || {}
    const ids = p.getPlaylist?.() || []
    setFaixas((antes) => (antes.length === ids.length && antes.every((x, i) => x === ids[i]) ? antes : ids))
    if (d.video_id && d.title && !cacheTitulos.has(d.video_id)) {
      cacheTitulos.set(d.video_id, { titulo: d.title, autor: (d.author || '').replace(/ - Topic$/, '') })
      setTitulos((t) => ({ ...t, [d.video_id]: cacheTitulos.get(d.video_id) }))
    }
    setInfo({
      titulo: d.title || '', autor: d.author || '',
      faixa: (p.getPlaylistIndex?.() ?? -1) + 1, total: ids.length,
      tocando: p.getPlayerState?.() === ESTADO_YT.TOCANDO,
    })
  }

  // nomes das faixas, poucos de cada vez
  const titulosFaixas = useTitulos(faixas)
  useEffect(() => { setTitulos(titulosFaixas) }, [titulosFaixas])

  // ---------- player ----------
  async function entrar() {
    if (entrou || carregandoPlayer) return player.current
    setCarregandoPlayer(true); setErro('')
    try {
      const YT = await carregarApiYouTube()
      const alvo = document.createElement('div')
      host.current.innerHTML = ''
      host.current.appendChild(alvo)
      await new Promise((resolve) => {
        player.current = new YT.Player(alvo, {
          width: '100%', height: '100%',
          playerVars: { playsinline: 1, rel: 0, controls: 1, enablejsapi: 1, origin: window.location.origin },
          events: {
            onReady: () => { pronto.current = true; player.current.setVolume(volume); resolve() },
            onStateChange: (ev) => {
              lerInfo()
              if (ev.data === ESTADO_YT.TOCANDO) {
                clearTimeout(vigiaCarga.current)
                setErro((e) => (e.startsWith('A playlist') ? '' : e))
              }
              if (ev.data === ESTADO_YT.FIM && souControlador()) { fimDeFaixa(); return }
              if (ev.data === ESTADO_YT.TOCANDO || ev.data === ESTADO_YT.PAUSADO) gravarDoPlayer()
              if (ev.data === ESTADO_YT.TOCANDO && estadoRef.current && !estadoRef.current.tocando && !souControlador()) player.current.pauseVideo()
            },
            onError: (ev) => {
              if ([100, 101, 150].includes(ev.data)) {
                const i = player.current.getPlaylistIndex()
                bloqueadas.current.add(i)
                setErro('Uma faixa desta playlist não pode tocar fora do YouTube e foi pulada.')
                if (souControlador()) fimDeFaixaBloqueada()
                else player.current.nextVideo()
              }
            },
          },
        })
      })
      setEntrou(true)
      setTimeout(() => aplicar(estadoRef.current), 50)
      return player.current
    } catch (e) {
      setErro(e.message)
      return null
    } finally {
      setCarregandoPlayer(false)
    }
  }

  // faixa bloqueada: pula mesmo no modo "repetir faixa"
  async function fimDeFaixaBloqueada() {
    const est = estadoRef.current
    if (!est) return
    const n = proximoIndice({ ...est, repetir: est.repetir === 'faixa' ? 'lista' : est.repetir }, true)
    if (n !== null) await comando({ list_id: est.list_id, nome: est.playlist_nome, indice: n, posicao: 0, tocando: true })
  }

  // para de ouvir neste aparelho (os outros continuam)
  function sair() {
    clearTimeout(vigiaCarga.current)
    try { player.current?.destroy?.() } catch { /* já fechado */ }
    player.current = null; pronto.current = false; listaCarregada.current = null
    if (host.current) host.current.innerHTML = ''
    setEntrou(false); setFaixas([]); setInfo({ titulo: '', autor: '', faixa: 0, total: 0, tocando: false })
  }

  // indice: começa direto nessa música da playlist
  async function tocarPlaylist(pl, indice = 0) {
    await entrar()
    historico.current = []
    await comando({ list_id: pl.list_id, nome: pl.nome, indice, posicao: 0, tocando: true })
  }

  async function alternar() {
    const p = player.current, est = estadoRef.current
    if (!p || !est?.list_id) return
    const indice = Math.max(0, p.getPlaylistIndex())
    const fim = p.getPlayerState?.() === ESTADO_YT.FIM
    const posicao = fim ? 0 : (p.getCurrentTime() || 0)
    if (est.tocando) p.pauseVideo(); else p.playVideo()
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao, tocando: !est.tocando })
  }

  async function pular(direcao) {
    const p = player.current, est = estadoRef.current
    if (!p || !est?.list_id) return
    let indice
    if (direcao > 0) {
      indice = proximoIndice(est, false)
      historico.current.push(est.indice)
    } else if ((p.getCurrentTime?.() || 0) > 4) {
      indice = est.indice // volta ao começo da faixa
    } else if (est.aleatorio && historico.current.length) {
      indice = historico.current.pop()
    } else {
      const total = totalFaixas() || 1
      indice = (est.indice - 1 + total) % total
    }
    if (indice === est.indice) p.seekTo(0, true)
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao: 0, tocando: true })
  }

  async function escolherFaixa(indice) {
    const est = estadoRef.current
    if (!adminRef.current || !est?.list_id) return
    if (indice !== est.indice) historico.current.push(est.indice)
    if (indice === est.indice) player.current?.seekTo?.(0, true)
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao: 0, tocando: true })
  }

  async function parar() {
    await comando({ list_id: null, nome: null, indice: 0, posicao: 0, tocando: false })
  }

  function mudarVolume(v) {
    setVolume(v)
    player.current?.setVolume?.(v)
    try { localStorage.setItem('neveris-trilha-volume', String(v)) } catch { /* sem armazenamento */ }
  }

  // ---------- onde o vídeo aparece ----------
  // O iframe nunca muda de lugar no documento (isso reiniciaria a música).
  // No Tabletop ele é posicionado em cima da caixa do player; fora dele fica invisível.
  useLayoutEffect(() => {
    const h = host.current
    if (!h) return
    if (!espaco || !entrou) {
      h.className = 'trilha-host escondido'
      h.removeAttribute('style')
      return
    }
    h.className = 'trilha-host'
    const posicionar = () => {
      const r = espaco.getBoundingClientRect()
      h.style.top = `${r.top + window.scrollY}px`
      h.style.left = `${r.left + window.scrollX}px`
      h.style.width = `${r.width}px`
      h.style.height = `${r.height}px`
    }
    posicionar()
    const ro = new ResizeObserver(posicionar)
    ro.observe(espaco); ro.observe(document.body)
    window.addEventListener('resize', posicionar)
    const t = setInterval(posicionar, 400)
    return () => { ro.disconnect(); window.removeEventListener('resize', posicionar); clearInterval(t) }
  }, [espaco, entrou])

  const valor = {
    admin, estado, playlists, entrou, carregandoPlayer, info, volume, erro, setErro, faixas, titulos,
    entrar, sair, tocarPlaylist, alternar, pular, escolherFaixa, parar, mudarVolume, mudarModo, carregarPlaylists,
    setEspaco,
  }

  return (
    <Ctx.Provider value={valor}>
      {children}
      {createPortal(<div ref={host} className="trilha-host escondido" />, document.body)}
      {entrou && !espaco && <TrilhaMini />}
    </Ctx.Provider>
  )
}

// pop-up que aparece nas outras páginas enquanto a música toca
function TrilhaMini() {
  const t = useTrilha()
  const local = useLocation()
  const { estado, info, admin } = t
  const temTrilha = Boolean(estado?.list_id)
  if (local.pathname === '/tabletop') return null
  return (
    <div className="trilha-mini" role="region" aria-label="Trilha sonora tocando">
      <span className="trilha-mini-icone" aria-hidden="true">
        {temTrilha && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : <IconeTrilha nome="pausar" tamanho={14} />}
      </span>
      <div className="trilha-mini-texto">
        <strong>{temTrilha ? (info.titulo || 'Carregando…') : 'Nada tocando'}</strong>
        <small>{temTrilha ? `${estado.playlist_nome || 'Trilha'}${estado.tocando ? '' : ' · pausada'}` : 'O mestre parou a trilha'}</small>
      </div>
      <div className="trilha-mini-botoes">
        {admin && temTrilha && (
          <>
            <button onClick={() => t.pular(-1)} aria-label="Faixa anterior" title="Anterior"><IconeTrilha nome="anterior" tamanho={16} /></button>
            <button className="principal" onClick={t.alternar} aria-label={estado.tocando ? 'Pausar para todos' : 'Tocar para todos'} title={estado.tocando ? 'Pausar para todos' : 'Tocar para todos'}>
              <IconeTrilha nome={estado.tocando ? 'pausar' : 'tocar'} tamanho={16} />
            </button>
            <button onClick={() => t.pular(1)} aria-label="Próxima faixa" title="Próxima"><IconeTrilha nome="proxima" tamanho={16} /></button>
          </>
        )}
        <Link to="/tabletop" aria-label="Abrir o Tabletop" title="Abrir o Tabletop"><IconeTrilha nome="abrir" tamanho={16} /></Link>
        <button className="fechar" onClick={t.sair} aria-label="Parar a música neste aparelho" title="Parar a música aqui"><IconeTrilha nome="fechar" tamanho={16} /></button>
      </div>
    </div>
  )
}

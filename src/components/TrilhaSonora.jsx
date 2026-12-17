import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ESTADO_YT, carregarApiYouTube, extrairPlaylist } from '../lib/youtube'

const TOLERANCIA = 2.5 // segundos de diferença aceitos antes de corrigir

function lerVolume() {
  try { const v = Number(localStorage.getItem('neveris-trilha-volume')); return Number.isFinite(v) && v > 0 ? v : 60 } catch { return 60 }
}

// títulos das faixas, buscados uma vez por vídeo e guardados enquanto a página estiver aberta
const cacheTitulos = new Map()
async function buscarTitulo(id) {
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

function Icone({ nome }) {
  const p = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true }
  if (nome === 'tocar') return <svg {...p}><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg>
  if (nome === 'pausar') return <svg {...p}><rect x="6" y="5" width="4.5" height="14" rx="1.2" /><rect x="13.5" y="5" width="4.5" height="14" rx="1.2" /></svg>
  if (nome === 'proxima') return <svg {...p}><path d="M5 6.2v11.6a.8.8 0 0 0 1.2.7l8.6-5.8a.8.8 0 0 0 0-1.4L6.2 5.5A.8.8 0 0 0 5 6.2Z" /><rect x="16.5" y="5.5" width="2.5" height="13" rx="1" /></svg>
  if (nome === 'anterior') return <svg {...p}><path d="M19 6.2v11.6a.8.8 0 0 1-1.2.7l-8.6-5.8a.8.8 0 0 1 0-1.4l8.6-5.8a.8.8 0 0 1 1.2.7Z" /><rect x="5" y="5.5" width="2.5" height="13" rx="1" /></svg>
  if (nome === 'parar') return <svg {...p}><rect x="6" y="6" width="12" height="12" rx="2" /></svg>
  return null
}

// Trilha sonora sincronizada: o mestre controla uma playlist do YouTube Music,
// e todos que estão no Tabletop ouvem a mesma faixa, no mesmo ponto.
export default function TrilhaSonora({ admin, userId }) {
  const [estado, setEstado] = useState(null)
  const [playlists, setPlaylists] = useState([])
  const [entrou, setEntrou] = useState(false)
  const [carregandoPlayer, setCarregandoPlayer] = useState(false)
  const [info, setInfo] = useState({ titulo: '', autor: '', faixa: 0, total: 0, tocando: false })
  const [volume, setVolume] = useState(lerVolume)
  const [erro, setErro] = useState('')
  const [nova, setNova] = useState({ nome: '', link: '' })
  const [salvando, setSalvando] = useState(false)
  const [faixas, setFaixas] = useState([]) // ids dos vídeos da playlist carregada
  const [titulos, setTitulos] = useState({})
  const [mostrarNova, setMostrarNova] = useState(false)
  const listaFaixas = useRef(null)

  const caixaPlayer = useRef(null)
  const player = useRef(null)
  const pronto = useRef(false)
  const estadoRef = useRef(null)
  const listaCarregada = useRef(null)
  const desvioServidor = useRef(0) // hora do servidor - hora local (ms)
  const meuUltimoComando = useRef(null) // updated_at do último estado gravado por este navegador
  const vigiaCarga = useRef(null)
  const bloqueadas = useRef(new Set())
  const gravarTimer = useRef(null)
  estadoRef.current = estado

  // ---------- dados ----------
  const carregarPlaylists = useCallback(async () => {
    const { data } = await supabase.from('trilha_playlists').select('*').order('ordem').order('created_at')
    setPlaylists(data || [])
  }, [])

  useEffect(() => {
    supabase.from('trilha_estado').select('*').eq('id', 1).maybeSingle().then(({ data }) => setEstado(data))
    carregarPlaylists()
    // mede a diferença entre o relógio deste aparelho e o do servidor
    const t0 = Date.now()
    supabase.rpc('hora_servidor').then(({ data }) => {
      if (!data) return
      const t1 = Date.now()
      desvioServidor.current = new Date(data).getTime() - (t0 + t1) / 2
    })
    const canal = supabase.channel('trilha-neveris')
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'trilha_estado' }, (ev) => setEstado(ev.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'trilha_playlists' }, () => carregarPlaylists())
      .subscribe()
    // reserva, caso o tempo real caia
    const t = setInterval(() => {
      supabase.from('trilha_estado').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
        if (data && data.updated_at !== estadoRef.current?.updated_at) setEstado(data)
      })
    }, 10000)
    return () => { supabase.removeChannel(canal); clearInterval(t) }
  }, [carregarPlaylists])

  // só controla quem deu o último comando; se outra pessoa mudar a trilha, este navegador passa a só ouvir
  const souControlador = () => admin && Boolean(meuUltimoComando.current) && estadoRef.current?.updated_at === meuUltimoComando.current

  // ponto da música em que todos deveriam estar agora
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
      if (listaCarregada.current) { p.stopVideo(); listaCarregada.current = null }
      return
    }
    const alvo = posicaoAlvo(est)
    const indiceAtual = p.getPlaylistIndex?.()
    if (listaCarregada.current !== est.list_id) {
      listaCarregada.current = est.list_id
      p.loadPlaylist({ list: est.list_id, listType: 'playlist', index: est.indice, startSeconds: alvo })
      // se em 12 s a playlist não tiver nenhuma faixa, o link está errado ou a playlist é privada
      clearTimeout(vigiaCarga.current)
      vigiaCarga.current = setTimeout(() => {
        if (listaCarregada.current !== est.list_id) return
        if (!(p.getPlaylist?.()?.length > 0)) {
          setErro(`A playlist "${est.playlist_nome || 'escolhida'}" não carregou. Ela pode estar como privada, ou as músicas dela podem não ter permissão para tocar fora do YouTube Music. Confira se a playlist está Pública ou Não listada.`)
        }
      }, 12000)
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
      if (Math.abs(atual - alvo) > TOLERANCIA) p.seekTo(alvo, true)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (entrou) aplicar(estado) }, [estado, entrou, aplicar])

  // corrige pequenas diferenças (anúncios, rede lenta) de tempos em tempos
  useEffect(() => {
    if (!entrou) return
    const t = setInterval(() => { if (!souControlador()) aplicar(estadoRef.current) }, 4000)
    return () => clearInterval(t)
  }, [entrou, aplicar]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- comandos do mestre ----------
  async function comando({ list_id, nome, indice, posicao, tocando }) {
    setErro('')
    const { data, error } = await supabase.rpc('trilha_comando', {
      p_list_id: list_id, p_nome: nome, p_indice: indice, p_posicao: posicao, p_tocando: tocando,
    })
    if (error) { setErro('Não foi possível controlar a trilha: ' + error.message); return }
    if (data) { meuUltimoComando.current = data.updated_at; setEstado(data) }
  }

  // o controlador grava o que acontece no player dele (troca de faixa, pausa pelo próprio player)
  function gravarDoPlayer() {
    clearTimeout(gravarTimer.current)
    gravarTimer.current = setTimeout(() => {
      const p = player.current, est = estadoRef.current
      if (!p || !est?.list_id || !souControlador()) return
      const st = p.getPlayerState()
      const tocando = st === ESTADO_YT.TOCANDO || st === ESTADO_YT.CARREGANDO
      const indice = Math.max(0, p.getPlaylistIndex())
      const posicao = p.getCurrentTime() || 0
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
      faixa: (p.getPlaylistIndex?.() ?? -1) + 1, total: p.getPlaylist?.()?.length || 0,
      tocando: p.getPlayerState?.() === ESTADO_YT.TOCANDO,
    })
  }

  // ---------- player ----------
  async function entrar() {
    if (entrou || carregandoPlayer) return player.current
    setCarregandoPlayer(true); setErro('')
    try {
      const YT = await carregarApiYouTube()
      await new Promise((resolve) => {
        player.current = new YT.Player(caixaPlayer.current, {
          width: '100%', height: '100%',
          playerVars: { playsinline: 1, rel: 0, controls: 1, enablejsapi: 1, origin: window.location.origin },
          events: {
            onReady: () => {
              pronto.current = true
              player.current.setVolume(volume)
              resolve()
            },
            onStateChange: (ev) => {
              lerInfo()
              if (ev.data === ESTADO_YT.TOCANDO) {
                clearTimeout(vigiaCarga.current)
                setErro((e) => (e.startsWith('A playlist') ? '' : e))
              }
              if (ev.data === ESTADO_YT.TOCANDO || ev.data === ESTADO_YT.PAUSADO || ev.data === ESTADO_YT.FIM) gravarDoPlayer()
              // ouvinte: se o mestre pausou, não deixa tocar por conta própria
              if (ev.data === ESTADO_YT.TOCANDO && estadoRef.current && !estadoRef.current.tocando && !souControlador()) player.current.pauseVideo()
            },
            onError: (ev) => {
              // faixa que a gravadora não deixa tocar fora do YouTube: pula
              if ([100, 101, 150].includes(ev.data)) {
                const i = player.current.getPlaylistIndex()
                bloqueadas.current.add(i)
                setErro('Uma faixa desta playlist não pode tocar fora do YouTube e foi pulada.')
                player.current.nextVideo()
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

  async function tocarPlaylist(pl) {
    await entrar()
    bloqueadas.current.clear()
    await comando({ list_id: pl.list_id, nome: pl.nome, indice: 0, posicao: 0, tocando: true })
  }

  async function alternar() {
    const p = player.current, est = estadoRef.current
    if (!p || !est?.list_id) return
    const indice = Math.max(0, p.getPlaylistIndex())
    const posicao = p.getCurrentTime() || 0
    if (est.tocando) p.pauseVideo(); else p.playVideo()
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao, tocando: !est.tocando })
  }

  async function pular(direcao) {
    const p = player.current, est = estadoRef.current
    if (!p || !est?.list_id) return
    const total = p.getPlaylist?.()?.length || 0
    let indice = Math.max(0, p.getPlaylistIndex()) + direcao
    if (total) indice = (indice + total) % total
    indice = Math.max(0, indice)
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao: 0, tocando: true })
  }

  async function escolherFaixa(indice) {
    const est = estadoRef.current
    if (!admin || !est?.list_id) return
    await comando({ list_id: est.list_id, nome: est.playlist_nome, indice, posicao: 0, tocando: true })
  }

  // busca os nomes das faixas da playlist carregada, poucas de cada vez
  useEffect(() => {
    let vivo = true
    const faltam = faixas.filter((id) => !cacheTitulos.has(id))
    setTitulos(Object.fromEntries(faixas.filter((id) => cacheTitulos.has(id)).map((id) => [id, cacheTitulos.get(id)])))
    async function trabalhador() {
      while (vivo && faltam.length) {
        const id = faltam.shift()
        const t = await buscarTitulo(id)
        if (vivo && t) setTitulos((x) => ({ ...x, [id]: t }))
      }
    }
    for (let i = 0; i < 4; i++) trabalhador()
    return () => { vivo = false }
  }, [faixas])

  // mantém a faixa atual à vista na lista
  useEffect(() => {
    const el = listaFaixas.current?.querySelector('li.atual')
    if (el && listaFaixas.current) {
      const caixa = listaFaixas.current
      const topo = el.offsetTop - caixa.offsetTop
      if (topo < caixa.scrollTop || topo > caixa.scrollTop + caixa.clientHeight - el.offsetHeight) caixa.scrollTop = topo - 8
    }
  }, [info.faixa, faixas])

  async function parar() {
    await comando({ list_id: null, nome: null, indice: 0, posicao: 0, tocando: false })
  }

  function mudarVolume(v) {
    setVolume(v)
    player.current?.setVolume?.(v)
    try { localStorage.setItem('neveris-trilha-volume', String(v)) } catch { /* sem armazenamento */ }
  }

  async function salvarPlaylist(e) {
    e.preventDefault()
    let list_id
    try { list_id = extrairPlaylist(nova.link) } catch (err) { setErro(err.message); return }
    setSalvando(true); setErro('')
    const { error } = await supabase.from('trilha_playlists').insert({ nome: nova.nome.trim(), list_id, ordem: playlists.length })
    setSalvando(false)
    if (error) { setErro('Não foi possível salvar: ' + error.message); return }
    setNova({ nome: '', link: '' })
    setMostrarNova(false)
    carregarPlaylists()
  }

  async function apagarPlaylist(pl) {
    if (!window.confirm(`Tirar "${pl.nome}" das playlists salvas?`)) return
    await supabase.from('trilha_playlists').delete().eq('id', pl.id)
    carregarPlaylists()
  }

  const temTrilha = Boolean(estado?.list_id)
  const indiceAtual = info.faixa - 1

  return (
    <section className="trilha" aria-label="Trilha sonora">
      <div className="trilha-principal">
        <div className="trilha-cabeca">
          <span className="trilha-logo" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#FF0033" /><circle cx="12" cy="12" r="5.2" fill="none" stroke="#fff" strokeWidth="1.6" /><path d="M10.5 9.6v4.8l4-2.4z" fill="#fff" /></svg>
          </span>
          <div>
            <strong>Trilha sonora</strong>
            <small>YouTube Music · {admin ? 'você controla' : 'controlada pelo mestre'}</small>
          </div>
          {temTrilha && <span className={`trilha-ao-vivo ${estado.tocando ? 'on' : ''}`}>{estado.tocando ? 'Tocando' : 'Pausada'}</span>}
        </div>

        <div className={`trilha-player ${entrou ? 'ativo' : ''}`}>
          <div ref={caixaPlayer} />
          {!entrou && (
            <div className="trilha-portao">
              {temTrilha
                ? <p>Tocando agora: <strong>{estado.playlist_nome || 'playlist do mestre'}</strong></p>
                : <p>{admin ? 'Escolha uma playlist ao lado para começar.' : 'O mestre ainda não escolheu uma trilha.'}</p>}
              <button className="botao" onClick={entrar} disabled={carregandoPlayer}>
                <Icone nome="tocar" /> {carregandoPlayer ? 'Carregando…' : 'Ouvir a trilha'}
              </button>
              <small>O navegador só libera o som depois de um toque seu.</small>
            </div>
          )}
        </div>

        {entrou && (
          <div className="trilha-agora">
            <div className="trilha-faixa">
              <strong>{info.titulo || (temTrilha ? (erro ? 'Não carregou' : 'Carregando…') : 'Nada tocando')}</strong>
              <small>
                {temTrilha ? estado.playlist_nome : 'Sem playlist'}
                {info.total > 0 && info.faixa > 0 && ` · faixa ${info.faixa} de ${info.total}`}
              </small>
            </div>
            {admin && temTrilha && (
              <div className="trilha-controles">
                <button onClick={() => pular(-1)} aria-label="Faixa anterior" title="Anterior"><Icone nome="anterior" /></button>
                <button className="principal" onClick={alternar} aria-label={estado.tocando ? 'Pausar para todos' : 'Tocar para todos'}>
                  <Icone nome={estado.tocando ? 'pausar' : 'tocar'} />
                </button>
                <button onClick={() => pular(1)} aria-label="Próxima faixa" title="Próxima"><Icone nome="proxima" /></button>
                <button onClick={parar} aria-label="Parar a trilha para todos" title="Parar para todos"><Icone nome="parar" /></button>
              </div>
            )}
            <label className="trilha-volume">
              <span>Volume</span>
              <input type="range" min="0" max="100" value={volume} onChange={(e) => mudarVolume(Number(e.target.value))} aria-label="Volume (só neste aparelho)" />
            </label>
          </div>
        )}
        {erro && <p className="trilha-erro">{erro}</p>}
      </div>

      <div className="trilha-lista">
        <span className="rotulo-mini">Playlists</span>
        {playlists.length === 0 && (
          <p className="suave trilha-vazia">{admin ? 'Nenhuma playlist salva ainda. Adicione a primeira abaixo.' : 'Nenhuma playlist salva.'}</p>
        )}
        <ul>
          {playlists.map((pl) => {
            const atual = estado?.list_id === pl.list_id
            return (
              <li key={pl.id} className={atual ? 'atual' : ''}>
                {admin ? (
                  <button className="trilha-pl" onClick={() => tocarPlaylist(pl)} title={`Tocar "${pl.nome}" para todos`}>
                    <span className="trilha-pl-icone">{atual && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : <Icone nome="tocar" />}</span>
                    <span className="trilha-pl-nome">{pl.nome}</span>
                  </button>
                ) : (
                  <span className="trilha-pl">
                    <span className="trilha-pl-icone">{atual && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : <Icone nome="tocar" />}</span>
                    <span className="trilha-pl-nome">{pl.nome}</span>
                  </span>
                )}
                {admin && <button className="trilha-pl-apagar" onClick={() => apagarPlaylist(pl)} aria-label={`Tirar ${pl.nome}`}>✕</button>}
              </li>
            )
          })}
        </ul>
        {admin && !mostrarNova && (
          <button className="trilha-mais" onClick={() => setMostrarNova(true)}>+ Adicionar playlist</button>
        )}
        {admin && mostrarNova && (
          <form className="trilha-nova" onSubmit={salvarPlaylist}>
            <input required maxLength={60} placeholder="Nome (ex.: Taverna, Combate)" value={nova.nome}
              onChange={(e) => setNova((n) => ({ ...n, nome: e.target.value }))} aria-label="Nome da playlist" />
            <input required placeholder="Link da playlist no YouTube Music" value={nova.link}
              onChange={(e) => { setNova((n) => ({ ...n, link: e.target.value })); setErro('') }} aria-label="Link da playlist" />
            <div className="trilha-nova-botoes">
              <button type="button" className="botao secundario pequeno" onClick={() => setMostrarNova(false)}>Cancelar</button>
              <button className="botao pequeno" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar playlist'}</button>
            </div>
            <small>A playlist precisa ser pública ou não listada.</small>
          </form>
        )}

        {entrou && temTrilha && faixas.length > 0 && (
          <div className="trilha-faixas">
            <span className="rotulo-mini">Faixas · {estado.playlist_nome}</span>
            <ol ref={listaFaixas}>
              {faixas.map((id, i) => {
                const t = titulos[id]
                const atual = i === indiceAtual
                const conteudo = (
                  <>
                    <span className="trilha-fx-num">{atual && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : i + 1}</span>
                    <img src={`https://i.ytimg.com/vi/${id}/default.jpg`} alt="" loading="lazy" />
                    <span className="trilha-fx-texto">
                      <strong>{t?.titulo || `Faixa ${i + 1}`}</strong>
                      {t?.autor && <small>{t.autor}</small>}
                    </span>
                  </>
                )
                return (
                  <li key={`${id}-${i}`} className={atual ? 'atual' : ''}>
                    {admin
                      ? <button className="trilha-fx" onClick={() => escolherFaixa(i)} title="Tocar esta faixa para todos">{conteudo}</button>
                      : <span className="trilha-fx">{conteudo}</span>}
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </div>
    </section>
  )
}

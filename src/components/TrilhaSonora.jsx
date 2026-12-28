import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { ehMusicaAvulsa, extrairLink, idDaMusica } from '../lib/youtube'
import { IconeTrilha as Icone, buscarTitulo, lerPlaylist, useTitulos, useTrilha } from '../lib/trilha'

const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Controles da trilha sonora no Tabletop. O player em si vive no topo do app
// (lib/trilha.jsx), para a música continuar nas outras páginas.
const SEM_IDS = []

export default function TrilhaSonora() {
  const t = useTrilha()
  const { admin, estado, playlists, entrou, carregandoPlayer, info, volume, erro, faixas, titulos } = t
  const [nova, setNova] = useState({ nome: '', link: '' })
  const [salvando, setSalvando] = useState(false)
  const [mostrarNova, setMostrarNova] = useState(false)
  const [busca, setBusca] = useState('')
  // playlist aberta para escolher a música antes de tocar
  const [aberta, setAberta] = useState(null) // { pl, ids, carregando, erro }
  const titulosAberta = useTitulos(aberta?.ids || SEM_IDS)
  const espaco = useRef(null)
  const listaFaixas = useRef(null)

  // avisa o player global onde mostrar o vídeo
  useEffect(() => {
    t.setEspaco(espaco.current)
    return () => t.setEspaco(null)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const temTrilha = Boolean(estado?.list_id)
  const indiceAtual = info.faixa - 1
  const repetir = estado?.repetir || 'lista'
  const aleatorio = Boolean(estado?.aleatorio)
  const termo = semAcento(busca.trim())

  const playlistsFiltradas = useMemo(
    () => (termo ? playlists.filter((pl) => semAcento(pl.nome).includes(termo)) : playlists),
    [playlists, termo])
  const faixasFiltradas = useMemo(() => {
    const todas = faixas.map((id, i) => ({ id, i, t: titulos[id] }))
    if (!termo) return todas
    return todas.filter(({ i, t: x }) => semAcento(`${x?.titulo || ''} ${x?.autor || ''} ${i + 1}`).includes(termo))
  }, [faixas, titulos, termo])

  const abertaFiltradas = useMemo(() => {
    const todas = (aberta?.ids || []).map((id, i) => ({ id, i, t: titulosAberta[id] }))
    if (!termo) return todas
    return todas.filter(({ i, t: x }) => semAcento(`${x?.titulo || ''} ${x?.autor || ''} ${i + 1}`).includes(termo))
  }, [aberta, titulosAberta, termo])

  async function abrirPlaylist(pl) {
    if (aberta?.pl.id === pl.id) { setAberta(null); return }
    // a que já está tocando mostra as faixas no painel de sempre
    if (estado?.list_id === pl.list_id && entrou && faixas.length) { setAberta(null); return }
    setAberta({ pl, ids: [], carregando: true })
    const ids = await lerPlaylist(pl.list_id).catch(() => [])
    setAberta((a) => (a?.pl.id === pl.id ? { pl, ids, carregando: false, erro: !ids.length } : a))
  }

  async function tocarDaqui(i) {
    const pl = aberta.pl
    setAberta(null); setBusca('')
    await t.tocarPlaylist(pl, i)
  }

  // mantém a faixa atual à vista na lista
  useEffect(() => {
    const caixa = listaFaixas.current
    const el = caixa?.querySelector('li.atual')
    if (!el || termo) return
    const topo = el.offsetTop - caixa.offsetTop
    if (topo < caixa.scrollTop || topo > caixa.scrollTop + caixa.clientHeight - el.offsetHeight) caixa.scrollTop = topo - 8
  }, [info.faixa, faixas, termo])

  async function salvarPlaylist(e) {
    e.preventDefault()
    let link
    try { link = extrairLink(nova.link) } catch (err) { t.setErro(err.message); return }
    if (playlists.some((pl) => pl.list_id === link.listId)) { t.setErro(link.tipo === 'musica' ? 'Essa música já está salva.' : 'Essa playlist já está salva.'); return }
    setSalvando(true); t.setErro('')
    // sem nome: a música avulsa usa o título dela no YouTube
    let nome = nova.nome.trim()
    if (!nome && link.tipo === 'playlist') { setSalvando(false); t.setErro('Dê um nome para a playlist (ex.: Taverna, Combate).'); return }
    if (!nome) {
      const info = link.tipo === 'musica' ? await buscarTitulo(idDaMusica(link.listId)) : null
      nome = (info?.titulo || (link.tipo === 'musica' ? 'Música' : 'Playlist')).slice(0, 60)
    }
    const { error } = await supabase.from('trilha_playlists').insert({ nome, list_id: link.listId, ordem: playlists.length })
    setSalvando(false)
    if (error) { t.setErro('Não foi possível salvar: ' + error.message); return }
    setNova({ nome: '', link: '' })
    setMostrarNova(false)
    t.carregarPlaylists()
  }

  async function apagarPlaylist(pl) {
    if (!window.confirm(`Tirar "${pl.nome}" das playlists salvas?`)) return
    await supabase.from('trilha_playlists').delete().eq('id', pl.id)
    t.carregarPlaylists()
  }

  const proximoRepetir = { nao: 'lista', lista: 'faixa', faixa: 'nao' }
  const nomeRepetir = { nao: 'Repetição desligada', lista: 'Repetir a playlist', faixa: 'Repetir esta música' }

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

        <div className={`trilha-player ${entrou ? 'ativo' : ''}`} ref={espaco}>
          {!entrou && (
            <div className="trilha-portao">
              {temTrilha
                ? <p>Tocando agora: <strong>{estado.playlist_nome || 'playlist do mestre'}</strong></p>
                : <p>{admin ? 'Escolha uma playlist ao lado para começar.' : 'O mestre ainda não escolheu uma trilha.'}</p>}
              <button className="botao" onClick={t.entrar} disabled={carregandoPlayer}>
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
            {temTrilha && (
              <div className="trilha-controles">
                {admin ? (
                  <>
                    <button className={`modo ${aleatorio ? 'ligado' : ''}`} onClick={() => t.mudarModo({ aleatorio: !aleatorio })}
                      aria-pressed={aleatorio} aria-label="Ordem aleatória" title={aleatorio ? 'Ordem aleatória: ligada' : 'Ordem aleatória: desligada'}>
                      <Icone nome="aleatorio" tamanho={18} />
                    </button>
                    <button onClick={() => t.pular(-1)} aria-label="Faixa anterior" title="Anterior"><Icone nome="anterior" /></button>
                    <button className="principal" onClick={t.alternar} aria-label={estado.tocando ? 'Pausar para todos' : 'Tocar para todos'}>
                      <Icone nome={estado.tocando ? 'pausar' : 'tocar'} />
                    </button>
                    <button onClick={() => t.pular(1)} aria-label="Próxima faixa" title="Próxima"><Icone nome="proxima" /></button>
                    <button className={`modo ${repetir !== 'nao' ? 'ligado' : ''}`} onClick={() => t.mudarModo({ repetir: proximoRepetir[repetir] })}
                      aria-label={`${nomeRepetir[repetir]}. Clique para mudar`} title={nomeRepetir[repetir]}>
                      <Icone nome={repetir === 'faixa' ? 'repetir1' : 'repetir'} tamanho={18} />
                    </button>
                    <button onClick={t.parar} aria-label="Parar a trilha para todos" title="Parar para todos"><Icone nome="parar" /></button>
                  </>
                ) : (
                  <span className="trilha-modos-info">
                    {aleatorio && <span title="Ordem aleatória"><Icone nome="aleatorio" tamanho={16} /></span>}
                    {repetir !== 'nao' && <span title={nomeRepetir[repetir]}><Icone nome={repetir === 'faixa' ? 'repetir1' : 'repetir'} tamanho={16} /></span>}
                  </span>
                )}
              </div>
            )}
            <label className="trilha-volume">
              <span>Volume</span>
              <input type="range" min="0" max="100" value={volume} onChange={(e) => t.mudarVolume(Number(e.target.value))} aria-label="Volume (só neste aparelho)" />
            </label>
            {admin && temTrilha && (
              <p className="trilha-modo-texto">
                {nomeRepetir[repetir]}{aleatorio ? ' · ordem aleatória' : ''}
              </p>
            )}
          </div>
        )}
        {erro && <p className="trilha-erro">{erro}</p>}
        {entrou && <p className="trilha-segue">A música continua se você for para outra página. Um aviso no canto da tela deixa você parar quando quiser.</p>}
      </div>

      <div className="trilha-lista">
        {(playlists.length > 0 || faixas.length > 0) && (
          <label className="trilha-busca">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input type="search" placeholder="Pesquisar playlist ou música" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Pesquisar playlist ou música" />
            {busca && <button type="button" onClick={() => setBusca('')} aria-label="Limpar pesquisa"><Icone nome="fechar" tamanho={14} /></button>}
          </label>
        )}

        <span className="rotulo-mini">Playlists e músicas</span>
        {playlists.length === 0 && (
          <p className="suave trilha-vazia">{admin ? 'Nada salvo ainda. Adicione uma playlist ou uma música abaixo.' : 'Nenhuma playlist salva.'}</p>
        )}
        {playlists.length > 0 && playlistsFiltradas.length === 0 && <p className="suave trilha-vazia">Nada com esse nome.</p>}
        <ul>
          {playlistsFiltradas.map((pl) => {
            const atual = estado?.list_id === pl.list_id
            const avulsa = ehMusicaAvulsa(pl.list_id)
            const estaAberta = aberta?.pl.id === pl.id
            const conteudo = (
              <>
                <span className="trilha-pl-icone">{atual && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : <Icone nome={ehMusicaAvulsa(pl.list_id) ? 'nota' : 'tocar'} />}</span>
                <span className="trilha-pl-nome">{pl.nome}</span>
                {avulsa && <span className="trilha-pl-tipo">Música</span>}
                {!avulsa && <span className={`trilha-pl-abrir ${estaAberta ? 'aberta' : ''}`} aria-hidden="true">›</span>}
              </>
            )
            return (
              <li key={pl.id} className={`${atual ? 'atual' : ''} ${estaAberta ? 'aberta' : ''}`}>
                {avulsa
                  ? (admin
                    ? <button className="trilha-pl" onClick={() => t.tocarPlaylist(pl)} title={`Tocar "${pl.nome}" para todos`}>{conteudo}</button>
                    : <span className="trilha-pl">{conteudo}</span>)
                  : <button className="trilha-pl" onClick={() => abrirPlaylist(pl)} aria-expanded={estaAberta}
                      title={`Abrir "${pl.nome}" e escolher a música`}>{conteudo}</button>}
                {admin && <button className="trilha-pl-apagar" onClick={() => apagarPlaylist(pl)} aria-label={`Tirar ${pl.nome}`}>✕</button>}
              </li>
            )
          })}
        </ul>
        {admin && !mostrarNova && (
          <button className="trilha-mais" onClick={() => setMostrarNova(true)}>+ Adicionar playlist ou música</button>
        )}
        {admin && mostrarNova && (
          <form className="trilha-nova" onSubmit={salvarPlaylist}>
            <input required placeholder="Link da playlist ou da música" value={nova.link}
              onChange={(e) => { setNova((n) => ({ ...n, link: e.target.value })); t.setErro('') }} aria-label="Link da playlist ou da música" />
            <input maxLength={60} placeholder="Nome (opcional para música)" value={nova.nome}
              onChange={(e) => setNova((n) => ({ ...n, nome: e.target.value }))} aria-label="Nome" />
            <div className="trilha-nova-botoes">
              <button type="button" className="botao secundario pequeno" onClick={() => setMostrarNova(false)}>Cancelar</button>
              <button className="botao pequeno" disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
            </div>
            <small>Vale link de playlist (pública ou não listada) ou de uma música avulsa. Sem nome, a música usa o título do YouTube.</small>
          </form>
        )}

        {aberta && (
          <div className="trilha-faixas">
            <div className="trilha-faixas-topo">
              <span className="rotulo-mini">Faixas · {aberta.pl.nome}</span>
              {admin && aberta.ids.length > 0 && (
                <button type="button" className="trilha-do-inicio" onClick={() => tocarDaqui(0)}><Icone nome="tocar" tamanho={12} /> Tocar do início</button>
              )}
            </div>
            {aberta.carregando && <p className="suave trilha-vazia">Abrindo a playlist…</p>}
            {aberta.erro && <p className="suave trilha-vazia">Não foi possível abrir as músicas desta playlist. Ela pode estar privada, ou as músicas só existirem dentro do YouTube Music (aí nenhum site consegue tocar). {admin ? 'Você ainda pode tentar tocar do início: ' : ''}
              {admin && <button type="button" className="trilha-do-inicio" onClick={() => tocarDaqui(0)}>Tocar</button>}</p>}
            {!aberta.carregando && aberta.ids.length > 0 && abertaFiltradas.length === 0 && <p className="suave trilha-vazia">Nenhuma música com esse nome nesta playlist.</p>}
            <ol>
              {abertaFiltradas.map(({ id, i, t: x }) => {
                const conteudo = (
                  <>
                    <span className="trilha-fx-num">{i + 1}</span>
                    <img src={`https://i.ytimg.com/vi/${id}/default.jpg`} alt="" loading="lazy" />
                    <span className="trilha-fx-texto">
                      <strong>{x?.titulo || `Faixa ${i + 1}`}</strong>
                      {x?.autor && <small>{x.autor}</small>}
                    </span>
                  </>
                )
                return (
                  <li key={`${id}-${i}`}>
                    {admin
                      ? <button className="trilha-fx" onClick={() => tocarDaqui(i)} title="Tocar esta música para todos">{conteudo}</button>
                      : <span className="trilha-fx">{conteudo}</span>}
                  </li>
                )
              })}
            </ol>
          </div>
        )}

        {!aberta && entrou && temTrilha && faixas.length > 0 && (
          <div className="trilha-faixas">
            <span className="rotulo-mini">Faixas · {estado.playlist_nome}</span>
            {faixasFiltradas.length === 0 && <p className="suave trilha-vazia">Nenhuma música com esse nome nesta playlist.</p>}
            <ol ref={listaFaixas}>
              {faixasFiltradas.map(({ id, i, t: x }) => {
                const atual = i === indiceAtual
                const conteudo = (
                  <>
                    <span className="trilha-fx-num">{atual && estado.tocando ? <span className="ondas"><i /><i /><i /></span> : i + 1}</span>
                    <img src={`https://i.ytimg.com/vi/${id}/default.jpg`} alt="" loading="lazy" />
                    <span className="trilha-fx-texto">
                      <strong>{x?.titulo || `Faixa ${i + 1}`}</strong>
                      {x?.autor && <small>{x.autor}</small>}
                    </span>
                  </>
                )
                return (
                  <li key={`${id}-${i}`} className={atual ? 'atual' : ''}>
                    {admin
                      ? <button className="trilha-fx" onClick={() => t.escolherFaixa(i)} title="Tocar esta música para todos">{conteudo}</button>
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

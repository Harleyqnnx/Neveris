import { useCallback, useEffect, useRef, useState } from 'react'
import { useTela } from '../lib/tela'
import { Estrela } from './Icones'

// Seção do Tabletop: o mestre transmite a tela; todos que estão na página assistem.
export default function TransmissaoTela() {
  const t = useTela()
  const video = useRef(null)
  const caixa = useRef(null)
  const [mudo, setMudo] = useState(true)
  // volume da transmissão só para quem assiste, guardado neste aparelho
  const [volume, setVolumeBruto] = useState(() => { try { return Number(localStorage.getItem('neveris-tela-volume') ?? 1) } catch { return 1 } })
  function setVolume(x) {
    setVolumeBruto(x)
    if (video.current) video.current.volume = x
    if (x > 0 && mudo) { video.current.muted = false; setMudo(false) }
    try { localStorage.setItem('neveris-tela-volume', String(x)) } catch { /* sem armazenamento */ }
  }

  // enquanto o Tabletop está aberto, este aparelho quer assistir
  useEffect(() => t.abrirVisor(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const fluxo = t.transmitindo ? t.local : t.remoto
  const temSom = Boolean(t.aoVivo?.som && fluxo?.getAudioTracks().length) && !t.transmitindo

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (v.srcObject !== fluxo) v.srcObject = fluxo || null
    v.volume = volume
    if (fluxo) v.play?.().catch(() => {})
  }, [fluxo]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { setMudo(true) }, [t.remoto])

  // a barra aparece com qualquer movimento ou toque e some depois de um tempo parado
  const [barraVisivel, setBarraVisivel] = useState(true)
  const relogioBarra = useRef(null)
  const barra = useRef(null)
  const ponteiro = useRef(null) // última posição do mouse, para saber se ele ainda está em cima da barra
  const mexeu = useCallback((e) => {
    if (e?.clientX !== undefined) ponteiro.current = { x: e.clientX, y: e.clientY }
    setBarraVisivel(true)
    clearTimeout(relogioBarra.current)
    const esconder = () => {
      const p = ponteiro.current
      const embaixo = p && document.elementFromPoint(p.x, p.y)
      if (embaixo && barra.current?.contains(embaixo)) relogioBarra.current = setTimeout(esconder, 1000)
      else setBarraVisivel(false)
    }
    relogioBarra.current = setTimeout(esconder, 2500)
  }, [])
  useEffect(() => { mexeu(); return () => clearTimeout(relogioBarra.current) }, [fluxo, mexeu])
  // entrar ou sair da tela cheia mostra a barra e recomeça a contagem
  useEffect(() => {
    const f = () => mexeu()
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [mexeu])

  function telaCheia() {
    const el = caixa.current
    if (!el) return
    if (document.fullscreenElement) document.exitFullscreen?.()
    else el.requestFullscreen?.()
  }

  function alternarSom() {
    const v = video.current
    if (!v) return
    v.muted = !mudo
    setMudo(!mudo)
    v.play?.().catch(() => {})
  }

  const aoVivo = t.transmitindo || Boolean(t.aoVivo)
  // jogadores só veem a seção quando há transmissão
  if (!aoVivo && !t.admin) return null

  return (
    <section className="tela-secao">
      <h2 className="tabletop-secao"><Estrela tamanho={14} /> Tela
        {aoVivo && <span className="tela-ao-vivo"><i /> Ao vivo</span>}
      </h2>

      {!aoVivo && !t.etapa && (
        <div className="tela-convite">
          <span className="tela-convite-texto"><strong>Transmitir sua tela</strong> · escolha o som:</span>
          <div className="tela-opcoes">
            <button className="tela-opcao" onClick={() => t.iniciar('aba')} title="A tela que quiser e só o som de uma aba do navegador. Discord e outros programas ficam de fora.">
              <strong>Tela + som de uma aba</strong><small>Discord fica de fora</small>
            </button>
            <button className="tela-opcao" onClick={() => t.iniciar('mudo')}>
              <strong>Só a tela</strong><small>Sem som</small>
            </button>
            <button className="tela-opcao" onClick={() => t.iniciar('tudo')} title='Escolha "Tela inteira" e marque "Compartilhar áudio do sistema".'>
              <strong>Tela + som do computador</strong><small>Inclui o Discord</small>
            </button>
          </div>
        </div>
      )}

      {!aoVivo && t.etapa && (
        <div className="tela-convite tela-passo2">
          <div className="tela-convite-texto">
            <strong>Passo 2: de qual aba vem o som?</strong>
            <p>A transmissão ainda não começou. Escolha a aba com o som e deixe marcado <em>Compartilhar áudio da aba</em>, ou comece sem som. Para o som, só vale uma aba: tela inteira e janelas são recusadas para o Discord não entrar.</p>
          </div>
          <div className="tela-passo2-botoes">
            <button className="botao" onClick={t.escolherSomAba}>Escolher a aba do som</button>
            <button className="botao secundario" onClick={t.semSomAgora}>Começar sem som</button>
            <button className="botao secundario" onClick={t.cancelarSom}>Cancelar</button>
          </div>
        </div>
      )}

      {aoVivo && (
        <div className={`tela-palco ${fluxo ? '' : 'sem-video'} ${barraVisivel ? 'barra-visivel' : ''}`} ref={caixa}
          onPointerMove={mexeu} onPointerDown={mexeu} onTouchStart={mexeu} onKeyDown={mexeu}
          onMouseLeave={() => { clearTimeout(relogioBarra.current); setBarraVisivel(false) }}>
          <video ref={video} autoPlay playsInline muted={t.transmitindo ? true : mudo} />
          {!fluxo && (
            <div className="tela-espera">
              <Estrela tamanho={28} />
              <p>{t.conectando ? 'Conectando à transmissão…' : 'Esperando a transmissão…'}</p>
            </div>
          )}
          <div className="tela-barra" ref={barra} onFocus={() => mexeu()}>
            <span className="tela-info">
              {t.transmitindo
                ? `Você está transmitindo · ${t.assistindo === 1 ? '1 pessoa assistindo' : `${t.assistindo} pessoas assistindo`}`
                : `${t.aoVivo?.nome || 'O mestre'} está transmitindo`}
              {t.transmitindo && ` · ${t.local?.getAudioTracks().length ? 'com som' : 'sem som'}`}
            </span>
            {temSom && <button className="tela-botao" onClick={alternarSom}>{mudo ? 'Ativar som' : 'Tirar som'}</button>}
            {temSom && (
              <label className="tela-volume" title={`Volume da transmissão: ${Math.round((mudo ? 0 : volume) * 100)}%`}>
                <span>Volume</span>
                <input type="range" min="0" max="1" step="0.05" value={mudo ? 0 : volume} onChange={(e) => setVolume(Number(e.target.value))} aria-label="Volume da transmissão" />
              </label>
            )}
            {fluxo && <button className="tela-botao" onClick={telaCheia}>Tela cheia</button>}
            {t.transmitindo && <button className="tela-botao parar" onClick={t.parar}>Parar transmissão</button>}
          </div>
        </div>
      )}
      {t.transmitindo && <p className="tela-dica">Troque a tela ou o som pelo painel no canto da tela, sem parar a transmissão. Ela continua se você for para outra página do site.</p>}
      {t.erro && !t.transmitindo && <p className="trilha-erro">{t.erro}</p>}
    </section>
  )
}

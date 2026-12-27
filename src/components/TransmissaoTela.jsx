import { useEffect, useRef, useState } from 'react'
import { useTela } from '../lib/tela'
import { Estrela } from './Icones'

// Seção do Tabletop: o mestre transmite a tela; todos que estão na página assistem.
export default function TransmissaoTela() {
  const t = useTela()
  const video = useRef(null)
  const caixa = useRef(null)
  const [mudo, setMudo] = useState(true)

  // enquanto o Tabletop está aberto, este aparelho quer assistir
  useEffect(() => t.abrirVisor(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const fluxo = t.transmitindo ? t.local : t.remoto
  const temSom = Boolean(fluxo?.getAudioTracks().length) && !t.transmitindo

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (v.srcObject !== fluxo) v.srcObject = fluxo || null
    if (fluxo) v.play?.().catch(() => {})
  }, [fluxo])

  useEffect(() => { setMudo(true) }, [t.remoto])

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

      {!aoVivo && (
        <div className="tela-convite">
          <div>
            <strong>Transmitir sua tela</strong>
            <p>Mostre uma janela, uma aba ou a tela inteira para todos que estão no Tabletop, como no Google Meet.</p>
          </div>
          <button className="botao" onClick={t.iniciar}>Transmitir minha tela</button>
        </div>
      )}

      {aoVivo && (
        <div className={`tela-palco ${fluxo ? "" : "sem-video"}`} ref={caixa}>
          <video ref={video} autoPlay playsInline muted={t.transmitindo ? true : mudo} />
          {!fluxo && (
            <div className="tela-espera">
              <Estrela tamanho={28} />
              <p>{t.conectando ? 'Conectando à transmissão…' : 'Esperando a transmissão…'}</p>
            </div>
          )}
          <div className="tela-barra">
            <span className="tela-info">
              {t.transmitindo
                ? `Você está transmitindo · ${t.assistindo === 1 ? '1 pessoa assistindo' : `${t.assistindo} pessoas assistindo`}`
                : `${t.aoVivo?.nome || 'O mestre'} está transmitindo`}
            </span>
            {temSom && <button className="tela-botao" onClick={alternarSom}>{mudo ? 'Ativar som' : 'Tirar som'}</button>}
            {fluxo && <button className="tela-botao" onClick={telaCheia}>Tela cheia</button>}
            {t.transmitindo && <button className="tela-botao parar" onClick={t.parar}>Parar transmissão</button>}
          </div>
        </div>
      )}
      {t.transmitindo && <p className="tela-dica">Para trocar o que está sendo mostrado, pare e transmita de novo. A transmissão continua se você for para outra página do site.</p>}
      {t.erro && <p className="trilha-erro">{t.erro}</p>}
    </section>
  )
}

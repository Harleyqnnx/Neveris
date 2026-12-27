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

      {!aoVivo && !t.etapa && (
        <div className="tela-convite">
          <div className="tela-convite-texto">
            <strong>Transmitir sua tela</strong>
            <p>Mostre uma janela, uma aba ou a tela inteira para todos que estão no Tabletop, como no Google Meet. Escolha antes qual som vai junto:</p>
          </div>
          <div className="tela-opcoes">
            <button className="tela-opcao" onClick={() => t.iniciar('aba')}>
              <strong>Tela + som de uma aba</strong>
              <small>Mostra a tela que quiser e leva só o som de uma aba do navegador (um vídeo, um jogo, uma música). Discord e outros programas ficam de fora.</small>
              <span className="tela-recomendado">Recomendado</span>
            </button>
            <button className="tela-opcao" onClick={() => t.iniciar('mudo')}>
              <strong>Só a tela, sem som</strong>
              <small>Ninguém escuta nada do seu computador.</small>
            </button>
            <button className="tela-opcao" onClick={() => t.iniciar('tudo')}>
              <strong>Tela + todo o som do computador</strong>
              <small>Leva todos os sons, inclusive chamadas do Discord. Para isso, escolha "Tela inteira" e marque "Compartilhar áudio do sistema".</small>
            </button>
          </div>
        </div>
      )}

      {!aoVivo && t.etapa && (
        <div className="tela-convite tela-passo2">
          <div className="tela-convite-texto">
            <strong>Passo 2: de qual aba vem o som?</strong>
            <p>A imagem já está escolhida. Agora escolha a aba do navegador com o som que todos vão ouvir e deixe marcada a opção <em>Compartilhar áudio da aba</em>. A transmissão começa logo depois.</p>
          </div>
          <div className="tela-passo2-botoes">
            <button className="botao" onClick={t.escolherSomAba}>Escolher a aba do som</button>
            <button className="botao secundario" onClick={t.semSomAgora}>Começar sem som</button>
            <button className="botao secundario" onClick={t.cancelarSom}>Cancelar</button>
          </div>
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
              {t.transmitindo && ` · ${t.local?.getAudioTracks().length ? 'com som' : 'sem som'}`}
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

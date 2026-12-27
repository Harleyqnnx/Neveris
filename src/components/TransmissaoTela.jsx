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
  const temSom = Boolean(t.aoVivo?.som && fluxo?.getAudioTracks().length) && !t.transmitindo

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
      {t.transmitindo && <p className="tela-dica">Troque a tela ou o som pelo painel no canto da tela, sem parar a transmissão. Ela continua se você for para outra página do site.</p>}
      {t.erro && !t.transmitindo && <p className="trilha-erro">{t.erro}</p>}
    </section>
  )
}

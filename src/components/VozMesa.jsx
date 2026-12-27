import { useVoz } from '../lib/voz'
import { IconeMic } from '../lib/tela'
import { Estrela } from './Icones'

// Call de voz do Tabletop (como no Meet): entra com o microfone, com filtros de eco e ruído.
export default function VozMesa() {
  const v = useVoz()
  const outros = Object.entries(v.pessoas).sort((a, b) => a[1].nome.localeCompare(b[1].nome))
  const total = outros.length + (v.naCall ? 1 : 0)
  const f = v.aplicados

  function entrar(e) {
    e.preventDefault()
    if (!v.nome.trim()) { v.setErro('Escreva seu nome para os outros saberem quem está falando.'); return }
    v.entrar()
  }

  return (
    <section className="voz-secao">
      <h2 className="tabletop-secao"><Estrela tamanho={14} /> Call
        {total > 0 && <span className="tela-ao-vivo voz"><i /> {total} {total === 1 ? 'pessoa' : 'pessoas'}</span>}
      </h2>

      <div className="voz-caixa">
        <ul className="voz-pessoas">
          {v.naCall && (
            <li className={`${v.falando.eu ? 'falando' : ''} ${v.mudo ? 'mudo' : ''}`}>
              <span className="voz-avatar">{(v.nome || '?').trim().charAt(0).toUpperCase()}</span>
              <span className="voz-nome">{v.nome || 'Você'} <small>(você)</small></span>
              {v.mudo && <span className="voz-mudo" title="Microfone desligado"><IconeMic mudo tamanho={13} /></span>}
            </li>
          )}
          {outros.map(([id, p]) => (
            <li key={id} className={`${v.falando[id] ? 'falando' : ''} ${p.mudo ? 'mudo' : ''}`}>
              <span className="voz-avatar">{p.nome.trim().charAt(0).toUpperCase()}</span>
              <span className="voz-nome">{p.nome}</span>
              {p.mudo && <span className="voz-mudo" title="Microfone desligado"><IconeMic mudo tamanho={13} /></span>}
            </li>
          ))}
          {total === 0 && <li className="voz-vazia">Ninguém na call agora.</li>}
        </ul>

        {!v.naCall ? (
          <form className="voz-entrar" onSubmit={entrar}>
            <input value={v.nome} onChange={(e) => { v.setNome(e.target.value.slice(0, 30)); v.setErro('') }} placeholder="Seu nome na call" aria-label="Seu nome na call" />
            <button className="botao" disabled={v.entrando}>{v.entrando ? 'Abrindo o microfone…' : 'Entrar na call'}</button>
          </form>
        ) : (
          <div className="voz-controles">
            <button className={`botao ${v.mudo ? '' : 'secundario'}`} onClick={v.alternarMudo}>
              <IconeMic mudo={v.mudo} /> {v.mudo ? 'Ligar microfone' : 'Desligar microfone'}
            </button>
            <label className="voz-volume">
              <span>Volume</span>
              <input type="range" min="0" max="1" step="0.05" value={v.volume} onChange={(e) => v.setVolume(Number(e.target.value))} aria-label="Volume da call" />
            </label>
            <button className="botao secundario" onClick={v.sair}>Sair da call</button>
          </div>
        )}
        {v.naCall && (
          <p className="voz-filtros">
            Microfone: <span className={f.echoCancellation ? 'sim' : ''}>cancelamento de eco</span> · <span className={f.noiseSuppression ? 'sim' : ''}>redução de ruído</span> · <span className={f.autoGainControl ? 'sim' : ''}>volume automático</span>
            {'voiceIsolation' in f && <> · <span className={f.voiceIsolation ? 'sim' : ''}>isolamento de voz</span></>}
          </p>
        )}
        {v.erro && <p className="trilha-erro">{v.erro}</p>}
      </div>
    </section>
  )
}

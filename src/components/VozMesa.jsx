import { useVoz } from '../lib/voz'
import { IconeMic } from '../lib/tela'
import { Estrela } from './Icones'

// Call de voz do Tabletop (como no Meet): entra com o microfone, com filtros de eco e ruído.
export default function VozMesa() {
  const v = useVoz()
  const outros = Object.entries(v.pessoas).sort((a, b) => a[1].nome.localeCompare(b[1].nome))
  const total = outros.length + (v.naCall ? 1 : 0)
  const f = v.aplicados

  const filtros = 'Filtros do microfone: ' + [
    f.echoCancellation && 'cancelamento de eco', f.noiseSuppression && 'redução de ruído',
    f.autoGainControl && 'volume automático', f.voiceIsolation && 'isolamento de voz',
  ].filter(Boolean).join(', ')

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
            <li className={`eu ${v.falando.eu ? "falando" : ""} ${v.mudo ? "mudo" : ""}`} title="Você">
              <span className="voz-avatar">{(v.nome || '?').trim().charAt(0).toUpperCase()}</span>
              <span className="voz-nome">{v.nome || 'Você'}</span>
              {v.mudo && <span className="voz-mudo"><IconeMic mudo tamanho={12} /></span>}
            </li>
          )}
          {outros.map(([id, p]) => (
            <li key={id} className={`${v.falando[id] ? 'falando' : ''} ${p.mudo ? 'mudo' : ''}`}>
              <span className="voz-avatar">{p.nome.trim().charAt(0).toUpperCase()}</span>
              <span className="voz-nome">{p.nome}</span>
              {p.mudo && <span className="voz-mudo" title="Microfone desligado"><IconeMic mudo tamanho={12} /></span>}
            </li>
          ))}
          {total === 0 && <li className="voz-vazia">Ninguém na call</li>}
        </ul>

        {!v.naCall ? (
          <form className="voz-entrar" onSubmit={entrar}>
            <input value={v.nome} onChange={(e) => { v.setNome(e.target.value.slice(0, 30)); v.setErro('') }} placeholder="Seu nome" aria-label="Seu nome na call" />
            <button className="botao pequeno" disabled={v.entrando}>{v.entrando ? 'Abrindo…' : 'Entrar na call'}</button>
          </form>
        ) : (
          <div className="voz-controles">
            <button className={`voz-icone ${v.mudo ? 'mudo' : ''}`} onClick={v.alternarMudo}
              aria-label={v.mudo ? 'Ligar microfone' : 'Desligar microfone'} title={`${v.mudo ? 'Ligar' : 'Desligar'} microfone\n${filtros}`}>
              <IconeMic mudo={v.mudo} tamanho={15} />
            </button>
            <input className="voz-volume" type="range" min="0" max="1" step="0.05" value={v.volume}
              onChange={(e) => v.setVolume(Number(e.target.value))} aria-label="Volume da call" title={`Volume da call: ${Math.round(v.volume * 100)}%`} />
            <button className="voz-sair" onClick={v.sair}>Sair</button>
          </div>
        )}
      </div>
      {v.erro && <p className="trilha-erro">{v.erro}</p>}
    </section>
  )
}

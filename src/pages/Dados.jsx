import { useEffect, useRef, useState } from 'react'
import Dado from '../components/Dado'
import { Estrela } from '../components/Icones'
import { LADOS, montarFormula, rolarFormula } from '../lib/rolagem'
import { useConsulta } from '../lib/dados'

// Cores de dado tiradas da paleta de Neveris
const CORES = [
  { id: 'fae', nome: 'Fruto Feérico', cor: '#D97352' },
  { id: 'opala', nome: 'Opala', cor: '#8A74D6' },
  { id: 'sangue', nome: 'Pacto de Sangue', cor: '#D44D5C' },
  { id: 'amendoa', nome: 'Seda de Amêndoa', cor: '#E3B5A4' },
  { id: 'vinho', nome: 'Ameixa', cor: '#A8506A' },
  { id: 'ouro', nome: 'Ouro', cor: '#D9A441' },
  { id: 'espinho', nome: 'Coroa de Espinhos', cor: '#6B5A8F' },
  { id: 'lua', nome: 'Luar', cor: '#9FB7D9' },
]

const ATALHOS = [
  { nome: 'Atributo', desc: '4d6, 3 maiores', formula: '4d6kh3' },
  { nome: 'Teste', desc: 'd20 simples', formula: 'd20' },
  { nome: 'Porcentagem', desc: 'd100', formula: 'd100' },
  { nome: 'Iniciativa', desc: 'd20 + mod.', formula: null },
  { nome: 'Dano', desc: '2d6', formula: '2d6' },
]

function ler(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v === null ? padrao : JSON.parse(v) } catch { return padrao }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* sem armazenamento */ }
}

// Som de dados chacoalhando, gerado na hora (sem arquivos de áudio)
let audio = null
function tocarSom(qtd = 1) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)()
    const agora = audio.currentTime
    const batidas = Math.min(4 + qtd * 2, 12)
    for (let i = 0; i < batidas; i++) {
      const t = agora + i * 0.045 + Math.random() * 0.03
      const dur = 0.03
      const buffer = audio.createBuffer(1, audio.sampleRate * dur, audio.sampleRate)
      const dados = buffer.getChannelData(0)
      for (let j = 0; j < dados.length; j++) dados[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / dados.length, 3)
      const fonte = audio.createBufferSource(); fonte.buffer = buffer
      const filtro = audio.createBiquadFilter(); filtro.type = 'bandpass'; filtro.frequency.value = 1800 + Math.random() * 2200; filtro.Q.value = 3
      const ganho = audio.createGain(); ganho.gain.value = 0.5 * (1 - i / batidas) + 0.1
      fonte.connect(filtro).connect(ganho).connect(audio.destination)
      fonte.start(t)
    }
  } catch { /* navegador sem áudio */ }
}

function Contador({ rotulo, valor, setValor, min, max, mostrarSinal }) {
  return (
    <div className="contador">
      <span className="contador-rotulo">{rotulo}</span>
      <div className="contador-controles">
        <button onClick={() => setValor(Math.max(min, valor - 1))} disabled={valor <= min} aria-label={`Diminuir ${rotulo.toLowerCase()}`}>−</button>
        <output aria-live="polite">{mostrarSinal && valor > 0 ? `+${valor}` : valor}</output>
        <button onClick={() => setValor(Math.min(max, valor + 1))} disabled={valor >= max} aria-label={`Aumentar ${rotulo.toLowerCase()}`}>+</button>
      </div>
    </div>
  )
}

export default function Dados() {
  const [lados, setLados] = useState(20)
  const [qtd, setQtd] = useState(1)
  const [mod, setMod] = useState(0)
  const [som, setSom] = useState(() => ler('neveris-dados-som', true))
  const [corId, setCorId] = useState(() => ler('neveris-dados-cor', 'fae'))
  const [quem, setQuem] = useState(() => ler('neveris-dados-quem', ''))
  const [formula, setFormula] = useState('')
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState(null)
  const [girando, setGirando] = useState(false)
  const [numeroGiro, setNumeroGiro] = useState(null)
  const [historico, setHistorico] = useState(() => ler('neveris-dados-historico', []))
  const timer = useRef(null)

  const escolhidos = useConsulta((sb) => sb.from('personagens').select('id, nome').eq('tipo', 'escolhido').order('nome'))

  useEffect(() => guardar('neveris-dados-som', som), [som])
  useEffect(() => guardar('neveris-dados-cor', corId), [corId])
  useEffect(() => guardar('neveris-dados-quem', quem), [quem])
  useEffect(() => guardar('neveris-dados-historico', historico.slice(0, 50)), [historico])
  useEffect(() => () => clearInterval(timer.current), [])

  const cor = CORES.find((c) => c.id === corId) || CORES[0]

  function rolar(f, rotulo, extra = {}) {
    let r
    try { r = rolarFormula(f) } catch (e) { setErro(e.message); return }
    setErro('')
    if (som) tocarSom(r.grupos.reduce((s, g) => s + g.dados.length, 0))
    const ladosPrincipal = r.grupos[0]?.lados || lados
    const registro = { ...r, ...extra, rotulo, quem: quem || null, lados: ladosPrincipal, id: Date.now() + Math.random(), hora: new Date().toISOString() }

    // animação: o número embaralha por um instante antes de parar
    clearInterval(timer.current)
    setGirando(true)
    setResultado({ ...registro, pendente: true })
    let passos = 0
    timer.current = setInterval(() => {
      setNumeroGiro(Math.floor(Math.random() * ladosPrincipal) + 1)
      if (++passos >= 9) {
        clearInterval(timer.current)
        setGirando(false); setNumeroGiro(null)
        setResultado(registro)
        setHistorico((h) => [registro, ...h].slice(0, 50))
      }
    }, 60)
  }

  // Vantagem / desvantagem: 2d20, fica o maior / menor, + modificador
  function testeD20(modo) {
    const base = modo === 'vantagem' ? '2d20kh1' : modo === 'desvantagem' ? '2d20kl1' : 'd20'
    const f = mod ? `${base}${mod > 0 ? '+' : ''}${mod}` : base
    rolar(f, modo === 'vantagem' ? 'Vantagem' : modo === 'desvantagem' ? 'Desvantagem' : 'Teste de d20')
  }

  const mostrado = resultado
  const valorNoDado = girando ? numeroGiro : mostrado ? (mostrado.principal ?? mostrado.total) : null
  // com vários dados, mostra cada um em vez de um dado só
  const faces = mostrado ? mostrado.grupos.flatMap((g) => g.dados.map((d) => ({ ...d, lados: g.lados }))) : []
  const variosDados = faces.length > 1

  return (
    <div className="container" style={{ '--dado': cor.cor }}>
      <header className="pagina-topo" style={{ paddingBottom: 30 }}>
        <div className="sobretitulo"><Estrela tamanho={12} /> A mesa</div>
        <h1>Dados</h1>
        <p>Role os dados de Neveris. Escolha o dado, a quantidade e o modificador, ou escreva uma fórmula.</p>
      </header>

      <div className="dados-layout">
        <section className="dados-principal">
          <div className={`palco ${mostrado?.critico && !girando ? `palco-${mostrado.critico}` : ''}`}>
            <button className={`palco-dado ${variosDados ? 'varios' : ''}`} onClick={() => rolar(montarFormula({ qtd, lados, mod }), null)} aria-label={`Rolar ${montarFormula({ qtd, lados, mod })}`}>
              {variosDados ? (
                <span className="palco-varios">
                  {faces.slice(0, 20).map((f, i) => (
                    <Dado key={i} lados={f.lados} tamanho={faces.length > 8 ? 56 : 76} girando={girando}
                      valor={girando ? Math.floor(Math.random() * f.lados) + 1 : f.v}
                      className={f.mantido ? '' : 'descartado'}
                      critico={!girando && f.mantido && f.lados === 20 ? (f.v === 20 ? 'sucesso' : f.v === 1 ? 'falha' : null) : null} />
                  ))}
                  {faces.length > 20 && <span className="mais-dados">+{faces.length - 20}</span>}
                </span>
              ) : (
                <Dado lados={mostrado && !mostrado.pendente ? mostrado.lados : lados} valor={valorNoDado} tamanho={150} girando={girando}
                  critico={!girando ? mostrado?.critico : null} />
              )}
            </button>
            <div className="palco-texto" aria-live="polite">
              {!mostrado && <p className="suave">Clique no dado para rolar {montarFormula({ qtd, lados, mod })}.</p>}
              {mostrado && !girando && (
                <>
                  {mostrado.critico === 'sucesso' && <div className="selo-critico sucesso">Crítico!</div>}
                  {mostrado.critico === 'falha' && <div className="selo-critico falha">Falha crítica</div>}
                  <div className="total">{mostrado.total}</div>
                  <div className="detalhe">
                    {mostrado.rotulo && <strong>{mostrado.rotulo} · </strong>}
                    {mostrado.formula}
                    {(mostrado.grupos.length > 1 || mostrado.grupos[0]?.dados.length > 1 || /[+-]/.test(mostrado.formula)) && (
                      <> → {mostrado.grupos.map((g, i) => (
                        <span key={i} className="grupo">
                          {g.dados.map((d, j) => (
                            <span key={j} className={`face ${d.mantido ? '' : 'descartado'} ${g.lados === 20 && d.mantido && d.v === 20 ? 'nat20' : ''} ${g.lados === 20 && d.mantido && d.v === 1 ? 'nat1' : ''}`}>{d.v}</span>
                          ))}
                        </span>
                      ))}</>
                    )}
                  </div>
                </>
              )}
              {girando && <p className="suave">Rolando…</p>}
            </div>
          </div>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Dados</p>
            <div className="seletor-dados" role="radiogroup" aria-label="Tipo de dado">
              {LADOS.map((l) => (
                <button key={l} role="radio" aria-checked={lados === l} className={`opcao-dado ${lados === l ? 'ativo' : ''}`}
                  onClick={() => setLados(l)} onDoubleClick={() => rolar(montarFormula({ qtd, lados: l, mod }), null)}>
                  <Dado lados={l} tamanho={54} />
                  <span>d{l}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="linha-controles">
            <Contador rotulo="Quantidade" valor={qtd} setValor={setQtd} min={1} max={30} />
            <Contador rotulo="Modificador" valor={mod} setValor={setMod} min={-30} max={30} mostrarSinal />
            <button className={`botao-icone som ${som ? 'ligado' : ''}`} onClick={() => setSom((s) => !s)}
              aria-label={som ? 'Desligar som' : 'Ligar som'} title={som ? 'Som ligado' : 'Som desligado'}>
              {som ? '🔊' : '🔇'}
            </button>
          </div>
          <button className="botao grande" onClick={() => rolar(montarFormula({ qtd, lados, mod }), null)}>
            Rolar {montarFormula({ qtd, lados, mod })}
          </button>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Teste de d20 {mod !== 0 && <span className="suave">(modificador {mod > 0 ? '+' : ''}{mod})</span>}</p>
            <div className="trio">
              <button className="botao secundario" onClick={() => testeD20('desvantagem')}>Desvantagem</button>
              <button className="botao" onClick={() => testeD20('normal')}>Rolar d20</button>
              <button className="botao secundario" onClick={() => testeD20('vantagem')}>Vantagem</button>
            </div>
          </div>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Fórmula livre</p>
            <form className="formula" onSubmit={(e) => { e.preventDefault(); rolar(formula, null) }}>
              <input value={formula} onChange={(e) => { setFormula(e.target.value); setErro('') }}
                placeholder="Ex.: 2d6+3, 4d6kh3, 1d8+1d6" aria-label="Fórmula de dados" aria-invalid={Boolean(erro)} />
              <button className="botao">Rolar</button>
            </form>
            {erro && <p className="erro-formula">{erro}</p>}
            <p className="ajuda-formula">
              <code>kh3</code> mantém os 3 maiores · <code>kl1</code> mantém o menor · <code>d%</code> é um d100
            </p>
          </div>

          <div className="atalhos">
            {ATALHOS.map((a) => (
              <button key={a.nome} className="atalho" onClick={() => rolar(a.formula || (mod ? `d20${mod > 0 ? '+' : ''}${mod}` : 'd20'), a.nome)}>
                <strong>{a.nome}</strong><small>{a.desc}</small>
              </button>
            ))}
          </div>
        </section>

        <aside className="dados-lateral">
          <div className="cartao-lateral">
            <h3>Rolando como</h3>
            <select value={quem} onChange={(e) => setQuem(e.target.value)} aria-label="Quem está rolando">
              <option value="">Ninguém em especial</option>
              {(escolhidos.dados || []).map((p) => <option key={p.id} value={p.nome}>{p.nome}</option>)}
            </select>
          </div>

          <div className="cartao-lateral">
            <h3>Cor do dado</h3>
            <div className="cores-dado">
              {CORES.map((c) => (
                <button key={c.id} className={`cor-dado ${corId === c.id ? 'ativa' : ''}`} style={{ '--dado': c.cor }}
                  onClick={() => setCorId(c.id)} aria-pressed={corId === c.id}>
                  <Dado lados={20} tamanho={40} />
                  <span>{c.nome}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="cartao-lateral">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Histórico</h3>
              {historico.length > 0 && <button className="botao pequeno secundario" onClick={() => setHistorico([])}>Limpar</button>}
            </div>
            {historico.length === 0 ? <p className="suave" style={{ margin: '10px 0 0' }}>Nenhuma rolagem ainda.</p> : (
              <ol className="historico">
                {historico.map((h) => (
                  <li key={h.id} className={h.critico ? `h-${h.critico}` : ''}>
                    <div>
                      <span className="h-formula">{h.rotulo ? `${h.rotulo} · ` : ''}{h.formula}</span>
                      <span className="h-dados">
                        {h.quem && <em>{h.quem} · </em>}
                        {h.grupos.flatMap((g) => g.dados.map((d) => (d.mantido ? d.v : `(${d.v})`))).join(', ')}
                      </span>
                    </div>
                    <span className="h-total">{h.total}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

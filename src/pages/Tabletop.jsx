import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react'
import Dado from '../components/Dado'
import { Estrela } from '../components/Icones'
import { LADOS, rolarFormula } from '../lib/rolagem'
import { useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'
import { Link } from 'react-router-dom'
import TrilhaSonora from '../components/TrilhaSonora'
import VisorMapa from '../components/VisorMapa'

// o motor 3D (three.js) só é baixado quando alguém abre a página de dados
const Mesa3D = lazy(() => import('../components/Mesa3D'))
const carregarFisicos = () => import('../lib/dados3d')
const LADOS_3D = [4, 6, 8, 10, 12, 20, 100]

// Cores de dado tiradas da paleta de Neveris
const CORES = [
  { id: 'fae', nome: 'Fruto Feérico', cor: '#D97352' },
  { id: 'opala', nome: 'Opala', cor: '#7B63C9' },
  { id: 'sangue', nome: 'Pacto de Sangue', cor: '#B3243F' },
  { id: 'amendoa', nome: 'Seda de Amêndoa', cor: '#E3B5A4' },
  { id: 'vinho', nome: 'Ameixa', cor: '#773344' },
  { id: 'ouro', nome: 'Ouro', cor: '#D9A441' },
  { id: 'espinho', nome: 'Coroa de Espinhos', cor: '#5A2D74' },
  { id: 'lua', nome: 'Luar', cor: '#9FB7D9' },
]

const ATALHOS = [
  { nome: 'Atributo', desc: '4d6, 3 maiores', formula: '4d6kh3' },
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

function formulaDaMesa(mesa, mod) {
  const partes = [...LADOS].reverse().filter((l) => mesa[l] > 0).map((l) => `${mesa[l]}d${l}`)
  if (!partes.length) return ''
  let f = partes.join('+')
  if (mod) f += `${mod > 0 ? '+' : ''}${mod}`
  return f
}

// mapas lado a lado com a trilha e os dados; cada um escolhe o que quer ver
function MapasDaMesa({ admin }) {
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, regiao, imagem_url').not('imagem_url', 'is', null).order('ordem').order('titulo'), [admin])
  const mapas = dados || []
  const [escolhido, setEscolhido] = useState(() => ler('neveris-tabletop-mapa', null))
  const atual = mapas.find((m) => m.id === escolhido) || mapas[0]
  function escolher(id) { setEscolhido(id); guardar('neveris-tabletop-mapa', id) }
  return (
    <>
      <h2 className="tabletop-secao"><Estrela tamanho={14} /> Mapa</h2>
      <section className="tabletop-mapas" aria-label="Mapa">
        {mapas.length > 1 && (
          <div className="tabletop-mapas-escolha">
            {mapas.map((m) => (
              <button key={m.id} aria-pressed={m.id === atual.id} onClick={() => escolher(m.id)}>
                <img src={m.imagem_url} alt="" loading="lazy" /> {m.titulo}
              </button>
            ))}
          </div>
        )}
        {atual ? (
          <VisorMapa key={atual.id} src={atual.imagem_url} alt={atual.titulo} />
        ) : (
          <div className="tabletop-mapa-vazio">
            <p>{carregando ? 'Carregando mapas…' : 'Nenhum mapa com imagem ainda.'}</p>
            {!carregando && admin && <Link to="/admin/mapa/novo" className="botao pequeno">+ Adicionar um mapa</Link>}
            {!carregando && !admin && <small>Quando o mestre adicionar um mapa, ele aparece aqui.</small>}
          </div>
        )}
      </section>
    </>
  )
}

export default function Tabletop() {
  const { admin } = useAuth()
  const [mesa, setMesa] = useState({ 20: 1 })
  const [mod, setMod] = useState(0)
  const [corId, setCorId] = useState(() => ler('neveris-dados-cor', 'fae'))
  const [quem, setQuem] = useState(() => ler('neveris-dados-quem', ''))
  const [formula, setFormula] = useState('')
  const [erro, setErro] = useState('')
  const [resultado, setResultado] = useState(null)
  const [girando, setGirando] = useState(false)
  const [historico, setHistorico] = useState(() => ler('neveris-dados-historico', []))
  const [fisicos, setFisicos] = useState([])
  const [vitrine, setVitrine] = useState(true)
  const [rolagemId, setRolagemId] = useState(0)
  const [sem3d, setSem3d] = useState(false)
  const [modo2d, setModo2d] = useState(false) // rolagem atual grande demais para a mesa 3D
  const pendente = useRef(null)

  const escolhidos = useConsulta((sb) => sb.from('personagens').select('id, nome').eq('tipo', 'escolhido').order('nome'))

  useEffect(() => guardar('neveris-dados-cor', corId), [corId])
  useEffect(() => guardar('neveris-dados-quem', quem), [quem])
  useEffect(() => guardar('neveris-dados-historico', historico.slice(0, 50)), [historico])

  const cor = CORES.find((c) => c.id === corId) || CORES[0]
  const formulaMesa = formulaDaMesa(mesa, mod)
  const totalNaMesa = Object.values(mesa).reduce((s, n) => s + n, 0)

  // sempre que a mesa muda (e nada está rolando), mostra os dados escolhidos parados, só com o número de cada um
  const chaveMesa = JSON.stringify(mesa)
  useEffect(() => {
    if (girando) return
    const lista = [...LADOS].reverse().flatMap((l) => Array.from({ length: mesa[l] || 0 }, () => ({ lados: l, rotulo: String(l), mantido: true })))
    setResultado(null)
    setModo2d(lista.length > 24)
    setFisicos(lista.slice(0, 24))
    setVitrine(true)
    setRolagemId((n) => n + 1)
  }, [chaveMesa]) // eslint-disable-line react-hooks/exhaustive-deps

  const adicionar = (l) => setMesa((m) => ({ ...m, [l]: Math.min((m[l] || 0) + 1, 20) }))
  const tirar = (l) => setMesa((m) => ({ ...m, [l]: Math.max((m[l] || 0) - 1, 0) }))

  function terminar() {
    const r = pendente.current
    if (!r) return
    pendente.current = null
    setGirando(false)
    setResultado(r)
    setHistorico((h) => [r, ...h].slice(0, 50))
  }

  async function rolar(f, rotulo) {
    if (girando) return
    let r
    try { r = rolarFormula(f) } catch (e) { setErro(e.message); return }
    setErro('')
    const registro = { ...r, rotulo, quem: quem || null, id: Date.now() + Math.random(), hora: new Date().toISOString() }
    pendente.current = registro
    setGirando(true)

    const { dadosFisicos } = await carregarFisicos()
    const lista = dadosFisicos(r.grupos)
    const cabe3d = !sem3d && lista.length > 0 && lista.length <= 24 && r.grupos.every((g) => LADOS_3D.includes(g.lados))
    setModo2d(!cabe3d)
    if (cabe3d) {
      setVitrine(false)
      setFisicos(lista)
      setRolagemId((n) => n + 1) // a mesa 3D chama terminar() quando os dados param
    } else {
      setTimeout(terminar, 450)
    }
  }

  function testeD20(modo) {
    const base = modo === 'vantagem' ? '2d20kh1' : modo === 'desvantagem' ? '2d20kl1' : 'd20'
    rolar(mod ? `${base}${mod > 0 ? '+' : ''}${mod}` : base, modo === 'vantagem' ? 'Vantagem' : modo === 'desvantagem' ? 'Desvantagem' : 'Teste de d20')
  }

  const rolarMesa = () => rolar(formulaMesa || 'd20', null)
  const mostrado = girando ? null : resultado
  const faces = useMemo(() => (resultado ? resultado.grupos.flatMap((g) => g.dados.map((d) => ({ ...d, lados: g.lados }))) : []), [resultado])
  const usar2d = sem3d || modo2d

  return (
    <div className="container" style={{ '--dado': cor.cor }}>
      <header className="pagina-topo" style={{ paddingBottom: 30 }}>
        <div className="sobretitulo"><Estrela tamanho={12} /> A mesa</div>
        <h1>Tabletop</h1>
        <p>A trilha sonora, o mapa e os dados da sessão, no mesmo lugar.</p>
      </header>

      <TrilhaSonora />

      <MapasDaMesa admin={admin} />

      <h2 className="tabletop-secao"><Estrela tamanho={14} /> Dados</h2>

      <div className="dados-layout">
        <section className="dados-principal">
          <div className={`palco ${mostrado?.critico ? `palco-${mostrado.critico}` : ''}`}>
            <button className="palco-area" onClick={rolarMesa} aria-label={`Rolar ${formulaMesa || 'd20'}`}>
              {usar2d ? (
                <span className={`palco-varios ${girando ? 'tremendo' : ''}`}>
                  {(faces.length ? faces : [{ lados: 20, v: 20, mantido: true }]).slice(0, 30).map((f, i) => (
                    <Dado key={i} lados={LADOS_3D.includes(f.lados) ? f.lados : 20} valor={f.v}
                      tamanho={faces.length > 8 ? 56 : faces.length > 1 ? 76 : 140} className={f.mantido ? '' : 'descartado'} />
                  ))}
                  {faces.length > 30 && <span className="mais-dados">+{faces.length - 30}</span>}
                </span>
              ) : (
                <Suspense fallback={<span className="carregando"><Estrela tamanho={40} /></span>}>
                  <Mesa3D dados={fisicos} rolagemId={rolagemId} cor={cor.cor} vitrine={vitrine} onFim={terminar} onSemWebgl={() => setSem3d(true)} />
                </Suspense>
              )}
            </button>

            <div className="palco-texto" aria-live="polite">
              {!mostrado && !girando && <p className="suave">Clique na mesa para rolar {formulaMesa || 'd20'}.</p>}
              {girando && <p className="suave">Rolando…</p>}
              {mostrado && (
                <>
                  {mostrado.critico === 'sucesso' && <div className="selo-critico sucesso">Crítico!</div>}
                  {mostrado.critico === 'falha' && <div className="selo-critico falha">Falha crítica</div>}
                  <div className="total">{mostrado.total}</div>
                  <div className="detalhe">
                    {mostrado.rotulo && <strong>{mostrado.rotulo} · </strong>}
                    {mostrado.formula}
                    {(faces.length > 1 || /[+-]/.test(mostrado.formula)) && (
                      <> → {mostrado.grupos.map((g, i) => (
                        <span key={i} className="grupo" title={`d${g.lados}`}>
                          {g.dados.map((d, j) => (
                            <span key={j} className={`face ${d.mantido ? '' : 'descartado'} ${g.lados === 20 && d.mantido && d.v === 20 ? 'nat20' : ''} ${g.lados === 20 && d.mantido && d.v === 1 ? 'nat1' : ''}`}>{d.v}</span>
                          ))}
                        </span>
                      ))}</>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Clique para colocar na mesa</p>
            <div className="seletor-dados">
              {LADOS.map((l) => (
                <button key={l} className={`opcao-dado ${mesa[l] ? 'ativo' : ''}`} onClick={() => adicionar(l)} aria-label={`Adicionar um d${l}`}>
                  <Dado lados={l} tamanho={54} />
                  <span>d{l}</span>
                  {mesa[l] > 0 && <span className="contagem">{mesa[l]}</span>}
                </button>
              ))}
            </div>
          </div>

          <div className="mesa-montada">
            {totalNaMesa === 0 ? (
              <p className="suave" style={{ margin: 0 }}>A mesa está vazia. Clique nos dados acima.</p>
            ) : (
              <div className="fichas">
                {[...LADOS].reverse().filter((l) => mesa[l] > 0).map((l) => (
                  <span key={l} className="ficha-dado">
                    <button onClick={() => tirar(l)} aria-label={`Tirar um d${l}`}>−</button>
                    <strong>{mesa[l]}d{l}</strong>
                    <button onClick={() => adicionar(l)} aria-label={`Adicionar um d${l}`}>+</button>
                  </span>
                ))}
                <button className="limpar-mesa" onClick={() => setMesa({})}>Limpar mesa</button>
              </div>
            )}
            <div className="linha-controles">
              <div className="contador">
                <span className="contador-rotulo">Modificador</span>
                <div className="contador-controles">
                  <button onClick={() => setMod((m) => Math.max(-30, m - 1))} aria-label="Diminuir modificador">−</button>
                  <output aria-live="polite">{mod > 0 ? `+${mod}` : mod}</output>
                  <button onClick={() => setMod((m) => Math.min(30, m + 1))} aria-label="Aumentar modificador">+</button>
                </div>
              </div>
            </div>
            <button className="botao grande" onClick={rolarMesa} disabled={girando || totalNaMesa === 0}>
              {totalNaMesa === 0 ? 'Coloque dados na mesa' : `Rolar ${formulaMesa.replace(/\+/g, ' + ').replace(/-/g, ' − ')}`}
            </button>
          </div>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Teste de d20 {mod !== 0 && <span className="suave">(modificador {mod > 0 ? '+' : ''}{mod})</span>}</p>
            <div className="trio">
              <button className="botao secundario" onClick={() => testeD20('desvantagem')} disabled={girando}>Desvantagem</button>
              <button className="botao" onClick={() => testeD20('normal')} disabled={girando}>Rolar d20</button>
              <button className="botao secundario" onClick={() => testeD20('vantagem')} disabled={girando}>Vantagem</button>
            </div>
          </div>

          <div className="bloco-dados">
            <p className="rotulo-bloco">Fórmula livre</p>
            <form className="formula" onSubmit={(e) => { e.preventDefault(); rolar(formula, null) }}>
              <input value={formula} onChange={(e) => { setFormula(e.target.value); setErro('') }}
                placeholder="Ex.: 2d6+1d20+3, 4d6kh3" aria-label="Fórmula de dados" aria-invalid={Boolean(erro)} />
              <button className="botao" disabled={girando}>Rolar</button>
            </form>
            {erro && <p className="erro-formula">{erro}</p>}
            <p className="ajuda-formula">
              <code>kh3</code> mantém os 3 maiores · <code>kl1</code> mantém o menor · <code>d%</code> é um d100
            </p>
          </div>

          <div className="atalhos">
            {ATALHOS.map((a) => (
              <button key={a.nome} className="atalho" disabled={girando}
                onClick={() => rolar(a.formula || (mod ? `d20${mod > 0 ? '+' : ''}${mod}` : 'd20'), a.nome)}>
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

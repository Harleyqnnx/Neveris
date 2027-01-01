import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { Carregando } from '../components/Comuns'
import { BUCKET, enviarImagem, supabase } from '../lib/supabase'
import AppCorvo, { ICONE_CORVO } from '../components/AppCorvo'

const NOME_APP = 'Sussurro'
const REACOES = ['❤️', '😂', '😮', '😢', '😡', '👍']
const CONFIG_VAZIA = { modo: null, historiaId: null, euId: null }

function ler(chave, padrao) {
  try { const v = localStorage.getItem(chave); return v === null ? padrao : JSON.parse(v) } catch { return padrao }
}
function guardar(chave, valor) {
  try { localStorage.setItem(chave, JSON.stringify(valor)) } catch { /* sem armazenamento */ }
}

function hora(iso) {
  const d = new Date(iso)
  if (d.toDateString() === new Date().toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
}

function Avatar({ p, tamanho = 44 }) {
  const texto = (p?.nome || '?').trim()
  return p?.imagem_url
    ? <img className="cel-avatar" src={p.imagem_url} alt="" style={{ width: tamanho, height: tamanho }} />
    : <span className="cel-avatar cel-letra" style={{ width: tamanho, height: tamanho, fontSize: tamanho * 0.42 }}>{texto[0]?.toUpperCase()}</span>
}

// Numa conversa, "contato" é quem foi procurado e "jogador" é quem escreveu primeiro.
// O jogador está sempre do lado "jogador". O mestre fica do lado do personagem que está interpretando:
// "contato" nas conversas com Escolhidos, ou qualquer um dos dois numa conversa entre personagens dele.
function ladoDe(modo, euId, contatoId) {
  if (modo !== 'mestre') return 'jogador'
  return contatoId === euId ? 'contato' : 'jogador'
}
// marcar_visto e as contagens de não lidas usam "mestre" para o lado contato
const ladoVisto = (lado) => (lado === 'contato' ? 'mestre' : 'jogador')

function Relogio({ ajusteSeg = 0 }) {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => { setAgora(Date.now()); const t = setInterval(() => setAgora(Date.now()), 5000); return () => clearInterval(t) }, [ajusteSeg])
  return <span>{new Date(agora + ajusteSeg * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
}

// relógio grande da tela inicial (hora e data, na hora do jogo quando o mestre ajustou)
function RelogioGrande({ ajusteSeg = 0 }) {
  const [agora, setAgora] = useState(Date.now())
  useEffect(() => { setAgora(Date.now()); const t = setInterval(() => setAgora(Date.now()), 5000); return () => clearInterval(t) }, [ajusteSeg])
  const d = new Date(agora + ajusteSeg * 1000)
  return (
    <div className="inicio-relogio">
      <strong>{d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong>
      <span>{(() => { const t = d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t.charAt(0).toUpperCase() + t.slice(1) })()}</span>
    </div>
  )
}

// ---------- apps do celular ----------
// cada app: id, nome e ícone.
const APPS = [
  {
    id: 'sussurro', nome: 'Sussurro',
    icone: (
      <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z" />
        <path d="M12 6.5l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9z" fill="currentColor" stroke="none" />
      </svg>
    ),
  },
  { id: 'corvo', nome: 'Corvo', icone: ICONE_CORVO },
]

function TelaInicial({ apps, avisos, abrir, ajusteSeg, podeAjustar, salvarRelogio, quem }) {
  const naTela = apps.map((id) => APPS.find((a) => a.id === id)).filter(Boolean)
  const [ajustando, setAjustando] = useState(false)
  const [trocando, setTrocando] = useState(false)
  return (
    <div className="inicio">
      {podeAjustar
        ? <button className="inicio-relogio-botao" onClick={() => setAjustando(true)} title="Mudar a hora e a data do celular" aria-label="Mudar a hora e a data do celular"><RelogioGrande ajusteSeg={ajusteSeg} /></button>
        : <RelogioGrande ajusteSeg={ajusteSeg} />}
      <div className="inicio-apps">
        {naTela.map((a) => (
          <div key={a.id} className="inicio-app">
            <button className="inicio-icone" aria-label={`Abrir ${a.nome}`} onClick={() => abrir(a.id)}>
              {a.icone}
              {avisos[a.id] > 0 && <span className="app-badge inicio-badge">{avisos[a.id]}</span>}
            </button>
            <span>{a.nome}</span>
          </div>
        ))}
      </div>
      {/* quem está usando o celular; tocar abre a troca, com as mesmas regras do Sussurro */}
      <button className="inicio-quem" onClick={() => setTrocando(true)} aria-label="Trocar de história ou personagem">
        <Avatar p={quem.eu} tamanho={34} />
        <span>
          <strong>{quem.nomeDe(quem.eu)}</strong>
          <small>{quem.mestre ? 'Mestre · ' : ''}{quem.historia.titulo}</small>
        </span>
        {quem.outrosAvisos > 0 && <span className="app-badge">{quem.outrosAvisos}</span>}
        <span className="inicio-quem-seta" aria-hidden="true">⇄</span>
      </button>
      {ajustando && <AjusteRelogio ajusteSeg={ajusteSeg} onFechar={() => setAjustando(false)} salvar={salvarRelogio} />}
      {trocando && (
        <div className="app-folha" role="dialog" aria-label="Trocar de história ou personagem">
          <div className="app-folha-topo">
            <strong>{quem.mestre ? 'Usar o celular como' : 'Trocar Escolhido'}</strong>
            <button className="cel-fechar" onClick={() => setTrocando(false)} aria-label="Fechar">×</button>
          </div>
          <small className="app-folha-dica">{quem.historia.titulo}{quem.mestre ? ' · você pode usar qualquer personagem ou Escolhido desta história.' : ' · Escolhidos desta história.'}</small>
          <div className="perfil-cel-personas inicio-personas">
            {quem.personas.map((p) => (
              <button key={p.id} className={`persona ${p.id === quem.eu.id ? 'ativa' : ''}`}
                onClick={() => { quem.escolher(p.id); setTrocando(false) }}>
                <Avatar p={p} tamanho={30} />
                <span className="persona-nome">{quem.nomeDe(p)}{quem.apelidos[p.id] && <small> · {p.nome}</small>}{quem.mestre && p.tipo === 'escolhido' && <small className="persona-tipo"> · Escolhido</small>}</span>
                {quem.mestre && quem.avisosPor[p.id] > 0 && <span className="app-badge">{quem.avisosPor[p.id]}</span>}
              </button>
            ))}
          </div>
          <div className="perfil-cel-opcoes">
            <button onClick={quem.trocarHistoria}>Trocar história</button>
            <button className="sair" onClick={quem.sair}>Sair do celular</button>
          </div>
        </div>
      )}
    </div>
  )
}

// janela para o mestre escolher a hora e a data do jogo
function AjusteRelogio({ ajusteSeg, onFechar, salvar }) {
  const d = new Date(Date.now() + (ajusteSeg || 0) * 1000)
  const [data, setData] = useState(`${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`)
  const [hora, setHora] = useState(`${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`)
  const [salvando, setSalvando] = useState(false)
  async function confirmar(real) {
    setSalvando(true)
    const alvo = real ? null : Math.ceil((new Date(`${data}T${hora}:00`).getTime() - Date.now()) / 1000)
    await salvar(alvo)
    setSalvando(false); onFechar()
  }
  return (
    <div className="app-folha" role="dialog" aria-label="Hora e data do celular">
      <div className="app-folha-topo">
        <strong>Hora e data</strong>
        <button className="cel-fechar" onClick={onFechar} aria-label="Fechar">×</button>
      </div>
      <small className="app-folha-dica">A hora do jogo nesta história. Todos os celulares dela passam a mostrar este horário, e ele continua correndo a partir daqui.</small>
      <div className="ajuste-relogio">
        <label>Data<input type="date" value={data} onChange={(e) => setData(e.target.value)} /></label>
        <label>Hora<input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>
        <button className="botao" disabled={salvando || !data || !hora} onClick={() => confirmar(false)}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        {ajusteSeg !== null && ajusteSeg !== undefined && (
          <button className="botao secundario" disabled={salvando} onClick={() => confirmar(true)}>Voltar para a hora real</button>
        )}
      </div>
    </div>
  )
}

// hora que a mensagem mostra (a do jogo, se o mestre mudou o relógio)
const quando = (m) => m.data_exibida || m.created_at
const doisDigitos = (n) => String(n).padStart(2, '0')

// ---------- Tela de entrada: lado → história → personagem ----------
function Entrada({ config, setConfig, historias }) {
  const historia = historias.find((h) => h.id === config.historiaId)
  const passo = !config.modo ? 1 : !historia ? 2 : 3
  const mestre = config.modo === 'mestre'
  const opcoes = historia
    ? (mestre ? historia.personagens : historia.personagens.filter((p) => p.tipo === 'escolhido'))
    : []
  // busca de história: pelo nome ou pelos personagens dela (sem acento)
  const [busca, setBusca] = useState('')
  const sem = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const termo = sem(busca.trim())
  const historiasVistas = termo
    ? historias.filter((h) => sem(h.titulo).includes(termo) || h.personagens.some((p) => sem(p.nome).includes(termo)))
    : historias

  return (
    <div className={`entrada-cel ${passo === 2 ? 'larga' : ''}`}>
      <div className="entrada-passos" aria-label={`Passo ${passo} de 3`}>
        {[1, 2, 3].map((n) => <span key={n} className={n <= passo ? 'feito' : ''} />)}
      </div>

      {passo === 1 && (
        <>
          <h2>Como você vai entrar?</h2>
          <p className="suave">Escolha o seu lado da conversa.</p>
          <div className="entrada-lados">
            <button className="entrada-lado" onClick={() => setConfig({ ...CONFIG_VAZIA, modo: 'jogador' })}>
              <strong>Jogador</strong>
              <small>Escreve como o seu Escolhido e manda mensagem aos personagens da história.</small>
            </button>
            <button className="entrada-lado" onClick={() => setConfig({ ...CONFIG_VAZIA, modo: 'mestre' })}>
              <strong>Mestre</strong>
              <small>Usa qualquer personagem ou Escolhido da história e faz eles conversarem entre si.</small>
            </button>
          </div>
        </>
      )}

      {passo === 2 && (
        <>
          <button className="entrada-voltar" onClick={() => setConfig(CONFIG_VAZIA)}>← {mestre ? 'Mestre' : 'Jogador'}</button>
          <h2>Qual história?</h2>
          <p className="suave">Só aparecem os personagens vinculados à história escolhida.</p>
          {historias.length === 0 ? (
            <div className="aviso" style={{ textAlign: 'left' }}>
              Ainda não há nenhuma crônica da categoria <strong>História</strong>. Crie uma no Painel e marque os personagens que fazem parte dela.
              <div style={{ marginTop: 10 }}><Link to="/admin/cronica/novo" className="botao pequeno">+ Nova crônica</Link></div>
            </div>
          ) : (
            <>
            <div className="entrada-busca">
              <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} autoFocus
                placeholder="Pesquisar história ou personagem…" aria-label="Pesquisar história" />
            </div>
            {historiasVistas.length === 0 && <p className="suave">Nenhuma história encontrada.</p>}
            <div className="entrada-lista">
              {historiasVistas.map((h) => (
                <button key={h.id} className="entrada-historia" onClick={() => setConfig({ ...config, historiaId: h.id, euId: null })}>
                  <span className="entrada-capa">{h.capa_url ? <img src={h.capa_url} alt="" /> : <Estrela tamanho={22} />}</span>
                  <strong>{h.titulo}</strong>
                  <small>{h.personagens.length ? h.personagens.map((p) => p.nome).join(', ') : 'Nenhum personagem vinculado'}</small>
                </button>
              ))}
            </div>
            </>
          )}
        </>
      )}

      {passo === 3 && (
        <>
          <button className="entrada-voltar" onClick={() => setConfig({ ...config, historiaId: null, euId: null })}>← {historia.titulo}</button>
          <h2>{mestre ? 'Responder como quem?' : 'Qual Escolhido?'}</h2>
          <p className="suave">{mestre
            ? 'Todos os personagens e Escolhidos vinculados à história. Você escreve como quem escolher e pode trocar a qualquer momento.'
            : 'Você vai conversar com os outros personagens desta história.'}</p>
          {opcoes.length === 0 ? (
            <div className="aviso" style={{ textAlign: 'left' }}>
              {mestre ? 'Nenhum personagem está vinculado a esta história.' : 'Nenhum Escolhido está vinculado a esta história.'}{' '}
              Abra a crônica no Painel e marque os personagens em “Personagens nesta crônica”.
              <div style={{ marginTop: 10 }}><Link to={`/admin/cronica/${historia.id}`} className="botao pequeno">Editar “{historia.titulo}”</Link></div>
            </div>
          ) : (
            <div className="entrada-personagens">
              {opcoes.map((p) => (
                <button key={p.id} className="entrada-personagem" onClick={() => setConfig({ ...config, euId: p.id })}>
                  <Avatar p={p} tamanho={64} />
                  <strong>{p.nome}</strong>
                  {p.epiteto && <small>{p.epiteto}</small>}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default function Celular() {
  const [config, setConfigBruta] = useState(() => ({ ...CONFIG_VAZIA, ...ler('neveris-celular', {}) }))
  const [historias, setHistorias] = useState(null)
  const [conversas, setConversas] = useState([])
  const [naoLidas, setNaoLidas] = useState({})
  const [aberta, setAberta] = useState(null) // { conversa?, contato, remetente }
  const [mensagens, setMensagens] = useState([])
  const [texto, setTexto] = useState('')
  const [busca, setBusca] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [novaAberta, setNovaAberta] = useState(false) // seletor do botão "+"
  const [perfilAberto, setPerfilAberto] = useState(false) // tela de perfil do jogador
  const [apelidos, setApelidos] = useState({}) // personagem_id -> apelido nesta história
  const [apelidoEdit, setApelidoEdit] = useState('')
  const [salvandoApelido, setSalvandoApelido] = useState(false)
  const [msgPerfil, setMsgPerfil] = useState('')
  const [fotoAmpliada, setFotoAmpliada] = useState(false)
  const [fotoVer, setFotoVer] = useState(null) // { url, titulo } foto aberta em tela cheia no chat
  const [selecionada, setSelecionada] = useState(null) // mensagem com o menu "Apagar" aberto
  const [perfilOutro, setPerfilOutro] = useState(false) // perfil de quem está do outro lado
  const [fotoPendente, setFotoPendente] = useState(null) // { arquivo, previa } antes de enviar
  const [respondendo, setRespondendo] = useState(null) // mensagem que está sendo respondida
  const [editando, setEditando] = useState(null) // mensagem que está sendo editada
  const [destaque, setDestaque] = useState(null) // mensagem citada que pisca ao ser tocada
  const [ultimaAbertaId, setUltimaAbertaId] = useState(null) // o relógio do celular segue a última conversa aberta
  const campoTexto = useRef(null)
  const inputFoto = useRef(null)
  const [relogioAberto, setRelogioAberto] = useState(false)
  const [relogioForm, setRelogioForm] = useState({ modo: 'real', data: '', hora: '' })
  const [salvandoRelogio, setSalvandoRelogio] = useState(false)
  const fim = useRef(null)
  const listaMsgs = useRef(null)
  const canalRef = useRef(null)
  const ultimoDigitando = useRef(0)
  const [digitando, setDigitando] = useState({}) // conversa_id -> até quando mostrar "digitando…"
  const abertaRef = useRef(null)
  const mensagensRef = useRef([])
  useEffect(() => { mensagensRef.current = mensagens }, [mensagens])
  abertaRef.current = aberta
  // tela inicial do celular: apps na tela (guardados neste aparelho) e qual app está aberto
  const [appAberto, setAppAberto] = useState(null)
  const appsNaTela = APPS.map((a) => a.id)
  const configRef = useRef(config)
  configRef.current = config

  const setConfig = (c) => { setConfigBruta(c); setAberta(null); setBusca(''); setNovaAberta(false); setPerfilAberto(false); setFotoAmpliada(false) }
  useEffect(() => {
    guardar('neveris-celular', config)
    // o contador de não lidas no título da aba acompanha o papel escolhido
    window.dispatchEvent(new StorageEvent('storage', { key: 'neveris-celular' }))
  }, [config])

  // histórias = crônicas da categoria "História", com os personagens vinculados
  useEffect(() => {
    supabase.from('cronicas')
      .select('id, titulo, capa_url, relogio_ajuste_seg, cronica_personagens(personagens(id, nome, slug, tipo, imagem_url, epiteto))')
      .eq('categoria', 'historia').order('created_at', { ascending: false })
      .then(({ data }) => setHistorias((data || []).map((h) => ({
        ...h,
        personagens: (h.cronica_personagens || []).map((l) => l.personagens).filter((p) => p && ['escolhido', 'personagem'].includes(p.tipo)) /* criaturas e entidades não usam o celular */.sort((a, b) => a.nome.localeCompare(b.nome)),
      }))))
  }, [])

  const historia = historias?.find((h) => h.id === config.historiaId)
  const mestre = config.modo === 'mestre'
  // mestre só usa fichas "Personagem" do Bestiário; jogador só usa Escolhidos
  const fichasMestre = historia?.personagens.filter((p) => p.tipo === 'personagem') || []
  const fichasJogador = historia?.personagens.filter((p) => p.tipo === 'escolhido') || []
  // o mestre pode ser qualquer um da história: personagens e Escolhidos
  const personasMestre = historia?.personagens || []
  const eu = (mestre ? personasMestre : fichasJogador).find((p) => p.id === config.euId)
  const pronto = Boolean(config.modo && historia && eu)

  // se a história ou o personagem deixarem de existir, volta para a escolha
  useEffect(() => {
    if (!historias) return
    if (config.historiaId && !historia) setConfigBruta((c) => ({ ...c, historiaId: null, euId: null }))
    else if (config.euId && historia && !eu) setConfigBruta((c) => ({ ...c, euId: null }))
  }, [historias, historia, eu, config.historiaId, config.euId])

  const carregarConversas = useCallback(async () => {
    const c = configRef.current
    if (!c.historiaId) { setConversas([]); setApelidos({}); return }
    supabase.from('celular_perfis').select('personagem_id, apelido').eq('cronica_id', c.historiaId)
      .then(({ data: ps }) => setApelidos(Object.fromEntries((ps || []).filter((x) => x.apelido).map((x) => [x.personagem_id, x.apelido]))))
    const { data, error } = await supabase.from('conversas')
      .select('*, mensagens(texto, lado, created_at, data_exibida, imagem_url, apagada)')
      .eq('cronica_id', c.historiaId)
      .order('ultima_em', { ascending: false })
      .order('created_at', { referencedTable: 'mensagens', ascending: false })
      .limit(1, { referencedTable: 'mensagens' })
    if (error) { setErro(error.message); return }
    setConversas(data || [])
    const ids = (data || []).map((x) => x.id)
    if (!ids.length) { setNaoLidas({}); return }
    const { data: msgs } = await supabase.from('mensagens').select('conversa_id, lado, created_at')
      .in('conversa_id', ids).order('created_at', { ascending: false }).limit(3000)
    const mapa = {}
    for (const x of data) mapa[x.id] = { jogador: 0, mestre: 0 }
    for (const m of msgs || []) {
      const conv = data.find((x) => x.id === m.conversa_id)
      if (!conv) continue
      if (m.lado === 'jogador' && m.created_at > conv.visto_mestre_em) mapa[conv.id].mestre++
      if (m.lado === 'contato' && m.created_at > conv.visto_jogador_em && (!conv.oculta_jogador_em || m.created_at > conv.oculta_jogador_em)) mapa[conv.id].jogador++
    }
    setNaoLidas(mapa)
  }, [])

  useEffect(() => {
    carregarConversas()
    const t = setInterval(carregarConversas, 20000) // reserva, caso o tempo real caia
    return () => clearInterval(t)
  }, [carregarConversas, config.historiaId])

  const marcarVisto = useCallback(async (conversaId, lado) => {
    // invoker: as regras de acesso (só admins) continuam valendo
    await supabase.rpc('marcar_visto', { p_conversa: conversaId, p_lado: lado })
  }, [])

  // busca de novo as mensagens da conversa aberta (depois de reconectar, voltar para a aba ou como garantia)
  const recarregarAberta = useCallback(async () => {
    const a = abertaRef.current
    if (!a?.conversa) return
    let consulta = supabase.from('mensagens').select('*').eq('conversa_id', a.conversa.id).order('created_at')
    if (configRef.current.modo !== 'mestre' && a.conversa.oculta_jogador_em) consulta = consulta.gt('created_at', a.conversa.oculta_jogador_em)
    const { data } = await consulta
    if (!data || abertaRef.current?.conversa?.id !== a.conversa.id) return
    const c = configRef.current
    const meu = ladoDe(c.modo, c.euId, a.contato?.id)
    if (data.some((m) => m.lado !== meu && !mensagensRef.current.some((x) => x.id === m.id))) { marcarVisto(a.conversa.id, ladoVisto(meu)); carregarConversas() }
    setMensagens((lista) => {
      const mudou = data.length !== lista.length || data.some((m, i) => JSON.stringify(m) !== JSON.stringify(lista[i]))
      return mudou ? data : lista
    })
  }, [carregarConversas, marcarVisto])

  // se a conexão em tempo real cair, tenta de novo
  const [tentativaCanal, setTentativaCanal] = useState(0)

  // tempo real
  useEffect(() => {
    let refazer = null
    const canal = supabase.channel('celular-neveris-' + tentativaCanal)
      .on('broadcast', { event: 'digitando' }, ({ payload }) => {
        if (!payload?.conversa_id) return
        // só mostra quando quem digita é outro personagem
        if (payload.quem && payload.quem === configRef.current.euId) return
        if (!payload.quem && payload.lado === configRef.current.modo) return
        setDigitando((d) => ({ ...d, [payload.conversa_id]: payload.parou ? 0 : Date.now() + 4000 }))
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, (ev) => {
        const m = ev.new
        setDigitando((d) => (d[m.conversa_id] ? { ...d, [m.conversa_id]: 0 } : d))
        const a = abertaRef.current
        if (a?.conversa?.id === m.conversa_id) {
          setMensagens((lista) => (lista.some((x) => x.id === m.id) ? lista : [...lista, m]))
          const c = configRef.current
          const meu = ladoDe(c.modo, c.euId, a.contato?.id)
          if (m.lado !== meu) marcarVisto(m.conversa_id, ladoVisto(meu))
        }
        carregarConversas()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mensagens' }, (ev) => {
        setMensagens((lista) => lista.map((x) => (x.id === ev.new.id ? { ...x, ...ev.new } : x)))
        carregarConversas()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversas' }, () => carregarConversas())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'celular_perfis' }, () => carregarConversas())
      // o mestre mudou a hora/data do celular da história
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'cronicas' }, ({ new: n }) => {
        if (n?.id) setHistorias((hs) => hs?.map((h) => (h.id === n.id ? { ...h, relogio_ajuste_seg: n.relogio_ajuste_seg } : h)))
      })
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') { carregarConversas(); recarregarAberta() } // pega o que chegou enquanto estava desconectado
        else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Sussurro: tempo real caiu, tentando de novo', status, err)
          clearTimeout(refazer)
          refazer = setTimeout(() => setTentativaCanal((n) => n + 1), 3000)
        }
      })
    canalRef.current = canal
    return () => { clearTimeout(refazer); supabase.removeChannel(canal); canalRef.current = null }
  }, [carregarConversas, marcarVisto, recarregarAberta, tentativaCanal])

  // garantia: ao voltar para a aba e, com uma conversa aberta, a cada 20 s
  useEffect(() => {
    const voltar = () => { if (document.visibilityState === 'visible') { carregarConversas(); recarregarAberta() } }
    document.addEventListener('visibilitychange', voltar)
    window.addEventListener('focus', voltar)
    const id = setInterval(() => { if (document.visibilityState === 'visible' && abertaRef.current?.conversa) { recarregarAberta(); carregarConversas() } }, 20000)
    return () => { document.removeEventListener('visibilitychange', voltar); window.removeEventListener('focus', voltar); clearInterval(id) }
  }, [carregarConversas, recarregarAberta])

  // rola só a lista de mensagens do celular, nunca a página inteira
  useEffect(() => {
    const el = listaMsgs.current
    if (el) el.scrollTop = el.scrollHeight
  }, [mensagens, aberta, digitando])

  // apaga o "digitando…" que já venceu
  useEffect(() => {
    const ativos = Object.values(digitando).filter((t) => t > Date.now())
    if (!ativos.length) return
    const t = setTimeout(() => setDigitando((d) => ({ ...d })), Math.min(...ativos) - Date.now() + 50)
    return () => clearTimeout(t)
  }, [digitando])
  const estaDigitando = (conversaId) => (digitando[conversaId] || 0) > Date.now()

  function avisarDigitando(textoNovo) {
    const id = abertaRef.current?.conversa?.id
    if (!id || !canalRef.current) return
    const parou = !textoNovo.trim()
    const agora = Date.now()
    if (!parou && agora - ultimoDigitando.current < 1500) return
    ultimoDigitando.current = parou ? 0 : agora
    canalRef.current.send({ type: 'broadcast', event: 'digitando', payload: { conversa_id: id, lado: configRef.current.modo, quem: configRef.current.euId, parou } })
  }

  const porId = (id) => historia?.personagens.find((p) => p.id === id)
  const meuLado = aberta ? ladoDe(config.modo, eu?.id, aberta.contato?.id) : (mestre ? 'contato' : 'jogador')
  // nome usado no chat: o apelido do Escolhido, se ele tiver um
  const nomeChat = (p) => (p ? apelidos[p.id] || p.nome : '')

  function abrirPerfil() {
    setApelidoEdit(apelidos[eu.id] || '')
    setMsgPerfil('')
    setPerfilAberto(true)
  }

  async function salvarApelido(e) {
    e.preventDefault()
    const novo = apelidoEdit.trim()
    setSalvandoApelido(true); setMsgPerfil('')
    // o perfil também guarda a bio e a capa do Corvo, então só o apelido é limpo
    const { error } = await supabase.from('celular_perfis').upsert({ cronica_id: historia.id, personagem_id: eu.id, apelido: novo || null, updated_at: new Date().toISOString() })
    setSalvandoApelido(false)
    if (error) { setMsgPerfil('Não foi possível salvar: ' + error.message); return }
    setApelidos((a) => { const n = { ...a }; if (novo) n[eu.id] = novo; else delete n[eu.id]; return n })
    setMsgPerfil(novo ? 'Apelido salvo.' : 'Apelido removido. Vai aparecer o nome da ficha.')
  }

  async function abrir(contato, conversa, remetente) {
    setErro(''); setTexto('')
    setAberta({ contato, conversa, remetente })
    setMensagens([])
    setSelecionada(null); setPerfilOutro(false); setFotoVer(null); setRelogioAberto(false); descartarFoto()
    setRespondendo(null); setEditando(null)
    if (conversa) setUltimaAbertaId(conversa.id)
    if (conversa) {
      let consulta = supabase.from('mensagens').select('*').eq('conversa_id', conversa.id).order('created_at')
      // o jogador não vê o que veio antes de ele apagar a conversa
      if (!mestre && conversa.oculta_jogador_em) consulta = consulta.gt('created_at', conversa.oculta_jogador_em)
      const { data } = await consulta
      setMensagens(data || [])
      await marcarVisto(conversa.id, ladoVisto(ladoDe(config.modo, config.euId, contato.id)))
      carregarConversas()
    }
  }

  function escolherFoto(e) {
    const arq = e.target.files?.[0]
    e.target.value = ''
    prepararFoto(arq)
  }

  // colar (Ctrl+V) ou arrastar uma imagem para dentro do chat
  function imagemDe(dados) {
    for (const item of dados?.items || []) if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile()
    for (const f of dados?.files || []) if (f.type.startsWith('image/')) return f
    return null
  }
  function colarFoto(e) {
    const arq = imagemDe(e.clipboardData)
    if (!arq || editando) return
    e.preventDefault()
    prepararFoto(arq)
  }

  function prepararFoto(arq) {
    if (!arq) return
    if (!arq.type.startsWith('image/')) { setErro('Escolha um arquivo de imagem.'); return }
    if (arq.size > 10 * 1024 * 1024) { setErro('A foto passa de 10 MB. Escolha uma menor.'); return }
    descartarFoto()
    setErro('')
    setFotoPendente({ arquivo: arq, previa: URL.createObjectURL(arq) })
  }

  function descartarFoto() {
    setFotoPendente((f) => { if (f) URL.revokeObjectURL(f.previa); return null })
  }

  // cria a conversa no banco se ela ainda não existir
  async function garantirConversa() {
    if (aberta.conversa) return aberta.conversa
    const { data, error } = await supabase.from('conversas').insert({
      cronica_id: historia.id,
      contato_id: aberta.contato.id,
      remetente_personagem_id: aberta.remetente.id,
      remetente_nome: aberta.remetente.nome,
    }).select('*').single()
    if (error) { setErro(error.message); return null }
    setAberta((a) => ({ ...a, conversa: data }))
    setUltimaAbertaId(data.id)
    return data
  }

  function abrirRelogio() {
    const ajuste = conversaAtual?.relogio_modo === 'personalizado' ? conversaAtual.relogio_ajuste_seg || 0 : 0
    const d = new Date(Date.now() + ajuste * 1000)
    setRelogioForm({
      modo: conversaAtual?.relogio_modo || 'real',
      data: `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`,
      hora: `${doisDigitos(d.getHours())}:${doisDigitos(d.getMinutes())}`,
    })
    setRelogioAberto(true)
  }

  async function salvarRelogio(e) {
    e.preventDefault()
    setSalvandoRelogio(true); setErro('')
    const conversa = await garantirConversa()
    if (!conversa) { setSalvandoRelogio(false); return }
    const params = relogioForm.modo === 'real'
      ? { p_conversa: conversa.id, p_modo: 'real' }
      : { p_conversa: conversa.id, p_modo: 'personalizado', p_data: new Date(`${relogioForm.data}T${relogioForm.hora}`).toISOString() }
    const { error } = await supabase.rpc('definir_relogio', params)
    setSalvandoRelogio(false)
    if (error) { setErro('Não foi possível mudar o relógio: ' + error.message); return }
    setRelogioAberto(false)
    carregarConversas()
  }

  async function enviar(e) {
    e?.preventDefault()
    if (editando) return salvarEdicao()
    const t = texto.trim()
    if ((!t && !fotoPendente) || !aberta || enviando) return
    setEnviando(true); setErro('')
    const conversa = await garantirConversa()
    if (!conversa) { setEnviando(false); return }
    let imagem_url = null
    if (fotoPendente) {
      try { imagem_url = await enviarImagem(fotoPendente.arquivo, 'celular') }
      catch (err) { setErro('Não foi possível enviar a foto: ' + err.message); setEnviando(false); return }
    }
    const lado = meuLado
    const { data: msg, error } = await supabase.from('mensagens')
      .insert({ conversa_id: conversa.id, lado, texto: t || null, imagem_url, responde_a: respondendo?.id || null }).select('*').single()
    setEnviando(false)
    if (error) { setErro('Não foi possível enviar: ' + error.message); return }
    setTexto('')
    avisarDigitando('')
    descartarFoto()
    setRespondendo(null)
    setMensagens((lista) => (lista.some((x) => x.id === msg.id) ? lista : [...lista, msg]))
    await marcarVisto(conversa.id, ladoVisto(meuLado))
    // só o jogador de um Escolhido recebe aviso; o lado que é do próprio mestre já conta como visto
    const outroLado = meuLado === 'contato' ? 'jogador' : 'contato'
    // (só quando quem envia é o mestre: a mensagem do jogador precisa avisar o mestre)
    if (mestre && !(geraAviso(conversa) && outroLado === 'jogador')) await marcarVisto(conversa.id, ladoVisto(outroLado))
    carregarConversas()
  }

  async function salvarEdicao() {
    const m = editando
    const t = texto.trim()
    if (!m || enviando) return
    if (!t && !m.imagem_url) { setErro('A mensagem não pode ficar vazia. Para tirar, use "Apagar".'); return }
    if (t === (m.texto || '')) { cancelarEdicao(); return }
    setEnviando(true); setErro('')
    const editada_em = new Date().toISOString()
    const { error } = await supabase.from('mensagens').update({ texto: t || null, editada_em }).eq('id', m.id)
    setEnviando(false)
    if (error) { setErro('Não foi possível editar: ' + error.message); return }
    setMensagens((lista) => lista.map((x) => (x.id === m.id ? { ...x, texto: t || null, editada_em } : x)))
    cancelarEdicao()
    carregarConversas()
  }

  function comecarEdicao(m) {
    setSelecionada(null); setRespondendo(null); descartarFoto()
    setEditando(m); setTexto(m.texto || '')
    setTimeout(() => campoTexto.current?.focus(), 0)
  }
  function cancelarEdicao() { setEditando(null); setTexto('') }

  function comecarResposta(m) {
    setSelecionada(null); if (editando) cancelarEdicao()
    setRespondendo(m)
    setTimeout(() => campoTexto.current?.focus(), 0)
  }

  // cada lado tem uma reação por mensagem; tocar na mesma tira
  async function reagir(m, emoji) {
    setSelecionada(null)
    const lado = meuLado
    const novo = m.reacoes?.[lado] === emoji ? null : emoji
    const reacoes = { ...(m.reacoes || {}) }
    if (novo) reacoes[lado] = novo; else delete reacoes[lado]
    setMensagens((lista) => lista.map((x) => (x.id === m.id ? { ...x, reacoes } : x)))
    const { error } = await supabase.rpc('reagir_mensagem', { p_mensagem: m.id, p_lado: lado, p_emoji: novo })
    if (error) setErro('Não foi possível reagir: ' + error.message)
  }

  function irParaMensagem(id) {
    const el = listaMsgs.current?.querySelector(`[data-msg="${id}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    setDestaque(id)
    setTimeout(() => setDestaque((d) => (d === id ? null : d)), 1600)
  }

  // apaga para os dois lados; no lugar fica "Mensagem apagada"
  async function apagarMensagem(m) {
    if (!window.confirm('Apagar esta mensagem para todos? No lugar vai aparecer "Mensagem apagada".')) return
    setSelecionada(null)
    const { error } = await supabase.from('mensagens')
      .update({ apagada: true, texto: null, imagem_url: null, apagada_em: new Date().toISOString() }).eq('id', m.id)
    if (error) { setErro('Não foi possível apagar: ' + error.message); return }
    if (m.imagem_url) {
      const caminho = m.imagem_url.split(`/object/public/${BUCKET}/`)[1]
      if (caminho) supabase.storage.from(BUCKET).remove([decodeURIComponent(caminho)])
    }
    setMensagens((lista) => lista.map((x) => (x.id === m.id ? { ...x, apagada: true, texto: null, imagem_url: null } : x)))
    carregarConversas()
  }

  async function apagarConversa() {
    if (!aberta?.conversa) return
    if (mestre) {
      // mestre: apaga a conversa de vez, para os dois lados
      if (!window.confirm('Apagar esta conversa e todas as mensagens para os dois lados? Isso não pode ser desfeito.')) return
      await supabase.from('conversas').delete().eq('id', aberta.conversa.id)
    } else {
      // jogador: some só do celular dele; o mestre continua vendo tudo
      if (!window.confirm('Apagar esta conversa do seu celular? Do lado do mestre ela continua.')) return
      const { error } = await supabase.rpc('ocultar_conversa_jogador', { p_conversa: aberta.conversa.id })
      if (error) { setErro('Não foi possível apagar: ' + error.message); return }
    }
    setAberta(null)
    carregarConversas()
  }

  // ---- listas ----
  const termo = busca.trim().toLowerCase()

  // jogador: conversas do seu Escolhido com personagens do Bestiário desta história
  const conversasJogador = !mestre && eu
    ? conversas.filter((c) => c.remetente_personagem_id === eu.id && fichasMestre.some((p) => p.id === c.contato_id)
        // conversa apagada pelo jogador só volta se chegar mensagem nova
        && (!c.oculta_jogador_em || c.ultima_em > c.oculta_jogador_em))
      .map((c) => ({ c, outro: porId(c.contato_id) }))
      .filter(({ outro: o }) => !termo || o.nome.toLowerCase().includes(termo))
    : []
  // mestre: conversas do personagem que ele está interpretando, com Escolhidos ou com outros personagens dele
  const ehDaHistoria = (id) => fichasJogador.some((p) => p.id === id) || fichasMestre.some((p) => p.id === id)
  const conversasMestre = mestre && eu
    ? conversas.filter((c) =>
        (c.contato_id === eu.id && ehDaHistoria(c.remetente_personagem_id))
        || (c.remetente_personagem_id === eu.id && ehDaHistoria(c.contato_id)))
      .map((c) => ({ c, outro: porId(c.contato_id === eu.id ? c.remetente_personagem_id : c.contato_id) }))
      .filter(({ outro: o }) => o && (!termo || o.nome.toLowerCase().includes(termo) || (apelidos[o.id] || '').toLowerCase().includes(termo)))
    : []
  const listaConversas = mestre ? conversasMestre : conversasJogador

  // só gera aviso a conversa de um Escolhido (jogador) com um personagem do mestre;
  // as que o mestre faz entre personagens, ou entre Escolhidos, não avisam ninguém
  const ehNpc = (id) => fichasMestre.some((p) => p.id === id)
  const geraAviso = (c) => ehNpc(c.contato_id) && fichasJogador.some((p) => p.id === c.remetente_personagem_id)

  // botão "+": jogador escolhe um personagem do mestre; o mestre escolhe um Escolhido ou outro personagem dele
  const opcoesNova = mestre ? fichasJogador.filter((p) => p.id !== eu?.id) : fichasMestre
  const outrosPersonagens = mestre ? fichasMestre.filter((p) => p.id !== eu?.id) : []
  function conversaCom(p) {
    return mestre
      ? conversas.find((c) => (c.contato_id === eu.id && c.remetente_personagem_id === p.id) || (c.contato_id === p.id && c.remetente_personagem_id === eu.id))
      : conversas.find((c) => c.contato_id === p.id && c.remetente_personagem_id === eu.id)
  }
  // abre uma conversa da lista, do lado certo
  function abrirConversa(c, o) {
    if (!mestre) return abrir(o, c, eu)
    if (c.contato_id === eu.id) return abrir(eu, c, o)
    return abrir(o, c, eu)
  }
  function iniciarCom(p) {
    setNovaAberta(false)
    const c = conversaCom(p)
    if (c) return abrirConversa(c, p)
    if (!mestre) return abrir(p, null, eu)
    // personagem do mestre com um Escolhido: o personagem é o contato (o jogador vê a conversa);
    // nos outros casos, quem começa escreve para o outro
    if (p.tipo === 'escolhido' && eu.tipo !== 'escolhido') abrir(eu, null, p)
    else abrir(p, null, eu)
  }

  // não lidas por personagem (para o mestre ver quem tem mensagem esperando)
  const naoLidasPorPersonagem = {}
  for (const c of conversas) {
    // conversa entre personagens do próprio mestre não gera aviso
    if (!geraAviso(c)) continue
    naoLidasPorPersonagem[c.contato_id] = (naoLidasPorPersonagem[c.contato_id] || 0) + (naoLidas[c.id]?.mestre || 0)
  }

  const naoLidasOutros = Object.entries(naoLidasPorPersonagem).reduce((s, [id, n]) => s + (id !== eu?.id ? n : 0), 0)
  // número no ícone do Sussurro na tela inicial: não lidas de quem estou usando (+ dos outros personagens, no mestre)
  const naoLidasTotal = !eu ? 0 : listaConversas.reduce((t, { c }) => {
    const lado = ladoDe(config.modo, eu.id, c.contato_id)
    return t + (mestre && !(geraAviso(c) && lado === 'contato') ? 0 : (naoLidas[c.id]?.[ladoVisto(lado)] || 0))
  }, 0) + (mestre ? naoLidasOutros : 0)

  // conversa aberta com os horários de leitura mais recentes (a lista é atualizada em tempo real)
  const conversaAtual = aberta?.conversa ? (conversas.find((c) => c.id === aberta.conversa.id) || aberta.conversa) : null
  // minha mensagem foi lida se o outro lado abriu a conversa depois dela
  const lida = (m) => {
    if (!conversaAtual) return false
    const vistoOutro = meuLado === 'contato' ? conversaAtual.visto_jogador_em : conversaAtual.visto_mestre_em
    return Boolean(vistoOutro) && vistoOutro >= m.created_at
  }
  // o relógio do topo do celular segue a hora do jogo: da conversa aberta ou, fora dela, da última conversa aberta
  const conversaRelogio = aberta
    ? conversaAtual
    : (conversas.find((c) => c.id === ultimaAbertaId) || conversas[0] || null)
  // hora do celular da história (o mestre muda pelo relógio da tela inicial); null = hora real
  const relogioHistoria = historia?.relogio_ajuste_seg ?? null
  // no topo: a conversa aberta com hora própria manda; senão, a da história; senão, como antes
  const ajusteStatus = aberta && appAberto === 'sussurro' && conversaAtual?.relogio_modo === 'personalizado'
    ? conversaAtual.relogio_ajuste_seg || 0
    : relogioHistoria ?? (conversaRelogio?.relogio_modo === 'personalizado' ? conversaRelogio.relogio_ajuste_seg || 0 : 0)
  async function salvarRelogioHistoria(seg) {
    const { error } = await supabase.from('cronicas').update({ relogio_ajuste_seg: seg }).eq('id', historia.id)
    if (!error) setHistorias((hs) => hs.map((h) => (h.id === historia.id ? { ...h, relogio_ajuste_seg: seg } : h)))
  }
  const fotosConversa = mensagens.filter((m) => m.imagem_url && !m.apagada).slice().reverse()

  const minhaMensagem = (m) => m.lado === meuLado
  const outro = aberta ? (meuLado === 'contato' ? aberta.remetente : aberta.contato) : null

  if (historias === null) return <Carregando />

  return (
    <div className="container">
      <header className="pagina-topo" style={{ paddingBottom: 24 }}>
        <div className="sobretitulo"><Estrela tamanho={12} /> Só para admins</div>
        <h1>Celular</h1>
        <p>Mande mensagens aos personagens de Neveris pelo {NOME_APP}. O mestre responde do outro lado, como o personagem.</p>
      </header>

      {!pronto ? (
        <div style={{ paddingBottom: 90 }}>
          <Entrada config={config} setConfig={setConfig} historias={historias} />
        </div>
      ) : (
        <div className="celular-layout so-celular">

          {/* ---------- o celular ---------- */}
          <div className="celular">
            <div className="celular-tela">
              <div className="celular-status">
                <Relogio ajusteSeg={ajusteStatus} />
                <span className="celular-entalhe" />
                <span className="celular-icones">●●●● 5G ▮</span>
              </div>

              {appAberto === null ? (
                <TelaInicial apps={appsNaTela} abrir={setAppAberto}
                  avisos={{ sussurro: naoLidasTotal }}
                  ajusteSeg={relogioHistoria} podeAjustar={mestre} salvarRelogio={salvarRelogioHistoria}
                  quem={{
                    eu, historia, mestre, nomeDe: nomeChat, apelidos,
                    personas: mestre ? [...fichasJogador, ...fichasMestre] : fichasJogador,
                    avisosPor: naoLidasPorPersonagem, outrosAvisos: mestre ? naoLidasOutros : 0,
                    escolher: (id) => setConfig({ ...config, euId: id }),
                    trocarHistoria: () => setConfig({ ...config, historiaId: null, euId: null }),
                    sair: () => setConfig(CONFIG_VAZIA),
                  }} />
              ) : appAberto === 'corvo' ? (
                <AppCorvo historia={historia} eu={eu} nomeDe={nomeChat} mestre={mestre} />
              ) : !aberta ? (
                <div className="app">
                  <div className="app-topo">
                    <button className="foto-perfil" onClick={abrirPerfil} aria-label="Abrir o perfil" title="Perfil">
                      <Avatar p={eu} tamanho={40} />
                      {mestre && naoLidasOutros > 0 && <span className="app-badge foto-aviso">{naoLidasOutros}</span>}
                    </button>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong>{NOME_APP}</strong>
                      <small>{nomeChat(eu)}{mestre && apelidos[eu.id] ? ` · ${eu.nome}` : ''}</small>
                    </div>
                    <Estrela tamanho={18} />
                  </div>
                  <div className="app-busca">
                    <input placeholder={mestre ? 'Buscar conversa' : 'Buscar contato'} value={busca} onChange={(e) => setBusca(e.target.value)} />
                  </div>

                  <div className="app-lista">
                    {listaConversas.length === 0 && (
                      <div className="app-vazio">
                        {mestre ? `Nenhuma conversa de ${nomeChat(eu)} ainda.` : 'Nenhuma conversa ainda.'}<br />
                        Toque no <strong>+</strong> para mandar a primeira mensagem.
                      </div>
                    )}
                    {listaConversas.map(({ c, outro: o }) => {
                      const ult = c.mensagens?.[0]
                      const meuLadoAqui = ladoDe(config.modo, eu.id, c.contato_id)
                      const n = mestre && !(geraAviso(c) && meuLadoAqui === 'contato') ? 0 : naoLidas[c.id]?.[ladoVisto(meuLadoAqui)]
                      const entrePersonagens = mestre && o.tipo !== 'escolhido'
                      return (
                        <button key={c.id} className="app-item" onClick={() => abrirConversa(c, o)}>
                          <Avatar p={o} />
                          <span className="app-item-texto">
                            <strong>{nomeChat(o)}</strong>
                            {mestre && (apelidos[o.id] || entrePersonagens) && <small className="nome-real">{apelidos[o.id] ? o.nome : ''}{apelidos[o.id] && entrePersonagens ? ' · ' : ''}{entrePersonagens ? 'seu personagem' : ''}</small>}
                            {estaDigitando(c.id)
                              ? <small className="digitando-txt">digitando…</small>
                              : <small className={ult?.apagada ? 'previa-apagada' : ''}>{ult ? `${ult.lado === meuLadoAqui ? 'Você: ' : ''}${ult.apagada ? 'Mensagem apagada' : ult.texto || 'Foto'}` : '—'}</small>}
                          </span>
                          <span className="app-item-meta">
                            {ult && <small>{hora(quando(ult))}</small>}
                            {n > 0 && <span className="app-badge">{n}</span>}
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <button className="app-mais" onClick={() => setNovaAberta(true)} aria-label={mestre ? 'Mandar mensagem a um Escolhido ou a outro personagem' : 'Mandar mensagem a um personagem'}>+</button>

                  {novaAberta && (
                    <div className="app-folha" role="dialog" aria-label="Nova mensagem">
                      <div className="app-folha-topo">
                        <strong>Nova mensagem</strong>
                        <button onClick={() => setNovaAberta(false)} aria-label="Fechar">✕</button>
                      </div>
                      <small className="app-folha-dica">{mestre ? `Com quem ${nomeChat(eu)} vai conversar?` : 'Escolha um personagem'}</small>
                      <div className="app-folha-lista">
                        {mestre && <span className="app-folha-grupo">Escolhidos</span>}
                        {opcoesNova.length === 0 && (
                          <div className="app-vazio">{mestre ? 'Nenhum outro Escolhido vinculado a esta história.' : 'Nenhum personagem vinculado a esta história.'}</div>
                        )}
                        {[...opcoesNova, ...(mestre ? [{ grupo: true, id: '__grupo' }] : []), ...outrosPersonagens].map((p) => p.grupo ? (
                          <span key={p.id} className="app-folha-grupo">
                            Personagens
                            {outrosPersonagens.length === 0 && <small>Nenhum outro personagem vinculado a esta história.</small>}
                          </span>
                        ) : (
                          <button key={p.id} className="app-item" onClick={() => iniciarCom(p)}>
                            <Avatar p={p} />
                            <span className="app-item-texto">
                              <strong>{nomeChat(p)}</strong>
                              <small>{mestre && apelidos[p.id] ? `${p.nome} · ` : ''}{conversaCom(p) ? 'Abrir conversa' : (p.epiteto || 'Nova conversa')}</small>
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {perfilAberto && fotoAmpliada && eu.imagem_url && (
                    <div className="foto-cheia" role="dialog" aria-label={`Foto de ${nomeChat(eu)}`} onClick={() => setFotoAmpliada(false)}>
                      <div className="foto-cheia-topo">
                        <strong>{nomeChat(eu)}</strong>
                        <button onClick={() => setFotoAmpliada(false)} aria-label="Fechar a foto">✕</button>
                      </div>
                      <img src={eu.imagem_url} alt={nomeChat(eu)} />
                    </div>
                  )}

                  {perfilAberto && (
                    <div className="app-folha perfil-cel" role="dialog" aria-label="Perfil">
                      <div className="app-folha-topo">
                        <strong>Perfil</strong>
                        <button onClick={() => { setPerfilAberto(false); setFotoAmpliada(false) }} aria-label="Fechar">✕</button>
                      </div>
                      <div className="perfil-cel-corpo">
                        {eu.imagem_url ? (
                          <button className="foto-ampliar" onClick={() => setFotoAmpliada(true)} aria-label="Ver a foto ampliada">
                            <Avatar p={eu} tamanho={112} />
                          </button>
                        ) : <Avatar p={eu} tamanho={112} />}
                        <strong className="perfil-cel-nome">{nomeChat(eu)}</strong>
                        <small>{mestre ? 'Mestre · ' : ''}{eu.nome} · {historia.titulo}</small>

                        <form className="perfil-cel-form" onSubmit={salvarApelido}>
                          <label htmlFor="apelido">Apelido no {NOME_APP}</label>
                          <input id="apelido" maxLength={40} value={apelidoEdit} placeholder={eu.nome}
                            onChange={(e) => { setApelidoEdit(e.target.value); setMsgPerfil('') }} />
                          <small>{mestre ? `É o nome que os jogadores veem nas mensagens de ${eu.nome}.` : 'É o nome que os outros veem nas suas mensagens.'}</small>
                          <button className="botao pequeno" disabled={salvandoApelido || apelidoEdit.trim() === (apelidos[eu.id] || '')}>
                            {salvandoApelido ? 'Salvando…' : 'Salvar apelido'}
                          </button>
                          {msgPerfil && <small className="perfil-cel-msg">{msgPerfil}</small>}
                        </form>

                        {mestre && personasMestre.length > 1 && (
                          <div className="perfil-cel-personas">
                            <span className="rotulo-mini">Responder como</span>
                            {[...fichasJogador, ...fichasMestre].map((p) => (
                              <button key={p.id} className={`persona ${p.id === eu.id ? 'ativa' : ''}`}
                                onClick={() => { setConfig({ ...config, euId: p.id }) }}>
                                <Avatar p={p} tamanho={30} />
                                <span className="persona-nome">{nomeChat(p)}{apelidos[p.id] && <small> · {p.nome}</small>}{p.tipo === 'escolhido' && <small className="persona-tipo"> · Escolhido</small>}</span>
                                {naoLidasPorPersonagem[p.id] > 0 && <span className="app-badge">{naoLidasPorPersonagem[p.id]}</span>}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="perfil-cel-opcoes">
                          <button onClick={() => setConfig({ ...config, euId: null })}>{mestre ? 'Trocar personagem' : 'Trocar Escolhido'}</button>
                          <button onClick={() => setConfig({ ...config, historiaId: null, euId: null })}>Trocar história</button>
                          <button className="sair" onClick={() => setConfig(CONFIG_VAZIA)}>Sair do celular</button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="app chat">
                  <div className="app-topo chat-topo">
                    <button className="chat-voltar" onClick={() => { setAberta(null); carregarConversas() }} aria-label="Voltar">‹</button>
                    <button className="chat-quem" onClick={() => setPerfilOutro(true)} aria-label={`Ver o perfil de ${nomeChat(outro)}`}>
                      <Avatar p={outro} tamanho={36} />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <strong>{nomeChat(outro)}</strong>
                        {conversaAtual && estaDigitando(conversaAtual.id)
                          ? <small className="digitando-txt">digitando…</small>
                          : <small>{mestre ? `${apelidos[outro?.id] ? outro.nome + ' · ' : ''}você responde como ${nomeChat(eu)}` : 'toque para ver o perfil'}</small>}
                      </span>
                    </button>
                    {mestre && (
                      <button className={`chat-relogio ${conversaAtual?.relogio_modo === 'personalizado' ? 'ativo' : ''}`} onClick={abrirRelogio}
                        aria-label="Data e hora da conversa" title="Data e hora da conversa">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2.5M5 4 2.5 6.5M19 4l2.5 2.5" />
                        </svg>
                      </button>
                    )}
                    {aberta.conversa && (
                      <button className="chat-apagar" onClick={apagarConversa}
                        aria-label={mestre ? 'Apagar conversa para os dois lados' : 'Apagar conversa do seu celular'}
                        title={mestre ? 'Apagar conversa (para os dois lados)' : 'Apagar conversa (só do seu celular)'}>🗑</button>
                    )}
                  </div>

                  <div className="chat-mensagens" ref={listaMsgs}>
                    {mensagens.length === 0 && (
                      <div className="app-vazio">{mestre ? `Escreva para ${nomeChat(aberta.remetente)} como ${nomeChat(eu)}.` : `Diga oi para ${nomeChat(aberta.contato)}.`}</div>
                    )}
                    {mensagens.map((m, i) => {
                      const novoDia = i === 0 || new Date(quando(m)).toDateString() !== new Date(quando(mensagens[i - 1])).toDateString()
                      return (
                        <div key={m.id} style={{ display: 'contents' }}>
                          {novoDia && <div className="chat-dia">{new Date(quando(m)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: new Date(quando(m)).getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined })}</div>}
                          <div
                            data-msg={m.id}
                            className={`bolha ${minhaMensagem(m) ? 'minha' : 'dele'} ${m.apagada ? 'apagada' : ''} ${m.imagem_url ? 'com-foto' : ''} ${selecionada === m.id ? 'selecionada' : ''} ${destaque === m.id ? 'destaque' : ''} ${Object.keys(m.reacoes || {}).length ? 'com-reacao' : ''}`}
                            onClick={() => { if (!m.apagada) setSelecionada((x) => (x === m.id ? null : m.id)) }}
                          >
                            {!m.apagada && m.responde_a && (() => {
                              const o = mensagens.find((x) => x.id === m.responde_a)
                              return (
                                <button type="button" className="bolha-citacao" onClick={(e) => { e.stopPropagation(); if (o) irParaMensagem(o.id) }}>
                                  <strong>{o ? (minhaMensagem(o) ? 'Você' : nomeChat(outro)) : 'Mensagem'}</strong>
                                  <span>{!o ? 'Mensagem anterior' : o.apagada ? 'Mensagem apagada' : o.texto || '📷 Foto'}</span>
                                </button>
                              )
                            })()}
                            {m.apagada ? (
                              <span className="texto-apagada">Mensagem apagada</span>
                            ) : (
                              <>
                                {m.imagem_url && (
                                  <img className="bolha-foto" src={m.imagem_url} alt="Foto enviada" loading="lazy"
                                    onClick={(e) => { e.stopPropagation(); setFotoVer({ url: m.imagem_url, titulo: minhaMensagem(m) ? 'Você' : nomeChat(outro) }) }} />
                                )}
                                {m.texto && <span>{m.texto}</span>}
                              </>
                            )}
                            <small className="bolha-meta">
                              {m.editada_em && !m.apagada && <span className="editada">editada</span>}
                              {new Date(quando(m)).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                              {minhaMensagem(m) && !m.apagada && (
                                lida(m)
                                  ? <span className="visto lido" title="Lida" aria-label="Lida">✓✓</span>
                                  : <span className="visto" title="Enviada" aria-label="Enviada">✓</span>
                              )}
                            </small>
                          </div>
                          {!m.apagada && Object.keys(m.reacoes || {}).length > 0 && (
                            <div className={`bolha-reacoes ${minhaMensagem(m) ? 'minha' : 'dele'}`}
                              aria-label={`Reações: ${Object.values(m.reacoes).join(' ')}`}>
                              {Object.entries(m.reacoes).map(([lado, emoji]) => (
                                <span key={lado} title={lado === meuLado ? 'Sua reação' : `Reação de ${nomeChat(outro)}`}>{emoji}</span>
                              ))}
                            </div>
                          )}
                          {selecionada === m.id && (
                            <div className={`bolha-acoes ${minhaMensagem(m) ? 'minha' : 'dele'}`}>
                              <div className="reagir-linha" role="group" aria-label="Reagir">
                                {REACOES.map((emoji) => (
                                  <button key={emoji} className={m.reacoes?.[meuLado] === emoji ? 'escolhida' : ''}
                                    onClick={() => reagir(m, emoji)} aria-label={`Reagir com ${emoji}`}>{emoji}</button>
                                ))}
                              </div>
                              <div className="acoes-linha">
                                <button onClick={() => comecarResposta(m)}>Responder</button>
                                {minhaMensagem(m) && <button onClick={() => comecarEdicao(m)}>Editar</button>}
                                {minhaMensagem(m) && <button className="perigo" onClick={() => apagarMensagem(m)}>Apagar</button>}
                                <button onClick={() => setSelecionada(null)}>Cancelar</button>
                              </div>
                            </div>
                          )}
                        </div>
                      )
                    })}
                    {conversaAtual && estaDigitando(conversaAtual.id) && (
                      <div className="bolha dele digitando" aria-label={`${nomeChat(outro)} está digitando`}><i /><i /><i /></div>
                    )}
                    <div ref={fim} />
                  </div>

                  {erro && <div className="chat-erro">{erro}</div>}
                  {fotoPendente && (
                    <div className="foto-pendente">
                      <img src={fotoPendente.previa} alt="Foto escolhida" />
                      <span>{enviando ? 'Enviando foto…' : 'Foto pronta. Escreva uma legenda se quiser.'}</span>
                      {!enviando && <button onClick={descartarFoto} aria-label="Tirar a foto">✕</button>}
                    </div>
                  )}
                  {(respondendo || editando) && (
                    <div className={`chat-contexto ${editando ? 'editando' : ''}`}>
                      <span>
                        <strong>{editando ? 'Editando mensagem' : (minhaMensagem(respondendo) ? 'Respondendo à sua mensagem' : `Respondendo a ${nomeChat(outro)}`)}</strong>
                        <small>{(editando || respondendo).texto || '📷 Foto'}</small>
                      </span>
                      <button type="button" onClick={() => (editando ? cancelarEdicao() : setRespondendo(null))} aria-label="Cancelar">✕</button>
                    </div>
                  )}
                  <form className="chat-envio" onSubmit={enviar}
                    onDragOver={(e) => { if (!editando) e.preventDefault() }}
                    onDrop={(e) => { const f = imagemDe(e.dataTransfer); if (f && !editando) { e.preventDefault(); prepararFoto(f) } }}>
                    <button type="button" className="chat-anexo" onClick={() => inputFoto.current?.click()} disabled={enviando || Boolean(editando)} aria-label="Mandar foto" title="Mandar foto">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="15" rx="3" /><circle cx="12" cy="12.5" r="3.5" /><path d="M8 5l1.5-2h5L16 5" />
                      </svg>
                    </button>
                    <input ref={inputFoto} type="file" accept="image/*" hidden onChange={escolherFoto} />
                    <textarea ref={campoTexto} rows={1} value={texto} placeholder={editando ? 'Editar mensagem' : fotoPendente ? 'Legenda (opcional)' : 'Mensagem'} aria-label="Mensagem"
                      onChange={(e) => { setTexto(e.target.value); if (!editando) avisarDigitando(e.target.value) }}
                      onPaste={colarFoto}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar() }
                        if (e.key === 'Escape') { if (editando) cancelarEdicao(); else setRespondendo(null) }
                      }} />
                    <button disabled={(editando ? (!texto.trim() && !editando.imagem_url) : (!texto.trim() && !fotoPendente)) || enviando}
                      aria-label={editando ? 'Salvar edição' : 'Enviar'}>{editando ? '✓' : '➤'}</button>
                  </form>

                  {relogioAberto && mestre && (
                    <div className="app-folha" role="dialog" aria-label="Data e hora da conversa">
                      <div className="app-folha-topo">
                        <strong>Data e hora</strong>
                        <button onClick={() => setRelogioAberto(false)} aria-label="Fechar">✕</button>
                      </div>
                      <form className="relogio-form" onSubmit={salvarRelogio}>
                        <small className="app-folha-dica">Vale para as próximas mensagens desta conversa. As que já foram mandadas mantêm a hora delas.</small>
                        <label className={`relogio-opcao ${relogioForm.modo === 'real' ? 'ativa' : ''}`}>
                          <input type="radio" name="modo" checked={relogioForm.modo === 'real'} onChange={() => setRelogioForm((f) => ({ ...f, modo: 'real' }))} />
                          <span><strong>Seguir data e hora atuais</strong><small>As mensagens usam a hora de agora, do mundo real.</small></span>
                        </label>
                        <label className={`relogio-opcao ${relogioForm.modo === 'personalizado' ? 'ativa' : ''}`}>
                          <input type="radio" name="modo" checked={relogioForm.modo === 'personalizado'} onChange={() => setRelogioForm((f) => ({ ...f, modo: 'personalizado' }))} />
                          <span><strong>Personalizar</strong><small>Você escolhe a data e a hora do jogo. O relógio continua andando a partir daí.</small></span>
                        </label>
                        {relogioForm.modo === 'personalizado' && (
                          <div className="relogio-campos">
                            <label>Data<input type="date" required value={relogioForm.data} onChange={(e) => setRelogioForm((f) => ({ ...f, data: e.target.value }))} /></label>
                            <label>Hora<input type="time" required value={relogioForm.hora} onChange={(e) => setRelogioForm((f) => ({ ...f, hora: e.target.value }))} /></label>
                          </div>
                        )}
                        <button className="botao" disabled={salvandoRelogio}>{salvandoRelogio ? 'Salvando…' : 'Salvar'}</button>
                      </form>
                    </div>
                  )}

                  {perfilOutro && outro && (
                    <div className="app-folha perfil-cel" role="dialog" aria-label={`Perfil de ${nomeChat(outro)}`}>
                      <div className="app-folha-topo">
                        <strong>Perfil</strong>
                        <button onClick={() => setPerfilOutro(false)} aria-label="Fechar">✕</button>
                      </div>
                      <div className="perfil-cel-corpo">
                        {outro.imagem_url ? (
                          <button className="foto-ampliar" onClick={() => setFotoVer({ url: outro.imagem_url, titulo: nomeChat(outro) })} aria-label="Ver a foto ampliada">
                            <Avatar p={outro} tamanho={112} />
                          </button>
                        ) : <Avatar p={outro} tamanho={112} />}
                        <strong className="perfil-cel-nome">{nomeChat(outro)}</strong>
                        {mestre && apelidos[outro.id] && <small>{outro.nome}</small>}
                        {outro.epiteto && <p className="perfil-cel-recado">{outro.epiteto}</p>}
                        <small>{outro.tipo === 'escolhido' ? 'Escolhido' : 'Personagem'} · {historia.titulo}</small>

                        <div className="galeria-cel">
                          <span className="rotulo-mini">Fotos da conversa {fotosConversa.length > 0 && `(${fotosConversa.length})`}</span>
                          {fotosConversa.length === 0 ? (
                            <small>Nenhuma foto nesta conversa ainda.</small>
                          ) : (
                            <div className="galeria-cel-grade">
                              {fotosConversa.map((m) => (
                                <button key={m.id} onClick={() => setFotoVer({ url: m.imagem_url, titulo: minhaMensagem(m) ? 'Você' : nomeChat(outro) })}
                                  aria-label={`Abrir foto de ${new Date(m.created_at).toLocaleDateString('pt-BR')}`}>
                                  <img src={m.imagem_url} alt="" loading="lazy" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        {outro.slug && (
                          <div className="perfil-cel-opcoes">
                            <a href={`#/personagem/${outro.slug}`} target="_blank" rel="noreferrer">Ver ficha completa</a>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {fotoVer && (
                    <div className="foto-cheia" role="dialog" aria-label="Foto" onClick={() => setFotoVer(null)}>
                      <div className="foto-cheia-topo">
                        <strong>{fotoVer.titulo}</strong>
                        <button onClick={() => setFotoVer(null)} aria-label="Fechar a foto">✕</button>
                      </div>
                      <img src={fotoVer.url} alt="" />
                    </div>
                  )}
                </div>
              )}
              {/* barra inferior: volta para a tela inicial */}
              <button className="celular-barra" onClick={() => setAppAberto(null)} aria-label="Tela inicial" title="Tela inicial" />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

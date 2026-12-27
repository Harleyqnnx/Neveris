import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useConsulta } from '../lib/dados'
import { Estrela } from './Icones'
import VisorMapa from './VisorMapa'

const EU = (globalThis.crypto?.randomUUID?.() || String(Math.random())).slice(0, 18)
const INTERVALO_AO_VIVO = 60 // ms entre movimentos enviados
const INTERVALO_SALVAR = 500 // ms até gravar a posição no banco

// Mapa compartilhado do Tabletop: o mestre escolhe e move; todos veem igual, ao vivo.
export default function MapaDaMesa({ admin }) {
  const { dados, carregando } = useConsulta((sb) =>
    sb.from('mapas').select('id, titulo, regiao, imagem_url').not('imagem_url', 'is', null).order('ordem').order('titulo'), [admin])
  const mapas = dados || []
  const [mapaId, setMapaId] = useState(null)
  const [vistaExterna, setVistaExterna] = useState(null)
  const [erro, setErro] = useState('')
  // reduzido só neste aparelho, até expandir de novo
  const [reduzido, setReduzidoBruto] = useState(() => { try { return localStorage.getItem('neveris-mapa-reduzido') === '1' } catch { return false } })
  const setReduzido = (v) => { setReduzidoBruto(v); try { localStorage.setItem('neveris-mapa-reduzido', v ? '1' : '0') } catch { /* sem armazenamento */ } }
  const canal = useRef(null)
  const ultimoEnvio = useRef(0)
  const pendente = useRef(null)
  const timerEnvio = useRef(null)
  const timerSalvar = useRef(null)
  const mapaIdRef = useRef(null)
  mapaIdRef.current = mapaId

  useEffect(() => {
    if (!supabase) return
    supabase.from('mapa_mesa').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
      if (!data) return
      setMapaId(data.mapa_id)
      setVistaExterna({ escala: data.escala, nx: data.x, ny: data.y })
    })
    const c = supabase.channel('mapa-mesa-neveris', { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'vista' }, ({ payload }) => {
        if (!payload) return
        if (payload.mapa_id !== mapaIdRef.current) setMapaId(payload.mapa_id)
        setVistaExterna({ escala: payload.escala, nx: payload.nx, ny: payload.ny })
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mapa_mesa' }, ({ new: n }) => {
        if (!n || n.autor === EU) return
        setMapaId(n.mapa_id)
        setVistaExterna({ escala: n.escala, nx: n.x, ny: n.y })
      })
      .subscribe()
    canal.current = c
    return () => { supabase.removeChannel(c); clearTimeout(timerEnvio.current); clearTimeout(timerSalvar.current) }
  }, [])

  function salvar(id, v) {
    clearTimeout(timerSalvar.current)
    timerSalvar.current = setTimeout(async () => {
      const { error } = await supabase.from('mapa_mesa')
        .update({ mapa_id: id, escala: v.escala, x: v.nx, y: v.ny, autor: EU, updated_at: new Date().toISOString() }).eq('id', 1)
      setErro(error ? 'Não foi possível salvar a posição do mapa: ' + error.message : '')
    }, INTERVALO_SALVAR)
  }

  function enviarAgora() {
    timerEnvio.current = null
    const p = pendente.current
    if (!p) return
    pendente.current = null
    ultimoEnvio.current = Date.now()
    canal.current?.send({ type: 'broadcast', event: 'vista', payload: p })
  }

  // o mestre mexeu: manda para todos (no máximo a cada 60 ms) e guarda para quem chegar depois
  function aoMover(v) {
    const id = mapaIdRef.current || mapas[0]?.id || null
    pendente.current = { mapa_id: id, escala: v.escala, nx: v.nx, ny: v.ny }
    const espera = INTERVALO_AO_VIVO - (Date.now() - ultimoEnvio.current)
    if (espera <= 0) enviarAgora()
    else if (!timerEnvio.current) timerEnvio.current = setTimeout(enviarAgora, espera)
    salvar(id, v)
  }

  function escolher(id) {
    const v = { escala: 1, nx: 0, ny: 0 }
    setMapaId(id)
    setVistaExterna(v)
    pendente.current = { mapa_id: id, ...v }
    enviarAgora()
    salvar(id, v)
  }

  const atual = mapas.find((m) => m.id === mapaId) || mapas[0]

  return (
    <>
      <h2 className="tabletop-secao mapa-titulo"><Estrela tamanho={14} /> Mapa
        {!reduzido && atual && <button className="mapa-reduzir" onClick={() => setReduzido(true)} title="Reduzir o mapa (só para você)">Reduzir</button>}
      </h2>
      {reduzido ? (
        <button className="mapa-reduzido" onClick={() => setReduzido(false)} title="Expandir o mapa">
          {atual?.imagem_url && <img src={atual.imagem_url} alt="" />}
          <span className="mapa-reduzido-texto">
            <strong>{atual ? atual.titulo : 'Nenhum mapa'}</strong>
            <small>{atual?.regiao || 'Mapa reduzido'}</small>
          </span>
          <span className="mapa-reduzido-acao">Expandir mapa</span>
        </button>
      ) : (
      <section className="tabletop-mapas" aria-label="Mapa">
        {admin && mapas.length > 0 && (
          <div className="tabletop-mapas-escolha" role="group" aria-label="Escolher o mapa mostrado para todos">
            {mapas.map((m) => (
              <button key={m.id} aria-pressed={m.id === atual?.id} onClick={() => escolher(m.id)} title={`Mostrar "${m.titulo}" para todos`}>
                <img src={m.imagem_url} alt="" loading="lazy" /> {m.titulo}
              </button>
            ))}
            <Link to="/admin/mapa/novo" className="tabletop-mapa-novo" title="Adicionar um mapa">+ Novo mapa</Link>
          </div>
        )}
        {!admin && atual && <p className="tabletop-mapa-nome">{atual.titulo}{atual.regiao ? ` · ${atual.regiao}` : ''}</p>}
        {erro && <p className="trilha-erro">{erro}</p>}
        {atual ? (
          <VisorMapa
            key={atual.id} src={atual.imagem_url} alt={atual.titulo}
            vistaExterna={vistaExterna}
            onMover={admin ? aoMover : undefined}
            somenteLeitura={!admin}
          />
        ) : (
          <div className="tabletop-mapa-vazio">
            <p>{carregando ? 'Carregando mapas…' : 'Nenhum mapa com imagem ainda.'}</p>
            {!carregando && admin && <Link to="/admin/mapa/novo" className="botao pequeno">+ Adicionar um mapa</Link>}
            {!carregando && !admin && <small>Quando o mestre adicionar um mapa, ele aparece aqui.</small>}
          </div>
        )}
      </section>
      )}
    </>
  )
}

import { useCallback, useEffect, useRef, useState } from 'react'

const MIN = 1
const MAX = 8

// Mostra uma imagem de mapa com zoom (roda do mouse, pinça, botões) e arraste.
// A posição é guardada em frações do tamanho da imagem ({ escala, nx, ny }),
// então a mesma vista serve para telas de tamanhos diferentes.
// - vistaExterna: quando muda, o visor vai para essa vista (mapa compartilhado)
// - onMover: chamado quando a pessoa mexe no mapa
// - somenteLeitura: a pessoa só acompanha, não mexe
export default function VisorMapa({ src, alt, vistaExterna, onMover, somenteLeitura = false, aviso }) {
  const caixa = useRef(null)
  const imagem = useRef(null)
  const [vista, setVista] = useState({ escala: 1, nx: 0, ny: 0 })
  const [tam, setTam] = useState({ cw: 0, ch: 0, iw: 0, ih: 0 })
  const [natural, setNatural] = useState(null) // tamanho original da imagem
  const naturalRef = useRef(null)
  naturalRef.current = natural
  const tamRef = useRef(tam)
  const ponteiros = useRef(new Map())
  const pinca = useRef(null)
  const local = useRef(false)
  const leitura = useRef(somenteLeitura)
  const [telaCheia, setTelaCheia] = useState(false)
  tamRef.current = tam
  leitura.current = somenteLeitura

  // mede a caixa e o tamanho em que a imagem inteira aparece dentro dela (sem o zoom)
  const medir = useCallback(() => {
    const c = caixa.current, n = naturalRef.current
    if (!c) return
    const cw = c.clientWidth, ch = c.clientHeight
    if (!n) { setTam({ cw, ch, iw: cw, ih: ch }); return }
    const k = Math.min(cw / n.w, ch / n.h)
    setTam({ cw, ch, iw: n.w * k, ih: n.h * k })
  }, [])
  useEffect(() => {
    medir()
    const ro = new ResizeObserver(medir)
    if (caixa.current) ro.observe(caixa.current)
    return () => ro.disconnect()
  }, [medir])
  useEffect(() => { medir() }, [natural, medir])

  // impede que o mapa saia totalmente da área visível
  const limitar = useCallback((v) => {
    const { cw, ch, iw, ih } = tamRef.current
    if (!iw || !ih) return v
    const maxX = (cw * (v.escala - 1)) / 2 / iw
    const maxY = (ch * (v.escala - 1)) / 2 / ih
    return { escala: v.escala, nx: Math.max(-maxX, Math.min(maxX, v.nx)), ny: Math.max(-maxY, Math.min(maxY, v.ny)) }
  }, [])

  const mudar = useCallback((fn) => {
    if (leitura.current) return
    local.current = true
    setVista((v) => limitar(fn(v)))
  }, [limitar])

  // zoom mantendo fixo o ponto (px, py), medido em pixels a partir do centro da caixa
  const zoomEm = useCallback((fator, px = 0, py = 0) => {
    mudar((v) => {
      const { iw, ih } = tamRef.current
      const escala = Math.max(MIN, Math.min(MAX, v.escala * fator))
      const k = escala / v.escala
      const x = v.nx * iw, y = v.ny * ih
      return { escala, nx: iw ? (px - (px - x) * k) / iw : 0, ny: ih ? (py - (py - y) * k) / ih : 0 }
    })
  }, [mudar])

  // avisa quem está de fora quando a própria pessoa mexeu
  useEffect(() => {
    if (!local.current) return
    local.current = false
    onMover?.(vista)
  }, [vista]) // eslint-disable-line react-hooks/exhaustive-deps

  // segue a vista que veio de fora
  useEffect(() => {
    if (!vistaExterna) return
    setVista({ escala: vistaExterna.escala || 1, nx: vistaExterna.nx || 0, ny: vistaExterna.ny || 0 })
  }, [vistaExterna])

  const pontoRelativo = (e) => {
    const r = caixa.current.getBoundingClientRect()
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]
  }

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const roda = (e) => {
      if (leitura.current) return
      e.preventDefault()
      const [px, py] = pontoRelativo(e)
      zoomEm(e.deltaY < 0 ? 1.15 : 1 / 1.15, px, py)
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [zoomEm])

  useEffect(() => {
    const aoMudar = () => setTelaCheia(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', aoMudar)
    return () => document.removeEventListener('fullscreenchange', aoMudar)
  }, [])

  function baixo(e) {
    if (leitura.current) return
    caixa.current.setPointerCapture(e.pointerId)
    ponteiros.current.set(e.pointerId, [e.clientX, e.clientY])
    if (ponteiros.current.size === 2) {
      const [[ax, ay], [bx, by]] = [...ponteiros.current.values()]
      pinca.current = Math.hypot(ax - bx, ay - by)
    }
  }

  function mover(e) {
    const antes = ponteiros.current.get(e.pointerId)
    if (!antes) return
    ponteiros.current.set(e.pointerId, [e.clientX, e.clientY])
    if (ponteiros.current.size === 2) {
      const [[ax, ay], [bx, by]] = [...ponteiros.current.values()]
      const dist = Math.hypot(ax - bx, ay - by)
      if (pinca.current) {
        const r = caixa.current.getBoundingClientRect()
        zoomEm(dist / pinca.current, (ax + bx) / 2 - r.left - r.width / 2, (ay + by) / 2 - r.top - r.height / 2)
      }
      pinca.current = dist
    } else {
      const dx = e.clientX - antes[0]
      const dy = e.clientY - antes[1]
      const { iw, ih } = tamRef.current
      if (iw && ih) mudar((v) => ({ ...v, nx: v.nx + dx / iw, ny: v.ny + dy / ih }))
    }
  }

  function cima(e) {
    ponteiros.current.delete(e.pointerId)
    if (ponteiros.current.size < 2) pinca.current = null
  }

  function alternarTelaCheia() {
    const alvo = caixa.current?.parentElement
    if (!document.fullscreenElement) alvo?.requestFullscreen?.()
    else document.exitFullscreen?.()
  }

  const x = vista.nx * tam.iw, y = vista.ny * tam.ih
  return (
    <div className={`visor-mapa ${telaCheia ? 'cheio' : ''} ${somenteLeitura ? 'seguindo' : ''}`}>
      <div
        ref={caixa}
        className={`visor-area ${vista.escala > 1 && !somenteLeitura ? 'arrastavel' : ''}`}
        style={natural && !telaCheia ? { aspectRatio: `${natural.w} / ${natural.h}` } : undefined}
        onPointerDown={baixo} onPointerMove={mover} onPointerUp={cima} onPointerCancel={cima}
        onDoubleClick={(e) => { if (leitura.current) return; const [px, py] = pontoRelativo(e); zoomEm(2, px, py) }}
      >
        <img
          ref={imagem} src={src} alt={alt} draggable="false"
          onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })}
          style={{ transform: `translate(${x}px, ${y}px) scale(${vista.escala})` }}
        />
      </div>
      <div className="visor-controles">
        {!somenteLeitura && (
          <>
            <button onClick={() => zoomEm(1.4)} aria-label="Aproximar">+</button>
            <button onClick={() => zoomEm(1 / 1.4)} aria-label="Afastar">−</button>
            <button onClick={() => mudar(() => ({ escala: 1, nx: 0, ny: 0 }))} aria-label="Ver o mapa inteiro" title="Ver inteiro">⤢</button>
          </>
        )}
        {document.fullscreenEnabled && (
          <button onClick={alternarTelaCheia} aria-label={telaCheia ? 'Sair da tela cheia' : 'Tela cheia'} title="Tela cheia">⛶</button>
        )}
      </div>
      <span className="visor-dica">{aviso || 'Role ou use a pinça para aproximar · arraste para mover'}</span>
    </div>
  )
}

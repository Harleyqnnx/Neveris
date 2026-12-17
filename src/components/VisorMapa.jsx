import { useCallback, useEffect, useRef, useState } from 'react'

const MIN = 1
const MAX = 8

// Mostra uma imagem de mapa com zoom (roda do mouse, pinça, botões) e arraste.
export default function VisorMapa({ src, alt }) {
  const caixa = useRef(null)
  const [vista, setVista] = useState({ escala: 1, x: 0, y: 0 })
  const ponteiros = useRef(new Map())
  const pinca = useRef(null)
  const [telaCheia, setTelaCheia] = useState(false)

  // impede que o mapa saia totalmente da área visível
  const limitar = useCallback((v) => {
    const el = caixa.current
    if (!el) return v
    const { width, height } = el.getBoundingClientRect()
    const maxX = (width * (v.escala - 1)) / 2
    const maxY = (height * (v.escala - 1)) / 2
    return { escala: v.escala, x: Math.max(-maxX, Math.min(maxX, v.x)), y: Math.max(-maxY, Math.min(maxY, v.y)) }
  }, [])

  // zoom mantendo fixo o ponto (px, py), medido a partir do centro da caixa
  const zoomEm = useCallback((fator, px = 0, py = 0) => {
    setVista((v) => {
      const escala = Math.max(MIN, Math.min(MAX, v.escala * fator))
      const k = escala / v.escala
      return limitar({ escala, x: px - (px - v.x) * k, y: py - (py - v.y) * k })
    })
  }, [limitar])

  const pontoRelativo = (e) => {
    const r = caixa.current.getBoundingClientRect()
    return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]
  }

  useEffect(() => {
    const el = caixa.current
    if (!el) return
    const roda = (e) => {
      e.preventDefault()
      const [px, py] = pontoRelativo(e)
      zoomEm(e.deltaY < 0 ? 1.15 : 1 / 1.15, px, py)
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [zoomEm])

  useEffect(() => {
    const aoMudar = () => { setTelaCheia(Boolean(document.fullscreenElement)); setVista({ escala: 1, x: 0, y: 0 }) }
    document.addEventListener('fullscreenchange', aoMudar)
    return () => document.removeEventListener('fullscreenchange', aoMudar)
  }, [])

  function baixo(e) {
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
      setVista((v) => limitar({ ...v, x: v.x + dx, y: v.y + dy }))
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

  return (
    <div className={`visor-mapa ${telaCheia ? 'cheio' : ''}`}>
      <div
        ref={caixa}
        className={`visor-area ${vista.escala > 1 ? 'arrastavel' : ''}`}
        onPointerDown={baixo} onPointerMove={mover} onPointerUp={cima} onPointerCancel={cima}
        onDoubleClick={(e) => { const [px, py] = pontoRelativo(e); zoomEm(2, px, py) }}
      >
        <img
          src={src} alt={alt} draggable="false"
          style={{ transform: `translate(${vista.x}px, ${vista.y}px) scale(${vista.escala})` }}
        />
      </div>
      <div className="visor-controles">
        <button onClick={() => zoomEm(1.4)} aria-label="Aproximar">+</button>
        <button onClick={() => zoomEm(1 / 1.4)} aria-label="Afastar">−</button>
        <button onClick={() => setVista({ escala: 1, x: 0, y: 0 })} aria-label="Ver o mapa inteiro" title="Ver inteiro">⤢</button>
        {document.fullscreenEnabled && (
          <button onClick={alternarTelaCheia} aria-label={telaCheia ? 'Sair da tela cheia' : 'Tela cheia'} title="Tela cheia">⛶</button>
        )}
      </div>
      <span className="visor-dica">Role ou use a pinça para aproximar · arraste para mover</span>
    </div>
  )
}

import { Children, useLayoutEffect, useRef, useState } from 'react'

// Grade em mosaico (como num bloco de notas): cada cartão tem a própria altura
// e entra na coluna mais curta, sem deixar buracos. A ordem segue da esquerda para a direita.
// Os cartões ficam sempre no mesmo lugar do DOM (só a posição muda), para as imagens não recarregarem.
export default function Mosaico({ children, larguraMin = 320, espaco = 22, className = '' }) {
  const itens = Children.toArray(children)
  const caixa = useRef(null)
  const refs = useRef({})
  const [largura, setLargura] = useState(0)
  const [alturas, setAlturas] = useState({})

  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => {
      setLargura((w) => (w === el.clientWidth ? w : el.clientWidth))
      setAlturas((ant) => {
        let mudou = false
        const novas = {}
        for (const [k, r] of Object.entries(refs.current)) {
          if (!r) continue
          novas[k] = r.offsetHeight
          if (ant[k] !== novas[k]) mudou = true
        }
        if (Object.keys(ant).length !== Object.keys(novas).length) mudou = true
        return mudou ? novas : ant
      })
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    Object.values(refs.current).forEach((r) => r && ro.observe(r))
    return () => ro.disconnect()
  }, [itens.map((i) => i.key).join('|'), larguraMin, espaco])

  const colunas = Math.max(1, Math.floor((largura + espaco) / (larguraMin + espaco)))
  const larguraCol = largura ? (largura - espaco * (colunas - 1)) / colunas : 0
  const soma = Array(colunas).fill(0)
  const pos = itens.map((item) => {
    let c = 0
    for (let k = 1; k < colunas; k++) if (soma[k] < soma[c] - 1) c = k
    const p = { left: c * (larguraCol + espaco), top: soma[c] }
    soma[c] += (alturas[item.key] || 0) + espaco
    return p
  })

  return (
    <div ref={caixa} className={`mosaico ${className}`} style={{ height: Math.max(0, Math.max(...soma) - espaco) }}>
      {itens.map((item, i) => (
        <div key={item.key} className="mosaico-item" ref={(el) => { if (el) refs.current[item.key] = el; else delete refs.current[item.key] }}
          style={{ width: larguraCol || '100%', transform: `translate(${pos[i].left}px, ${pos[i].top}px)` }}>
          {item}
        </div>
      ))}
    </div>
  )
}

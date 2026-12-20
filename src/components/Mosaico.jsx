import { Children, useLayoutEffect, useRef, useState } from 'react'

// Grade em mosaico (como num bloco de notas): cada cartão tem a própria altura
// e entra na coluna mais curta, sem deixar buracos. A ordem segue da esquerda para a direita.
export default function Mosaico({ children, larguraMin = 320, espaco = 22, className = '' }) {
  const itens = Children.toArray(children)
  const caixa = useRef(null)
  const refs = useRef([])
  const [colunas, setColunas] = useState(1)
  const [alturas, setAlturas] = useState([])

  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = () => {
      setColunas(Math.max(1, Math.floor((el.clientWidth + espaco) / (larguraMin + espaco))))
      setAlturas((ant) => {
        const novas = refs.current.slice(0, itens.length).map((r) => r?.offsetHeight || 0)
        return novas.length === ant.length && novas.every((h, i) => h === ant[i]) ? ant : novas
      })
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    refs.current.forEach((r) => r && ro.observe(r))
    return () => ro.disconnect()
  }) // a cada render: cartões que mudam de coluna são novos elementos e precisam ser observados

  // distribui: cada cartão vai para a coluna que está mais curta até ali
  const grupos = Array.from({ length: colunas }, () => [])
  const soma = Array(colunas).fill(0)
  itens.forEach((item, i) => {
    let c = 0
    for (let k = 1; k < colunas; k++) if (soma[k] < soma[c] - 1) c = k
    grupos[c].push(i)
    soma[c] += (alturas[i] || 300) + espaco
  })

  return (
    <div ref={caixa} className={`mosaico ${className}`} style={{ gap: espaco }}>
      {grupos.map((g, c) => (
        <div key={c} className="mosaico-coluna" style={{ gap: espaco }}>
          {g.map((i) => (
            <div key={itens[i].key ?? i} ref={(el) => { refs.current[i] = el }}>{itens[i]}</div>
          ))}
        </div>
      ))}
    </div>
  )
}

import { useEffect, useMemo, useRef, useState } from 'react'
import { Estrela } from '../components/Icones'

// Cada dia desde 18/10/2025 vira uma estrela. A conta segue sozinha, dia a dia.
// De tempos em tempos, parte das estrelas voa e desenha o número de dias como uma constelação.
const INICIO = new Date(2025, 9, 18) // 18 de outubro de 2025 (o mês começa em 0)

// tempos da constelação (ms)
const PRIMEIRA = 6000   // espera até a primeira constelação
const VOO = 2800        // as estrelas indo e voltando
const PARADA = 8000     // tempo que o número fica no céu
const INTERVALO = 22000 // espera entre uma constelação e a próxima

function diasDesdeInicio() {
  const hoje = new Date()
  const a = Date.UTC(INICIO.getFullYear(), INICIO.getMonth(), INICIO.getDate())
  const b = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.max(0, Math.round((b - a) / 86400000))
}

// sorteio com semente: a estrela de cada dia nasce sempre no mesmo lugar
function sorteio(semente) {
  let t = (semente + 0x6d2b79f5) >>> 0
  return () => {
    t = (t + 0x6d2b79f5) >>> 0
    let r = Math.imul(t ^ (t >>> 15), 1 | t)
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296
  }
}

function criarEstrela(dia) {
  const r = sorteio(dia * 7919 + 18102025)
  const cor = r()
  return {
    x: 1 + r() * 98,          // % da largura
    y: 1 + r() * 98,          // % da altura: as estrelas tomam o céu todo
    tam: 7 + Math.floor(r() * 12), // px
    cor: cor < 0.45 ? 0 : cor < 0.7 ? 1 : cor < 0.88 ? 2 : 3,
    duracao: 3 + r() * 4,     // s, cada uma respira no seu ritmo
    atraso: -r() * 7,
    giro: Math.floor(r() * 4) * 45,
  }
}

// Desenho de cada algarismo como traços de constelação, numa caixa de 1 de largura por 1,6 de altura
const ALGARISMOS = {
  0: [[[0.5, 0], [0.85, 0.15], [1, 0.5], [1, 1.1], [0.85, 1.45], [0.5, 1.6], [0.15, 1.45], [0, 1.1], [0, 0.5], [0.15, 0.15], [0.5, 0]]],
  1: [[[0.15, 0.4], [0.6, 0], [0.6, 1.6]]],
  2: [[[0, 0.4], [0.15, 0.1], [0.5, 0], [0.85, 0.1], [1, 0.4], [0.9, 0.72], [0, 1.6], [1, 1.6]]],
  3: [[[0, 0.2], [0.4, 0], [0.85, 0.1], [0.97, 0.4], [0.75, 0.7], [0.35, 0.8], [0.78, 0.88], [1, 1.18], [0.88, 1.47], [0.5, 1.6], [0, 1.42]]],
  4: [[[0.72, 1.6], [0.72, 0], [0, 1.1], [1, 1.1]]],
  5: [[[0.95, 0], [0.1, 0], [0.05, 0.7], [0.5, 0.62], [0.9, 0.8], [1, 1.15], [0.85, 1.5], [0.45, 1.6], [0, 1.45]]],
  6: [[[0.9, 0.1], [0.5, 0], [0.15, 0.2], [0, 0.7], [0, 1.2], [0.2, 1.52], [0.55, 1.6], [0.9, 1.45], [1, 1.1], [0.85, 0.8], [0.5, 0.72], [0.15, 0.85], [0, 1.1]]],
  7: [[[0, 0], [1, 0], [0.35, 1.6]]],
  8: [[[0.5, 0.78], [0.15, 0.62], [0.05, 0.35], [0.2, 0.08], [0.5, 0], [0.8, 0.08], [0.95, 0.35], [0.85, 0.62], [0.5, 0.78], [0.1, 0.98], [0, 1.25], [0.18, 1.52], [0.5, 1.6], [0.82, 1.52], [1, 1.25], [0.9, 0.98], [0.5, 0.78]]],
  9: [[[0.95, 0.65], [0.7, 0.85], [0.35, 0.85], [0.08, 0.65], [0, 0.4], [0.15, 0.1], [0.5, 0], [0.85, 0.1], [1, 0.45], [1, 0.9], [0.85, 1.35], [0.5, 1.6], [0.1, 1.5]]],
}

// pontos espaçados ao longo de um traço (sempre com as pontas e as curvas)
function amostrar(traco, passo) {
  const pts = [traco[0]]
  for (let i = 1; i < traco.length; i++) {
    const [ax, ay] = traco[i - 1], [bx, by] = traco[i]
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / passo))
    for (let k = 1; k <= n; k++) pts.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n])
  }
  // um traço fechado (como o 0) não repete o primeiro ponto
  const [px, py] = pts[pts.length - 1]
  if (pts.length > 2 && Math.hypot(px - pts[0][0], py - pts[0][1]) < 1e-6) pts.pop()
  return pts
}

// monta a constelação do número dentro de uma caixa de largura x altura (px)
function montarConstelacao(numero, largura, altura, maxEstrelas) {
  const digitos = String(numero).split('')
  const espaco = 0.5
  const unidades = digitos.length + (digitos.length - 1) * espaco
  const tam = Math.min((largura * 0.7) / unidades, (altura * 0.42) / 1.6)
  const x0 = (largura - unidades * tam) / 2
  const y0 = altura * 0.5 - (1.6 * tam) / 2
  const tracos = []
  digitos.forEach((d, i) => {
    for (const t of ALGARISMOS[d]) {
      tracos.push(t.map(([x, y]) => [x0 + (i * (1 + espaco) + x) * tam, y0 + y * tam]))
    }
  })
  // pontos ao longo dos traços; se faltar estrela, os pontos ficam mais espaçados
  let passo = tam * 0.17
  let pontos
  for (;;) {
    pontos = tracos.flatMap((t) => amostrar(t, passo))
    if (pontos.length <= maxEstrelas || passo > tam * 2) break
    passo *= 1.25
  }
  return { tracos, pontos: pontos.slice(0, maxEstrelas) }
}

export default function Estrelas() {
  const [dias, setDias] = useState(diasDesdeInicio)
  const ceu = useRef(null)
  const [tamanho, setTamanho] = useState({ w: 0, h: 0 })
  const [constelacao, setConstelacao] = useState(null) // { alvos: Map(indice -> [x%, y%]), tracos }
  const [linhas, setLinhas] = useState(false)

  // vira o dia à meia-noite e ganha uma estrela nova
  useEffect(() => {
    const agora = new Date()
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 2)
    const t = setTimeout(() => setDias(diasDesdeInicio()), meiaNoite - agora)
    return () => clearTimeout(t)
  }, [dias])

  useEffect(() => {
    const el = ceu.current
    if (!el) return
    const medir = () => setTamanho((a) => (a.w === el.clientWidth && a.h === el.clientHeight ? a : { w: el.clientWidth, h: el.clientHeight }))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const estrelas = useMemo(() => Array.from({ length: dias }, (_, i) => criarEstrela(i + 1)), [dias])

  // ciclo: as estrelas mais próximas voam até o desenho do número, ficam, e voltam
  useEffect(() => {
    if (!dias || !tamanho.w) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const timers = []
    let vivo = true
    const depois = (ms, fn) => timers.push(setTimeout(() => { if (vivo) fn() }, ms))

    function formar() {
      const { w, h } = tamanho
      const { tracos, pontos } = montarConstelacao(dias, w, h, Math.max(0, estrelas.length - 1))
      const livres = estrelas.map((e, i) => i).filter((i) => i !== estrelas.length - 1)
      const alvos = new Map()
      for (const [px, py] of pontos) {
        let melhor = -1, dist = Infinity
        for (let k = 0; k < livres.length; k++) {
          const e = estrelas[livres[k]]
          const d = Math.hypot((e.x / 100) * w - px, (e.y / 100) * h - py)
          if (d < dist) { dist = d; melhor = k }
        }
        if (melhor < 0) break
        alvos.set(livres[melhor], [(px / w) * 100, (py / h) * 100])
        livres.splice(melhor, 1)
      }
      setConstelacao({ alvos, tracos, w, h })
      depois(VOO, () => setLinhas(true))
      depois(VOO + PARADA, () => setLinhas(false))
      depois(VOO + PARADA + 600, () => setConstelacao(null))
      depois(VOO + PARADA + 600 + VOO + INTERVALO, formar)
    }
    depois(PRIMEIRA, formar)
    return () => { vivo = false; timers.forEach(clearTimeout); setConstelacao(null); setLinhas(false) }
  }, [dias, tamanho, estrelas])

  return (
    <section className="ceu-amor" ref={ceu} aria-label={`${dias} estrelas, uma para cada dia desde 18 de outubro de 2025`}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <path id="forma-estrela" d="M12 1.5c.7 6.3 3.2 8.8 9.5 10.5-6.3 1.7-8.8 4.2-9.5 10.5-.7-6.3-3.2-8.8-9.5-10.5C8.8 10.3 11.3 7.8 12 1.5Z" />
        </defs>
      </svg>

      {constelacao && (
        <svg className={`constelacao-linhas ${linhas ? 'visivel' : ''}`} viewBox={`0 0 ${constelacao.w} ${constelacao.h}`}
          preserveAspectRatio="none" aria-hidden="true">
          {constelacao.tracos.map((t, i) => (
            <polyline key={i} points={t.map(([x, y]) => `${x},${y}`).join(' ')} />
          ))}
        </svg>
      )}

      <div className="ceu-amor-estrelas" aria-hidden="true">
        {estrelas.map((e, i) => {
          const alvo = constelacao?.alvos.get(i)
          return (
            <span
              key={i}
              className={`estrela-amor c${e.cor} ${i === estrelas.length - 1 ? 'hoje' : ''} ${alvo ? 'na-constelacao' : ''}`}
              style={{
                left: `${alvo ? alvo[0] : e.x}%`, top: `${alvo ? alvo[1] : e.y}%`, width: e.tam, height: e.tam,
                animationDuration: `${e.duracao}s`, animationDelay: `${e.atraso}s`,
                transitionDuration: `${VOO}ms`,
                '--giro': `${e.giro}deg`,
              }}
            >
              <svg viewBox="0 0 24 24"><use href="#forma-estrela" /></svg>
            </span>
          )
        })}
      </div>

      <div className="sobretitulo ceu-amor-desde"><Estrela tamanho={12} /> Desde 18 de outubro de 2025 <Estrela tamanho={12} /></div>
      <p className="sobretitulo ceu-amor-frase">Que cada dia mais nosso céu fique cheio de estrelas.</p>
    </section>
  )
}

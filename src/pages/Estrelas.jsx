import { useEffect, useMemo, useState } from 'react'
import { Estrela } from '../components/Icones'

// Cada dia desde 18/10/2025 vira uma estrela. A conta segue sozinha, dia a dia.
const INICIO = new Date(2025, 9, 18) // 18 de outubro de 2025 (o mês começa em 0)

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
    x: 2 + r() * 96,          // % da largura
    y: 13 + r() * 70,         // % da altura, longe dos textos de cima e de baixo
    tam: 7 + Math.floor(r() * 12), // px
    cor: cor < 0.45 ? 0 : cor < 0.7 ? 1 : cor < 0.88 ? 2 : 3,
    duracao: 3 + r() * 4,     // s, cada uma respira no seu ritmo
    atraso: -r() * 7,
    giro: Math.floor(r() * 4) * 45,
  }
}

export default function Estrelas() {
  const [dias, setDias] = useState(diasDesdeInicio)

  // vira o dia à meia-noite e ganha uma estrela nova
  useEffect(() => {
    const agora = new Date()
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1, 0, 0, 2)
    const t = setTimeout(() => setDias(diasDesdeInicio()), meiaNoite - agora)
    return () => clearTimeout(t)
  }, [dias])

  const estrelas = useMemo(() => Array.from({ length: dias }, (_, i) => criarEstrela(i + 1)), [dias])

  return (
    <div className="container estrelas-pagina">
      <header className="pagina-topo estrelas-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> Desde 18 de outubro de 2025 <Estrela tamanho={12} /></div>
        <h1>{dias} Estrelas do Nosso Amor</h1>
      </header>

      <section className="ceu-amor" aria-label={`${dias} estrelas, uma para cada dia`}>
        <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
          <defs>
            <path id="forma-estrela" d="M12 1.5c.7 6.3 3.2 8.8 9.5 10.5-6.3 1.7-8.8 4.2-9.5 10.5-.7-6.3-3.2-8.8-9.5-10.5C8.8 10.3 11.3 7.8 12 1.5Z" />
          </defs>
        </svg>

        <p className="ceu-amor-contagem">
          <strong>{dias}</strong> {dias === 1 ? 'dia' : 'dias'} = <strong>{dias}</strong> {dias === 1 ? 'estrela' : 'estrelas'}
        </p>

        <div className="ceu-amor-estrelas" aria-hidden="true">
          {estrelas.map((e, i) => (
            <span
              key={i}
              className={`estrela-amor c${e.cor} ${i === estrelas.length - 1 ? 'hoje' : ''}`}
              style={{
                left: `${e.x}%`, top: `${e.y}%`, width: e.tam, height: e.tam,
                animationDuration: `${e.duracao}s`, animationDelay: `${e.atraso}s`,
                '--giro': `${e.giro}deg`,
              }}
            >
              <svg viewBox="0 0 24 24"><use href="#forma-estrela" /></svg>
            </span>
          ))}
        </div>

        <p className="ceu-amor-frase">
          Que nosso amor perdure por infinitos dias e crie<br />
          uma galáxia repleta de estrelas apenas nossas.
        </p>
      </section>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'

// Versão web do programa "ValentineDay": cada dia desde que vocês se conheceram vira uma estrela.

const MAX_ESTRELAS = 800
const ROXO = 'rgb(147, 112, 219)'
const AZUL = 'rgb(100, 149, 237)'

// lê "DD/MM/AAAA" e devolve a data, ou null se não for uma data de verdade
function lerData(texto) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim())
  if (!m) return null
  const [dia, mes, ano] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const d = new Date(ano, mes - 1, dia)
  if (d.getFullYear() !== ano || d.getMonth() !== mes - 1 || d.getDate() !== dia) return null
  return d
}

function diasDesde(data) {
  const hoje = new Date()
  const a = Date.UTC(data.getFullYear(), data.getMonth(), data.getDate())
  const b = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate())
  return Math.round((b - a) / 86400000)
}

// põe a barra sozinha enquanto a pessoa digita: 14022020 -> 14/02/2020
function mascara(valor) {
  const n = valor.replace(/\D/g, '').slice(0, 8)
  if (n.length <= 2) return n
  if (n.length <= 4) return `${n.slice(0, 2)}/${n.slice(2)}`
  return `${n.slice(0, 2)}/${n.slice(2, 4)}/${n.slice(4)}`
}

function Galaxia({ dias }) {
  const tela = useRef(null)

  useEffect(() => {
    const canvas = tela.current
    if (!canvas) return
    const desenhar = () => {
      const largura = canvas.clientWidth
      const altura = canvas.clientHeight
      const escala = window.devicePixelRatio || 1
      canvas.width = Math.round(largura * escala)
      canvas.height = Math.round(altura * escala)
      const g = canvas.getContext('2d')
      g.setTransform(escala, 0, 0, escala, 0, 0)

      g.fillStyle = '#000'
      g.fillRect(0, 0, largura, altura)

      const estrelas = Math.min(dias, MAX_ESTRELAS)
      for (let i = 0; i < estrelas; i++) {
        const x = Math.floor(Math.random() * largura)
        const y = 50 + Math.floor(Math.random() * (altura - 100))
        g.fillStyle = Math.random() < 0.6 ? ROXO : AZUL
        const tamanho = 2 + Math.floor(Math.random() * 5)
        if (Math.random() < 0.5) {
          g.beginPath()
          g.arc(x + tamanho / 2, y + tamanho / 2, tamanho / 2, 0, Math.PI * 2)
          g.fill()
        } else {
          g.fillRect(x, y, tamanho, tamanho)
        }
      }

      const pequeno = largura < 560
      g.fillStyle = '#fff'
      g.textAlign = 'center'
      g.font = `bold ${pequeno ? 16 : 20}px Arial, sans-serif`
      g.fillText(`${dias} dias = ${dias} estrelas`, largura / 2, 30)

      g.font = `italic ${pequeno ? 13 : 18}px Arial, sans-serif`
      g.fillText('Que nosso amor perdure por infinitos dias e crie', largura / 2, altura - 80)
      g.fillText('uma galáxia repleta de estrelas apenas nossas.', largura / 2, altura - 50)
    }
    desenhar()
    // como no programa original, o céu é sorteado de novo quando a janela muda de tamanho
    const ro = new ResizeObserver(desenhar)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [dias])

  return <canvas ref={tela} className="galaxia-tela" role="img" aria-label={`${dias} estrelas num céu preto`} />
}

export default function Estrelas() {
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [dias, setDias] = useState(null)

  function ver(e) {
    e.preventDefault()
    const data = lerData(texto)
    if (!data) { setErro('Data inválida!'); return }
    const d = diasDesde(data)
    if (d < 0) { setErro('Data futura!'); return }
    setErro('')
    setDias(d)
  }

  if (dias !== null) {
    return (
      <div className="container galaxia">
        <h1 className="galaxia-titulo">✨ {dias} Estrelas do Nosso Amor ✨</h1>
        <Galaxia dias={dias} />
        <div className="galaxia-acoes">
          <button className="botao secundario" onClick={() => setDias(null)}>Outra data</button>
        </div>
      </div>
    )
  }

  return (
    <div className="container galaxia">
      <form className="galaxia-pergunta" onSubmit={ver}>
        <label htmlFor="data-encontro">Quando nos conhecemos? (DD/MM/AAAA)</label>
        <input id="data-encontro" inputMode="numeric" autoComplete="off" placeholder="DD/MM/AAAA" value={texto}
          onChange={(e) => { setTexto(mascara(e.target.value)); setErro('') }} autoFocus />
        {erro && <p className="galaxia-erro" role="alert">{erro}</p>}
        <button className="botao">OK</button>
      </form>
    </div>
  )
}

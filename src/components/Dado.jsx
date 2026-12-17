// Desenho de cada tipo de dado, em SVG. A cor vem das variáveis --dado e --dado-brilho.
const FORMAS = {
  4: { caminho: 'M50 8 L92 86 L8 86 Z', linhas: [], ty: 66 },
  6: { caminho: 'M16 16 H84 Q88 16 88 20 V80 Q88 84 84 84 H16 Q12 84 12 80 V20 Q12 16 16 16 Z', linhas: [], ty: 56 },
  8: { caminho: 'M50 6 L92 50 L50 94 L8 50 Z', linhas: ['M8 50 H92'], ty: 57, tyOff: -10 },
  10: { caminho: 'M50 6 L90 42 L50 94 L10 42 Z', linhas: ['M10 42 L50 58 L90 42', 'M50 58 V94'], ty: 46 },
  12: { caminho: 'M50 6 L92 37 L76 88 H24 L8 37 Z', linhas: ['M50 22 L74 40 L65 70 H35 L26 40 Z'], ty: 55 },
  20: { caminho: 'M50 4 L90 27 V73 L50 96 L10 73 V27 Z', linhas: ['M50 22 L76 66 H24 Z', 'M50 4 V22', 'M90 27 L76 66', 'M10 27 L24 66', 'M50 96 L24 66', 'M50 96 L76 66', 'M10 73 L24 66', 'M90 73 L76 66'], ty: 56 },
  100: { caminho: 'M50 6 L90 42 L50 94 L10 42 Z', linhas: ['M10 42 L50 58 L90 42', 'M50 58 V94'], ty: 46 },
}

export default function Dado({ lados = 20, valor, tamanho = 80, girando = false, critico = null, className = '' }) {
  const f = FORMAS[lados] || FORMAS[20]
  const texto = valor ?? lados
  const fonte = String(texto).length >= 3 ? 20 : String(texto).length === 2 ? 27 : 32
  return (
    <svg
      viewBox="0 0 100 100" width={tamanho} height={tamanho}
      className={`dado ${girando ? 'girando' : ''} ${critico ? `critico-${critico}` : ''} ${className}`}
      aria-hidden="true"
    >
      <path d={f.caminho} className="dado-corpo" />
      {f.linhas.map((l) => <path key={l} d={l} className="dado-aresta" />)}
      <text x="50" y={f.ty + (f.tyOff || 0)} textAnchor="middle" dominantBaseline="middle" fontSize={fonte} className="dado-numero">
        {texto}
      </text>
    </svg>
  )
}

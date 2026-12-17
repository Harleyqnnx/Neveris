// Motor de rolagem de dados do Neveris.
// Aceita fórmulas como: d20, 2d6+3, 4d6kh3, 2d20kl1, d%, 1d8+1d6-2

export const LADOS = [4, 6, 8, 10, 12, 20, 100]
const MAX_DADOS = 100

// número aleatório justo entre 1 e lados (sem viés de módulo)
export function rolarUm(lados) {
  const limite = Math.floor(0x100000000 / lados) * lados
  const buf = new Uint32Array(1)
  let n
  do { crypto.getRandomValues(buf); n = buf[0] } while (n >= limite)
  return (n % lados) + 1
}

const TERMO = /([+-])?\s*(?:(\d*)d(\d+|%)(?:(kh|kl|k)(\d+))?|(\d+))/gi

export function interpretar(formula) {
  const limpa = formula.toLowerCase().replace(/\s+/g, '')
  if (!limpa) throw new Error('Digite uma fórmula, como 2d6+3.')
  const termos = []
  let pos = 0
  TERMO.lastIndex = 0
  let m
  while ((m = TERMO.exec(limpa))) {
    if (m.index !== pos) break
    pos = TERMO.lastIndex
    const sinal = m[1] === '-' ? -1 : 1
    if (m[6] !== undefined) {
      termos.push({ tipo: 'num', sinal, valor: Number(m[6]) })
    } else {
      const qtd = m[2] ? Number(m[2]) : 1
      const lados = m[3] === '%' ? 100 : Number(m[3])
      if (qtd < 1 || qtd > MAX_DADOS) throw new Error(`Use de 1 a ${MAX_DADOS} dados por termo.`)
      if (lados < 2 || lados > 1000) throw new Error('Os dados vão de d2 a d1000.')
      let manter = null
      if (m[4]) {
        const n = Number(m[5])
        if (n < 1 || n > qtd) throw new Error(`Não dá para manter ${n} de ${qtd} dados.`)
        manter = { modo: m[4] === 'kl' ? 'menores' : 'maiores', n }
      }
      termos.push({ tipo: 'dado', sinal, qtd, lados, manter })
    }
    if (pos >= limpa.length) break
  }
  if (pos !== limpa.length || !termos.length) throw new Error('Não entendi a fórmula. Exemplos: d20, 2d6+3, 4d6kh3.')
  if (termos[0].sinal === -1 && limpa[0] !== '-') termos[0].sinal = 1
  return termos
}

// Rola uma fórmula e devolve tudo o que é preciso para mostrar o resultado
export function rolarFormula(formula) {
  const termos = interpretar(formula)
  let total = 0
  const grupos = []
  for (const t of termos) {
    if (t.tipo === 'num') { total += t.sinal * t.valor; continue }
    const valores = Array.from({ length: t.qtd }, () => rolarUm(t.lados))
    let mantidos = valores.map((v, i) => ({ v, i, mantido: true }))
    if (t.manter) {
      const ordem = [...mantidos].sort((a, b) => (t.manter.modo === 'maiores' ? b.v - a.v : a.v - b.v))
      const ficam = new Set(ordem.slice(0, t.manter.n).map((x) => x.i))
      mantidos = mantidos.map((x) => ({ ...x, mantido: ficam.has(x.i) }))
    }
    const soma = mantidos.filter((x) => x.mantido).reduce((s, x) => s + x.v, 0)
    total += t.sinal * soma
    grupos.push({ lados: t.lados, sinal: t.sinal, dados: mantidos })
  }
  // crítico só faz sentido quando a rolagem é um único d20 mantido
  const d20s = grupos.filter((g) => g.lados === 20).flatMap((g) => g.dados.filter((d) => d.mantido))
  let critico = null
  if (d20s.length === 1) critico = d20s[0].v === 20 ? 'sucesso' : d20s[0].v === 1 ? 'falha' : null
  const principal = grupos.length === 1 && grupos[0].dados.filter((d) => d.mantido).length === 1
    ? grupos[0].dados.find((d) => d.mantido).v : null
  return { formula: formatar(formula), total, grupos, critico, principal }
}

export function formatar(formula) {
  return formula.toLowerCase().replace(/\s+/g, '').replace(/([+-])/g, ' $1 ').replace(/^ \+ /, '').replace(/^ - /, '-').trim()
}

export function montarFormula({ qtd, lados, mod }) {
  const base = `${qtd > 1 ? qtd : ''}d${lados}`
  return mod ? `${base}${mod > 0 ? '+' : ''}${mod}` : base
}

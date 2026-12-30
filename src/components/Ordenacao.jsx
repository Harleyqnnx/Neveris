import { useState } from 'react'

// Ordenação das listas (Escolhidos, Bestiário, Mapas). A escolha fica guardada no aparelho.
export const ORDENS = {
  alfabetica: 'Ordem alfabética',
  recentes: 'Data de criação',
  historias: 'Mesmas histórias',
  tags: 'Mesmas tags',
  tipo: 'Criaturas e entidades',
  regiao: 'Mesma região',
  personagens: 'Mesmos personagens',
  categorias: 'Mesmas tags',
  onde: 'Onde se passa',
  quando: 'Quando se passa',
}

export function useOrdem(chave, padrao = 'alfabetica') {
  const [valor, setValor] = useState(() => {
    try { return localStorage.getItem(chave) || padrao } catch { return padrao }
  })
  function mudar(v) {
    setValor(v)
    try { localStorage.setItem(chave, v) } catch { /* sem armazenamento */ }
  }
  return [valor, mudar]
}

export function SeletorOrdem({ valor, onMudar, opcoes }) {
  return (
    <label className="seletor-ordem">
      <span>Ordenar por</span>
      <select value={valor} onChange={(e) => onMudar(e.target.value)} aria-label="Ordenar por">
        {opcoes.map((o) => <option key={o} value={o}>{ORDENS[o]}</option>)}
      </select>
    </label>
  )
}

const porNome = (campo) => (a, b) => (a[campo] || '').localeCompare(b[campo] || '', 'pt-BR', { sensitivity: 'base' })

// Devolve grupos [{ id, titulo, itens }]. Sem agrupamento, vem um grupo só, sem título.
// grupos(item) -> [{ id, nome }] diz a que grupos o item pertence (pode ser mais de um).
export function organizar(lista, modo, { campoNome = 'nome', grupos, semGrupo = 'Sem grupo' } = {}) {
  const alfa = porNome(campoNome)
  if (modo === 'recentes') {
    return [{ id: 'todos', titulo: null, itens: [...lista].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')) }]
  }
  if (!grupos || modo === 'alfabetica') return [{ id: 'todos', titulo: null, itens: [...lista].sort(alfa) }]
  const mapa = new Map()
  const sobra = []
  for (const item of lista) {
    const gs = grupos(item) || []
    if (!gs.length) { sobra.push(item); continue }
    for (const g of gs) {
      if (!mapa.has(g.id)) mapa.set(g.id, { id: g.id, titulo: g.nome, itens: [] })
      mapa.get(g.id).itens.push(item)
    }
  }
  const saida = [...mapa.values()].sort((a, b) => a.titulo.localeCompare(b.titulo, 'pt-BR', { sensitivity: 'base' }))
  for (const g of saida) g.itens.sort(alfa)
  if (sobra.length) saida.push({ id: 'sem', titulo: semGrupo, itens: sobra.sort(alfa), sem: true })
  return saida
}

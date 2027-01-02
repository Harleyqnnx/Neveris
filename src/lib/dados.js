import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export const TIPOS = {
  escolhido: 'Escolhido',
  personagem: 'Personagem',
  criatura: 'Criatura',
  entidade: 'Entidade',
  deus: 'Deus',
  triade: 'Tríade',
}

export const TIPOS_PLURAL = {
  escolhido: 'Escolhidos',
  personagem: 'Personagens',
  criatura: 'Criaturas',
  entidade: 'Entidades',
  deus: 'Deuses',
  triade: 'Tríade',
}

// divisões do Bestiário (todas funcionam como tags nas fichas dos personagens)
export const TIPOS_BESTIARIO = ['criatura', 'entidade', 'deus', 'triade']
// tags próprias da Tríade
export const TAGS_TRIADE = ['Profanus', 'Sacrilos', 'Liberus']
export const doBestiario = (tipo) => TIPOS_BESTIARIO.includes(tipo)
// título de uma ficha nova
export const TIPO_NOVO = { escolhido: 'Novo Escolhido', personagem: 'Novo personagem', criatura: 'Nova criatura', entidade: 'Nova entidade', deus: 'Novo deus', triade: 'Nova ficha da Tríade' }
// campos da ficha: entidades e deuses têm conceito/função; as outras divisões usam os campos de criatura
export const usaCamposEntidade = (tipo) => tipo === 'entidade' || tipo === 'deus'

export const CATEGORIAS = {
  historia: 'História',
  rascunho: 'Rascunho',
  ideia: 'Ideia',
  sessao: 'Diário de sessão',
}

// Hook simples: roda uma consulta do Supabase e devolve { dados, carregando, erro }
export function useConsulta(fazerConsulta, deps = []) {
  const [estado, setEstado] = useState({ dados: null, carregando: Boolean(supabase), erro: null })
  useEffect(() => {
    if (!supabase) { setEstado({ dados: [], carregando: false, erro: null }); return }
    let vivo = true
    setEstado((e) => ({ ...e, carregando: true }))
    fazerConsulta(supabase).then(({ data, error }) => {
      if (vivo) setEstado({ dados: data, carregando: false, erro: error })
    })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return estado
}

export function formatarData(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
}

// Capa de crônica a mostrar: o recorte, se foi posicionada à mão; senão a imagem original inteira
export function capaVisivel(c) {
  const manual = c?.capa_ajuste?.formato && c.capa_ajuste.formato !== 'auto'
  return manual ? c.capa_url : (c?.capa_original || c?.capa_url)
}

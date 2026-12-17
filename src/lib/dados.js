import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export const TIPOS = {
  escolhido: 'Escolhido',
  personagem: 'Personagem',
  criatura: 'Criatura',
  entidade: 'Entidade',
}

export const TIPOS_PLURAL = {
  escolhido: 'Escolhidos',
  personagem: 'Personagens',
  criatura: 'Criaturas',
  entidade: 'Entidades',
}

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

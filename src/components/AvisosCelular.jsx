import { useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

// Aviso discreto de mensagens do Celular: só o título da aba muda para "Neveris (3)",
// com o número de mensagens ainda não lidas. Sem pop-up e sem som.
// Usa o papel escolhido no Celular deste aparelho (mestre ou jogador, história e personagem):
//  - jogador: mensagens dos personagens para o seu Escolhido
//  - mestre: mensagens dos jogadores (Escolhidos) para os personagens do mestre

const TITULO = 'Neveris'
const lerConfig = () => { try { return JSON.parse(localStorage.getItem('neveris-celular') || '{}') } catch { return {} } }

async function contarNaoLidas() {
  const cfg = lerConfig()
  if (!cfg.modo || !cfg.historiaId) return 0
  const { data } = await supabase.from('conversas')
    .select('id, contato_id, remetente_personagem_id, visto_jogador_em, visto_mestre_em, contato:personagens!conversas_contato_id_fkey(tipo), remetente:personagens!conversas_remetente_personagem_id_fkey(tipo), mensagens(lado, created_at, apagada)')
    .eq('cronica_id', cfg.historiaId)
  let total = 0
  for (const c of data || []) {
    let lado, visto
    if (cfg.modo === 'jogador') {
      if (c.remetente_personagem_id !== cfg.euId) continue
      lado = 'contato'; visto = c.visto_jogador_em
    } else {
      if (!(c.contato?.tipo === 'personagem' && c.remetente?.tipo === 'escolhido')) continue
      lado = 'jogador'; visto = c.visto_mestre_em
    }
    const corte = visto ? new Date(visto).getTime() : 0
    total += (c.mensagens || []).filter((m) => m.lado === lado && !m.apagada && new Date(m.created_at).getTime() > corte).length
  }
  return total
}

export default function AvisosCelular() {
  const { admin } = useAuth()
  const espera = useRef(null)

  useEffect(() => {
    if (!admin) { document.title = TITULO; return }
    let vivo = true
    const atualizar = () => {
      clearTimeout(espera.current)
      espera.current = setTimeout(async () => {
        const n = await contarNaoLidas().catch(() => 0)
        if (vivo) document.title = n > 0 ? `${TITULO} (${n})` : TITULO
      }, 400)
    }
    atualizar()
    const canal = supabase.channel('avisos-celular')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, atualizar)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'mensagens' }, atualizar)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversas' }, atualizar)
      .subscribe()
    // troca de papel no Celular, outra aba, ou volta para a aba
    const aoMudar = (e) => { if (!e.key || e.key === 'neveris-celular') atualizar() }
    window.addEventListener('storage', aoMudar)
    window.addEventListener('focus', atualizar)
    const t = setInterval(atualizar, 30000)
    return () => {
      vivo = false
      clearTimeout(espera.current); clearInterval(t)
      window.removeEventListener('storage', aoMudar)
      window.removeEventListener('focus', atualizar)
      supabase.removeChannel(canal)
    }
  }, [admin])

  return null
}

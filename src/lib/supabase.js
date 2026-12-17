import { createClient } from '@supabase/supabase-js'

// Estes dois valores são públicos (a segurança vem das regras do banco).
// Podem ser sobrescritos por VITE_SUPABASE_URL / VITE_SUPABASE_KEY num .env.local
const URL = import.meta.env.VITE_SUPABASE_URL || 'https://zrisueuuidgwantgfisw.supabase.co'
const KEY = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_XcA2IzBih4zcH7AjRTUEkg_76UTllrx'

export const configurado = Boolean(URL && KEY)
export const supabase = configurado ? createClient(URL, KEY) : null

export const BUCKET = 'neveris'

export async function enviarImagem(arquivo, pasta = 'personagens') {
  const ext = (arquivo.name.split('.').pop() || 'png').toLowerCase()
  const caminho = `${pasta}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, {
    cacheControl: '31536000',
    contentType: arquivo.type,
  })
  if (error) throw error
  return supabase.storage.from(BUCKET).getPublicUrl(caminho).data.publicUrl
}

export function criarSlug(texto) {
  return texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

// Endereço (slug) gerado do nome, sem repetir um que já existe: "kitsune", "kitsune-2"…
export async function slugLivre(tabela, texto, idAtual) {
  const base = criarSlug(texto || '') || 'item'
  const { data } = await supabase.from(tabela).select('id, slug').like('slug', `${base}%`)
  const usados = new Set((data || []).filter((x) => x.id !== idAtual).map((x) => x.slug))
  if (!usados.has(base)) return base
  let n = 2
  while (usados.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

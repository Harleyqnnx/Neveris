// Corvo (app de posts do Celular): a IA (Google Gemini) responde aos posts com perfis inventados
// de moradores de Neveris. A chave fica no segredo GEMINI_API_KEY do Supabase, nunca no site.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

const MUNDO = `Neveris é um universo de RPG: a Terra, mas com criaturas e seres sobrenaturais escondidos entre os humanos.
Regiões (era moderna): Nevermore e Estige (floresta sombria, úmido e nevoeiro, onde fica a academia Nevermore para criaturas),
Valmaris (paisagem temperada, urbana e rural), Mirante Cinéria (terras altas e mirantes de pedra), Costa dos Náufragos (praias e orla),
Érebo e Volaris (clima ártico e montanhoso), Aquerony (metrópole de rios e canais), Azanar (deserto e cânions),
Junkert (metrópole industrial moderna), Terraviva (megalópole moderna, inspirada na China), Serempia (cidade costeira moderna, inspirada no Japão),
Asgor (planície agro-urbana), Santo Monte (cidade sagrada de altitude, influência católica), Betum (cidade tropical e pantanal, inspirada no Brasil),
e as ilhas Morsena e Típora.`

let modeloEscolhido: string | null = null
async function escolherModelo(chave: string) {
  const fixo = Deno.env.get('GEMINI_MODEL')
  if (fixo) return fixo
  if (modeloEscolhido) return modeloEscolhido
  // pega o modelo "flash" mais novo disponível para esta chave
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${chave}`)
  const d = await r.json()
  const nomes: string[] = (d.models || [])
    .filter((m: any) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m: any) => String(m.name).replace('models/', ''))
    .filter((n: string) => /^gemini-[\d.]+-flash$/.test(n) || n === 'gemini-flash-latest')
  const versao = (n: string) => parseFloat(n.match(/gemini-([\d.]+)/)?.[1] || '0')
  nomes.sort((a, b) => versao(b) - versao(a))
  modeloEscolhido = nomes.find((n) => n !== 'gemini-flash-latest') || nomes[0] || 'gemini-flash-latest'
  return modeloEscolhido
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const chave = Deno.env.get('GEMINI_API_KEY')
    if (!chave) return json({ erro: 'sem_chave', mensagem: 'A chave do Gemini ainda não foi configurada (segredo GEMINI_API_KEY).' }, 400)

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') || '' } },
    })
    const { data: admin } = await sb.rpc('sou_admin')
    if (!admin) return json({ erro: 'sem_permissao' }, 403)

    const { post_id, quantidade } = await req.json()
    const n = Math.min(Math.max(Number(quantidade) || 3, 1), 5)
    const { data: post } = await sb.from('corvo_posts')
      .select('id, texto, cronica_id, autor_nome, autor_personagem_id, resposta_a').eq('id', post_id).maybeSingle()
    if (!post) return json({ erro: 'post_nao_encontrado' }, 404)

    const [{ data: hist }, { data: autor }, { data: ja }] = await Promise.all([
      sb.from('cronicas').select('titulo').eq('id', post.cronica_id).maybeSingle(),
      post.autor_personagem_id
        ? sb.from('personagens').select('nome, epiteto, resumo, origem').eq('id', post.autor_personagem_id).maybeSingle()
        : Promise.resolve({ data: null }),
      sb.from('corvo_posts').select('autor_nome, autor_usuario, texto').eq('resposta_a', post.id).order('created_at'),
    ])

    const prompt = `${MUNDO}

Você escreve respostas para o "Corvo", uma rede social parecida com o Twitter dentro desse universo, na história "${hist?.titulo || ''}".
Quem postou: ${post.autor_nome || autor?.nome || 'alguém'}${autor?.epiteto ? ` (${autor.epiteto})` : ''}${autor?.resumo ? `. Personalidade: ${autor.resumo}` : ''}${autor?.origem ? `. Origem: ${autor.origem}` : ''}.
Post: """${post.texto}"""
${ja?.length ? `Respostas que já existem (não repita as pessoas nem as ideias):\n${ja.map((r: any) => `@${r.autor_usuario} (${r.autor_nome}): ${r.texto}`).join('\n')}` : ''}

Crie ${n} respostas de perfis INVENTADOS de moradores de Neveris (nunca use personagens conhecidos nem pessoas reais).
Cada perfil tem uma personalidade diferente (fã, crítico, curioso, piadista, fofoqueiro, alguém de outra região...).
Escreva em português do Brasil, no tom de rede social: frases curtas, gírias ocasionais, emojis com moderação, até 220 caracteres.
Pode citar as regiões de Neveris quando fizer sentido. Mantenha tudo adequado e sem conteúdo explícito.
Responda SOMENTE com JSON: uma lista de objetos {"nome": "...", "usuario": "handle_sem_arroba_minusculo", "texto": "..."}.`

    const modelo = await escolherModelo(chave)
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${chave}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
      }),
    })
    const d = await r.json()
    if (!r.ok) return json({ erro: 'gemini', mensagem: d?.error?.message || 'O Gemini recusou o pedido.', modelo }, 502)
    const texto = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '[]'
    let lista: any[] = []
    try { lista = JSON.parse(texto) } catch { lista = [] }
    if (!Array.isArray(lista)) lista = lista ? [lista] : []

    const CORES = ['#E07A2E', '#F4A883', '#7A6D7F', '#3B2A3F', '#b4531a', '#8e5a9e', '#4f7a8a', '#9a6b3f']
    const linhas = lista.slice(0, n).filter((x) => x?.texto).map((x) => ({
      cronica_id: post.cronica_id,
      resposta_a: post.id,
      autor_nome: String(x.nome || 'Morador de Neveris').slice(0, 60),
      autor_usuario: String(x.usuario || 'anonimo').replace(/[^a-z0-9_.]/gi, '').toLowerCase().slice(0, 30) || 'anonimo',
      autor_cor: CORES[Math.floor(Math.random() * CORES.length)],
      texto: String(x.texto).slice(0, 500),
      ia: true,
    }))
    if (!linhas.length) return json({ erro: 'sem_respostas', mensagem: 'A IA não devolveu respostas desta vez.' }, 502)
    const { data: criadas, error } = await sb.from('corvo_posts').insert(linhas).select()
    if (error) return json({ erro: 'banco', mensagem: error.message }, 500)
    return json({ ok: true, modelo, respostas: criadas })
  } catch (e) {
    return json({ erro: 'interno', mensagem: String(e?.message || e) }, 500)
  }
})

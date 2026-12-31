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

const CORES = ['#E07A2E', '#F4A883', '#7A6D7F', '#3B2A3F', '#b4531a', '#8e5a9e', '#4f7a8a', '#9a6b3f']
const cor = () => CORES[Math.floor(Math.random() * CORES.length)]
const limparUsuario = (u: unknown) => String(u || 'anonimo').replace(/[^a-z0-9_.]/gi, '').toLowerCase().slice(0, 30) || 'anonimo'

let modelosCache: string[] | null = null
async function listarModelos(chave: string) {
  const fixo = Deno.env.get('GEMINI_MODEL')
  if (modelosCache) return modelosCache
  // modelos "flash" e "flash-lite" desta chave, do mais novo ao mais antigo; usados em sequência se um estiver lotado
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${chave}`)
  const d = await r.json()
  const nomes: string[] = (d.models || [])
    .filter((m: any) => (m.supportedGenerationMethods || []).includes('generateContent'))
    .map((m: any) => String(m.name).replace('models/', ''))
    .filter((n: string) => /^gemini-[\d.]+-flash(-lite)?$/.test(n))
  const versao = (n: string) => parseFloat(n.match(/gemini-([\d.]+)/)?.[1] || '0')
  nomes.sort((x, y) => versao(y) - versao(x) || (x.includes('lite') ? 1 : -1))
  const lista = [...(fixo ? [fixo] : []), ...nomes, 'gemini-flash-latest', 'gemini-flash-lite-latest']
  modelosCache = [...new Set(lista)].slice(0, 6)
  return modelosCache
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
async function gerar(chave: string, corpo: unknown) {
  const modelos = await listarModelos(chave)
  let ultimo = { status: 0, mensagem: '', modelo: '' }
  for (const modelo of modelos) {
    for (let tentativa = 0; tentativa < 2; tentativa++) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${chave}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) return { ok: true as const, d, modelo }
      ultimo = { status: r.status, mensagem: d?.error?.message || '', modelo }
      if (r.status === 404 || r.status === 400) break // modelo indisponível para esta chave: próximo
      if (r.status === 403 || r.status === 401) return { ok: false as const, ...ultimo } // chave com problema
      await espera(tentativa === 0 ? 1500 : 0) // lotado (503) ou limite (429): espera um pouco ou troca de modelo
    }
  }
  return { ok: false as const, ...ultimo }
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

    const corpo = await req.json()
    const { post_id, quantidade } = corpo
    const n = Math.min(Math.max(Number(quantidade) || 3, 1), 5)

    // ---------- modo "post": o mestre pede posts novos sobre um assunto, de contas inventadas ----------
    if (corpo.modo === 'post') {
      const assunto = String(corpo.assunto || '').trim().slice(0, 600)
      if (!assunto || !corpo.cronica_id) return json({ erro: 'sem_assunto', mensagem: 'Escreva o assunto do post.' }, 400)
      const [{ data: hist }, { data: recentes }] = await Promise.all([
        sb.from('cronicas').select('titulo').eq('id', corpo.cronica_id).maybeSingle(),
        sb.from('corvo_posts').select('autor_usuario, texto').eq('cronica_id', corpo.cronica_id).is('resposta_a', null).order('created_at', { ascending: false }).limit(15),
      ])
      const tom = String(corpo.tom || '').trim().slice(0, 120)
      const promptPost = `${MUNDO}

Você escreve posts para o "Corvo", uma rede social parecida com o Twitter dentro desse universo, na história "${hist?.titulo || ''}".
O mestre do RP pediu ${n === 1 ? 'um post' : `${n} posts`} sobre este assunto: """${assunto}"""${tom ? `\nTom pedido: ${tom}.` : ''}
${recentes?.length ? `Posts recentes do feed (para não repetir contas nem ideias):\n${recentes.map((r: any) => `@${r.autor_usuario}: ${r.texto}`).join('\n')}` : ''}

Cada post vem de uma conta INVENTADA de um morador de Neveris (nunca personagens conhecidos nem pessoas reais), cada uma com voz própria
(testemunha, jornalista local, fofoqueiro, cético, comerciante, estudante, alguém de outra região...). Se fizer sentido, a conta pode ser de um jornal ou perfil de notícias local.
Escreva em português do Brasil, no tom de rede social: até 260 caracteres, gírias ocasionais, emojis com moderação. Pode citar as regiões de Neveris.
Trate o assunto como algo que está acontecendo no mundo, sem dizer que foi um pedido. Mantenha tudo adequado e sem conteúdo explícito.
Responda SOMENTE com JSON: uma lista de objetos {"nome": "...", "usuario": "handle_sem_arroba_minusculo", "texto": "..."}.`
      const gp = await gerar(chave, { contents: [{ role: 'user', parts: [{ text: promptPost }] }], generationConfig: { responseMimeType: 'application/json', temperature: 1.05 } })
      if (!gp.ok) {
        const lotado = gp.status === 503 || gp.status === 429
        return json({ erro: lotado ? 'lotado' : 'gemini', mensagem: lotado ? 'Os servidores grátis do Gemini estão cheios agora. Tente de novo em alguns minutos.' : (gp.mensagem || 'O Gemini recusou o pedido.') }, 502)
      }
      let itens: any[] = []
      try { itens = JSON.parse(gp.d?.candidates?.[0]?.content?.parts?.map((x: any) => x.text).join('') || '[]') } catch { itens = [] }
      if (!Array.isArray(itens)) itens = itens ? [itens] : []
      const agora = Date.now()
      const novas = itens.slice(0, n).filter((x) => x?.texto).map((x, i) => ({
        cronica_id: corpo.cronica_id, resposta_a: null,
        autor_nome: String(x.nome || 'Morador de Neveris').slice(0, 60), autor_usuario: limparUsuario(x.usuario), autor_cor: cor(),
        texto: String(x.texto).slice(0, 500), ia: true,
        created_at: new Date(agora + i * 1000).toISOString(), // um depois do outro no feed
      }))
      if (!novas.length) return json({ erro: 'sem_respostas', mensagem: 'A IA não devolveu posts desta vez.' }, 502)
      const { data: feitos, error: e2 } = await sb.from('corvo_posts').insert(novas).select()
      if (e2) return json({ erro: 'banco', mensagem: e2.message }, 500)
      return json({ ok: true, modelo: gp.modelo, posts: feitos })
    }

    const { data: post } = await sb.from('corvo_posts')
      .select('id, texto, imagem_url, cronica_id, autor_nome, autor_usuario, autor_personagem_id, resposta_a').eq('id', post_id).maybeSingle()
    if (!post) return json({ erro: 'post_nao_encontrado' }, 404)

    // a conversa acima deste post (comentário de comentário), do mais antigo ao mais novo
    const acima: any[] = []
    let paiId = post.resposta_a
    while (paiId && acima.length < 4) {
      const { data: pai } = await sb.from('corvo_posts').select('id, texto, autor_nome, autor_usuario, autor_cor, ia, resposta_a').eq('id', paiId).maybeSingle()
      if (!pai) break
      acima.unshift(pai); paiId = pai.resposta_a
    }
    // réplica: o morador da IA que foi respondido responde de volta
    let replicante = corpo.replica && acima.length && acima[acima.length - 1].ia ? acima[acima.length - 1] : null
    let mencionado = false
    // menção: um morador da IA marcado com @ responde
    if (!replicante && corpo.voz) {
      const { data: dele } = await sb.from('corvo_posts').select('autor_nome, autor_usuario, autor_cor, texto, ia')
        .eq('cronica_id', post.cronica_id).eq('autor_usuario', String(corpo.voz)).eq('ia', true).order('created_at', { ascending: false }).limit(3)
      if (dele?.length) { replicante = { ...dele[0], exemplos: dele.map((d: any) => d.texto) }; mencionado = true }
    }
    const qtd = replicante ? 1 : n

    const { data: elenco } = await sb.from('cronica_personagens').select('personagens(nome, tipo)').eq('cronica_id', post.cronica_id)
    const arrobas = (elenco || []).map((l: any) => l.personagens).filter((x: any) => x && ['escolhido', 'personagem'].includes(x.tipo))
      .map((x: any) => `@${x.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')} (${x.nome})`)
    const [{ data: hist }, { data: autor }, { data: ja }] = await Promise.all([
      sb.from('cronicas').select('titulo').eq('id', post.cronica_id).maybeSingle(),
      post.autor_personagem_id
        ? sb.from('personagens').select('nome, epiteto, resumo, origem').eq('id', post.autor_personagem_id).maybeSingle()
        : Promise.resolve({ data: null }),
      sb.from('corvo_posts').select('autor_nome, autor_usuario, texto').eq('resposta_a', post.id).limit(30).order('created_at'),
    ])

    const prompt = `${MUNDO}

Você escreve respostas para o "Corvo", uma rede social parecida com o Twitter dentro desse universo, na história "${hist?.titulo || ''}".
Quem postou: ${post.autor_nome || autor?.nome || 'alguém'}${autor?.epiteto ? ` (${autor.epiteto})` : ''}${autor?.resumo ? `. Personalidade: ${autor.resumo}` : ''}${autor?.origem ? `. Origem: ${autor.origem}` : ''}.
${acima.length ? `Conversa acima, do começo ao fim:\n${acima.map((a: any) => `@${a.autor_usuario} (${a.autor_nome}): ${a.texto || '(foto)'}`).join('\n')}\nE então veio esta resposta, que é o que deve ser respondido agora.\n` : ''}Post: """${post.texto || '(sem texto)'}"""${post.imagem_url ? '\nO post tem uma foto (anexada): comente o que aparece nela de forma natural.' : ''}
${ja?.length ? `Respostas que já existem (não repita as pessoas nem as ideias):\n${ja.map((r: any) => `@${r.autor_usuario} (${r.autor_nome}): ${r.texto}`).join('\n')}` : ''}

${replicante
  ? `Crie 1 resposta da conta @${replicante.autor_usuario} (${replicante.autor_nome}), ${mencionado ? 'que foi marcada (mencionada) neste post' : 'que é quem foi respondido'}. Mantenha a mesma voz e personalidade${replicante.exemplos ? ` (ela já escreveu: ${replicante.exemplos.map((t: string) => `"${t}"`).join(' / ')})` : ' do que essa conta escreveu antes'} e reaja ao que disseram.`
  : `Crie ${qtd} respostas de perfis INVENTADOS de moradores de Neveris (nunca use personagens conhecidos nem pessoas reais).
Cada perfil tem uma personalidade diferente (fã, crítico, curioso, piadista, fofoqueiro, alguém de outra região...).`}
Escreva em português do Brasil, no tom de rede social: frases curtas, gírias ocasionais, emojis com moderação, até 220 caracteres.
Pode citar as regiões de Neveris quando fizer sentido. Mantenha tudo adequado e sem conteúdo explícito.
${arrobas.length ? `Contas dos personagens da história, que podem ser marcadas com @ de vez em quando (sem exagero): ${arrobas.join(', ')}.` : ''}
Responda SOMENTE com JSON: uma lista de objetos {"nome": "...", "usuario": "handle_sem_arroba_minusculo", "texto": "..."}.`

    // a foto do post vai junto para a IA ver (até ~4 MB)
    const partes: any[] = [{ text: prompt }]
    if (post.imagem_url) {
      try {
        const fr = await fetch(post.imagem_url)
        const tipo = fr.headers.get('content-type') || 'image/jpeg'
        const buf = new Uint8Array(await fr.arrayBuffer())
        if (fr.ok && tipo.startsWith('image/') && buf.length < 4_000_000) {
          let bin = ''
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
          partes.push({ inlineData: { mimeType: tipo, data: btoa(bin) } })
        }
      } catch { /* sem a foto, a IA responde só pelo texto */ }
    }
    const g = await gerar(chave, {
      contents: [{ role: 'user', parts: partes }],
      generationConfig: { responseMimeType: 'application/json', temperature: 1.0 },
    })
    if (!g.ok) {
      const lotado = g.status === 503 || g.status === 429
      return json({ erro: lotado ? 'lotado' : 'gemini', status: g.status, mensagem: lotado
        ? 'Os servidores grátis do Gemini estão cheios agora. Tente de novo em alguns minutos.'
        : (g.mensagem || 'O Gemini recusou o pedido.'), modelo: g.modelo }, 502)
    }
    const { d, modelo } = g
    const texto = d?.candidates?.[0]?.content?.parts?.map((p: any) => p.text).join('') || '[]'
    let lista: any[] = []
    try { lista = JSON.parse(texto) } catch { lista = [] }
    if (!Array.isArray(lista)) lista = lista ? [lista] : []

    const linhas = lista.slice(0, qtd).filter((x) => x?.texto).map((x) => ({
      cronica_id: post.cronica_id,
      resposta_a: post.id,
      autor_nome: replicante ? replicante.autor_nome : String(x.nome || 'Morador de Neveris').slice(0, 60),
      autor_usuario: replicante ? replicante.autor_usuario : limparUsuario(x.usuario),
      autor_cor: replicante?.autor_cor || cor(),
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

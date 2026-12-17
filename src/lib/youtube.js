// Carrega a API oficial do player do YouTube (uma vez só)
let promessa = null
export function carregarApiYouTube() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (promessa) return promessa
  promessa = new Promise((resolve, reject) => {
    const anterior = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => { anterior?.(); resolve(window.YT) }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => { promessa = null; reject(new Error('Não foi possível carregar o player do YouTube.')) }
    document.head.appendChild(s)
  })
  return promessa
}

// Tira o ID da playlist de um link do YouTube Music (ou aceita o ID puro)
export function extrairPlaylist(texto) {
  const t = (texto || '').trim()
  if (!t) throw new Error('Cole o link de uma playlist do YouTube Music.')
  if (/^[A-Za-z0-9_-]{10,80}$/.test(t)) return validarId(t)
  let url
  try { url = new URL(t.startsWith('http') ? t : `https://${t}`) } catch { throw new Error('Esse link não parece válido.') }
  if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) {
    throw new Error('Use um link do YouTube Music (music.youtube.com).')
  }
  const lista = url.searchParams.get('list')
  if (!lista) throw new Error('Esse link não é de uma playlist. Abra a playlist no YouTube Music e copie o link dela.')
  if (/^(LM|LL|WL)$/.test(lista)) throw new Error('Essa é uma lista pessoal (como "Músicas curtidas") e não pode ser tocada fora do YouTube. Use uma playlist pública ou não listada.')
  return validarId(lista)
}

// IDs de playlist do YouTube têm pelo menos 18 caracteres (o mais comum é 34)
function validarId(id) {
  if (id.length < 18) {
    throw new Error(`O link parece incompleto: o código da playlist ("${id}") está curto demais. No YouTube Music, abra a playlist, toque em Compartilhar → Copiar link e cole o link inteiro.`)
  }
  return id
}

export const ESTADO_YT = { FIM: 0, TOCANDO: 1, PAUSADO: 2, CARREGANDO: 3, PRONTO: 5 }

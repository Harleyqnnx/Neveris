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

// Playlists com código curto existem só dentro do YouTube Music (por exemplo, as importadas
// pelo TuneMyMusic) e o player do YouTube não consegue tocá-las. As que funcionam têm 18+ caracteres.
function validarId(id) {
  if (id.length < 18) {
    throw new Error(`Esta playlist ("${id}") só existe dentro do YouTube Music (costuma acontecer com playlists importadas de outros apps, como o TuneMyMusic), e o player do YouTube não consegue tocá-la. Crie uma playlist nova no YouTube Music, adicione as músicas e use o link dela.`)
  }
  return id
}

export const ESTADO_YT = { FIM: 0, TOCANDO: 1, PAUSADO: 2, CARREGANDO: 3, PRONTO: 5 }

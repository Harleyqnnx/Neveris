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

// Lê um link do YouTube Music (ou do YouTube): playlist ou música avulsa.
// Playlist -> o próprio ID; música avulsa -> "v:" + ID do vídeo (tocada como uma playlist de uma faixa)
export const PREFIXO_MUSICA = 'v:'
export const ehMusicaAvulsa = (listId) => typeof listId === 'string' && listId.startsWith(PREFIXO_MUSICA)
export const idDaMusica = (listId) => listId.slice(PREFIXO_MUSICA.length)

const ID_VIDEO = /^[A-Za-z0-9_-]{11}$/

export function extrairLink(texto) {
  const t = (texto || '').trim()
  if (!t) throw new Error('Cole o link de uma playlist ou de uma música do YouTube Music.')
  // código puro: 11 caracteres é vídeo; o resto é playlist
  if (ID_VIDEO.test(t) && !/^(PL|OL|RD|UU|FL)/.test(t)) return { listId: PREFIXO_MUSICA + t, tipo: 'musica' }
  if (/^[A-Za-z0-9_-]{10,80}$/.test(t)) return { listId: validarId(t), tipo: 'playlist' }
  let url
  try { url = new URL(t.startsWith('http') ? t : `https://${t}`) } catch { throw new Error('Esse link não parece válido.') }
  if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(url.hostname)) {
    throw new Error('Use um link do YouTube Music (music.youtube.com).')
  }
  const lista = url.searchParams.get('list')
  // ID do vídeo: watch?v=, youtu.be/ID, /shorts/ID, /embed/ID, /live/ID
  let video = url.searchParams.get('v')
  if (!video && /(^|\.)youtu\.be$/.test(url.hostname)) video = url.pathname.slice(1).split('/')[0]
  if (!video) video = (url.pathname.match(/^\/(?:shorts|embed|live)\/([^/?#]+)/) || [])[1]
  const listaPessoal = lista && /^(LM|LL|WL)$/.test(lista)
  const mix = lista && /^RD/.test(lista) // "rádio"/mix gerado pelo YouTube: fica só a música
  if (lista && !listaPessoal && !mix) return { listId: validarId(lista), tipo: 'playlist' }
  if (video && ID_VIDEO.test(video)) return { listId: PREFIXO_MUSICA + video, tipo: 'musica' }
  if (listaPessoal) throw new Error('Essa é uma lista pessoal (como "Músicas curtidas") e não pode ser tocada fora do YouTube. Use uma playlist pública ou não listada, ou o link de uma música.')
  throw new Error('Não achei uma playlist nem uma música nesse link. No YouTube Music, use Compartilhar → Copiar link.')
}

// mantido para quem ainda chama pelo nome antigo
export function extrairPlaylist(texto) { return extrairLink(texto).listId }

// IDs de playlist do YouTube Music variam de tamanho (as novas têm códigos curtos, ex.: PLbKTnLnR5VVc)
function validarId(id) {
  if (id.length < 10) throw new Error('Esse código de playlist está curto demais. Copie o link inteiro em Compartilhar → Copiar link.')
  return id
}

export const ESTADO_YT = { FIM: 0, TOCANDO: 1, PAUSADO: 2, CARREGANDO: 3, PRONTO: 5 }

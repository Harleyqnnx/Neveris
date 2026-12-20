import { useCallback, useEffect, useRef, useState } from 'react'
import { Estrela } from './Icones'
import { enviarImagem } from '../lib/supabase'

// Campo de imagem dos editores: clicar, arrastar o arquivo ou colar (Ctrl+V).
// Mostra a imagem no formato em que ela vai aparecer no site; dá para arrastar e aproximar.
// Por padrão a imagem fica centralizada.
//
// valor: { url, original, ajuste: { x, y, zoom }, alterado, previa }
//   url: a imagem que o site mostra (já recortada)
//   original: a imagem inteira, guardada para poder reajustar
//   ajuste: centro do recorte (0 a 1 da largura/altura da original) e zoom (1 a 4)
// Com ajustavel = false (mapas), a imagem é mostrada inteira, sem recorte.

export const CENTRO = { x: 0.5, y: 0.5, zoom: 1 }
const ZOOM_MAX = 4

const ehTextoLongo = (el) => el && (el.tagName === 'TEXTAREA' || el.isContentEditable)

function imagemDoEvento(dados) {
  for (const item of dados?.items || []) {
    if (item.kind === 'file' && item.type.startsWith('image/')) return item.getAsFile()
  }
  for (const f of dados?.files || []) if (f.type.startsWith('image/')) return f
  return null
}

// tamanho do recorte (em px da original) para a proporção do quadro e o zoom.
// Zoom 1 = a imagem preenche o quadro; abaixo de 1, ela vai afastando até caber inteira,
// e o espaço que sobra é preenchido pelo fundo escolhido.
function recorte(iw, ih, aspecto, ajuste) {
  let cw, ch
  if (iw / ih > aspecto) { ch = ih; cw = ih * aspecto } else { cw = iw; ch = iw / aspecto }
  cw /= ajuste.zoom; ch /= ajuste.zoom
  const cx = cw >= iw ? iw / 2 : Math.min(Math.max(ajuste.x * iw, cw / 2), iw - cw / 2)
  const cy = ch >= ih ? ih / 2 : Math.min(Math.max(ajuste.y * ih, ch / 2), ih - ch / 2)
  return { sx: cx - cw / 2, sy: cy - ch / 2, cw, ch, cx, cy }
}

// zoom em que a imagem inteira cabe no quadro
export function zoomInteira(iw, ih, aspecto) {
  const r = iw / ih
  return Math.min(1, aspecto / r, r / aspecto)
}

export const FUNDOS = { auto: 'Cor da borda', desfocado: 'Desfocado', escuro: 'Escuro', claro: 'Claro' }
const COR_FUNDO = { escuro: '#120E18', claro: '#F6ECDD' }

// cor média da borda da imagem (para o fundo combinar com ela); 'transparent' se a borda for transparente
function corDaBorda(img) {
  try {
    const n = 48
    const c = document.createElement('canvas')
    c.width = n; c.height = n
    const g = c.getContext('2d', { willReadFrequently: true })
    g.drawImage(img, 0, 0, n, n)
    const d = g.getImageData(0, 0, n, n).data
    // mediana de cada canal: traços e sombras perto da borda não puxam a cor
    const rs = [], gs = [], bs = []
    let vazios = 0, total = 0
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (x > 1 && x < n - 2 && y > 1 && y < n - 2) continue
        const i = (y * n + x) * 4
        total++
        if (d[i + 3] < 40) { vazios++; continue }
        rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2])
      }
    }
    if (vazios > total / 2 || !rs.length) return 'transparent'
    const med = (v) => { v.sort((x, y) => x - y); return v[v.length >> 1] }
    const h = (v) => med(v).toString(16).padStart(2, '0')
    return `#${h(rs)}${h(gs)}${h(bs)}`
  } catch {
    return COR_FUNDO.escuro
  }
}

function corDoFundo(fundo, borda) {
  if (fundo === 'escuro' || fundo === 'claro') return COR_FUNDO[fundo]
  if (fundo === 'desfocado') return COR_FUNDO.escuro
  return borda || COR_FUNDO.escuro
}

function limitar(ajuste, iw, ih, aspecto) {
  const r = recorte(iw, ih, aspecto, ajuste)
  return { ...ajuste, x: r.cx / iw, y: r.cy / ih }
}

function carregar(src) {
  return new Promise((ok, falha) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => ok(img)
    img.onerror = () => falha(new Error('Não foi possível abrir a imagem para recortar.'))
    img.src = src
  })
}

// Na hora de salvar: gera e envia o recorte, se a imagem ou o ajuste mudaram
// aspecto = 'livre' (capas das crônicas): por padrão a imagem fica inteira, no formato dela ("Automático").
// Escolhendo outro formato, dá para posicionar e aproximar à vontade.
export const FORMATOS = { auto: 'Automático', original: 'Da imagem', '16:9': '16:9', '4:3': '4:3', '1:1': 'Quadrado', '3:4': 'Retrato' }
export function aspectoDe(aspecto, ajuste, iw, ih) {
  if (aspecto !== 'livre') return aspecto
  const f = ajuste?.formato || 'auto'
  if (!f.includes(':')) return iw && ih ? iw / ih : 16 / 9
  const [a, b] = f.split(':').map(Number)
  return a / b
}

export async function prepararImagem(valor, { pasta, aspecto, ajustavel = true, larguraMax = 1400 }) {
  if (!valor?.url) return { url: null, original: null, ajuste: null }
  if (valor.url.startsWith('blob:')) throw new Error('a imagem ainda está sendo enviada. Espere um instante e salve de novo.')
  if (!ajustavel || !valor.alterado) return { url: valor.url, original: valor.original || null, ajuste: valor.ajuste || null }
  const original = valor.original || valor.url
  // automático: guarda a imagem inteira, sem recorte
  if (aspecto === 'livre' && (valor.ajuste?.formato || 'auto') === 'auto') return { url: original, original, ajuste: { ...CENTRO, formato: 'auto' } }
  const img = await carregar(valor.previa || original)
  const ajuste = valor.ajuste || CENTRO
  const iw = img.naturalWidth, ih = img.naturalHeight
  aspecto = aspectoDe(aspecto, ajuste, iw, ih)
  const { sx, sy, cw, ch } = recorte(iw, ih, aspecto, ajuste)
  const escala = Math.min(1, larguraMax / cw, larguraMax / aspecto / ch)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(cw * escala)
  canvas.height = Math.round(ch * escala)
  const g = canvas.getContext('2d')
  g.imageSmoothingQuality = 'high'
  const k = canvas.width / cw
  // se a imagem não preenche o quadro todo, pinta o fundo primeiro
  const sobra = cw > iw + 0.5 || ch > ih + 0.5
  const fundo = ajuste.fundo || 'auto'
  const cor = sobra ? corDoFundo(fundo, corDaBorda(img)) : null
  if (sobra && fundo === 'desfocado') {
    const kc = Math.max(canvas.width / iw, canvas.height / ih) * 1.1
    g.filter = `blur(${Math.round(canvas.width / 18)}px) brightness(.75)`
    g.drawImage(img, (canvas.width - iw * kc) / 2, (canvas.height - ih * kc) / 2, iw * kc, ih * kc)
    g.filter = 'none'
  } else if (sobra && cor !== 'transparent') {
    g.fillStyle = cor
    g.fillRect(0, 0, canvas.width, canvas.height)
  }
  g.drawImage(img, -sx * k, -sy * k, iw * k, ih * k)
  const png = /\.png($|\?)/i.test(original) || valor.tipo === 'image/png' || cor === 'transparent'
  const tipo = png ? 'image/png' : 'image/jpeg'
  const blob = await new Promise((ok) => canvas.toBlob(ok, tipo, 0.92))
  const arquivo = new File([blob], png ? 'recorte.png' : 'recorte.jpg', { type: tipo })
  const url = await enviarImagem(arquivo, pasta)
  return { url, original, ajuste }
}

export default function CampoImagem({ rotulo, valor, onMudar, aspecto: aspectoBase = 3 / 4, pasta, ajustavel: ajustavelBase = true, colarNaPagina = false, ajuda, limiteMB = 25 }) {
  const quadro = useRef(null)
  const entrada = useRef(null)
  const arraste = useRef(null)
  const [tamQuadro, setTamQuadro] = useState({ w: 0, h: 0 })
  const [natural, setNatural] = useState(null)
  const [borda, setBorda] = useState(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const [soltando, setSoltando] = useState(false)
  const valorRef = useRef(valor)
  valorRef.current = valor

  const src = valor?.previa || valor?.original || valor?.url
  const ajuste = valor?.ajuste || CENTRO
  const livre = aspectoBase === 'livre'
  const formato = ajuste.formato || 'auto'
  const ajustavel = ajustavelBase && !(livre && formato === 'auto')
  const aspecto = aspectoDe(aspectoBase, ajuste, natural?.w, natural?.h)
  function escolherFormato(f) {
    const atual = valorRef.current
    onMudar({ ...atual, ajuste: { ...CENTRO, fundo: atual.ajuste?.fundo || 'auto', formato: f }, alterado: true })
  }

  useEffect(() => {
    const el = quadro.current
    if (!el) return
    const medir = () => setTamQuadro({ w: el.clientWidth, h: el.clientHeight })
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => { setNatural(null) }, [src])

  const receber = useCallback(async (arquivo) => {
    if (!arquivo || !arquivo.type.startsWith('image/')) return
    if (arquivo.size > limiteMB * 1024 * 1024) { setErro(`A imagem passa de ${limiteMB} MB. Exporte numa resolução menor ou em JPG/WebP.`); return }
    setErro(''); setEnviando(true)
    const previa = URL.createObjectURL(arquivo)
    onMudar({ url: previa, original: null, previa, ajuste: CENTRO, alterado: true, tipo: arquivo.type, nova: true })
    try {
      const original = await enviarImagem(arquivo, pasta)
      const atual = valorRef.current
      if (atual?.previa === previa) onMudar({ ...atual, url: original, original })
    } catch (e) {
      setErro('Não foi possível enviar a imagem: ' + e.message)
      onMudar({ url: '', original: null, ajuste: null, alterado: true })
    } finally {
      setEnviando(false)
    }
  }, [onMudar, pasta, limiteMB])

  // colar com Ctrl+V em qualquer lugar da página (menos dentro de um texto longo)
  useEffect(() => {
    if (!colarNaPagina) return
    const colar = (e) => {
      if (ehTextoLongo(e.target) && !quadro.current?.contains(e.target)) return
      const arquivo = imagemDoEvento(e.clipboardData)
      if (!arquivo) return
      e.preventDefault()
      receber(arquivo)
    }
    document.addEventListener('paste', colar)
    return () => document.removeEventListener('paste', colar)
  }, [colarNaPagina, receber])

  function mudarAjuste(fn) {
    if (!natural || !ajustavel) return
    const atual = valorRef.current
    const prox = fn(atual.ajuste || CENTRO)
    const novo = limitar(prox, natural.w, natural.h, aspectoDe(aspectoBase, prox, natural.w, natural.h))
    onMudar({ ...atual, ajuste: novo, alterado: true })
  }

  // imagem carregada: mede, pega a cor da borda e, se for nova, escolhe o enquadramento inicial
  function aoCarregar(e) {
    const el = e.currentTarget
    const n = { w: el.naturalWidth, h: el.naturalHeight }
    setNatural(n)
    setBorda(corDaBorda(el))
    const atual = valorRef.current
    if (livre && atual?.nova) {
      onMudar({ ...atual, nova: false, ajuste: { ...CENTRO, formato: 'auto' } })
    } else if (ajustavel && atual?.nova) {
      // se preencher o quadro cortaria mais de 15% da imagem, ela entra inteira
      const zMin = zoomInteira(n.w, n.h, aspecto)
      onMudar({ ...atual, nova: false, ajuste: { ...CENTRO, zoom: 1 - zMin > 0.15 ? zMin : 1, fundo: 'auto' } })
    }
  }

  const zoomMin = natural && ajustavel ? zoomInteira(natural.w, natural.h, aspecto) : 1
  const temSobra = ajustavel && natural && ajuste.zoom < 0.999

  // posição e tamanho da imagem dentro do quadro
  let estilo = {}
  if (natural && tamQuadro.w) {
    if (ajustavel) {
      const r = recorte(natural.w, natural.h, aspecto, ajuste)
      const k = tamQuadro.w / r.cw
      estilo = { width: natural.w * k, height: natural.h * k, left: -r.sx * k, top: -r.sy * k }
    } else {
      const k = Math.min(tamQuadro.w / natural.w, tamQuadro.h / natural.h)
      estilo = { width: natural.w * k, height: natural.h * k, left: (tamQuadro.w - natural.w * k) / 2, top: (tamQuadro.h - natural.h * k) / 2 }
    }
  }

  function baixo(e) {
    if (!src) { entrada.current?.click(); return }
    if (!ajustavel || !natural) return
    quadro.current.setPointerCapture(e.pointerId)
    arraste.current = { x: e.clientX, y: e.clientY }
  }
  function mover(e) {
    if (!arraste.current || !natural) return
    const dx = e.clientX - arraste.current.x, dy = e.clientY - arraste.current.y
    arraste.current = { x: e.clientX, y: e.clientY }
    const k = estilo.width / natural.w // px de tela por px da original
    mudarAjuste((a) => ({ ...a, x: a.x - dx / k / natural.w, y: a.y - dy / k / natural.h }))
  }
  function cima() { arraste.current = null }

  useEffect(() => {
    const el = quadro.current
    if (!el) return
    const roda = (e) => {
      if (!src || !ajustavel || !natural) return
      e.preventDefault()
      mudarAjuste((a) => ({ ...a, zoom: Math.min(ZOOM_MAX, Math.max(zoomMin, a.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08))) }))
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  })

  return (
    <div className="campo campo-imagem">
      <label>{rotulo}</label>
      <div
        ref={quadro}
        tabIndex={0}
        role="button"
        aria-label={src ? `${rotulo}: arraste para ajustar` : `${rotulo}: clique, arraste ou cole uma imagem`}
        className={`quadro-imagem ${src ? 'com-imagem' : ''} ${ajustavel && src ? 'ajustavel' : ''} ${soltando ? 'soltando' : ''}`}
        style={{ aspectRatio: !ajustavel && natural ? natural.w / natural.h : aspecto, maxHeight: !ajustavel ? '70vh' : undefined, ...(livre && ajustavel ? { width: `min(100%, calc(60vh * ${aspecto}))`, marginInline: 'auto' } : {}), background: temSobra && (ajuste.fundo || 'auto') !== 'desfocado' ? (corDoFundo(ajuste.fundo || 'auto', borda) === 'transparent' ? undefined : corDoFundo(ajuste.fundo || 'auto', borda)) : undefined }}
        onPointerDown={baixo} onPointerMove={mover} onPointerUp={cima} onPointerCancel={cima}
        onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === ' ') && !src) { e.preventDefault(); entrada.current?.click() } }}
        onPaste={(e) => { const f = imagemDoEvento(e.clipboardData); if (f) { e.preventDefault(); e.stopPropagation(); receber(f) } }}
        onDragOver={(e) => { e.preventDefault(); setSoltando(true) }}
        onDragLeave={() => setSoltando(false)}
        onDrop={(e) => { e.preventDefault(); setSoltando(false); receber(imagemDoEvento(e.dataTransfer)) }}
      >
        {src && temSobra && ajuste.fundo === 'desfocado' && <img className="quadro-fundo" src={src} alt="" draggable="false" />}
        {src ? (
          <img src={src} alt="" draggable="false" style={estilo}
            onLoad={aoCarregar} />
        ) : (
          <span className="quadro-vazio">
            <Estrela tamanho={28} />
            <strong>Clique, arraste ou cole</strong>
            <small>Ctrl+V cola a imagem copiada</small>
          </span>
        )}
        {enviando && <span className="quadro-enviando">Enviando…</span>}
      </div>
      <input ref={entrada} type="file" accept="image/*" hidden onChange={(e) => { receber(e.target.files?.[0]); e.target.value = '' }} />

      {src && (
        <div className="quadro-controles">
          {livre && ajustavelBase && (
            <div className="quadro-fundos" role="group" aria-label="Formato da capa">
              <span>Formato</span>
              {Object.entries(FORMATOS).map(([k, nome]) => (
                <button key={k} type="button" className={formato === k ? 'ativo' : ''} aria-pressed={formato === k} onClick={() => escolherFormato(k)}>{nome}</button>
              ))}
            </div>
          )}
          {ajustavel && (
            <>
              <label className="quadro-zoom">
                <span>Zoom</span>
                <input type="range" min={zoomMin} max={ZOOM_MAX} step="0.01" value={ajuste.zoom}
                  onChange={(e) => mudarAjuste((a) => ({ ...a, zoom: Number(e.target.value) }))} aria-label="Zoom da imagem" />
              </label>
              {zoomMin < 0.999 && (
                <button type="button" className={`botao pequeno secundario ${Math.abs(ajuste.zoom - zoomMin) < 0.005 ? 'ativo' : ''}`}
                  onClick={() => mudarAjuste((a) => ({ ...CENTRO, zoom: zoomMin, fundo: a.fundo || 'auto', formato: a.formato }))}>Imagem inteira</button>
              )}
              <button type="button" className={`botao pequeno secundario ${Math.abs(ajuste.zoom - 1) < 0.005 && ajuste.x === 0.5 && ajuste.y === 0.5 ? 'ativo' : ''}`}
                onClick={() => mudarAjuste((a) => ({ ...CENTRO, fundo: a.fundo || 'auto', formato: a.formato }))}>Preencher</button>
            </>
          )}
          {temSobra && (
            <div className="quadro-fundos" role="group" aria-label="Fundo do espaço que sobra">
              <span>Fundo</span>
              {Object.entries(FUNDOS).map(([k, nome]) => (
                <button key={k} type="button" className={(ajuste.fundo || 'auto') === k ? 'ativo' : ''} aria-pressed={(ajuste.fundo || 'auto') === k}
                  onClick={() => mudarAjuste((a) => ({ ...a, fundo: k }))}>
                  <i style={{ background: k === 'desfocado' ? 'linear-gradient(135deg,#7A6D7F,#E07A2E)' : corDoFundo(k, borda) === 'transparent' ? 'repeating-conic-gradient(#999 0 25%, #fff 0 50%) 0 0/8px 8px' : corDoFundo(k, borda) }} />
                  {nome}
                </button>
              ))}
            </div>
          )}
          <button type="button" className="botao pequeno secundario" onClick={() => entrada.current?.click()}>Trocar</button>
          <button type="button" className="botao pequeno secundario" onClick={() => onMudar({ url: '', original: null, ajuste: null, alterado: true })}>Remover</button>
        </div>
      )}
      {src && ajustavel && <small>Arraste a imagem para ajustar o enquadramento. Assim ela vai aparecer no site.</small>}
      {src && livre && !ajustavel && <small>Automático: a imagem aparece inteira, no formato dela. Escolha outro formato para posicionar e aproximar.</small>}
      {ajuda && <small>{ajuda}</small>}
      {erro && <small className="quadro-erro">{erro}</small>}
    </div>
  )
}

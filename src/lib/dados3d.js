import * as THREE from 'three'

// ---------- Geometrias ----------

// d10: trapezoedro pentagonal (10 faces em forma de pipa)
function geometriaD10() {
  const a = 0.105
  const h = (a * (1 + Math.cos(Math.PI / 5))) / (1 - Math.cos(Math.PI / 5))
  const T = new THREE.Vector3(0, h, 0)
  const B = new THREE.Vector3(0, -h, 0)
  const U = [], L = []
  for (let i = 0; i < 5; i++) {
    const au = (i * 2 * Math.PI) / 5
    const al = au + Math.PI / 5
    U.push(new THREE.Vector3(Math.cos(au), a, Math.sin(au)))
    L.push(new THREE.Vector3(Math.cos(al), -a, Math.sin(al)))
  }
  const tris = []
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5
    // pipa de cima: T, U[i], L[i], U[j]
    tris.push([T, U[j], L[i]], [T, L[i], U[i]])
    // pipa de baixo: B, L[i], U[j], L[j]
    tris.push([B, L[i], U[j]], [B, L[j], L[i]])
  }
  const pos = []
  for (const t of tris) for (const v of t) pos.push(v.x, v.y, v.z)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

export function geometriaBase(lados) {
  switch (lados) {
    case 4: return new THREE.TetrahedronGeometry(1.15)
    case 6: return new THREE.BoxGeometry(1.3, 1.3, 1.3)
    case 8: return new THREE.OctahedronGeometry(1.05)
    case 10: return geometriaD10()
    case 12: return new THREE.DodecahedronGeometry(1.05)
    case 20: return new THREE.IcosahedronGeometry(1.08)
    default: return null
  }
}

// Agrupa os triângulos em faces (mesma normal) e calcula centro, normal e "cima" de cada face
export function extrairFaces(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo
  const p = g.getAttribute('position')
  const grupos = new Map()
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    const n = new THREE.Vector3().subVectors(c, b).cross(new THREE.Vector3().subVectors(a, b)).normalize()
    // mesma face = normal praticamente igual (compara pelo ângulo, sem arredondar)
    // o dado é convexo e centrado na origem: a normal de fora aponta para o mesmo lado do triângulo
    if (n.dot(new THREE.Vector3().add(a).add(b).add(c)) < 0) n.negate()
    let gr = [...grupos.values()].find((x) => x.normal.dot(n) > 0.9995)
    if (!gr) { gr = { normal: n, verts: [] }; grupos.set(grupos.size, gr) }
    for (const v of [a, b, c]) if (!gr.verts.some((w) => w.distanceTo(v) < 1e-4)) gr.verts.push(v.clone())
  }
  return [...grupos.values()].map(({ normal, verts }) => {
    // garante que a normal aponta para fora
    const centro = verts.reduce((s, v) => s.add(v), new THREE.Vector3()).multiplyScalar(1 / verts.length)
    if (normal.dot(centro) < 0) normal.negate()
    let longe = verts[0], dMax = 0, dMin = Infinity
    for (const v of verts) {
      const d = v.distanceTo(centro)
      if (d > dMax + 1e-4) { dMax = d; longe = v }
      dMin = Math.min(dMin, d)
    }
    const cima = longe.clone().sub(centro)
    cima.sub(normal.clone().multiplyScalar(cima.dot(normal))).normalize()
    return { normal, centro, cima, raio: dMin }
  })
}

const FATOR_TEXTO = { 4: 0.9, 6: 0.9, 8: 0.92, 10: 0.8, 12: 1.05, 20: 0.92 }

// Ordem dos números nas faces (d6 com faces opostas somando 7)
function rotulosPara(lados, n, variante) {
  if (variante === 'dezenas') return Array.from({ length: 10 }, (_, i) => String(i * 10).padStart(2, '0'))
  if (variante === 'unidades') return Array.from({ length: 10 }, (_, i) => String(i))
  if (lados === 6) return ['1', '6', '2', '5', '3', '4']
  return Array.from({ length: n }, (_, i) => String(i + 1))
}

const cacheTextura = new Map()
function texturaTexto(texto, cor) {
  const chave = `${texto}|${cor}`
  if (cacheTextura.has(chave)) return cacheTextura.get(chave)
  const tam = 256
  const cv = document.createElement('canvas'); cv.width = cv.height = tam
  const ctx = cv.getContext('2d')
  ctx.fillStyle = cor
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const fonte = texto.length >= 2 ? 118 : 150
  ctx.font = `700 ${fonte}px 'Cormorant Garamond', Georgia, serif`
  ctx.fillText(texto, tam / 2, tam / 2 + 8)
  // sublinha 6 e 9 para não confundir
  if (texto === '6' || texto === '9') ctx.fillRect(tam / 2 - 30, tam / 2 + 62, 60, 10)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cacheTextura.set(chave, t)
  return t
}

// brilho percebido da cor (em sRGB, como o olho vê)
// Número sorteado: disco brilhante com o número escuro por cima
const DESTAQUE = { normal: '#F5E9E2', sucesso: '#E9B949', falha: '#D44D5C' }
export function texturaDestaque(texto, tipo = 'normal') {
  const chave = `destaque|${texto}|${tipo}`
  if (cacheTextura.has(chave)) return cacheTextura.get(chave)
  const tam = 256
  const cv = document.createElement('canvas'); cv.width = cv.height = tam
  const ctx = cv.getContext('2d')
  const cor = DESTAQUE[tipo] || DESTAQUE.normal
  const brilho = ctx.createRadialGradient(tam / 2, tam / 2, tam * 0.3, tam / 2, tam / 2, tam / 2)
  brilho.addColorStop(0, cor); brilho.addColorStop(1, 'rgba(0,0,0,0)')
  ctx.fillStyle = brilho; ctx.fillRect(0, 0, tam, tam)
  ctx.fillStyle = cor
  ctx.beginPath(); ctx.arc(tam / 2, tam / 2, tam * 0.36, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = tipo === 'falha' ? '#F5E9E2' : '#160029'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `700 ${texto.length >= 2 ? 104 : 132}px 'Cormorant Garamond', Georgia, serif`
  ctx.fillText(texto, tam / 2, tam / 2 + 7)
  if (texto === '6' || texto === '9') ctx.fillRect(tam / 2 - 26, tam / 2 + 56, 52, 9)
  const t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  cacheTextura.set(chave, t)
  return t
}

function luminancia(hex) {
  const n = parseInt(hex.replace('#', ''), 16)
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255
}

// Monta um dado 3D. Devolve o objeto e as faces (com o quaternion que deixa cada face virada para cima).
export function criarDado(lados, corHex, variante, apenas = null) {
  const geo = geometriaBase(lados === 100 ? 10 : lados)
  const faces = extrairFaces(geo)
  const rotulos = rotulosPara(lados === 100 ? 10 : lados, faces.length, variante)
  // modo vitrine: só a face do número que define o dado (ex.: "20" no d20)
  if (apenas !== null && !rotulos.includes(apenas)) rotulos[0] = apenas
  const corTexto = luminancia(corHex) > 0.6 ? '#160029' : '#F5E9E2'

  const grupo = new THREE.Group()
  const corpo = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: corHex, roughness: 0.38, metalness: 0.12, flatShading: true, side: THREE.DoubleSide,
  }))
  corpo.castShadow = true
  grupo.add(corpo)

  const arestas = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, 12),
    new THREE.LineBasicMaterial({ color: new THREE.Color(corHex).lerp(new THREE.Color('#ffffff'), 0.45), transparent: true, opacity: 0.6 }),
  )
  grupo.add(arestas)

  const tam = FATOR_TEXTO[lados === 100 ? 10 : lados] || 1
  faces.forEach((f, i) => {
    f.rotulo = rotulos[i]
    if (apenas !== null && f.rotulo !== apenas) return
    const plano = new THREE.Mesh(
      new THREE.PlaneGeometry(f.raio * 2 * tam, f.raio * 2 * tam),
      new THREE.MeshBasicMaterial({ map: texturaTexto(f.rotulo, corTexto), transparent: true, depthWrite: false }),
    )
    const direita = new THREE.Vector3().crossVectors(f.cima, f.normal)
    plano.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(direita, f.cima, f.normal))
    plano.position.copy(f.centro).addScaledVector(f.normal, 0.004)
    grupo.add(plano)
    f.plano = plano
    f.tamanho = f.raio * 2 * tam
  })

  return { objeto: grupo, faces }
}

// Quaternion que vira a face para cima (+Y), com o número de pé para quem olha a mesa
export function orientacaoFinal(face, giroY = 0) {
  const N = new THREE.Vector3(0, 1, 0)
  const U = new THREE.Vector3(0, 0, -1).applyAxisAngle(N, giroY)
  const R = new THREE.Vector3().crossVectors(U, N)
  const r = new THREE.Vector3().crossVectors(face.cima, face.normal)
  const A = new THREE.Matrix4().makeBasis(r, face.cima, face.normal)
  const B = new THREE.Matrix4().makeBasis(R, U, N)
  const M = B.multiply(A.transpose())
  return new THREE.Quaternion().setFromRotationMatrix(M)
}

export const LADOS_3D = new Set([4, 6, 8, 10, 12, 20, 100])

// Transforma o resultado de uma rolagem na lista de dados físicos (d100 vira dezena + unidade)
export function dadosFisicos(grupos) {
  const lista = []
  for (const g of grupos) {
    for (const d of g.dados) {
      if (g.lados === 100) {
        const v = d.v % 100
        lista.push({ lados: 100, variante: 'dezenas', rotulo: String(Math.floor(v / 10) * 10).padStart(2, '0'), mantido: d.mantido })
        lista.push({ lados: 100, variante: 'unidades', rotulo: String(v % 10), mantido: d.mantido })
      } else {
        const destaque = g.lados === 20 ? (d.v === 20 ? 'sucesso' : d.v === 1 ? 'falha' : 'normal') : 'normal'
        lista.push({ lados: g.lados, rotulo: String(d.v), mantido: d.mantido, destaque })
      }
    }
  }
  return lista
}

export { THREE }

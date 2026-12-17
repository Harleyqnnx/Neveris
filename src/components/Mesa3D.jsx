import { useEffect, useRef, useState } from 'react'
import { THREE, criarDado, orientacaoFinal, texturaDestaque } from '../lib/dados3d'

const DURACAO = 1400 // ms
const DURACAO_VITRINE = 650
const ESPACO = 2.6

function suave(t) { return 1 - Math.pow(1 - t, 3) }
function suave4(t) { return 1 - Math.pow(1 - t, 4) }

function webglDisponivel() {
  try {
    const c = document.createElement('canvas')
    return Boolean(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')))
  } catch { return false }
}

// Mesa com dados 3D. "dados" é a lista de dados físicos ({ lados, rotulo, variante, mantido });
// cada nova "rolagemId" dispara o lançamento, que termina com a face sorteada para cima.
// Em "vitrine" (antes de rolar) os dados só mostram o número que os define.
export default function Mesa3D({ dados, rolagemId, cor, vitrine = false, onFim, onSemWebgl }) {
  const caixa = useRef(null)
  const cena = useRef(null)
  const [pronto, setPronto] = useState(false)

  // monta renderizador, câmera e luzes uma vez
  useEffect(() => {
    if (!webglDisponivel()) { onSemWebgl?.(); return }
    const el = caixa.current
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.outputColorSpace = THREE.SRGBColorSpace
    el.appendChild(renderer.domElement)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200)

    scene.add(new THREE.HemisphereLight('#F5E9E2', '#2D1036', 1.1))
    const sol = new THREE.DirectionalLight('#ffffff', 2.2)
    sol.position.set(5, 14, 7)
    sol.castShadow = true
    sol.shadow.mapSize.set(1024, 1024)
    Object.assign(sol.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 40 })
    scene.add(sol)
    const magia = new THREE.PointLight('#8A74D6', 30, 30)
    magia.position.set(-7, 5, -3)
    scene.add(magia)

    const chao = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.28 }))
    chao.rotation.x = -Math.PI / 2
    chao.position.y = -1.05
    chao.receiveShadow = true
    scene.add(chao)

    const estado = { renderer, scene, camera, dados: [], anim: null, raf: 0, enquadre: 1 }
    cena.current = estado

    const desenhar = () => renderer.render(scene, camera)
    const redimensionar = () => {
      const { width, height } = el.getBoundingClientRect()
      renderer.setSize(width, height, false)
      camera.aspect = width / Math.max(height, 1)
      enquadrar(estado)
      camera.updateProjectionMatrix()
      desenhar()
    }
    estado.desenhar = desenhar
    estado.redimensionar = redimensionar
    const obs = new ResizeObserver(redimensionar)
    obs.observe(el)
    redimensionar()
    setPronto(true)

    return () => {
      obs.disconnect()
      cancelAnimationFrame(estado.raf)
      limpar(estado)
      renderer.dispose()
      el.removeChild(renderer.domElement)
      cena.current = null
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // a cada rolagem: troca os dados e anima
  useEffect(() => {
    const e = cena.current
    if (!e || !pronto) return
    cancelAnimationFrame(e.raf)
    limpar(e)
    if (!dados?.length) { e.desenhar(); return }

    const n = dados.length
    const cols = Math.max(1, Math.min(n, Math.ceil(Math.sqrt(n * Math.max(e.camera.aspect, 1) * 1.1))))
    const linhas = Math.ceil(n / cols)
    e.layout = { cols, linhas }
    enquadrar(e)
    e.camera.updateProjectionMatrix()

    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    e.dados = dados.map((d, i) => {
      const { objeto, faces } = criarDado(d.lados, cor, d.variante, vitrine ? d.rotulo : null)
      const face = faces.find((f) => f.rotulo === d.rotulo) || faces[0]
      const col = i % cols, lin = Math.floor(i / cols)
      const naLinha = lin === linhas - 1 ? n - lin * cols : cols
      const destino = new THREE.Vector3(
        (col - (naLinha - 1) / 2) * ESPACO + (Math.random() - 0.5) * 0.5,
        0,
        (lin - (linhas - 1) / 2) * ESPACO + (Math.random() - 0.5) * 0.4,
      )
      const inicio = new THREE.Vector3(destino.x + (Math.random() - 0.5) * 6, 0, destino.z + 5 + Math.random() * 3)
      const final = orientacaoFinal(face, (Math.random() - 0.5) * 0.7)
      const eixo = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      if (!d.mantido) objeto.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; o.material.opacity = 0.35 } })
      e.scene.add(objeto)
      return vitrine
        ? { objeto, destino, inicio: destino.clone(), final, eixo, giro: Math.PI * 0.5, atraso: i * 40, altura: 1.2, faces, face, d }
        : { objeto, destino, inicio, final, eixo, giro: Math.PI * (5 + Math.random() * 3), atraso: Math.random() * 120, altura: 4 + Math.random() * 2, faces, face, d }
    })
    const duracao = vitrine ? DURACAO_VITRINE : DURACAO

    const t0 = performance.now()
    const q = new THREE.Quaternion()
    const passo = (agora) => {
      let terminou = true
      for (const d of e.dados) {
        const t = reduzido ? 1 : Math.min(1, Math.max(0, (agora - t0 - d.atraso) / duracao))
        if (t < 1) terminou = false
        const k = suave(t)
        d.objeto.position.lerpVectors(d.inicio, d.destino, k)
        d.objeto.position.y = d.altura * Math.pow(1 - t, 2) * Math.abs(Math.cos(t * Math.PI * 2.5))
        q.setFromAxisAngle(d.eixo, d.giro * (1 - suave4(t)))
        d.objeto.quaternion.copy(q).multiply(d.final)
      }
      if (terminou && !vitrine) destacar(e.dados)
      e.desenhar()
      if (terminou && !vitrine) onFim?.()
      else e.raf = requestAnimationFrame(passo)
    }
    e.raf = requestAnimationFrame(passo)
  }, [rolagemId, pronto, vitrine]) // eslint-disable-line react-hooks/exhaustive-deps

  // troca de cor sem rolar de novo
  useEffect(() => {
    const e = cena.current
    if (!e || !e.dados.length) return
    for (const d of e.dados) {
      const corpo = d.objeto.children[0]
      corpo.material.color.set(cor)
    }
    e.desenhar()
  }, [cor])

  return <div ref={caixa} className="mesa-3d" />
}

// Quando os dados param: o número sorteado ganha um disco brilhante e os outros apagam
function destacar(dados) {
  for (const { faces, face, d } of dados) {
    for (const f of faces) {
      if (!f.plano) continue
      if (f === face && d.mantido) {
        f.plano.material.map = texturaDestaque(f.rotulo, d.destaque || 'normal')
        f.plano.material.needsUpdate = true
        f.plano.scale.setScalar(d.lados === 4 ? 0.8 : d.lados === 6 ? 0.9 : 1.05)
        f.plano.renderOrder = 2
      } else {
        f.plano.material.opacity = 0.3
      }
    }
  }
}

function enquadrar(e) {
  const { cols = 1, linhas = 1 } = e.layout || {}
  const largura = cols * ESPACO + 1.5
  const profundidade = linhas * ESPACO + 1.5
  const tan = Math.tan(THREE.MathUtils.degToRad(e.camera.fov / 2))
  const dist = Math.max(9, profundidade / (2 * tan) * 1.15, largura / (2 * tan * e.camera.aspect) * 1.1)
  // olha a mesa de cima, levemente inclinado
  e.camera.position.set(0, dist * 0.985, dist * 0.17)
  e.camera.lookAt(0, 0, 0)
}

function limpar(e) {
  for (const d of e.dados) {
    e.scene.remove(d.objeto)
    d.objeto.traverse((o) => {
      o.geometry?.dispose()
      if (o.material && o.material !== undefined) o.material.dispose()
    })
  }
  e.dados = []
}

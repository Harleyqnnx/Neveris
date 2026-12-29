import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

// Avisos de mensagem nova do Celular, em qualquer página do site (enquanto ele estiver aberto).
// Usa o mesmo papel escolhido no Celular deste aparelho (mestre ou jogador, história e personagem).
//  - jogador: avisa quando um personagem responde ao seu Escolhido
//  - mestre: avisa quando um jogador (Escolhido) escreve para um personagem do mestre
// Não avisa o que foi enviado deste aparelho nem a conversa que já está aberta na tela.

const lerConfig = () => { try { return JSON.parse(localStorage.getItem('neveris-celular') || '{}') } catch { return {} } }

// o Celular registra aqui o que acabou de enviar e a conversa aberta
const envios = new Map() // conversa_id -> até quando ignorar
export function marcarEnvioLocal(conversaId) { envios.set(conversaId, Date.now() + 6000) }
let conversaNaTela = null
export function definirConversaNaTela(id) { conversaNaTela = id }

export const PEDIDO_ABRIR = 'neveris-cel-abrir'

function tocarAviso() {
  try {
    const ac = new AudioContext()
    const o = ac.createOscillator(), g = ac.createGain()
    o.type = 'sine'; o.frequency.setValueAtTime(880, ac.currentTime); o.frequency.setValueAtTime(1320, ac.currentTime + 0.09)
    g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35)
    o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.4)
    setTimeout(() => ac.close(), 600)
  } catch { /* sem som */ }
}

export default function AvisosCelular() {
  const { admin } = useAuth()
  const navegar = useNavigate()
  const [avisos, setAvisos] = useState([])
  const [permissao, setPermissao] = useState(() => (typeof Notification !== 'undefined' ? Notification.permission : 'denied'))
  const cache = useRef(new Map()) // personagem_id -> { nome, tipo, imagem_url }

  async function pessoa(id) {
    if (!id) return null
    if (cache.current.has(id)) return cache.current.get(id)
    const { data } = await supabase.from('personagens').select('id, nome, tipo, imagem_url').eq('id', id).maybeSingle()
    if (data) cache.current.set(id, data)
    return data
  }

  useEffect(() => {
    if (!admin) return // o Celular é só para contas admin
    const canal = supabase.channel('avisos-celular')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'mensagens' }, async ({ new: m }) => {
        if (!m?.conversa_id) return
        if ((envios.get(m.conversa_id) || 0) > Date.now()) return // enviada daqui
        const cfg = lerConfig()
        if (!cfg.modo || !cfg.historiaId) return
        const { data: c } = await supabase.from('conversas').select('id, contato_id, remetente_personagem_id, cronica_id').eq('id', m.conversa_id).maybeSingle()
        if (!c || c.cronica_id !== cfg.historiaId) return
        const [contato, remetente] = await Promise.all([pessoa(c.contato_id), pessoa(c.remetente_personagem_id)])
        if (!contato || !remetente) return
        let de, para
        if (cfg.modo === 'jogador') {
          // conversa do meu Escolhido; quem escreveu foi o outro lado
          if (c.remetente_personagem_id !== cfg.euId || m.lado !== 'contato') return
          de = contato; para = remetente
        } else {
          // jogador (Escolhido) escrevendo para um personagem do mestre
          if (!(contato.tipo === 'personagem' && remetente.tipo === 'escolhido' && m.lado === 'jogador')) return
          de = remetente; para = contato
        }
        const naTela = conversaNaTela === c.id && document.visibilityState === 'visible'
        if (naTela) return
        const texto = m.texto || (m.imagem_url ? '📷 Foto' : 'Nova mensagem')
        const aviso = { id: m.id, conversa: c.id, de, para, texto, modo: cfg.modo }
        setAvisos((a) => [...a.filter((x) => x.conversa !== c.id), aviso].slice(-4))
        setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== m.id)), 9000)
        tocarAviso()
        // com o site em segundo plano, avisa também pelo sistema
        if (document.visibilityState !== 'visible' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try {
            const n = new Notification(`${de.nome}${cfg.modo === 'mestre' ? ` → ${para.nome}` : ''}`, { body: texto, icon: de.imagem_url || undefined, tag: 'neveris-' + c.id })
            n.onclick = () => { window.focus(); abrir(aviso); n.close() }
          } catch { /* navegador recusou */ }
        }
      })
      .subscribe()
    return () => { supabase.removeChannel(canal) }
  }, [admin]) // eslint-disable-line react-hooks/exhaustive-deps

  function abrir(a) {
    try { sessionStorage.setItem(PEDIDO_ABRIR, a.conversa) } catch { /* sem armazenamento */ }
    setAvisos((l) => l.filter((x) => x.id !== a.id))
    navegar('/celular')
    window.dispatchEvent(new Event(PEDIDO_ABRIR))
  }

  async function pedirPermissao() {
    try { setPermissao(await Notification.requestPermission()) } catch { /* sem suporte */ }
  }

  if (!avisos.length) return null
  return (
    <div className="avisos-cel" aria-live="polite">
      {avisos.map((a) => (
        <div key={a.id} className="aviso-cel" role="status">
          <button className="aviso-cel-abrir" onClick={() => abrir(a)}>
            <span className="aviso-cel-foto">{a.de.imagem_url ? <img src={a.de.imagem_url} alt="" /> : a.de.nome.charAt(0)}</span>
            <span className="aviso-cel-texto">
              <small>Mensagem{a.modo === 'mestre' ? ` para ${a.para.nome}` : ''}</small>
              <strong>{a.de.nome}</strong>
              <span>{a.texto}</span>
            </span>
          </button>
          <button className="aviso-cel-fechar" onClick={() => setAvisos((l) => l.filter((x) => x.id !== a.id))} aria-label="Dispensar">×</button>
          {permissao === 'default' && (
            <button className="aviso-cel-permitir" onClick={pedirPermissao}>Avisar também com o site em segundo plano</button>
          )}
        </div>
      ))}
    </div>
  )
}

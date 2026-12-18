import { useEffect, useMemo, useRef, useState } from 'react'
import { Estrela } from './Icones'

const semAcento = (s) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

// Campo com uma janela para escolher vários itens (tags, crônicas, personagens),
// com retrato, resumo e pesquisa. opcoes: [{ id, nome, imagem, resumo, etiqueta }]
export default function JanelaEscolha({
  rotulo, ajuda, titulo, busca: textoBusca = 'Pesquisar', opcoes, marcadas, onMudar,
  botaoVazio = '+ Escolher', botaoCheio = 'Mudar', vazio = 'Nada para escolher ainda.', escolhidasEm,
}) {
  const [aberta, setAberta] = useState(false)
  const [busca, setBusca] = useState('')
  const campoBusca = useRef(null)
  const escolhidas = marcadas.map((id) => opcoes.find((o) => o.id === id)).filter(Boolean)

  useEffect(() => {
    if (!aberta) return
    setTimeout(() => campoBusca.current?.focus(), 30)
    const esc = (e) => { if (e.key === 'Escape') setAberta(false) }
    document.addEventListener('keydown', esc)
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = antes }
  }, [aberta])

  const lista = useMemo(() => {
    const t = semAcento(busca.trim())
    if (!t) return opcoes
    return opcoes.filter((o) => [o.nome, o.resumo, o.etiqueta].some((v) => semAcento(v).includes(t)))
  }, [opcoes, busca])

  const alternar = (id) => onMudar(marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id])

  return (
    <div className="campo campo-escolha">
      <label>{rotulo}</label>
      {ajuda && <small>{ajuda}</small>}
      {escolhidasEm
        ? escolhidasEm(escolhidas, alternar)
        : escolhidas.length > 0 && (
          <div className="tags-escolha">
            {escolhidas.map((o) => (
              <span key={o.id} className="tag ativa">
                {o.nome}
                <button type="button" className="tag-tirar" onClick={() => alternar(o.id)} aria-label={`Tirar ${o.nome}`}>×</button>
              </span>
            ))}
          </div>
        )}
      <div className="tags-escolha">
        <button type="button" className="tag tag-abrir" onClick={() => setAberta(true)}>
          {escolhidas.length ? botaoCheio : botaoVazio}
        </button>
      </div>

      {aberta && (
        <div className="janela-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) setAberta(false) }}>
          <div className="janela-tags" role="dialog" aria-modal="true" aria-label={titulo || rotulo}>
            <div className="janela-tags-topo">
              <div>
                <strong>{titulo || rotulo}</strong>
                <small>{marcadas.length ? `${marcadas.length} escolhid${marcadas.length > 1 ? 'os' : 'o'}` : 'Nenhum escolhido'}</small>
              </div>
              <button type="button" className="janela-fechar" onClick={() => setAberta(false)} aria-label="Fechar">×</button>
            </div>
            <label className="janela-busca">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input ref={campoBusca} type="search" placeholder={textoBusca} value={busca}
                onChange={(e) => setBusca(e.target.value)} aria-label={textoBusca} />
            </label>
            <div className="janela-tags-lista">
              {opcoes.length === 0 && <p className="suave janela-vazia">{vazio}</p>}
              {opcoes.length > 0 && lista.length === 0 && <p className="suave janela-vazia">Nada encontrado com “{busca}”.</p>}
              {lista.map((o) => {
                const marcada = marcadas.includes(o.id)
                return (
                  <button key={o.id} type="button" className={`janela-tag ${marcada ? 'marcada' : ''}`} aria-pressed={marcada} onClick={() => alternar(o.id)}>
                    <span className="janela-tag-foto">
                      {o.imagem ? <img src={o.imagem} alt="" loading="lazy" /> : <Estrela tamanho={22} />}
                    </span>
                    <span className="janela-tag-texto">
                      <strong>{o.nome} {o.etiqueta && <em>{o.etiqueta}</em>}</strong>
                      <small>{o.resumo || 'Sem resumo ainda.'}</small>
                    </span>
                    <span className="janela-tag-marca" aria-hidden="true">{marcada ? '✓' : ''}</span>
                  </button>
                )
              })}
            </div>
            <div className="janela-tags-rodape">
              <button type="button" className="botao" onClick={() => setAberta(false)}>Pronto</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

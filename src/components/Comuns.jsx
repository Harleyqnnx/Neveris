import { Link } from 'react-router-dom'
import { Estrela } from './Icones'
import { TIPOS } from '../lib/dados'

export function Carregando() {
  return <div className="carregando" role="status" aria-label="Carregando"><Estrela tamanho={40} /></div>
}

export function Vazio({ titulo, children }) {
  return (
    <div className="vazio">
      <Estrela tamanho={32} />
      <h3>{titulo}</h3>
      {children && <p style={{ margin: 0 }}>{children}</p>}
    </div>
  )
}

// livre: a imagem aparece inteira, no formato dela (Bestiário em mosaico, como nas crônicas)
export function CartaoPersonagem({ p, mostrarPrivado, livre = false }) {
  const escolhido = p.tipo === 'escolhido'
  return (
    <Link to={`/personagem/${p.slug}`} className={`cartao ${escolhido ? 'escolhido' : ''} ${livre ? 'livre' : ''}`}>
      <div className="cartao-imagem">
        {!escolhido && <span className="selo">{TIPOS[p.tipo] || p.tipo}</span>}
        {mostrarPrivado && !p.publico && <span className="selo privado">Privado</span>}
        {p.imagem_url
          ? <img src={livre ? p.imagem_original || p.imagem_url : p.imagem_url} alt={p.nome} loading="lazy" />
          : <div className="sem-imagem"><Estrela tamanho={48} /></div>}
      </div>
      <div className="cartao-corpo">
        <h3>{p.nome}</h3>
        {/* só o título da ficha; sem título, nada embaixo do nome */}
        {p.epiteto && <p>{p.epiteto}</p>}
        {p.categorias?.length > 0 && (
          <div className="cartao-tags">
            {p.categorias.slice(0, 3).map((c) => <span key={c} className="tag pequena">{c}</span>)}
            {p.categorias.length > 3 && <span className="tag pequena">+{p.categorias.length - 3}</span>}
          </div>
        )}
        {p.tags?.length > 0 && (
          <div className="cartao-tags">
            {p.tags.slice(0, 3).map((tg) => <span key={tg.id} className="tag pequena">{tg.nome}</span>)}
            {p.tags.length > 3 && <span className="tag pequena">+{p.tags.length - 3}</span>}
          </div>
        )}
      </div>
    </Link>
  )
}

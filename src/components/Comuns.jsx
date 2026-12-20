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
  const subtitulo = escolhido
    ? [p.jogador && `Jogado por ${p.jogador}`, p.academia].filter(Boolean).join(' · ')
    : [p.academia].filter(Boolean).join(' · ')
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
        <p>{p.epiteto || subtitulo || '\u00a0'}</p>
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

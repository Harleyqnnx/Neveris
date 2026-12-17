import { Link } from 'react-router-dom'
import { Coroa, Estrela, Mapa, Moldura, Pena } from '../components/Icones'
import { CartaoPersonagem } from '../components/Comuns'
import { CATEGORIAS, formatarData, useConsulta } from '../lib/dados'

const ESTRELAS = [
  { top: '18%', left: '12%', t: 18, d: '0s' },
  { top: '28%', left: '84%', t: 26, d: '1.2s' },
  { top: '68%', left: '8%', t: 14, d: '2.1s' },
  { top: '74%', left: '88%', t: 20, d: '.6s' },
  { top: '12%', left: '58%', t: 12, d: '2.8s' },
  { top: '82%', left: '40%', t: 10, d: '1.7s' },
]

export default function Inicio() {
  const escolhidos = useConsulta((sb) =>
    sb.from('personagens').select('*').eq('tipo', 'escolhido').eq('publico', true)
      .order('ordem').order('created_at').limit(4))
  const cronicas = useConsulta((sb) =>
    sb.from('cronicas').select('id, titulo, slug, categoria, resumo, capa_url, created_at')
      .eq('publico', true).order('created_at', { ascending: false }).limit(3))

  return (
    <>
      <section className="hero">
        {ESTRELAS.map((e, i) => (
          <Estrela key={i} tamanho={e.t} className="estrela-flutuante"
            style={{ top: e.top, left: e.left, animationDelay: e.d }} />
        ))}
        <div className="hero-conteudo">
          <div className="sobretitulo"><Estrela tamanho={12} /> Um universo de RPG <Estrela tamanho={12} /></div>
          <h1>Neveris</h1>
          <p className="lema">A Terra que você conhece — mas não como você a conhece.</p>
          <p className="intro">
            Os mesmos continentes, as mesmas cidades, o mesmo céu. Só que aqui a física
            se dobra, academias mágicas formam quem carrega o dom, e os humanos nunca
            estiveram sozinhos.
          </p>
          <div className="botoes">
            <Link to="/escolhidos" className="botao"><Coroa width="18" height="18" /> Conhecer os Escolhidos</Link>
            <Link to="/cronicas" className="botao secundario">Ler as crônicas</Link>
          </div>
        </div>
        <span className="rolar">role para entrar</span>
      </section>

      <section className="secao">
        <div className="container">
          <div className="secao-cabeca">
            <div>
              <div className="sobretitulo">O mundo</div>
              <h2>Quatro portas para Neveris</h2>
            </div>
          </div>
          <div className="pilares">
            <Link to="/escolhidos" className="pilar" style={{ textDecoration: 'none' }}>
              <div className="icone" style={{ background: 'var(--blood)' }}><Coroa /></div>
              <h3>Escolhidos</h3>
              <p>Os personagens que a mesa cria para viver a campanha. Cada um com sua origem, seu dom e seu destino.</p>
            </Link>
            <Link to="/bestiario" className="pilar" style={{ textDecoration: 'none' }}>
              <div className="icone" style={{ background: 'var(--opal)' }}><Moldura /></div>
              <h3>Bestiário</h3>
              <p>Quem mais habita este mundo: mestres das academias, criaturas além do humano, entidades antigas.</p>
            </Link>
            <Link to="/cronicas" className="pilar" style={{ textDecoration: 'none' }}>
              <div className="icone" style={{ background: 'var(--fae)' }}><Pena /></div>
              <h3>Crônicas</h3>
              <p>Histórias, rascunhos, ideias soltas e diários de sessão. Tudo o que já foi escrito sobre Neveris.</p>
            </Link>
            <Link to="/mapas" className="pilar" style={{ textDecoration: 'none' }}>
              <div className="icone" style={{ background: 'var(--lobster)' }}><Mapa /></div>
              <h3>Mapas</h3>
              <p>A Terra redesenhada: territórios, academias e lugares que nenhum atlas comum registra.</p>
            </Link>
          </div>
        </div>
      </section>

      {escolhidos.dados?.length > 0 && (
        <section className="secao" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="secao-cabeca">
              <div>
                <div className="sobretitulo">A mesa</div>
                <h2>Os Escolhidos</h2>
              </div>
              <Link to="/escolhidos" className="botao secundario pequeno">Ver todos</Link>
            </div>
            <div className="grade">
              {escolhidos.dados.map((p) => <CartaoPersonagem key={p.id} p={p} />)}
            </div>
          </div>
        </section>
      )}

      {cronicas.dados?.length > 0 && (
        <section className="secao" style={{ paddingTop: 0 }}>
          <div className="container">
            <div className="secao-cabeca">
              <div>
                <div className="sobretitulo">Escrito recentemente</div>
                <h2>Últimas crônicas</h2>
              </div>
              <Link to="/cronicas" className="botao secundario pequeno">Todas as crônicas</Link>
            </div>
            <div className="lista-cronicas">
              {cronicas.dados.map((c) => (
                <Link key={c.id} to={`/cronicas/${c.slug}`} className="cronica-cartao">
                  <div className="cronica-capa">{c.capa_url && <img src={c.capa_url} alt="" loading="lazy" />}</div>
                  <div className="cronica-corpo">
                    <div className="meta"><span>{CATEGORIAS[c.categoria]}</span><span>{formatarData(c.created_at)}</span></div>
                    <h3>{c.titulo}</h3>
                    {c.resumo && <p>{c.resumo}</p>}
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  )
}

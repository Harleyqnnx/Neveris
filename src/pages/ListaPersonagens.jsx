import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { CartaoPersonagem, Carregando, Vazio } from '../components/Comuns'
import { TIPOS_PLURAL, useConsulta } from '../lib/dados'
import { useAuth } from '../lib/auth'

const TEXTOS = {
  escolhido: {
    sobre: 'A mesa',
    titulo: 'Os Escolhidos',
    texto: 'Os personagens criados por nós para jogar Neveris. Cada ficha guarda quem são, de onde vieram e o que carregam.',
    vazio: 'Nenhum Escolhido revelado ainda.',
    novo: '+ Adicionar Escolhido',
    tipoNovo: 'escolhido',
  },
  bestiario: {
    sobre: 'Habitantes',
    titulo: 'Bestiário',
    texto: 'Mestres das academias, criaturas além do humano e entidades que caminham pela Terra de Neveris.',
    vazio: 'O bestiário ainda está vazio.',
    novo: '+ Adicionar ao Bestiário',
    tipoNovo: 'personagem',
  },
}

export default function ListaPersonagens({ tipo }) {
  const t = TEXTOS[tipo]
  const { admin } = useAuth()
  const [filtro, setFiltro] = useState('todos')
  const [busca, setBusca] = useState('')

  // As regras do banco já escondem o que é privado para quem não é admin
  const { dados, carregando } = useConsulta((sb) => {
    let q = sb.from('personagens').select('*').order('ordem').order('nome')
    q = tipo === 'escolhido' ? q.eq('tipo', 'escolhido') : q.neq('tipo', 'escolhido')
    return q
  }, [tipo, admin])

  const lista = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    return (dados || []).filter((p) =>
      (filtro === 'todos' || p.tipo === filtro) &&
      (!termo || [p.nome, p.epiteto, p.especie, p.academia, p.jogador].some((v) => v?.toLowerCase().includes(termo))))
  }, [dados, filtro, busca])

  return (
    <div className="container">
      <header className="pagina-topo">
        <div className="sobretitulo"><Estrela tamanho={12} /> {t.sobre}</div>
        <h1>{t.titulo}</h1>
        <p>{t.texto}</p>
        {admin && (
          <Link to={`/admin/personagem/novo?tipo=${t.tipoNovo}`} className="botao" style={{ marginTop: 24 }}>{t.novo}</Link>
        )}
      </header>

      {(dados?.length || 0) > 0 && (
        <>
          <div className="busca">
            <input type="search" placeholder="Buscar por nome, espécie, academia…" value={busca}
              onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
          </div>
          {tipo === 'bestiario' && (
            <div className="filtros">
              {['todos', 'personagem', 'criatura', 'entidade'].map((f) => (
                <button key={f} className={`filtro ${filtro === f ? 'ativo' : ''}`} onClick={() => setFiltro(f)}>
                  {f === 'todos' ? 'Todos' : TIPOS_PLURAL[f]}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div style={{ paddingBottom: 90 }}>
        {carregando ? <Carregando /> :
          lista.length === 0 ? <Vazio titulo={dados?.length ? 'Ninguém encontrado.' : t.vazio} /> : (
            <div className="grade">
              {lista.map((p) => <CartaoPersonagem key={p.id} p={p} mostrarPrivado={admin} />)}
            </div>
          )}
      </div>
    </div>
  )
}

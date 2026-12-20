import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Estrela } from './Icones'
import { supabase } from '../lib/supabase'

const CAMPOS = 'id, nome, slug, imagem_url, tipo'

// Vínculos entre personagens, mostrados no perfil. Admins podem criar e remover aqui mesmo.
export default function Vinculos({ personagem, admin }) {
  const [vinculos, setVinculos] = useState([])
  const [todos, setTodos] = useState([])
  // fichas do Bestiário se ligam a criaturas e entidades; Escolhidos e personagens, entre si
  const doBestiario = ['criatura', 'entidade'].includes(personagem.tipo)
  const [abrirForm, setAbrirForm] = useState(false)
  const [alvo, setAlvo] = useState('')
  const [relacao, setRelacao] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function carregar() {
    const { data } = await supabase.from('personagem_vinculos')
      .select(`id, relacao, de_id, para_id, de:personagens!personagem_vinculos_de_id_fkey(${CAMPOS}), para:personagens!personagem_vinculos_para_id_fkey(${CAMPOS})`)
      .or(`de_id.eq.${personagem.id},para_id.eq.${personagem.id}`)
      .order('created_at')
    // mostra sempre "o outro" personagem do vínculo
    setVinculos((data || []).map((v) => ({ id: v.id, relacao: v.relacao, outro: v.de_id === personagem.id ? v.para : v.de })).filter((v) => v.outro))
  }

  useEffect(() => { if (supabase) carregar() }, [personagem.id, admin]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!admin || !abrirForm || todos.length) return
    supabase.from('personagens').select('id, nome, tipo').neq('id', personagem.id).order('nome')
      .then(({ data }) => setTodos(data || []))
  }, [admin, abrirForm, personagem.id, todos.length])

  async function adicionar(e) {
    e.preventDefault()
    if (!alvo) return
    setSalvando(true); setErro('')
    const { error } = await supabase.from('personagem_vinculos')
      .insert({ de_id: personagem.id, para_id: alvo, relacao: relacao.trim() || null })
    setSalvando(false)
    if (error) return setErro(error.code === '23505' ? 'Esse vínculo já existe.' : error.message)
    setAlvo(''); setRelacao(''); setAbrirForm(false)
    carregar()
  }

  async function remover(id) {
    if (!window.confirm('Remover este vínculo?')) return
    await supabase.from('personagem_vinculos').delete().eq('id', id)
    carregar()
  }

  if (!vinculos.length && !admin) return null
  const jaLigados = new Set(vinculos.map((v) => v.outro.id))

  return (
    <section className="vinculos">
      <div className="vinculos-cabeca">
        <h3 style={{ margin: 0 }}>Vínculos</h3>
        {admin && !abrirForm && <button className="botao pequeno secundario" onClick={() => setAbrirForm(true)}>{doBestiario ? '+ Vincular criatura' : '+ Vincular personagem'}</button>}
      </div>

      {admin && abrirForm && (
        <form className="vinculo-form" onSubmit={adicionar}>
          <div className="campo">
            <label htmlFor="alvo">Personagem</label>
            <select id="alvo" required value={alvo} onChange={(e) => setAlvo(e.target.value)}>
              <option value="">Escolha…</option>
              {doBestiario ? (
                <>
                  <optgroup label="Criaturas">
                    {todos.filter((t) => t.tipo === 'criatura' && !jaLigados.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </optgroup>
                  <optgroup label="Entidades">
                    {todos.filter((t) => t.tipo === 'entidade' && !jaLigados.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </optgroup>
                </>
              ) : (
                <>
                  <optgroup label="Escolhidos">
                    {todos.filter((t) => t.tipo === 'escolhido' && !jaLigados.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </optgroup>
                  <optgroup label="Personagens">
                    {todos.filter((t) => t.tipo === 'personagem' && !jaLigados.has(t.id)).map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
                  </optgroup>
                </>
              )}
            </select>
          </div>
          <div className="campo">
            <label htmlFor="relacao">Relação</label>
            <input id="relacao" placeholder="Ex.: Irmãos, Rivais, Mentora" value={relacao} onChange={(e) => setRelacao(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'end', marginBottom: 18 }}>
            <button className="botao pequeno" disabled={salvando}>{salvando ? 'Salvando…' : 'Vincular'}</button>
            <button type="button" className="botao pequeno secundario" onClick={() => { setAbrirForm(false); setErro('') }}>Cancelar</button>
          </div>
          {erro && <div className="aviso" style={{ gridColumn: '1 / -1' }}>{erro}</div>}
        </form>
      )}

      {vinculos.length === 0 ? (
        <p className="suave" style={{ margin: 0 }}>Nenhum vínculo ainda.</p>
      ) : (
        <div className="vinculos-grade">
          {vinculos.map((v) => (
            <div key={v.id} className="vinculo">
              <Link to={`/personagem/${v.outro.slug}`} className="vinculo-link">
                {v.outro.imagem_url
                  ? <img src={v.outro.imagem_url} alt="" loading="lazy" />
                  : <span className="vinculo-sem"><Estrela tamanho={20} /></span>}
                <span>
                  <strong>{v.outro.nome}</strong>
                  {v.relacao && <small>{v.relacao}</small>}
                </span>
              </Link>
              {admin && <button className="vinculo-remover" onClick={() => remover(v.id)} aria-label={`Remover vínculo com ${v.outro.nome}`}>×</button>}
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

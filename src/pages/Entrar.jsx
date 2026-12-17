import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Estrela } from '../components/Icones'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'

export default function Entrar() {
  const { sessao, admin, carregando } = useAuth()
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (!carregando && admin) return <Navigate to="/admin" replace />

  async function entrar(e) {
    e.preventDefault()
    if (!supabase) return setErro('O banco de dados ainda não foi conectado.')
    setEnviando(true); setErro('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
    setEnviando(false)
    if (error) setErro('E-mail ou senha incorretos.')
  }

  return (
    <div className="container">
      <div className="entrar cartao-form">
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <Estrela tamanho={32} style={{ color: 'var(--brilho)', margin: '0 auto 12px' }} />
          <h2 style={{ marginBottom: 4 }}>Área dos admins</h2>
          <p className="suave" style={{ margin: 0 }}>Só quem cuida de Neveris entra aqui.</p>
        </div>
        {sessao && !admin && !carregando && (
          <div className="aviso">Esta conta não tem permissão de admin.{' '}
            <button className="botao pequeno secundario" onClick={() => supabase.auth.signOut()}>Sair</button>
          </div>
        )}
        {erro && <div className="aviso">{erro}</div>}
        <form onSubmit={entrar}>
          <div className="campo">
            <label htmlFor="email">E-mail</label>
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="senha">Senha</label>
            <input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
          </div>
          <button className="botao" style={{ width: '100%' }} disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        </form>
      </div>
    </div>
  )
}

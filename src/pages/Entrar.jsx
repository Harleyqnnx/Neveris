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
  const [verSenha, setVerSenha] = useState(false)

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
            <div className="campo-senha">
              <input id="senha" type={verSenha ? 'text' : 'password'} autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
              {/* mostra a senha só enquanto o olhinho estiver pressionado */}
              <button type="button" className="olhinho" aria-label="Segure para ver a senha" title="Segure para ver a senha"
                onPointerDown={(e) => { e.preventDefault(); setVerSenha(true) }}
                onPointerUp={() => setVerSenha(false)} onPointerLeave={() => setVerSenha(false)} onPointerCancel={() => setVerSenha(false)}
                onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setVerSenha(true) } }}
                onKeyUp={() => setVerSenha(false)} onBlur={() => setVerSenha(false)} onContextMenu={(e) => e.preventDefault()}>
                {verSenha ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /><path d="M3 3l18 18" /></svg>
                )}
              </button>
            </div>
          </div>
          <button className="botao" style={{ width: '100%' }} disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
        </form>
      </div>
    </div>
  )
}

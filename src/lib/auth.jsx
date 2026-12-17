import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const AuthContexto = createContext({ sessao: null, admin: false, carregando: true })

export function AuthProvider({ children }) {
  // undefined = ainda lendo a sessão salva; null = ninguém conectado
  const [sessao, setSessao] = useState(supabase ? undefined : null)
  const [admin, setAdmin] = useState(false)
  const [carregando, setCarregando] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || sessao === undefined) return // espera a sessão salva antes de decidir
    if (!sessao) { setAdmin(false); setCarregando(false); return }
    setCarregando(true)
    // só é admin quem está na tabela "admins"
    supabase.rpc('sou_admin').then(({ data }) => {
      setAdmin(Boolean(data))
      setCarregando(false)
    })
  }, [sessao?.user?.id, sessao === null]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthContexto.Provider value={{ sessao: sessao ?? null, admin, carregando }}>
      {children}
    </AuthContexto.Provider>
  )
}

export const useAuth = () => useContext(AuthContexto)

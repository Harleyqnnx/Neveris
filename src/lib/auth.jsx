import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from './supabase'

const AuthContexto = createContext({ sessao: null, admin: false, carregando: true })

export function AuthProvider({ children }) {
  const [sessao, setSessao] = useState(null)
  const [admin, setAdmin] = useState(false)
  const [carregando, setCarregando] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase) return
    if (!sessao) { setAdmin(false); setCarregando(false); return }
    // só é admin quem está na tabela "admins"
    supabase.rpc('sou_admin').then(({ data }) => {
      setAdmin(Boolean(data))
      setCarregando(false)
    })
  }, [sessao])

  return (
    <AuthContexto.Provider value={{ sessao, admin, carregando }}>
      {children}
    </AuthContexto.Provider>
  )
}

export const useAuth = () => useContext(AuthContexto)

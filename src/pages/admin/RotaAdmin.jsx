import { Navigate, Outlet } from 'react-router-dom'
import { Carregando } from '../../components/Comuns'
import { useAuth } from '../../lib/auth'

// Só deixa passar quem é admin. (O banco também bloqueia por conta própria.)
export function RotaAdmin() {
  const { admin, carregando } = useAuth()
  if (carregando) return <Carregando />
  if (!admin) return <Navigate to="/entrar" replace />
  return <Outlet />
}

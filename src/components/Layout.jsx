import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { Coroa, Estrela, Lua, Menu, Sol } from './Icones'
import { useAuth } from '../lib/auth'
import { configurado } from '../lib/supabase'

function usarTema() {
  const [tema, setTema] = useState(() => document.documentElement.dataset.tema || 'escuro')
  useEffect(() => {
    document.documentElement.dataset.tema = tema
    try { localStorage.setItem('neveris-tema', tema) } catch (e) { /* sem armazenamento */ }
  }, [tema])
  return [tema, () => setTema((t) => (t === 'escuro' ? 'claro' : 'escuro'))]
}

export default function Layout() {
  const [tema, alternarTema] = usarTema()
  const [menuAberto, setMenuAberto] = useState(false)
  const { admin } = useAuth()
  const local = useLocation()

  useEffect(() => { setMenuAberto(false); window.scrollTo(0, 0) }, [local.pathname])

  return (
    <>
      <div className="ceu" />
      <header className="cabecalho">
        <div className="container">
          <Link to="/" className="marca"><Estrela tamanho={22} /> Neveris</Link>
          <nav className={`nav ${menuAberto ? 'aberto' : ''}`}>
            <NavLink to="/" end>Início</NavLink>
            <NavLink to="/escolhidos">Escolhidos</NavLink>
            <NavLink to="/bestiario">Bestiário</NavLink>
            <NavLink to="/cronicas">Crônicas</NavLink>
            <NavLink to="/mapas">Mapas</NavLink>
            <NavLink to="/tabletop">Tabletop</NavLink>
            {admin && <NavLink to="/celular">Celular</NavLink>}
            {admin && <NavLink to="/admin">Painel</NavLink>}
            <NavLink to="/estrelas">Estrelas</NavLink>
          </nav>
          <div className="acoes-cabecalho">
            <button className="botao-icone" onClick={alternarTema}
              aria-label={tema === 'escuro' ? 'Mudar para o modo claro' : 'Mudar para o modo escuro'}
              title={tema === 'escuro' ? 'Modo claro' : 'Modo escuro'}>
              {tema === 'escuro' ? <Sol /> : <Lua />}
            </button>
            <Link to={admin ? '/admin' : '/entrar'} className={`botao-icone coroa-admin ${admin ? 'conectado' : ''}`}
              aria-label={admin ? 'Abrir o painel de admin' : 'Entrar no painel de admin'}
              title={admin ? 'Painel de admin' : 'Entrar como admin'}>
              <Coroa width="17" height="17" />
            </Link>
            <button className="botao-icone menu-movel" onClick={() => setMenuAberto((v) => !v)} aria-label="Menu">
              <Menu />
            </button>
          </div>
        </div>
      </header>

      {!configurado && (
        <div className="container" style={{ marginTop: 20 }}>
          <div className="aviso">O banco de dados ainda não foi conectado. As páginas aparecem vazias até lá.</div>
        </div>
      )}

      <main><Outlet /></main>

      <footer className="rodape">
        <div className="container">
          <span><Estrela tamanho={12} style={{ display: 'inline', verticalAlign: '-1px', color: 'var(--brilho)' }} /> Neveris — a Terra, como você nunca viu.</span>
          <Link to={admin ? '/admin' : '/entrar'}>{admin ? 'Painel' : 'Área dos admins'}</Link>
        </div>
      </footer>
    </>
  )
}

import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import IconeNav from './IconesNav'
import AvisosCelular from './AvisosCelular'

// abas retráteis: só o ícone; a aba atual e a que está sob o mouse mostram o nome
const ABAS = [
  { to: '/', nome: 'Início', icone: 'inicio' },
  { to: '/escolhidos', nome: 'Escolhidos', icone: 'escolhidos' },
  { to: '/bestiario', nome: 'Bestiário', icone: 'bestiario' },
  { to: '/cronicas', nome: 'Crônicas', icone: 'cronicas' },
  { to: '/mapas', nome: 'Mapas', icone: 'mapas' },
  { to: '/tabletop', nome: 'Tabletop', icone: 'tabletop', admin: true },
  { to: '/celular', nome: 'Celular', icone: 'celular', admin: true },
  { to: '/admin', nome: 'Painel', icone: 'painel', admin: true },
  { to: '/estrelas', nome: 'Estrelas', icone: 'estrelas' },
]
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
            {ABAS.filter((a) => !a.admin || admin).map((a) => (
              <NavLink key={a.to} to={a.to} end={a.to === '/'} title={a.nome} aria-label={a.nome}>
                <span className="nav-icone"><IconeNav nome={a.icone} /></span>
                <span className="nav-rotulo">{a.nome}</span>
              </NavLink>
            ))}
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
      <AvisosCelular />

      <footer className="rodape">
        <div className="container">
          <span><Estrela tamanho={12} style={{ display: 'inline', verticalAlign: '-1px', color: 'var(--brilho)' }} /> Neveris — a Terra, como você nunca viu.</span>
          <Link to={admin ? '/admin' : '/entrar'}>{admin ? 'Painel' : 'Área dos admins'}</Link>
        </div>
      </footer>
    </>
  )
}

import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './lib/auth'
import { TrilhaProvider } from './lib/trilha'
import { TelaProvider } from './lib/tela'
import { VozProvider } from './lib/voz'
import Layout from './components/Layout'
import Inicio from './pages/Inicio'
import ListaPersonagens from './pages/ListaPersonagens'
import Perfil from './pages/Perfil'
import Cronicas from './pages/Cronicas'
import Leitura from './pages/Leitura'
import Mapas from './pages/Mapas'
import Estrelas from './pages/Estrelas'
import Tabletop from './pages/Tabletop'
import Celular from './pages/Celular'
import Mapa from './pages/Mapa'
import EditarMapa from './pages/admin/EditarMapa'
import Entrar from './pages/Entrar'
import Painel from './pages/admin/Painel'
import EditarPersonagem from './pages/admin/EditarPersonagem'
import EditarCronica from './pages/admin/EditarCronica'
import { RotaAdmin } from './pages/admin/RotaAdmin'
import NaoEncontrado from './pages/NaoEncontrado'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <HashRouter>
        <TrilhaProvider>
        <VozProvider>
        <TelaProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Inicio />} />
            <Route path="/escolhidos" element={<ListaPersonagens tipo="escolhido" />} />
            <Route path="/bestiario" element={<ListaPersonagens tipo="bestiario" />} />
            <Route path="/galeria" element={<Navigate to="/bestiario" replace />} />
            <Route path="/personagem/:slug" element={<Perfil />} />
            <Route path="/cronicas" element={<Cronicas />} />
            <Route path="/cronicas/:slug" element={<Leitura />} />
            <Route path="/mapas" element={<Mapas />} />
            <Route path="/mapas/:slug" element={<Mapa />} />
            <Route path="/estrelas" element={<Estrelas />} />
            <Route path="/entrar" element={<Entrar />} />
            <Route element={<RotaAdmin />}>
              {/* Tabletop: só para admins */}
              <Route path="/tabletop" element={<Tabletop />} />
              <Route path="/dados" element={<Navigate to="/tabletop" replace />} />
              <Route path="/admin" element={<Painel />} />
              <Route path="/celular" element={<Celular />} />
              <Route path="/admin/personagem/:id" element={<EditarPersonagem />} />
              <Route path="/admin/cronica/:id" element={<EditarCronica />} />
              <Route path="/admin/mapa/:id" element={<EditarMapa />} />
            </Route>
            <Route path="*" element={<NaoEncontrado />} />
          </Route>
        </Routes>
        </TelaProvider>
        </VozProvider>
        </TrilhaProvider>
      </HashRouter>
    </AuthProvider>
  </React.StrictMode>
)

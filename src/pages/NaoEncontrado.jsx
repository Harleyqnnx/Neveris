import { Link } from 'react-router-dom'
import { Vazio } from '../components/Comuns'

export default function NaoEncontrado() {
  return (
    <div className="container" style={{ padding: '80px 0' }}>
      <Vazio titulo="Este caminho não existe em Neveris.">
        <Link to="/" className="botao" style={{ marginTop: 16 }}>Voltar ao início</Link>
      </Vazio>
    </div>
  )
}

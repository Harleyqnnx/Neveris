import { useState } from 'react'

// Campo de tags livres (ex.: "Demônio"): digita e aperta Enter ou vírgula; × remove.
// Sugere as tags que já existem, para não criar "Demonio" e "Demônio" separadas.
export default function CampoTags({ valor = [], onMudar, sugestoes = [], id = 'tags', placeholder = 'Nova tag e Enter' }) {
  const [texto, setTexto] = useState('')
  const sem = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

  function adicionar(bruto) {
    const nome = bruto.trim().replace(/\s+/g, ' ')
    if (!nome) return
    // se já existe uma tag igual (sem acento/maiúscula), usa a grafia dela
    const existente = [...valor, ...sugestoes].find((s) => sem(s) === sem(nome))
    const final = existente || nome.charAt(0).toUpperCase() + nome.slice(1)
    if (!valor.some((v) => sem(v) === sem(final))) onMudar([...valor, final])
    setTexto('')
  }

  const livres = sugestoes.filter((s) => !valor.some((v) => sem(v) === sem(s)))
  // enquanto digita, mostra só as que combinam
  const vistas = texto.trim() ? livres.filter((s) => sem(s).includes(sem(texto))) : livres

  return (
    <>
    <div className="campo-tags">
      {valor.map((t) => (
        <span key={t} className="tag">
          {t}
          <button type="button" aria-label={`Remover ${t}`} onClick={() => onMudar(valor.filter((v) => v !== t))}>×</button>
        </span>
      ))}
      <input id={id} value={texto} placeholder={placeholder}
        onChange={(e) => {
          const v = e.target.value
          if (v.endsWith(',')) adicionar(v.slice(0, -1))
          else setTexto(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); adicionar(texto) }
          if (e.key === 'Backspace' && !texto && valor.length) onMudar(valor.slice(0, -1))
        }}
        onBlur={() => adicionar(texto)} />
    </div>
    {vistas.length > 0 && (
      <div className="tags-existentes" aria-label="Tags já criadas">
        <span>Já criadas:</span>
        {vistas.map((t) => (
          <button key={t} type="button" className="tag" onMouseDown={(e) => e.preventDefault()} onClick={() => { adicionar(t) }}>+ {t}</button>
        ))}
      </div>
    )}
    {texto.trim() && !vistas.some((s) => sem(s) === sem(texto)) && (
      <div className="tags-existentes"><span>Enter cria a tag nova “{texto.trim()}”.</span></div>
    )}
    </>
  )
}

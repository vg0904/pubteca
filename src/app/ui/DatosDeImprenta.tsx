import { useId, useState } from 'react'
import { useTextos } from './contexto'

/**
 * Lo que una imprenta puede pedir por su nombre (PDF/X-1a, FOGRA39…), debajo de
 * la descarga y plegado: a casi nadie le hace falta, y a quien si, tiene que
 * encontrarlo escrito tal cual.
 */
export function DatosDeImprenta({ datos }: { datos: readonly (readonly [string, string])[] }) {
  const ui = useTextos()
  const [abierto, setAbierto] = useState(false)
  const id = useId()
  return (
    <div className="datos-imprenta">
      <button type="button" className="enlace" aria-expanded={abierto} aria-controls={id} onClick={() => setAbierto(!abierto)}>
        {ui.impreso.datos.titulo}
      </button>
      <dl id={id} hidden={!abierto}>
        {datos.map(([que, cual]) => (
          <div key={que}>
            <dt>{que}</dt>
            <dd>{cual}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

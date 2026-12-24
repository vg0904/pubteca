import { useId, useState, type ReactNode } from 'react'

/** Una caja de una linea que se abre con su boton: lo que casi nadie necesita no alarga la pantalla. */
export function Plegable({ titulo, detalle, abrir, cerrar, children }: { titulo: string; detalle?: ReactNode; abrir: string; cerrar: string; children: ReactNode }) {
  const [abierto, setAbierto] = useState(false)
  const id = useId()
  return (
    <section className="caja-plegable" aria-labelledby={`${id}-t`}>
      <div className="caja-plegable-cabecera">
        <div>
          <h2 id={`${id}-t`}>{titulo}</h2>
          {detalle && <p className="ayuda">{detalle}</p>}
        </div>
        <button type="button" className="boton-secundario" aria-expanded={abierto} aria-controls={`${id}-c`} aria-describedby={`${id}-t`} onClick={() => setAbierto(!abierto)}>
          {abierto ? cerrar : abrir}
        </button>
      </div>
      <div id={`${id}-c`} hidden={!abierto}>
        {abierto && children}
      </div>
    </section>
  )
}

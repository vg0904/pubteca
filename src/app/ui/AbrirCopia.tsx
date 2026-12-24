import { useEffect, useRef } from 'react'
import type { Copia } from '../abrir-copia'
import { useLengua, useTextos } from './contexto'
import { useCuadro } from './cuadros'

/**
 * Lo que trae una copia, ANTES de abrirla. Nada se aplica sin confirmar, y lo
 * que no se pudo recuperar tal cual se dice aqui, a la vista, no en un aviso que
 * desaparece a los siete segundos.
 */
export function ConfirmarCopia({
  copia,
  ocupado,
  alAbrir,
  alCancelar,
}: {
  copia: Copia
  ocupado: boolean
  alAbrir: () => void
  alCancelar: () => void
}) {
  const ui = useTextos()
  const { idioma } = useLengua()
  const p = copia.proyecto
  // Aparece debajo de otras cosas: sin el foco, quien no la ve no sabe que la
  // copia ya se leyo y espera una respuesta.
  const cuadro = useRef<HTMLElement>(null)
  useEffect(() => cuadro.current?.focus(), [])
  const escape = (): void => {
    if (!ocupado) alCancelar()
  }
  useCuadro(escape)
  const fecha = copia.creada !== null ? new Date(copia.creada).toLocaleDateString(idioma, { day: 'numeric', month: 'long', year: 'numeric' }) : null
  return (
    <section
      ref={cuadro}
      className="confirmar-copia"
      role="dialog"
      aria-label={ui.copia.titulo}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') escape()
      }}
    >
      <h2>{ui.copia.titulo}</h2>
      <p className="copia-libro">
        <strong>{p.datos.titulo || ui.inicio.sinTitulo}</strong>
        {p.datos.autor && <span> · {p.datos.autor}</span>}
      </p>
      <p>{ui.copia.resumen(p.capitulos.length, p.extras.length, copia.imagenes.length)}</p>
      {copia.medios.length > 0 && (
        <p>{ui.copia.medios(copia.medios.length, ui.formato.tamano(copia.medios.reduce((n, m) => n + m.tamano, 0)))}</p>
      )}
      {fecha && <p className="ayuda">{ui.copia.hecha(fecha)}</p>}
      {copia.origen === 'carpetas' && <p className="ayuda">{ui.copia.deCarpetas}</p>}
      {copia.avisos.length > 0 && (
        <div className="alerta nivel-aviso">
          <p>{ui.copia.hayAvisos}</p>
          <ul>
            {copia.avisos.map((a, i) => (
              <li key={i}>{ui.copia.avisos[a.clave](a.detalle)}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="botones">
        <button type="button" className="boton-principal" onClick={alAbrir} disabled={ocupado}>
          {ui.copia.abrirLibro}
        </button>
        <button type="button" className="boton-secundario" onClick={alCancelar} disabled={ocupado}>
          {ui.copia.cancelar}
        </button>
      </div>
    </section>
  )
}

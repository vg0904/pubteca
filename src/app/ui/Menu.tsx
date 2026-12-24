import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useCuadro } from './cuadros'

export interface Opcion {
  readonly etiqueta: string
  readonly accion: () => void
  readonly desactivada?: boolean
  readonly peligro?: boolean
  /** Una segunda linea, mas pequeña. */
  readonly detalle?: string
  /** Pide atencion: la copia que lleva mas de una semana sin hacerse. */
  readonly avisa?: boolean
  /** Una de varias que se excluyen («Español», «English»): si es la elegida. */
  readonly marcada?: boolean
  /** Un titulo encima de las que lo comparten y van seguidas. */
  readonly grupo?: string
  readonly className?: string
}

/** Las que se ven: el CSS puede quitar alguna segun el ancho, y a esa no se le puede dar el foco. */
const pulsables = (lista: HTMLElement | null): HTMLButtonElement[] =>
  Array.from(lista?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []).filter((b) => b.getClientRects().length > 0)

/** Donde cae un menu suelto: pegado a su boton, y encima de el si debajo no cabe. */
function sitioDe(boton: DOMRect, lista: DOMRect, alto: number): CSSProperties {
  const cabeDebajo = boton.bottom + lista.height <= alto
  const top = cabeDebajo ? boton.bottom : Math.max(0, boton.top - lista.height)
  return { position: 'fixed', top, left: Math.max(4, boton.right - lista.width), right: 'auto', margin: 0 }
}

/**
 * Un menu desplegable accesible: se abre con el boton, se recorre con las
 * flechas y se cierra con Escape devolviendo el foco al boton.
 *
 * Es la otra mitad de cada arrastrar y soltar: en un iPad sin raton, o con el
 * teclado, arrastrar no existe, y toda accion de arrastre tiene que poder
 * hacerse desde un menu.
 *
 * `suelto`: para un menu dentro de una lista que se desplaza. Se coloca sobre la
 * ventana, porque dentro de la lista el de los ultimos renglones se cortaba.
 */
export function Menu({
  etiqueta,
  opciones,
  icono = '⋯',
  className = '',
  desactivado = false,
  suelto = false,
}: {
  etiqueta: string
  opciones: readonly (Opcion | null | false)[]
  icono?: ReactNode
  className?: string
  desactivado?: boolean
  suelto?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [sitio, setSitio] = useState<CSSProperties | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const lista = useRef<HTMLUListElement>(null)
  const id = useId()
  const visibles = opciones.filter((o): o is Opcion => Boolean(o))

  useLayoutEffect(() => {
    if (!abierto || !suelto || !boton.current || !lista.current) return
    setSitio(sitioDe(boton.current.getBoundingClientRect(), lista.current.getBoundingClientRect(), window.innerHeight))
  }, [abierto, suelto])

  useEffect(() => {
    if (!abierto) return
    pulsables(lista.current)[0]?.focus({ preventScroll: suelto })
    const fuera = (e: PointerEvent): void => {
      const t = e.target as Node
      if (!lista.current?.contains(t) && !boton.current?.contains(t)) setAbierto(false)
    }
    // Suelto no se mueve con su lista: si se desplaza, se cierra.
    const desplazada = (): void => setAbierto(false)
    document.addEventListener('pointerdown', fuera)
    if (suelto) window.addEventListener('scroll', desplazada, true)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('scroll', desplazada, true)
    }
  }, [abierto, suelto])

  const cerrar = (devolverFoco: boolean): void => {
    setAbierto(false)
    if (devolverFoco) boton.current?.focus()
  }

  useCuadro(() => cerrar(true), abierto)

  const teclas = (e: React.KeyboardEvent): void => {
    const items = pulsables(lista.current)
    const i = items.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cerrar(true)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      items[(i + 1) % items.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      items[(i - 1 + items.length) % items.length]?.focus()
    } else if (e.key === 'Home') {
      e.preventDefault()
      items[0]?.focus()
    } else if (e.key === 'End') {
      e.preventDefault()
      items[items.length - 1]?.focus()
    } else if (e.key === 'Tab') {
      cerrar(false)
    }
  }

  return (
    <div className={`menu ${className}`}>
      <button
        ref={boton}
        type="button"
        className="menu-boton"
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        aria-label={etiqueta}
        title={etiqueta}
        disabled={desactivado}
        onClick={() => setAbierto((a) => !a)}
      >
        {icono}
      </button>
      {abierto && (
        <ul ref={lista} id={id} role="menu" className="menu-lista" style={suelto && sitio ? sitio : undefined} onKeyDown={teclas}>
          {visibles.map((o, i) => (
            <Fragment key={o.etiqueta}>
              {o.grupo && o.grupo !== visibles[i - 1]?.grupo && (
                <li role="none" className="menu-grupo" aria-hidden="true">
                  {o.grupo}
                </li>
              )}
              <li role="none" className={o.className}>
                <button
                  type="button"
                  role={o.marcada === undefined ? 'menuitem' : 'menuitemradio'}
                  aria-checked={o.marcada}
                  aria-label={o.grupo ? `${o.grupo}: ${o.etiqueta}` : undefined}
                  disabled={o.desactivada}
                  className={o.peligro ? 'peligro' : o.avisa ? 'avisa' : undefined}
                  onClick={() => {
                    cerrar(true)
                    o.accion()
                  }}
                >
                  {o.etiqueta}
                  {o.detalle && <small>{o.detalle}</small>}
                  {o.marcada && <span aria-hidden="true">✓</span>}
                </button>
              </li>
            </Fragment>
          ))}
        </ul>
      )}
    </div>
  )
}

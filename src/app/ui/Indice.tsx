import { useLayoutEffect, useRef, useState } from 'react'
import { capituloActual, numeracionDesordenada, type Estado, type Seccion } from '../estado'
import { crearId } from '../ids'
import type { Capitulo, Proyecto } from '../modelo'
import { MENU } from '../navegacion'
import { nombreDeCapitulo } from '../revision'
import { useAvisar, useDespacho, useTextos } from './contexto'
import { Menu } from './Menu'

function ListaCapitulos({ capitulos, activo, abierto }: { capitulos: readonly Capitulo[]; activo: string | null; abierto: boolean }) {
  const ui = useTextos()
  const despachar = useDespacho()
  const avisar = useAvisar()
  const [arrastrado, setArrastrado] = useState<string | null>(null)
  const [destino, setDestino] = useState<number | null>(null)

  // La lista se desplaza sola, asi que el capitulo abierto puede quedar fuera:
  // al deshacer, con un «Ir» o al crear uno. Se mueve la lista y no la pagina,
  // que es lo que haria scrollIntoView.
  const lista = useRef<HTMLOListElement>(null)
  useLayoutEffect(() => {
    const caja = lista.current
    const fila = caja?.querySelector<HTMLElement>('li.activo')
    if (!caja || !fila) return
    const c = caja.getBoundingClientRect()
    const f = fila.getBoundingClientRect()
    if (f.top < c.top) caja.scrollTop -= c.top - f.top
    else if (f.bottom > c.bottom) caja.scrollTop += f.bottom - c.bottom
  }, [activo, abierto, capitulos.length])

  const mover = (id: string, a: number): void => despachar({ tipo: 'moverCapitulo', id, a })
  const borrar = (c: Capitulo, i: number): void => {
    despachar({ tipo: 'borrarCapitulo', id: c.id })
    avisar(ui.capitulos.borrado(nombreDeCapitulo(c, i, ui.nombres)), { deshacer: [{ tipo: 'devolverCapitulo', id: c.id }] })
  }

  const soltar = (e: React.DragEvent): void => {
    const id = e.dataTransfer.getData('text/x-pubteca-capitulo')
    e.preventDefault()
    const desde = capitulos.findIndex((c) => c.id === id)
    if (desde !== -1 && destino !== null) mover(id, destino > desde ? destino - 1 : destino)
    setArrastrado(null)
    setDestino(null)
  }

  return (
    <ol ref={lista} id="lista-capitulos" className="lista-capitulos" onDrop={soltar} onDragOver={(e) => arrastrado && e.preventDefault()}>
      {capitulos.map((c, i) => {
        const nombre = nombreDeCapitulo(c, i, ui.nombres)
        return (
          <li
            key={c.id}
            className={[
              c.id === activo ? 'activo' : '',
              c.id === arrastrado ? 'arrastrado' : '',
              destino === i ? 'destino-antes' : '',
              destino === i + 1 && i === capitulos.length - 1 ? 'destino-despues' : '',
            ].join(' ')}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData('text/x-pubteca-capitulo', c.id)
              e.dataTransfer.effectAllowed = 'move'
              setArrastrado(c.id)
            }}
            onDragEnd={() => {
              setArrastrado(null)
              setDestino(null)
            }}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('text/x-pubteca-capitulo')) return
              e.preventDefault()
              const r = e.currentTarget.getBoundingClientRect()
              setDestino(e.clientY < r.top + r.height / 2 ? i : i + 1)
            }}
          >
            <span className="asa" aria-hidden="true" title={ui.capitulos.arrastrar}>
              ⠿
            </span>
            <button
              type="button"
              className="capitulo-nombre"
              aria-current={c.id === activo ? 'page' : undefined}
              onClick={() => despachar({ tipo: 'abrirCapitulo', id: c.id })}
            >
              {c.etiqueta && <span className="capitulo-etiqueta">{c.etiqueta}</span>}
              <span className="capitulo-titulo">{c.titulo.map((t) => t.texto).join('') || (c.etiqueta ? '' : nombre)}</span>
            </button>
            <Menu
              suelto
              etiqueta={ui.capitulos.menu(nombre)}
              opciones={[
                { etiqueta: ui.capitulos.subir, desactivada: i === 0, accion: () => mover(c.id, i - 1) },
                { etiqueta: ui.capitulos.bajar, desactivada: i === capitulos.length - 1, accion: () => mover(c.id, i + 1) },
                { etiqueta: ui.capitulos.alPrincipio, desactivada: i === 0, accion: () => mover(c.id, 0) },
                { etiqueta: ui.capitulos.alFinal, desactivada: i === capitulos.length - 1, accion: () => mover(c.id, capitulos.length - 1) },
                { etiqueta: ui.capitulos.borrar, peligro: true, accion: () => borrar(c, i) },
              ]}
            />
          </li>
        )
      })}
    </ol>
  )
}

/**
 * El indice del libro: los capitulos en su lista, que se pliega y se desplaza
 * sola, y debajo las demas pantallas, siempre a la vista.
 *
 * Antes los capitulos iban dentro de la primera seccion y empujaban a las otras:
 * con veintidos, «Portada y láminas» empezaba a 1281 px en una ventana de 900.
 */
export function Indice({
  estado,
  abierto,
  alImportar,
  alCerrar,
}: {
  estado: Estado
  /** Solo cuenta en una pantalla estrecha, donde el indice tapa el libro. */
  abierto: boolean
  alImportar: () => void
  alCerrar: () => void
}) {
  const ui = useTextos()
  const despachar = useDespacho()
  const p = estado.proyecto as Proyecto
  const enCapitulos = estado.seccion === 'capitulos'
  const actual = capituloActual(estado)
  const [plegados, setPlegados] = useState(false)
  const trasCapitulos = useRef<HTMLButtonElement>(null)

  const boton = (s: Seccion, primera: boolean): React.ReactNode => (
    <li key={s}>
      <button
        type="button"
        ref={primera ? trasCapitulos : undefined}
        className={estado.seccion === s ? 'activo' : ''}
        aria-current={estado.seccion === s ? 'page' : undefined}
        onClick={() => {
          // Pulsar donde ya se esta no cambia de pantalla, y el indice se queda tapandola.
          if (estado.seccion === s) alCerrar()
          else despachar({ tipo: 'irA', seccion: s })
        }}
      >
        {ui.secciones[s]}
      </button>
    </li>
  )

  return (
    <nav id="indice" className={`lateral${abierto ? ' abierta' : ''}`} aria-label={ui.indice.abrir}>
      {MENU.map(({ grupo, secciones }) => (
        <div key={grupo} role="group" aria-labelledby={`grupo-${grupo}`} className={`grupo-menu grupo-${grupo}`}>
          <p id={`grupo-${grupo}`} className="rotulo">
            {ui.indice.grupos[grupo]}
          </p>
          {secciones.includes('capitulos') && (
            <div className={`capitulos${plegados ? ' plegados' : ''}`}>
              <button
                type="button"
                className={`capitulos-plegar${plegados && enCapitulos ? ' activo' : ''}`}
                aria-expanded={!plegados}
                aria-controls="lista-capitulos"
                onClick={() => setPlegados(!plegados)}
              >
                <span className="flecha" aria-hidden="true" />
                {ui.secciones.capitulos} <span className="cuantos">{p.capitulos.length}</span>
              </button>
              {!plegados && (
                <>
                  {/* En su caja: suelto seria un renglon mas de la lista. Solo se ve con el foco. */}
                  <div>
                    <button type="button" className="saltar" onClick={() => trasCapitulos.current?.focus()}>
                      {ui.saltar.capitulos}
                    </button>
                  </div>
                  <ListaCapitulos capitulos={p.capitulos} activo={enCapitulos ? estado.capituloActivo : null} abierto={abierto} />
                  {numeracionDesordenada(p.capitulos) && (
                    <div className="alerta nivel-aviso compacta">
                      <p>{ui.capitulos.desordenada}</p>
                      <button type="button" onClick={() => despachar({ tipo: 'renumerar' })}>
                        {ui.capitulos.renumerar}
                      </button>
                    </div>
                  )}
                  <div className="lateral-acciones">
                    <button
                      type="button"
                      onClick={() =>
                        despachar({
                          tipo: 'nuevoCapitulo',
                          id: crearId('cap'),
                          bloque: crearId('b'),
                          ...(actual ? { despuesDe: actual.id } : {}),
                        })
                      }
                    >
                      + {ui.capitulos.nuevo}
                    </button>
                    <button type="button" className="enlace" onClick={alImportar}>
                      {ui.capitulos.importarMas}
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <ul className="secciones">
            {secciones.filter((s) => s !== 'capitulos').map((s, i) => boton(s, grupo === MENU[0]?.grupo && i === 0))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

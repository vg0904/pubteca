import { useLayoutEffect, useRef, useState } from 'react'
import { IDIOMAS, NOMBRES } from '../../i18n'
import { diasEntre } from '../formato'
import type { Proyecto } from '../modelo'
import { useDespacho, useLengua, useTextos } from './contexto'
import { IconoCerrar, IconoDeshacer, IconoIndice, IconoLapiz, IconoMas, IconoRehacer } from './Iconos'
import { Menu } from './Menu'
import { SelectorIdioma } from './SelectorIdioma'

export type EstadoGuardado = 'guardado' | 'guardando' | 'error' | 'sinAlmacen' | 'conflicto'

/** Dias a partir de los cuales la copia se marca en ambar. */
const DIAS_COPIA_VIEJA = 7

/**
 * La barra de arriba. Es la misma en los tres tamaños y siempre una fila: lo que
 * no cabe pasa al menu «⋯», y lo decide el CSS, no el ancho leido desde aqui.
 */
export function Barra({
  proyecto,
  guardado,
  deshacer,
  rehacer,
  alGuardarCopia,
  copia,
  indiceAbierto,
  alAlternarIndice,
  botonIndice,
}: {
  proyecto: Proyecto
  guardado: EstadoGuardado
  deshacer: boolean
  rehacer: boolean
  alGuardarCopia: () => void
  copia: 'lista' | 'preparando' | null
  /** El indice, en una pantalla estrecha: se abre con el primer boton de aqui. */
  indiceAbierto: boolean
  alAlternarIndice: () => void
  botonIndice: React.RefObject<HTMLButtonElement | null>
}) {
  const ui = useTextos()
  const { idioma, cambiar } = useLengua()
  const despachar = useDespacho()
  // La hora de cuando se abrio el libro. Una copia guardada despues cuenta
  // como «hoy» (diasEntre no baja de cero).
  const [ahora] = useState(() => Date.now())
  const ultima = proyecto.ultimaCopia
  const vieja = ultima === undefined || diasEntre(ultima, ahora) >= DIAS_COPIA_VIEJA
  const cuando = ultima === undefined ? ui.barra.copiaNunca : ui.barra.copiaHace(ui.formato.haceDias(diasEntre(ultima, ahora)))

  // Lo que se pega debajo (la barra de formato, el indice) necesita saber cuanto
  // mide esta, y no es fijo: con la letra del sistema grande, o un aviso largo,
  // pasa a dos filas. Con un numero puesto a mano, los botones de cursiva y
  // negrita quedaban tapados.
  const barra = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = barra.current
    if (!el) return undefined
    const raiz = document.documentElement
    const medir = (): void => raiz.style.setProperty('--alto-barra', `${el.offsetHeight}px`)
    medir()
    const ojo = new ResizeObserver(medir)
    ojo.observe(el)
    return () => {
      ojo.disconnect()
      raiz.style.removeProperty('--alto-barra')
    }
  }, [])

  const largo = {
    guardado: ui.barra.guardado,
    guardando: ui.barra.guardando,
    error: ui.barra.errorGuardar,
    sinAlmacen: ui.inicio.privado,
    conflicto: ui.barra.noSeGuarda,
  }[guardado]
  const titulo = proyecto.datos.titulo.trim()
  const textoCopia = copia === 'preparando' ? ui.barra.preparandoCopia : ui.barra.copia

  return (
    <header className="barra" ref={barra}>
      <button
        type="button"
        ref={botonIndice}
        className="boton-indice"
        aria-expanded={indiceAbierto}
        aria-controls="indice"
        aria-label={indiceAbierto ? ui.indice.cerrar : ui.indice.abrir}
        title={indiceAbierto ? ui.indice.cerrar : ui.indice.abrir}
        onClick={alAlternarIndice}
      >
        {indiceAbierto ? <IconoCerrar /> : <IconoIndice />}
      </button>
      <button type="button" className="marca" onClick={() => despachar({ tipo: 'cerrar' })} title={ui.barra.inicio}>
        <img className="logo-app" src={`${import.meta.env.BASE_URL}icono-192.png`} alt="" width={22} height={22} />
        <span className="marca-nombre">{ui.nombre}</span>
      </button>
      <div className="barra-libro">
        <button
          type="button"
          className={`barra-titulo${titulo ? '' : ' falta'}`}
          title={ui.barra.cambiarDatos}
          onClick={() => despachar({ tipo: 'irADato', campo: 'titulo' })}
        >
          <span className="barra-titulo-texto">{titulo || ui.barra.ponTitulo}</span>
          <IconoLapiz />
          {titulo && <span className="sr">. {ui.barra.cambiarDatos}</span>}
        </button>
        <span className={`estado-guardado estado-${guardado}`} role="status" title={largo}>
          <span className="largo">{largo}</span>
          <span className="corto">{copia === 'preparando' ? ui.barra.preparandoCopia : ui.barra.corto[guardado]}</span>
        </span>
      </div>
      <SelectorIdioma />
      <span className="deshacer-rehacer">
        <button type="button" className="boton-icono" disabled={!deshacer} title={ui.barra.deshacer} aria-label={ui.barra.deshacer} onClick={() => despachar({ tipo: 'deshacer' })}>
          <IconoDeshacer />
        </button>
        <button type="button" className="boton-icono" disabled={!rehacer} title={ui.barra.rehacer} aria-label={ui.barra.rehacer} onClick={() => despachar({ tipo: 'rehacer' })}>
          <IconoRehacer />
        </button>
      </span>
      <div className={`copia${vieja ? ' vieja' : ''}`}>
        <button type="button" className="boton-copia" onClick={alGuardarCopia} disabled={copia === 'preparando'}>
          {textoCopia}
        </button>
        <span className="copia-cuando" title={vieja ? ui.barra.copiaVieja : undefined}>
          {cuando}
        </span>
      </div>
      <Menu
        className={`barra-mas${vieja ? ' vieja' : ''}`}
        // El punto ambar no se oye: lo que avisa va tambien en el nombre.
        icono={<IconoMas />}
        etiqueta={vieja ? `${ui.barra.mas}. ${cuando}` : ui.barra.mas}
        opciones={[
          { etiqueta: textoCopia, detalle: cuando, avisa: vieja, desactivada: copia === 'preparando', accion: alGuardarCopia, className: 'solo-movil' },
          ...IDIOMAS.map((i) => ({ etiqueta: NOMBRES[i], grupo: ui.idiomaUi, marcada: i === idioma, accion: () => cambiar(i) })),
          { etiqueta: ui.barra.inicio, accion: () => despachar({ tipo: 'cerrar' }), className: 'solo-movil' },
        ]}
      />
    </header>
  )
}

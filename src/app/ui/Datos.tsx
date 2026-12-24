import { useEffect, useRef } from 'react'
import { objetivoDato, type CampoDeDatos, type Estado, type Foco } from '../estado'
import type { DatosLibro, Proyecto } from '../modelo'
import { cambioDeIdentidad } from '../revision'
import { useDespacho, useTextos } from './contexto'
import { focoPendiente } from './foco'
import { Nivel } from './Problemas'

/** El cursor en este campo cuando el reductor lo pide: un «Ir», el titulo de la barra o un «Deshacer». */
function useFocoDeCampo<T extends HTMLElement>(campo: CampoDeDatos, foco: Foco | null): React.RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !foco || foco.objetivo !== objetivoDato(campo) || !focoPendiente(foco)) return
    el.focus()
    // Un campo de fecha no tiene cursor, y pedirselo es un error.
    if (el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')) {
      const n = typeof foco.posicion === 'number' ? foco.posicion : foco.posicion === 'fin' ? el.value.length : 0
      el.setSelectionRange(n, n)
    }
  }, [campo, foco])
  return ref
}

function Campo({
  campo,
  datos,
  foco,
  ayuda,
  tipo = 'text',
  requerido = false,
}: {
  campo: CampoDeDatos & keyof ReturnType<typeof useTextos>['datos']['campos']
  datos: DatosLibro
  foco: Foco | null
  ayuda?: string
  tipo?: 'text' | 'date'
  requerido?: boolean
}) {
  const ui = useTextos()
  const despachar = useDespacho()
  const ref = useFocoDeCampo<HTMLInputElement>(campo, foco)
  return (
    <label className={`campo${requerido && !datos[campo].trim() ? ' falta' : ''}`}>
      <span>
        {ui.datos.campos[campo]}
        {requerido && ' *'}
      </span>
      <input
        ref={ref}
        type={tipo}
        value={datos[campo]}
        required={requerido}
        onChange={(e) => despachar({ tipo: 'dato', campo, valor: e.target.value, ahora: Date.now() })}
      />
      {ayuda && <small>{ayuda}</small>}
    </label>
  )
}

/** Si el libro ya se descargo con otro titulo o autor: para las tiendas seria otro libro. */
export function AvisoDeIdentidad({ p }: { p: Proyecto }) {
  const ui = useTextos()
  const identidad = cambioDeIdentidad(p)
  if (!identidad) return null
  return (
    <p className="alerta nivel-aviso">
      <Nivel nivel="aviso" /> {ui.datos.identidad(identidad.antes.titulo, identidad.antes.autor)}
    </p>
  )
}

/**
 * Los datos del libro, en su propia pantalla: los usan los EPUB, el impreso, la
 * cubierta y el libro web, asi que no pueden vivir dentro de uno de ellos.
 */
export function PantallaDatos({ estado }: { estado: Estado }) {
  const ui = useTextos()
  const t = ui.datos
  const despachar = useDespacho()
  const p = estado.proyecto as Proyecto
  const d = p.datos
  const foco = estado.foco
  const descripcion = useFocoDeCampo<HTMLTextAreaElement>('descripcion', foco)
  const idioma = useFocoDeCampo<HTMLSelectElement>('idioma', foco)

  return (
    <div className="pantalla pantalla-datos">
      <h1>{t.titulo}</h1>
      <p className="ayuda">{t.ayuda}</p>
      <div className="rejilla-campos">
        <Campo campo="titulo" datos={d} foco={foco} requerido />
        <Campo campo="autor" datos={d} foco={foco} />
        <Campo campo="subtitulo" datos={d} foco={foco} />
        <label className="campo">
          <span>{t.campos.idioma}</span>
          <select
            ref={idioma}
            value={d.idioma}
            onChange={(e) => despachar({ tipo: 'dato', campo: 'idioma', valor: e.target.value, ahora: Date.now() })}
          >
            {Object.entries(t.idiomas).map(([cod, nombre]) => (
              <option key={cod} value={cod}>
                {nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <AvisoDeIdentidad p={p} />
      <label className="campo ancho">
        <span>{t.campos.descripcion}</span>
        <textarea
          ref={descripcion}
          rows={3}
          value={d.descripcion}
          onKeyDown={(e) => e.key === 'Enter' && e.preventDefault()}
          onChange={(e) => despachar({ tipo: 'dato', campo: 'descripcion', valor: e.target.value, ahora: Date.now() })}
        />
        <small>{t.campos.descripcionAyuda}</small>
      </label>
      <h2>{t.paraTiendas}</h2>
      <div className="rejilla-campos">
        <Campo campo="isbn" datos={d} foco={foco} ayuda={t.campos.isbnAyuda} />
        <Campo campo="sello" datos={d} foco={foco} />
        <Campo campo="fechaPublicacion" datos={d} foco={foco} tipo="date" />
        <Campo campo="derechos" datos={d} foco={foco} ayuda={t.campos.derechosAyuda} />
      </div>
    </div>
  )
}

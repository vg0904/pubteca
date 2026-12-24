/**
 * Un archivo que se descarga, igual en «Descargar EPUB», «Libro impreso» y
 * «Cubierta»: que es, lo que pesa y un boton que lo baja al momento, porque ya
 * esta hecho (ver preparador.ts).
 */
import type { ReactNode } from 'react'
import type { Preparado } from '../preparador'
import { useTextos } from './contexto'

export function Archivo({ dibujo, titulo, detalle, accion }: { dibujo: ReactNode; titulo: string; detalle: ReactNode; accion: ReactNode }) {
  return (
    <div className="archivo">
      <span className="archivo-dibujo">{dibujo}</span>
      <div className="archivo-texto">
        <h3>{titulo}</h3>
        <p className="ayuda">{detalle}</p>
      </div>
      {accion}
    </div>
  )
}

/** «Descargar», con el nombre completo para quien no ve la tarjeta. */
export function BotonBajar({ nombre, listo, alPulsar, secundario = false }: { nombre: string; listo: boolean; alPulsar: () => void; secundario?: boolean }) {
  const ui = useTextos()
  return (
    <button type="button" className={secundario ? 'boton-secundario' : 'boton-principal'} aria-label={nombre} disabled={!listo} onClick={alPulsar}>
      {ui.descargar.tiendas.descargar}
    </button>
  )
}

/** Una hoja con sus renglones, para lo que no tiene dibujo propio. */
export const DibujoHoja = () => <span className="dibujo-hoja" aria-hidden="true" />

/**
 * Un archivo segun como vaya: preparandose, listo para bajar, o con lo que fallo y
 * su «Volver a intentarlo».
 */
export function ArchivoPreparado<T>({
  que,
  titulo,
  dibujo,
  detalle,
  esperando,
  fallo,
  nombre,
  secundario = false,
  alBajar,
  alReintentar,
}: {
  que: Preparado<T>
  titulo: string
  /** La URL de su dibujo, si lo tiene. Sin el, una hoja. */
  dibujo?: (x: T) => string
  detalle: (x: T) => string
  /** Lo que se dice mientras no esta. */
  esperando: string
  fallo: (error: string) => string
  /** El nombre completo del boton. */
  nombre: string
  secundario?: boolean
  alBajar: (x: T) => void
  alReintentar: () => void
}) {
  const ui = useTextos()
  const listo = que.fase === 'listo' ? que.valor : null
  return (
    <Archivo
      dibujo={listo !== null && dibujo ? <img src={dibujo(listo)} alt="" /> : <DibujoHoja />}
      titulo={titulo}
      detalle={listo !== null ? detalle(listo) : que.fase === 'fallo' ? fallo(que.error) : esperando}
      accion={
        que.fase === 'fallo' ? (
          <button type="button" className="boton-secundario" onClick={alReintentar}>
            {ui.descargar.estado.reintentar}
          </button>
        ) : (
          <BotonBajar nombre={nombre} listo={listo !== null} secundario={secundario} alPulsar={() => listo !== null && alBajar(listo)} />
        )
      }
    />
  )
}

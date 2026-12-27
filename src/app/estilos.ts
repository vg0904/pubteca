/**
 * Los estilos de libro que guarda el autor: los suyos, para cualquiera de sus
 * libros en este navegador. Puro: quien guarda y lee de verdad es `ui/estilos.ts`.
 *
 * No van en IndexedDB con los libros: son unos cientos de bytes, no pertenecen a
 * ninguno, y otro almacen obligaria a subir el esquema de la base de datos. El
 * libro que usa uno lo lleva entero dentro (`ConfigImpreso.propio`), asi que
 * borrarlo de aqui, o abrir la copia en otro equipo, no le cambia nada.
 */
import { LARGO_NOMBRE_ESTILO, normalizarEstiloPropio } from '../core/impreso/config'
import { maquetacionDe, type EstiloPropio, type Maquetacion } from '../core/impreso/estilos'

export const CLAVE_ESTILOS = 'pubteca-estilos'

/** Los guardados, sin lo que no se entienda ni ids repetidos. */
export function leerEstilos(texto: string | null): EstiloPropio[] {
  if (!texto) return []
  try {
    const x: unknown = JSON.parse(texto)
    const vistos = new Set<string>()
    return (Array.isArray(x) ? x : []).flatMap((e) => {
      const propio = normalizarEstiloPropio(e)
      if (!propio || vistos.has(propio.id)) return []
      vistos.add(propio.id)
      return [propio]
    })
  } catch {
    return []
  }
}

export const textoDeEstilos = (lista: readonly EstiloPropio[]): string => JSON.stringify(lista)

/** El nombre como se guarda: sin espacios de mas y con su largo. */
export const nombreDeEstilo = (nombre: string): string => nombre.replace(/\s+/gu, ' ').trim().slice(0, LARGO_NOMBRE_ESTILO)

/** Si ya hay uno que se llame asi: dos botones iguales no se distinguen. */
export function nombreRepetido(lista: readonly EstiloPropio[], nombre: string): boolean {
  const n = nombreDeEstilo(nombre).toLocaleLowerCase()
  return lista.some((e) => e.nombre.toLocaleLowerCase() === n)
}

/** Lo pone en la lista, o cambia el que tenia ese id sin moverlo de sitio. */
export function conEstilo(lista: readonly EstiloPropio[], e: EstiloPropio): EstiloPropio[] {
  return lista.some((x) => x.id === e.id) ? lista.map((x) => (x.id === e.id ? e : x)) : [...lista, e]
}

export const sinEstilo = (lista: readonly EstiloPropio[], id: string): EstiloPropio[] => lista.filter((x) => x.id !== id)

export const estiloNuevo = (id: string, nombre: string, c: Maquetacion): EstiloPropio => ({ id, nombre: nombreDeEstilo(nombre), valores: maquetacionDe(c) })

/**
 * Los que se enseñan en un libro: los de la lista y, si el libro usa uno que no
 * esta (se borro, o viene de otro equipo), tambien ese.
 */
export function estilosDelLibro(lista: readonly EstiloPropio[], suyo: EstiloPropio | undefined): EstiloPropio[] {
  return suyo && !lista.some((x) => x.id === suyo.id) ? [...lista, suyo] : [...lista]
}

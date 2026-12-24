/** Lo que usan las pantallas que descargan archivos ya preparados (ver ../preparador.ts). */
import { useEffect, useSyncExternalStore } from 'react'
import type { Huella, Preparado, Preparador } from '../preparador'

/** Lo que hay preparado de este libro. Vive en Libro.tsx, para no perderse al cambiar de pantalla. */
export function usePreparado<T>(preparador: Preparador<T>, huella: Huella): Preparado<T> {
  useSyncExternalStore(preparador.suscribir, preparador.leer)
  return preparador.de(huella)
}

/**
 * Lo prepara solo cuando pasan `espera` ms sin que nada cambie, o no lo hace si es
 * null. `preparar` tiene que ser otro cuando cambia el libro (useCallback): es lo
 * que vuelve a poner el reloj a cero.
 */
export function usePrepararSolo(espera: number | null, preparar: () => void): void {
  useEffect(() => {
    if (espera === null) return undefined
    const reloj = setTimeout(preparar, espera)
    return () => clearTimeout(reloj)
  }, [espera, preparar])
}

const sinSuscripcion = (): (() => void) => () => undefined
const anioDeHoy = (): number => new Date().getFullYear()

/**
 * El año de hoy, el de la linea de derechos. Se lee en cada pintada y no una vez
 * al abrir: es parte de la huella, y la pantalla y Libro.tsx tienen que decir el
 * mismo.
 */
export const useAnio = (): number => useSyncExternalStore(sinSuscripcion, anioDeHoy)

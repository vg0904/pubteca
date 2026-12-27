import { useSyncExternalStore } from 'react'

/**
 * Si la ventana da para dos columnas.
 *
 * Las pantallas del papel lo miran desde React y no solo con CSS porque el ORDEN
 * cambia: en una columna, la descarga va antes que «Más opciones»; en dos, van
 * una al lado de la otra. Reordenarlo con CSS dejaria al tabulador saltando de
 * un lado a otro.
 */
export function useVentana(minimo: number): boolean {
  const consulta = `(min-width: ${minimo}px)`
  return useSyncExternalStore(
    (avisar) => {
      const m = window.matchMedia?.(consulta)
      m?.addEventListener('change', avisar)
      return () => m?.removeEventListener('change', avisar)
    },
    () => window.matchMedia?.(consulta).matches ?? true,
  )
}

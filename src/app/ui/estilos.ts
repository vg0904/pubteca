/** Los estilos de libro guardados en este navegador (la logica, en `../estilos.ts`). */
import { useSyncExternalStore } from 'react'
import type { EstiloPropio } from '../../core/impreso/estilos'
import { CLAVE_ESTILOS, leerEstilos, textoDeEstilos } from '../estilos'

// Leer localStorage lanza en una ventana privada de Safari: ahi no hay estilos, y ya esta.
const leido = (): string | null => {
  try {
    return localStorage.getItem(CLAVE_ESTILOS)
  } catch {
    return null
  }
}

// La misma lista mientras no cambie el texto: useSyncExternalStore compara por identidad.
let ultimo: { readonly texto: string | null; readonly lista: readonly EstiloPropio[] } = { texto: null, lista: [] }
const oyentes = new Set<() => void>()

function lista(): readonly EstiloPropio[] {
  const texto = leido()
  if (texto !== ultimo.texto) ultimo = { texto, lista: leerEstilos(texto) }
  return ultimo.lista
}

function suscribir(avisar: () => void): () => void {
  oyentes.add(avisar)
  // Los que se guarden en otra pestaña aparecen tambien en esta.
  window.addEventListener('storage', avisar)
  return () => {
    oyentes.delete(avisar)
    window.removeEventListener('storage', avisar)
  }
}

export const useEstilos = (): readonly EstiloPropio[] => useSyncExternalStore(suscribir, lista)

/** Cambia la lista a partir de la que hay AHORA (otra pestaña pudo tocarla). Falso si el navegador no deja guardar. */
export function cambiarEstilos(f: (l: readonly EstiloPropio[]) => readonly EstiloPropio[]): boolean {
  try {
    localStorage.setItem(CLAVE_ESTILOS, textoDeEstilos(f(lista())))
  } catch {
    return false
  }
  for (const avisar of oyentes) avisar()
  return true
}

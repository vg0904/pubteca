/**
 * Lo que se abre encima de una pantalla: los cuadros, los menus y el indice del
 * telefono. «Atras» cierra el de arriba, como Escape, y no cambia de pantalla.
 */
import { useEffect, useRef } from 'react'

const abiertos: { readonly cerrar: () => void }[] = []

/** `cerrar` es lo que haria Escape: el que no se deja cerrar a medias, tampoco con «Atras». */
export function useCuadro(cerrar: () => void, abierto = true): void {
  const ultimo = useRef(cerrar)
  useEffect(() => {
    ultimo.current = cerrar
  })
  useEffect(() => {
    if (!abierto) return undefined
    const este = { cerrar: () => ultimo.current() }
    abiertos.push(este)
    return () => {
      abiertos.splice(abiertos.indexOf(este), 1)
    }
  }, [abierto])
}

/** Cierra el de arriba. Si no habia ninguno, false. */
export function cerrarCuadro(): boolean {
  const arriba = abiertos[abiertos.length - 1]
  arriba?.cerrar()
  return arriba !== undefined
}

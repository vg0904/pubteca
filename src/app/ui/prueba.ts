/** La prueba de imprenta: de los colores de la pantalla a los que da el papel, para enseñarlos antes de imprimir. */
import { useEffect, useState } from 'react'
import { pruebaEnPantalla, type RejillaRgb } from '../../core/impreso/color'
import { separacionDe } from '../cubierta/cmyk-motor'
import { perfilCmyk } from '../cubierta/perfil'

export interface Prueba {
  readonly rejilla: RejillaRgb | null
  /** No se pudo traer el perfil: se enseñan los colores de la pantalla y se dice. */
  readonly fallo: boolean
}

const SIN_PRUEBA: Prueba = { rejilla: null, fallo: false }

/** La prueba con ese limite de tinta. `null`: no hace falta (y no se descarga el perfil, que pesa 1 MB). */
export function usePrueba(limite: number | null): Prueba {
  const [hecha, setHecha] = useState<(Prueba & { readonly limite: number }) | null>(null)
  useEffect(() => {
    if (limite === null) return undefined
    let vivo = true
    perfilCmyk().then(
      ({ perfil }) => vivo && setHecha({ limite, rejilla: pruebaEnPantalla(perfil, separacionDe(perfil, limite)), fallo: false }),
      () => vivo && setHecha({ limite, rejilla: null, fallo: true }),
    )
    return () => {
      vivo = false
    }
  }, [limite])
  return limite !== null && hecha?.limite === limite ? hecha : SIN_PRUEBA
}

/**
 * Que el foco del teclado no se pierda al cambiar lo que hay en pantalla.
 *
 * Cuando desaparece el boton que se acaba de pulsar (se abre un libro, se cierra
 * un cuadro), el navegador deja el foco en `<body>`: quien va con el teclado
 * vuelve a empezar desde arriba, y el lector de pantalla se queda callado.
 */
import { useEffect, useRef, useState } from 'react'

const sinFoco = (): boolean => document.activeElement === null || document.activeElement === document.body

/** El foco lo tiene algo que el CSS acaba de quitar de la vista: el navegador tarda en soltarlo. */
const focoEscondido = (): boolean => document.activeElement?.getClientRects().length === 0

/** Si ya se paso por otra pantalla. Al abrir la app, el foco es del navegador. */
let navego = false

/**
 * Al entrar en una pantalla, el foco va a este elemento (con `tabIndex={-1}`),
 * salvo que ya lo tenga alguien: un libro nuevo lo lleva al titulo.
 */
export function useFocoAlEntrar<T extends HTMLElement>(esInicio = false): React.RefObject<T | null> {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (esInicio && !navego) return
    navego = true
    if (sinFoco()) ref.current?.focus({ preventScroll: true })
  }, [esInicio])
  return ref
}

/**
 * Al pasar de una parte de la pantalla a otra (`donde`), si lo que se pulso ya
 * no se ve (el indice del telefono se cierra, el aviso de un «Ir» se va), el
 * foco va a este elemento. Si sigue a la vista, como el menu de un escritorio,
 * se queda donde esta: quien va con el teclado puede seguir recorriendolo.
 */
export function useFocoAlCambiar(ref: React.RefObject<HTMLElement | null>, donde: string): void {
  const antes = useRef(donde)
  useEffect(() => {
    if (antes.current === donde) return
    antes.current = donde
    if (sinFoco() || focoEscondido()) ref.current?.focus({ preventScroll: true })
  }, [ref, donde])
}

const ENFOCABLE = 'button:not(:disabled), a[href], input:not(:disabled), textarea, select, [tabindex]'

/**
 * Al cerrar un cuadro, el foco vuelve a quien lo abrio; y si ya no esta (el
 * «Arreglar» de un aviso arreglado), a lo mas cercano que lo contenia.
 */
export function useDevolverFoco(): void {
  // Se mira al pintar por primera vez, no en un efecto: para entonces el foco
  // ya esta dentro del cuadro.
  const [cadena] = useState<readonly Element[]>(() => {
    const r: Element[] = []
    for (let el = document.activeElement; el && el !== document.body; el = el.parentElement) r.push(el)
    return r
  })
  useEffect(
    () => () => {
      if (!sinFoco()) return
      const el = cadena.find((x) => x.isConnected && x.matches(ENFOCABLE))
      if (el instanceof HTMLElement) el.focus({ preventScroll: true })
    },
    [cadena],
  )
}

/**
 * Para cuando el boton pulsado desaparece al pulsarlo (cortar una linea la
 * convierte en capitulo, y su «Cortar aqui» se va): lleva el foco al primero de
 * estos ids que exista despues de pintar, y lo deja a la vista.
 */
export function useFocoTras(): (ids: readonly string[], bloque?: ScrollLogicalPosition) => void {
  const pendiente = useRef<{ ids: readonly string[]; bloque: ScrollLogicalPosition } | null>(null)
  useEffect(() => {
    if (!pendiente.current) return
    const { ids, bloque } = pendiente.current
    pendiente.current = null
    for (const id of ids) {
      const el = document.getElementById(id)
      if (!el) continue
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: bloque })
      return
    }
  })
  return (ids, bloque = 'nearest') => {
    pendiente.current = { ids, bloque }
  }
}

/** Lo que lleva y como esta «Más opciones» (ver MasOpciones.tsx). */
import type { ReactNode } from 'react'

export interface Tema<T extends string> {
  readonly id: T
  readonly titulo: string
  /** Lo que tiene puesto, en una linea. */
  readonly valor: string
  readonly cambiado: boolean
  readonly cuerpo: () => ReactNode
  readonly alVolver: () => void
}

export interface MasAbierto<T extends string> {
  readonly abierto: boolean
  readonly tema: T | null
  /** Crece con cada «Ir»: lleva el foco a ese tema, tambien si ya estaba abierto. */
  readonly pedido: number
}

export const MAS_CERRADO = { abierto: false, tema: null, pedido: 0 } as const

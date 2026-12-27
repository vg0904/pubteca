/**
 * A donde se puede ir dentro de un libro: los grupos del menu y a que pantalla
 * manda cada aviso.
 *
 * Va aparte de los componentes porque son decisiones, y se prueban en node: una
 * pantalla que no este en ningun grupo no la encuentra nadie, y un aviso que
 * dice «se pone en tal sitio» sin llevar alli deja al autor buscandolo.
 */
import type { AvisoCubierta } from '../core/impreso/cubierta'
import type { ClaveGrupo } from './avisos'
import type { Accion, CampoDeDatos, Seccion } from './estado'
import type { CodigoImpreso } from './impreso/avisos'

export type GrupoDelMenu = 'escribir' | 'disenar' | 'publicar'

/**
 * El menu, en el orden en que se hace un libro. Los capitulos van los primeros
 * y no son un boton mas: son una lista con su propio desplazamiento, para que
 * veintidos no empujen a los demas fuera de la ventana.
 */
export const MENU: readonly { readonly grupo: GrupoDelMenu; readonly secciones: readonly Seccion[] }[] = [
  { grupo: 'escribir', secciones: ['capitulos', 'extras', 'datos'] },
  { grupo: 'disenar', secciones: ['portada', 'impreso', 'cubierta'] },
  { grupo: 'publicar', secciones: ['descargar', 'web'] },
]

/** El sitio exacto donde se arregla algo. */
export type Destino =
  | { readonly capitulo: string }
  | { readonly extra: string }
  | { readonly seccion: Seccion }
  /** Un campo de «Datos del libro», con el cursor ya dentro. */
  | { readonly dato: CampoDeDatos }
  /** El ISBN del libro impreso, igual. */
  | { readonly isbn: true }

export function accionDeIr(d: Destino): Accion {
  if ('capitulo' in d) return { tipo: 'abrirCapitulo', id: d.capitulo }
  if ('extra' in d) return { tipo: 'abrirExtra', id: d.extra }
  if ('dato' in d) return { tipo: 'irADato', campo: d.dato }
  if ('isbn' in d) return { tipo: 'irAIsbn' }
  return { tipo: 'irA', seccion: d.seccion }
}

export function seccionDe(d: Destino): Seccion {
  if ('capitulo' in d) return 'capitulos'
  if ('extra' in d) return 'extras'
  if ('dato' in d) return 'datos'
  if ('isbn' in d) return 'impreso'
  return d.seccion
}

/**
 * Los avisos de «Libro impreso» que se arreglan en otro sitio. Los de un tema de
 * «Más opciones» los abre la propia pantalla (`TEMA_DE_AVISO`), y los de una
 * imagen llevan a su capitulo (`dondeSeUsa`).
 */
export const IR_DESDE_IMPRESO: Partial<Record<CodigoImpreso, Destino>> = {
  sinTitulo: { dato: 'titulo' },
  sinAutor: { dato: 'autor' },
  isbnNoValido: { isbn: true },
}

/** Los de «Cubierta». El ISBN del impreso se pone en «Libro impreso», y la sinopsis es la descripcion del libro. */
export const IR_DESDE_CUBIERTA: Partial<Record<AvisoCubierta['codigo'], Destino>> = {
  resolucionArte: { seccion: 'portada' },
  sinPortada: { seccion: 'portada' },
  sinIsotipo: { seccion: 'portada' },
  codigoSinIsbn: { isbn: true },
  sinopsisCortada: { dato: 'descripcion' },
}

/** Los que da el motor al preparar los EPUB y no son de un capitulo. */
export const IR_DESDE_EPUB: Partial<Record<ClaveGrupo, Destino>> = {
  sinPortada: { seccion: 'portada' },
  sinLogoBlanco: { seccion: 'portada' },
}

/**
 * Las lineas de un indice escrito a mano: la que lo encabeza («Índice»), las que
 * nombran un capitulo y las que nombran otra pagina («Agradecimientos ... 40»).
 *
 * Que lineas repiten las cabeceras del libro lo decide `sinIndice`, en
 * importacion.ts. Aqui se completa con las de alrededor, que no parecen
 * cabeceras y aun asi son del indice. Lo preguntan la lista de la pantalla, la
 * portadilla y la dedicatoria, y tienen que recibir la misma respuesta: la linea
 * que una olvida acaba publicada en el libro.
 */
import type { Bloque } from '../modelo'
import type { Corte } from '../importacion'
import { finDeCabecera, pareceTitulo, textoDeBloque } from './docx'

const RE_ENCABEZADO =
  /^(?:[ií]ndice(?: general| de (?:cap[ií]tulos|contenidos?))?|contenidos?|sumario|tabla de (?:contenidos?|materias)|(?:lista de )?cap[ií]tulos|(?:table of )?contents|(?:list of )?chapters)\s*[.:]?$/iu

/**
 * Si una linea dice «Índice», «Contenido», «Contents»… Sola no basta para
 * quitarla: una novela puede tener un capitulo que se titule asi.
 */
export const encabezaIndice = (texto: string): boolean => RE_ENCABEZADO.test(texto.trim())

/** Una linea del indice sin el numero de pagina: detras de un tabulador o de una fila de puntos. */
export const sinPagina = (texto: string): string => texto.replace(/(?:\t|[ .·…_-]{2,})\p{Nd}+$/u, '').trim()

/** Corta y sin punto final, como un titulo: «Nota de la autora ..... 3». La prosa no pasa. */
const pareceEntrada = (b: Bloque | undefined): boolean => pareceTitulo(sinPagina(textoDeBloque(b)))

/**
 * Lo mismo cuando no hay un «Índice» encima que lo respalde: ademas lleva numero
 * de pagina, o se repite mas adelante, que es lo que define a un indice. Sin eso,
 * la dedicatoria que va detras del indice («Para mi madre») se perderia con el.
 */
function esEntradaSegura(bloques: readonly Bloque[], i: number): boolean {
  if (!pareceEntrada(bloques[i])) return false
  const texto = textoDeBloque(bloques[i])
  const clave = sinPagina(texto).toLowerCase()
  return clave !== texto.trim().toLowerCase() || bloques.slice(i + 1).some((b) => textoDeBloque(b).trim().toLowerCase() === clave)
}

const lineasDeCorte = (c: Corte): number[] => Array.from({ length: finDeCabecera(c) - c.indice + 1 }, (_, k) => c.indice + k)

/**
 * La linea que encabeza el indice cuya primera entrada reconocida es `primera`,
 * o `null`. Entre las dos solo puede haber mas entradas: con prosa en medio, el
 * «Contenido» de arriba es un capitulo.
 */
export function encabezadoDe(bloques: readonly Bloque[], cortes: readonly Corte[], primera: number): number | null {
  const deCorte = new Set(cortes.flatMap(lineasDeCorte))
  for (let i = primera - 1; i >= 0; i -= 1) {
    if (encabezaIndice(textoDeBloque(bloques[i]))) return i
    if (!deCorte.has(i) && !pareceEntrada(bloques[i])) return null
  }
  return null
}

/**
 * Cada linea del indice con la entrada a la que pertenece (la cabecera en dos
 * lineas es una sola), o `null` si es la que lo encabeza, que no nombra nada.
 */
export function lineasDelIndice(imp: {
  readonly bloques: readonly Bloque[]
  readonly cortes: readonly Corte[]
}): ReadonlyMap<number, number | null> {
  const { bloques, cortes } = imp
  const lineas = new Map<number, number | null>()
  const deCorte = new Set(cortes.flatMap(lineasDeCorte))
  const suyos = cortes.filter((c) => c.esIndice && !c.marcado)
  for (const c of suyos) {
    const entrada = encabezaIndice(textoDeBloque(bloques[c.indice])) ? null : c.indice
    for (const i of lineasDeCorte(c)) lineas.set(i, entrada)
    for (let i = finDeCabecera(c) + 1; !deCorte.has(i) && esEntradaSegura(bloques, i); i += 1) lineas.set(i, i)
  }

  const primera = suyos.find((c) => lineas.get(c.indice) !== null)?.indice
  const encabezado = primera === undefined ? null : encabezadoDe(bloques, cortes, primera)
  if (primera === undefined || encabezado === null) return lineas
  if (!deCorte.has(encabezado)) lineas.set(encabezado, null)
  for (let i = encabezado + 1; i < primera; i += 1) if (!deCorte.has(i)) lineas.set(i, i)
  return lineas
}

/** Cuantas entradas hay entre esas lineas. La que encabeza el indice no cuenta. */
export const cuantasEntradas = (entradas: Iterable<number | null | undefined>): number =>
  new Set([...entradas].filter((e) => e !== null && e !== undefined)).size

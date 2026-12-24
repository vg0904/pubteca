/**
 * El titulo y el autor que un manuscrito lleva en su primera pagina.
 *
 * El autor los escribe ahi, los importa y despues la app le pide el titulo como
 * si no lo hubiera visto. Aqui se PROPONEN; nada entra en el libro sin que los
 * confirme, porque con texto suelto esto se adivina y no se sabe.
 *
 * Por eso, ante la duda, no se propone nada: una pregunta con la primera frase
 * de una carta al lector en la casilla del titulo hace dudar de todo lo demas,
 * y escribir el titulo a mano son dos segundos.
 */
import { pareceTitulo } from './docx'
import { encabezaIndice } from './indice'

/** Una linea con texto de las que van antes del primer capitulo. */
export interface LineaPrevia {
  /** Su sitio en `Importacion.bloques`. */
  readonly indice: number
  readonly texto: string
}

export interface DatosDePortadilla {
  readonly titulo: string
  /** Vacio si no se reconocio ninguno. */
  readonly autor: string
  /**
   * De que lineas salieron, con las que queden en medio («Una novela»): son la
   * portadilla, y si se usan como datos ya no pueden acabar en la dedicatoria.
   */
  readonly lineas: readonly number[]
}

/** Hasta donde se mira: una portadilla son titulo, subtitulo, autor y poco mas. */
const MAX_LINEAS = 4

/** Donde deja de ser la portadilla, ademas del indice: la dedicatoria o los creditos. */
const RE_FIN =
  /^(?:dedicatoria|dedication)$|©|\(c\)|\bisbn\b|copyright|derechos reservados|rights reserved|dep[oó]sito legal/iu

/**
 * Una dedicatoria. Debajo de un titulo lo es todo lo que empieza por «Para»; en
 * la primera linea hay que estar mas seguro, que «Para siempre» y «A sangre
 * fría» son titulos. Y «A» a solas nunca basta: en ingles es un articulo, y «A
 * novel» debajo del titulo escondia al autor.
 */
const RE_DEDICATORIA = /^(?:(?:para|to|for)\s|a\s+(?:l[ao]s?|el)\s)/iu
const RE_DEDICATORIA_CLARA = /^(?:para|a|to|for)\s+(?:mis?|ti|quien(?:es)?|tod[oa]s|ustedes|vosotr[oa]s|my|you|those|everyone|all)(?!\p{L})/iu
const RE_DEDICATORIA_CON_NOMBRE = /^(?:[Pp]ara|[Aa]|[Tt]o|[Ff]or)\s+\p{Lu}\S*(?:\s+(?:y|e|and)\s+\p{Lu}\S*)?$/u

/** Paginas que van antes del primer capitulo y tienen su propio titulo, que no es el del libro. */
const RE_OTRA_PAGINA =
  /^(?:nota|notas|carta|aviso|advertencia|agradecimientos?|introducci[oó]n|presentaci[oó]n|prefacio|preludio|personajes|mapa|note|author.s note|letter|warning|acknowledge?ments?|introduction|foreword|preface|characters|map)\b/iu

/** «por Marina Olvido», «Autora: Marina Olvido», «by Marina Olvido». */
const RE_FIRMA = /^(?:(?:escrit[oa]\s+)?por|autora?\s*:|de|(?:written\s+)?by|author\s*:)\s+(.+)$/iu

/** Con lo que empieza un titulo y nunca un nombre: «El Faro Rojo» no es una persona. */
const RE_ARTICULO = /^(?:el|la|los|las|lo|un|una|unos|unas|mi|mis|en|al|del|the|an?|my|in|on|of)\s/iu
const PARTICULAS = new Set('de del la las los y e i da do dos di le van von der den'.split(' '))
const RE_PALABRA_DE_NOMBRE = /^\p{Lu}[\p{L}\p{M}.'’-]*$/u

/** Si una linea se lee como el nombre de una persona: de dos a cinco palabras, con mayuscula. */
export function pareceNombre(s: string): boolean {
  if (RE_ARTICULO.test(s)) return false
  const palabras = s.split(' ')
  if (palabras.length < 2 || palabras.length > 6) return false
  const conMayuscula = palabras.filter((p) => RE_PALABRA_DE_NOMBRE.test(p))
  return conMayuscula.length >= 2 && palabras.every((p) => conMayuscula.includes(p) || PARTICULAS.has(p.toLowerCase()))
}

const firma = (s: string): string | null => {
  const nombre = RE_FIRMA.exec(s)?.[1]?.trim()
  return nombre && pareceNombre(nombre) ? nombre : null
}

/** El titulo y el autor, o `null` si las primeras lineas no parecen una portadilla. */
export function proponerDatos(previas: readonly LineaPrevia[]): DatosDePortadilla | null {
  const limpias = previas.map((l) => ({ indice: l.indice, texto: l.texto.replace(/\s+/gu, ' ').trim() })).filter((l) => l.texto !== '')
  const fin = limpias.findIndex(
    ({ texto }, i) =>
      encabezaIndice(texto) || RE_FIN.test(texto) || RE_DEDICATORIA_CLARA.test(texto) || RE_DEDICATORIA_CON_NOMBRE.test(texto) || (i > 0 && RE_DEDICATORIA.test(texto)),
  )
  const suyas = (fin === -1 ? limpias : limpias.slice(0, fin)).slice(0, MAX_LINEAS)
  const [primera, segunda] = suyas
  if (!primera || !pareceTitulo(primera.texto) || RE_OTRA_PAGINA.test(primera.texto)) return null

  const hasta = (l: LineaPrevia): number[] => suyas.slice(0, suyas.indexOf(l) + 1).map((x) => x.indice)

  // La firma dice quien es sin adivinar nada, vaya donde vaya.
  const firmada = suyas.slice(1).find((l) => firma(l.texto) !== null)
  if (firmada) return { titulo: primera.texto, autor: firma(firmada.texto) as string, lineas: hasta(firmada) }

  // «Marina Olvido» encima de «La sal en las lámparas». Si las dos parecen un
  // nombre («Ana Karenina», «León Tolstói»), manda el orden mas comun.
  if (segunda && pareceNombre(primera.texto) && !pareceNombre(segunda.texto) && pareceTitulo(segunda.texto) && !RE_OTRA_PAGINA.test(segunda.texto)) {
    return { titulo: segunda.texto, autor: primera.texto, lineas: hasta(segunda) }
  }
  const nombre = suyas.slice(1).find((l) => pareceNombre(l.texto))
  if (nombre) return { titulo: primera.texto, autor: nombre.texto, lineas: hasta(nombre) }

  // Sin autor hace falta que la linea vaya sola: con texto debajo es el titulo
  // de una pagina («Lo que me contaron en el puerto»), no el del libro.
  return suyas.length === 1 ? { titulo: primera.texto, autor: '', lineas: [primera.indice] } : null
}

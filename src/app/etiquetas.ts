/**
 * Las palabras con las que se nombra un capitulo, en el idioma del LIBRO.
 *
 * Son del libro y no de la interfaz: quien escribe en español con Pubteca en
 * ingles quiere «Capítulo 2», no «Chapter 2». Solo estan los idiomas cuyas
 * cabeceras reconoce el motor (`RE_TITULO`, en core/parser.ts); los demas usan
 * las del español, que es lo que habia.
 */
import { textoDeTramos, type Capitulo } from './modelo'

interface Palabras {
  readonly capitulo: string
  /** Las que van solas, sin numero. Se sugieren en el campo de la etiqueta. */
  readonly sueltas: readonly string[]
}

const ES: Palabras = { capitulo: 'Capítulo', sueltas: ['Prólogo', 'Epílogo', 'Interludio'] }
const EN: Palabras = { capitulo: 'Chapter', sueltas: ['Prologue', 'Epilogue', 'Interlude'] }

const palabrasDe = (idioma: string): Palabras => (idioma === 'en' ? EN : ES)

export const etiquetasSueltas = (idioma: string): readonly string[] => palabrasDe(idioma).sueltas

/** La etiqueta del capitulo `n` de un libro que todavia no numera ninguno. */
export const etiquetaNumerada = (idioma: string, n: number): string => `${palabrasDe(idioma).capitulo} ${n}`

/**
 * En que idioma esta un manuscrito, por sus cabeceras: «Chapter 3» es un libro
 * en ingles aunque la interfaz este en español. Sin ninguna que lo diga, el que
 * se pase, que es el de la interfaz.
 */
export function idiomaDeCabeceras(capitulos: readonly Capitulo[], siNo: string): string {
  let es = 0
  let en = 0
  for (const c of capitulos) {
    const texto = c.etiqueta || textoDeTramos(c.titulo)
    if (/^chapter\s/iu.test(texto)) en++
    else if (/^(?:cap[ií]tulo|cap\.)\s/iu.test(texto)) es++
  }
  return en > es ? 'en' : es > en ? 'es' : siNo
}

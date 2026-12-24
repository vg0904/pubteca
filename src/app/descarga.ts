/**
 * Lo que se decide de los archivos antes de prepararlos: de que partes del libro
 * sale cada uno, si se prepara solo y cuando, y como se llama la portada. Son los
 * de «Descargar EPUB», «Libro impreso» y «Cubierta».
 */
import type { Tinta } from '../core/impreso/formatos'
import { nombreSeguro } from '../core/texto'
import type { Imagen, Proyecto } from './modelo'
import { idsDeImagenes } from './modelo'
import type { Huella } from './preparador'

/**
 * De lo que salen los dos EPUB. Todo lo que cambie un byte tiene que estar: lo
 * que falte aqui es un EPUB viejo que se descarga como si fuera el de ahora.
 *
 * Los hechos (cuando se descargo, cuando se hizo la copia) no entran: apuntar la
 * descarga dejaria viejo el archivo que se acaba de bajar.
 *
 * `anio` si: sin fecha de publicacion, la linea de derechos lleva el año de hoy, y
 * un libro abierto en Nochevieja se bajaria con el año pasado.
 */
export function huellaDeEpubs(p: Proyecto, anio: number): Huella {
  return [
    p.id,
    p.datos,
    p.capitulos,
    p.extras,
    p.laminas,
    p.portada,
    p.kindle,
    p.kindlePorImagen,
    anio,
    // Con «Usarla tambien en el EPUB», la portada se compone con el estilo de
    // «Cubierta» y el tamaño y la letra de «Libro impreso». Sin ella, mover una
    // opcion del impreso no tiene por que tirar los EPUB.
    ...(p.cubierta?.enEpub ? [p.cubierta, p.impreso] : [null, null]),
  ]
}

/** De lo que sale la portada en JPG: sus textos, sus imagenes, su estilo y el tamaño y la letra del impreso. */
export function huellaDePortada(p: Proyecto): Huella {
  return [p.id, p.datos, p.portada, p.cubierta, p.impreso]
}

/**
 * De lo que sale el PDF del interior. No basta con el texto y sus imagenes: el
 * logo de la portadilla esta en `portada`, y el tamaño, la letra, los margenes y
 * el orden de las paginas extra, en `impreso`.
 */
export function huellaDeInterior(p: Proyecto, anio: number): Huella {
  return [p.id, p.datos, p.capitulos, p.extras, p.laminas, p.portada, p.impreso, anio]
}

/**
 * De lo que salen el PDF y el PNG de la cubierta. El lomo depende del numero de
 * paginas, y las paginas, de todo el interior: por eso va su huella entera. Asi un
 * parrafo nuevo tira la cubierta aunque al final no cambie de paginas, que es
 * mejor que mandar a la imprenta un lomo que no es.
 */
export function huellaDeCubierta(p: Proyecto, anio: number): Huella {
  return [...huellaDeInterior(p, anio), p.cubierta]
}

/**
 * Hasta cuantas imagenes, en bytes, se preparan los EPUB solos al entrar.
 *
 * El limite es la MEMORIA, no el tiempo. Medido en Chromium: 30 PNG de 7,6 MB
 * tardan 1,8 s, pero son dos EPUB de 228 MB que se quedan en memoria mientras el
 * autor sigue escribiendo, y en un iPad eso puede cerrar la pestaña. Con 30 JPG
 * de 1 MB son 0,4 s y 60 MB. Por encima se prepara igual, cuando el autor lo pide.
 *
 * El audio y el video no cuentan: no pasan por la memoria (ver `blobDelLibro`).
 */
export const MAX_IMAGENES_SOLO = 100_000_000

/** Lo que pesan las imagenes que el libro usa. */
export function pesoDeImagenes(p: Proyecto, imagenes: ReadonlyMap<string, Imagen>): number {
  let n = 0
  for (const id of idsDeImagenes(p)) n += imagenes.get(id)?.bytes ?? 0
  return n
}

export const sePreparaSolo = (p: Proyecto, imagenes: ReadonlyMap<string, Imagen>): boolean => pesoDeImagenes(p, imagenes) <= MAX_IMAGENES_SOLO

/**
 * Hasta cuantos pixeles de imagenes (en gris, un byte cada uno) se escribe solo el
 * PDF de un interior en blanco y negro. Aqui no vale lo que pesan sus archivos: en el PDF van a 300
 * ppi, y un JPG de 1 MB a pagina entera son 5 MB. Medido en Chromium con 400
 * paginas: 30 laminas son 82 MB, un PDF de 55 y 3,8 s; sin laminas, 0,4 s.
 */
export const MAX_PIXELES_SOLO = 100_000_000

/**
 * A color manda el tiempo: separar un millon de pixeles en CMYK y comprimirlo son
 * de 0,1 s (un dibujo) a 0,3 (una foto), y una lamina a pagina entera tiene cuatro
 * millones. Con este tope, unos 12 s como mucho, en su hilo.
 */
export const MAX_PIXELES_COLOR_SOLO = 40_000_000

/** Cuanto se espera con todo quieto antes de escribir los archivos del impreso y de la cubierta. */
const ESPERA_PAPEL = 800
const ESPERA_POR_MB = 25
const ESPERA_POR_MB_COLOR = 75

/**
 * Cuando se escribe solo el PDF del interior: los ms que hay que esperar sin que
 * nada cambie, o null si se deja para cuando el autor lo pida.
 *
 * Esas pantallas recomponen a cada paso de un deslizador, y el PDF se escribe en
 * el mismo hilo que compone: empezar en cuanto se para un momento dejaria la vista
 * esperando detras. Cuanto mas cuesta el PDF, mas se espera a que de verdad pare.
 */
export function esperaDelInterior(pixeles: number, tinta: Tinta = 'negro'): number | null {
  const [tope, porMb] = tinta === 'negro' ? [MAX_PIXELES_SOLO, ESPERA_POR_MB] : [MAX_PIXELES_COLOR_SOLO, ESPERA_POR_MB_COLOR]
  return pixeles > tope ? null : ESPERA_PAPEL + Math.round((pixeles / 1e6) * porMb)
}

/**
 * Lo mismo para la cubierta. No crece con el libro, asi que no tiene limite; en
 * CMYK son de 4 a 8 s de calculo, y se espera mas para no tirarlos al mover una pieza.
 */
export const esperaDeCubierta = (color: 'rgb' | 'cmyk'): number => (color === 'cmyk' ? 2 * ESPERA_PAPEL : ESPERA_PAPEL)

/** El nombre con que se baja la portada para Kindle: el mismo desde «Cubierta». */
export const nombreDePortada = (p: Proyecto): string => `${nombreSeguro(p.datos.titulo)}-portada-ebook.jpg`

/**
 * Lo que decide la pantalla de descarga antes de preparar nada: de que partes
 * del libro sale cada archivo, si se preparan solos y como se llama la portada.
 */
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
 */
export function huellaDeEpubs(p: Proyecto): Huella {
  return [
    p.id,
    p.datos,
    p.capitulos,
    p.extras,
    p.laminas,
    p.portada,
    p.kindle,
    p.kindlePorImagen,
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

/** El nombre con que se baja la portada para Kindle: el mismo desde «Cubierta». */
export const nombreDePortada = (p: Proyecto): string => `${nombreSeguro(p.datos.titulo)}-portada-ebook.jpg`

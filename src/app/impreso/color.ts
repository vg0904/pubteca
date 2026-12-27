/**
 * Las imagenes de un interior a color, preparadas para el PDF: aplanadas sobre
 * blanco, a 300 ppi y separadas en CMYK con el perfil de imprenta, que es como
 * las pide IngramSpark («all images in a text file must be CMYK») y lo unico
 * que admite PDF/X-1a. Se separan y se comprimen en el hilo de la cubierta.
 *
 * Un dibujo a tinta o una foto en blanco y negro se quedan en gris: separados
 * saldrian con las cuatro tintas, y una linea fina hecha de cuatro capas que no
 * casan del todo se ve borrosa y con color en los bordes.
 */
import { probarFilas, type RejillaRgb } from '../../core/impreso/color'
import type { ImagenPdf } from '../../core/impreso/pdf'
import { separarEnHilo } from '../cubierta/cmyk'
import { aGris, pixelesDe, rgbaDe } from './grises'

/** Cuanto puede separarse un canal de otro y seguir siendo gris: lo que deja un JPEG guardado en grises. */
const TOLERANCIA = 16
/** Un pixel de color de cada cuantos basta para que la imagen lo sea. */
const UNO_DE_CADA = 5000

/** Si la imagen (RGBA opaco) no tiene color. */
export function sinColor(rgba: Uint8ClampedArray | Uint8Array): boolean {
  const tope = rgba.length / 4 / UNO_DE_CADA
  let conColor = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i] as number
    const g = rgba[i + 1] as number
    const b = rgba[i + 2] as number
    if (Math.max(r, g, b) - Math.min(r, g, b) > TOLERANCIA && ++conColor > tope) return false
  }
  return true
}

/** Decodifica, reduce y separa. `limite` es la tinta maxima del destino (2.4 = 240 %). */
export async function imagenAColor(blob: Blob, destino: { readonly ancho: number; readonly alto: number }, limite: number): Promise<ImagenPdf> {
  const { ancho, alto } = destino
  const rgba = await rgbaDe(blob, destino, true)
  if (sinColor(rgba)) return aGris(rgba, ancho, alto)
  return { ancho, alto, cmykComprimido: await separarEnHilo(rgba, ancho, alto, limite) }
}

/** Lo mas grande que se pinta una pagina en la vista previa, con pantallas de tres pixeles por punto. */
const LADO_VISTA = 1600

/**
 * La imagen como la dara el papel, para la vista previa: por la misma separacion
 * que el PDF, y de vuelta a la pantalla. Una en blanco y negro no cambia.
 */
export async function comoSeImprime(bmp: ImageBitmap, prueba: RejillaRgb): Promise<ImageBitmap> {
  const k = Math.min(1, LADO_VISTA / Math.max(bmp.width, bmp.height))
  const ancho = Math.max(1, Math.round(bmp.width * k))
  const alto = Math.max(1, Math.round(bmp.height * k))
  const rgba = pixelesDe(bmp, { ancho, alto }, true)
  if (sinColor(rgba)) return bmp
  probarFilas(prueba, rgba, ancho, 0, alto)
  return createImageBitmap(new ImageData(rgba as Uint8ClampedArray<ArrayBuffer>, ancho, alto))
}

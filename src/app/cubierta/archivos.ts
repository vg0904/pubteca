/**
 * Los archivos de la cubierta: el PDF para la imprenta y un PNG para enseñarla.
 * Salen juntos, de la misma cubierta compuesta. Necesita lienzo: solo corre en
 * el navegador.
 */
import type { CubiertaCompuesta, FuentesCubierta } from '../../core/impreso/cubierta'
import type { ColorCubierta } from '../../core/impreso/cubierta-config'
import { escribirCubierta } from '../../core/impreso/pdf-cubierta'
import { conPpi } from '../../core/png'
import { separarEnHilo } from './cmyk'
import { CONDICION_PERFIL } from './perfil'
import { pintarCubierta, type ParaPintarCubierta } from './pintar'

/** Un lienzo de `ancho` × `alto` pixeles: el de fuera de pantalla si lo hay. */
export function lienzoDe(ancho: number, alto: number): OffscreenCanvas | HTMLCanvasElement {
  return typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(ancho, alto) : Object.assign(document.createElement('canvas'), { width: ancho, height: alto })
}

export async function blobDe(l: OffscreenCanvas | HTMLCanvasElement, tipo: string, calidad?: number): Promise<Blob> {
  if ('convertToBlob' in l) return l.convertToBlob({ type: tipo, ...(calidad !== undefined ? { quality: calidad } : {}) })
  return new Promise((res, rej) => l.toBlob((b) => (b ? res(b) : rej(new Error('El navegador no pudo codificar la imagen.'))), tipo, calidad))
}

export interface ArchivosCubierta {
  readonly pdf: Blob
  readonly png: Blob
  /** El PNG, para enseñarlo. La suelta quien conserva los archivos. */
  readonly url: string
}

export async function archivosDeCubierta(
  compuesta: CubiertaCompuesta,
  fuentes: FuentesCubierta,
  pintar: ParaPintarCubierta,
  { color, limite, titulo, autor, fecha }: { readonly color: ColorCubierta; readonly limite: number; readonly titulo: string; readonly autor: string; readonly fecha: Date },
): Promise<ArchivosCubierta> {
  // El fondo a 300 ppi, solo las capas: el texto lo pone el PDF en vectores.
  const k = 300 / 72
  const w = Math.round(compuesta.medidas.ancho * k)
  const h = Math.round(compuesta.medidas.alto * k)
  const l = lienzoDe(w, h)
  const ctx = l.getContext('2d') as CanvasRenderingContext2D | null
  if (!ctx) throw new Error('canvas')
  pintarCubierta(ctx, compuesta, k, pintar, { capas: true, texto: false })
  const fondo =
    color === 'cmyk'
      ? // En CMYK: los pixeles del lienzo, separados con el perfil en su hilo (tarda segundos).
        { cmykComprimido: await separarEnHilo(ctx.getImageData(0, 0, w, h).data, w, h, limite), ancho: w, alto: h }
      : { jpeg: new Uint8Array(await (await blobDe(l, 'image/jpeg', 0.92)).arrayBuffer()), ancho: w, alto: h }
  const bytes = escribirCubierta(compuesta, {
    fuentes,
    fondo,
    titulo,
    autor,
    fecha,
    ...(color === 'cmyk' ? { condicion: CONDICION_PERFIL } : {}),
  })
  // Para enseñarla: la misma cubierta con su texto, a 150 ppi.
  const kp = 150 / 72
  const lp = lienzoDe(Math.round(compuesta.medidas.ancho * kp), Math.round(compuesta.medidas.alto * kp))
  const cp = lp.getContext('2d') as CanvasRenderingContext2D | null
  if (!cp) throw new Error('canvas')
  pintarCubierta(cp, compuesta, kp, pintar, { capas: true, texto: true })
  const png = new Blob([conPpi(new Uint8Array(await (await blobDe(lp, 'image/png')).arrayBuffer()), 150) as Uint8Array<ArrayBuffer>], { type: 'image/png' })
  return { pdf: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), png, url: URL.createObjectURL(png) }
}

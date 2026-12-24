/**
 * El PDF del interior, de la composicion que el autor esta viendo.
 *
 * Los pixeles de las imagenes se preparan aqui, en la pagina (hace falta un
 * lienzo), y el PDF lo escribe el hilo que compuso el libro.
 */
import { LIMITE_TINTA } from '../../core/impreso/cubierta-config'
import type { ImagenPdf } from '../../core/impreso/pdf'
import type { Impreso } from '../../core/impreso/plan'
import type { Imagen, Proyecto } from '../modelo'
import type { Repositorio } from '../repositorio'
import { imagenAColor } from './color'
import { imagenEnGris, pixelesDestino, tamanosImpresos } from './grises'
import { pedirAlImpreso } from './hilo'
import type { PedidoComponer } from './motor'

/** Una composicion ya hecha, con lo que hizo falta para pedirla. */
export interface Compuesto {
  readonly pedido: PedidoComponer
  readonly impreso: Impreso
  /** Clave -> id de imagen, de ESTA composicion: las claves van por posicion y cambian de imagen al borrar una. */
  readonly idDeClave: ReadonlyMap<string, string>
}

export interface PdfInterior {
  readonly blob: Blob
  readonly paginas: number
  /** Las imagenes que no se pudieron leer, con el nombre que les puso el autor: salen como un recuadro gris. */
  readonly sinImagen: readonly string[]
}

export async function pdfDelInterior(
  compuesto: Compuesto,
  p: Proyecto,
  imagenes: ReadonlyMap<string, Imagen>,
  repo: Pick<Repositorio, 'blob'>,
  fecha: number,
  // Los tests ponen los suyos: en node no hay lienzo ni Worker.
  { gris = imagenEnGris, color = imagenAColor, pedir = pedirAlImpreso }: { readonly gris?: typeof imagenEnGris; readonly color?: typeof imagenAColor; readonly pedir?: typeof pedirAlImpreso } = {},
): Promise<PdfInterior> {
  const pixeles: Record<string, ImagenPdf> = {}
  // La tinta y el destino de ESTA composicion: son los del libro que se ve.
  const { tinta, destino } = compuesto.pedido.config
  const sinImagen: string[] = []
  for (const [clave, tam] of tamanosImpresos(compuesto.impreso.paginas)) {
    const id = compuesto.idDeClave.get(clave)
    const img = id ? imagenes.get(id) : undefined
    const blob = id ? repo.blob(id) : undefined
    try {
      if (!img || !blob) throw new Error(clave)
      const medidas = pixelesDestino(img, tam)
      pixeles[clave] = tinta === 'negro' ? await gris(blob, medidas) : await color(blob, medidas, LIMITE_TINTA[destino])
    } catch {
      // Una imagen que no se lee sale gris lisa, del tamaño que le toca, y se dice.
      sinImagen.push(img?.nombreOriginal ?? clave)
      pixeles[clave] = { ancho: 1, alto: 1, pixeles: new Uint8Array([200]) }
    }
  }
  const r = await pedir(
    { tipo: 'pdf', componer: compuesto.pedido, pixeles, titulo: p.datos.titulo, autor: p.datos.autor, fecha },
    Object.values(pixeles).flatMap((x) => {
      const { buffer } = 'pixeles' in x ? x.pixeles : x.cmykComprimido
      return buffer instanceof ArrayBuffer ? [buffer] : []
    }),
  )
  if (r.tipo !== 'pdf') throw new Error(r.tipo === 'error' ? r.error : r.tipo)
  return { blob: new Blob([r.pdf as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }), paginas: compuesto.impreso.paginas.length, sinImagen }
}

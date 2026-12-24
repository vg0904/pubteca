/**
 * Generar el libro web desde el navegador.
 *
 * El mismo camino que los EPUB (`generar.ts`): lo asincrono se hace antes
 * (leer las imagenes del almacen, aligerarlas, traer el lector), y el motor
 * recibe todo en memoria y corre sincrono, en su hilo.
 */
import { archivosDeLetra, familiasWeb } from '../../core/web/letras'
import type { Idioma } from '../../i18n'
import type { Codificador } from '../entrega'
import { exportar, type Exportado } from '../exportar'
import { bytesDelProyecto, conLienzo } from '../generar'
import { HiloRoto, pedirAlHilo } from '../hilo'
import type { Imagen, Proyecto } from '../modelo'
import type { Repositorio } from '../repositorio'
import { paraLaWeb } from './imagenes'
import type { PedidoWeb, RespuestaWeb } from './motor'
import { configParaElCore, configWeb, soloPublicado } from './preparar'
import type { Aviso } from '../serializar'

export interface WebGenerada {
  readonly respuesta: RespuestaWeb
  readonly exportado: Exportado
  /** Los textos de lo PUBLICADO que cambian al pasar al libro. Los mismos que dice la descarga de los EPUB. */
  readonly avisos: readonly Aviso[]
  /** Lo que pesaban y lo que pesan las imagenes, si se aligeraron. */
  readonly imagenes: { readonly antes: number; readonly ahora: number } | null
}

/**
 * El lector y su LEEME. Viajan dentro de la app como texto, no como codigo de
 * la app: son lo que se mete en el .zip. Solo los descarga quien genera un
 * libro web. El LEEME va en el idioma de la interfaz, que es el del autor.
 */
export async function recursosDelLector(idioma: Idioma): Promise<{ lector: string; leeme: string }> {
  const [lector, leeme] = await Promise.all([
    import('../../lector/lector.js?raw'),
    idioma === 'en' ? import('../../lector/LEEME.en.md?raw') : import('../../lector/LEEME.es.md?raw'),
  ])
  return { lector: lector.default, leeme: leeme.default }
}

type ArchivoDeLetra = readonly [nombre: string, bytes: Uint8Array]
/** Las familias que ya llegaron, o estan llegando. Una que falla no se queda: ver abajo. */
const familiasEnCache = new Map<string, Promise<readonly ArchivoDeLetra[]>>()

/**
 * Las letras del libro web: las del impreso, de `public/fuentes/impreso/`, con
 * su licencia. Una familia que no llega entera se deja fuera (el core no la
 * ofrece) en vez de parar el libro: sin conexion sale con la letra del aparato.
 *
 * Cada familia se guarda por su cuenta, y solo si llego: si un corte de red deja
 * fuera una, la proxima vez se pide esa y nada mas.
 */
export async function cargarLetras(): Promise<Map<string, Uint8Array>> {
  const traer = async (nombre: string): Promise<ArchivoDeLetra> => {
    const r = await fetch(`${import.meta.env.BASE_URL}fuentes/impreso/${nombre}`)
    if (!r.ok) throw new Error(`${nombre}: ${r.status}`)
    return [nombre, new Uint8Array(await r.arrayBuffer())]
  }
  const familias = await Promise.all(
    familiasWeb().map(async (f) => {
      const { caras, licencia } = archivosDeLetra(f)
      let suya = familiasEnCache.get(f.id)
      if (!suya) {
        suya = Promise.all([...caras.map((c) => c.ttf), licencia].map(traer))
        familiasEnCache.set(f.id, suya)
      }
      try {
        return await suya
      } catch {
        if (familiasEnCache.get(f.id) === suya) familiasEnCache.delete(f.id)
        return []
      }
    }),
  )
  return new Map(familias.flat())
}

/** El hilo: se abre la primera vez y se reutiliza. null si no se puede. */
let hilo: Worker | null | undefined

function hiloDeLaWeb(): Worker | null {
  if (hilo !== undefined) return hilo
  try {
    hilo = typeof Worker === 'function' ? new Worker(new URL('./web.worker.ts', import.meta.url), { type: 'module' }) : null
  } catch {
    hilo = null
  }
  return hilo
}

async function aqui(pedido: PedidoWeb): Promise<RespuestaWeb> {
  const { correrWeb } = await import('./motor')
  return correrWeb(pedido)
}

/** Corre el motor en su hilo; si el hilo no se puede usar, aqui. El pedido se copia, como en los EPUB. */
async function enSuHilo(pedido: PedidoWeb): Promise<RespuestaWeb> {
  const w = hiloDeLaWeb()
  if (!w) return aqui(pedido)
  try {
    return await pedirAlHilo<PedidoWeb, RespuestaWeb>(w, pedido)
  } catch (e) {
    if (!(e instanceof HiloRoto)) throw e
    w.terminate()
    hilo = null
    return aqui(pedido)
  }
}

export async function generarWeb(
  p: Proyecto,
  originales: ReadonlyMap<string, Imagen>,
  repo: Repositorio,
  ahora: Date,
  idioma: Idioma,
  codificar: Codificador = conLienzo,
  recursos: (idioma: Idioma) => Promise<{ lector: string; leeme: string }> = recursosDelLector,
  letras: () => Promise<ReadonlyMap<string, Uint8Array>> = cargarLetras,
): Promise<WebGenerada> {
  const c = configWeb(p)
  const [crudos, { lector, leeme }, deLetras] = await Promise.all([bytesDelProyecto(p, repo), recursos(idioma), letras()])
  const entrega = c.aligerar ? await paraLaWeb(p, c, originales, crudos, codificar) : null
  // Sin fuentes: en la web la letra la pone el lector, o el sitio. Los audios
  // y videos van como ficha, lo justo para que sus marcas no den error.
  const exportado = exportar(p, entrega?.imagenes ?? originales, entrega?.bytes ?? crudos, [], repo.medios())
  const respuesta = await enSuHilo({
    proyecto: exportado.proyecto,
    ahora: ahora.getTime(),
    lector,
    leeme,
    config: configParaElCore(p, exportado),
    letras: deLetras,
  })
  // Solo de lo que se publica: de un capitulo que se queda fuera no hay nada que
  // arreglar aqui. Sin bytes, que para mirar los textos no hacen falta.
  const avisos = c.omitidos.length > 0 ? exportar(soloPublicado(p), originales, new Map()).avisos : exportado.avisos
  return { respuesta, exportado, avisos, imagenes: entrega && entrega.ahora < entrega.antes ? { antes: entrega.antes, ahora: entrega.ahora } : null }
}

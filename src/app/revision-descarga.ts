/**
 * La revision de la pantalla de descarga: UNA lista, con dos montones.
 *
 * Habia tres seguidas. Lo que la app sabe antes de preparar (`revisar`), lo que
 * les queda a las imagenes (`pendientesDeImagenes`) y lo que dice el motor al
 * terminar repetian los mismos avisos con palabras distintas, y el autor tenia
 * que adivinar cuales eran el mismo.
 *
 * Aqui se juntan por su clave. Manda lo que sabe la app, que ademas de decirlo
 * sabe a donde llevar; del motor se añade solo lo que nadie habia dicho. Ninguno
 * de los dos sobra: el motor abre los bytes, y una imagen subida hace meses puede
 * no tener apuntado que tiene transparencia.
 */
import { agrupar, tiendasDe, type ClaveGrupo, type Tienda } from './avisos'
import { entregaKindle, idsParaKindle } from './entrega'
import type { Generado } from './generar'
import { arreglableEnLote, cambiaEnLote, seArreglaEnKindle } from './imagen-ajuste'
import { esMedio, type Imagen, type Medio, type Proyecto } from './modelo'
import { IR_DESDE_EPUB, type Destino } from './navegacion'
import {
  cambioDeIdentidad,
  imagenesUsadas,
  nombreDeCapitulo,
  nombreDeExtra,
  nombresLegibles,
  pendientesDeImagenes,
  revisar,
  type ClaveProblema,
  type Nombres,
} from './revision'
import type { Aviso as Perdida } from './serializar'

/** Un sitio del libro donde pasa algo, y como se llega. */
export interface Sitio {
  /** Con el nombre que ve el autor. Vacio si solo puede ser uno (el titulo, la portada). */
  readonly que: string
  readonly ir: Destino | null
}

/** Las claves que solo tiene `revisar`: las demas se llaman igual en el motor y usan su texto. */
export type SoloDeLaApp = Exclude<ClaveProblema, ClaveGrupo>

export type QueDice =
  | { readonly de: 'problema'; readonly clave: SoloDeLaApp }
  | { readonly de: 'grupo'; readonly clave: Exclude<ClaveGrupo, 'otro'> }
  /** Lo que Pubteca arregla sola: reducir y recodificar estas imagenes y, si hace falta, mandar JPEG a Kindle. */
  | { readonly de: 'lote'; readonly imagenes: readonly string[]; readonly comprimir: boolean; readonly motivos: readonly Motivo[] }
  /** Un texto que no se puede guardar tal cual. */
  | { readonly de: 'perdida'; readonly perdida: Perdida }
  /** Un mensaje del motor que nadie reconoce: se enseña entero, no se pierde. */
  | { readonly de: 'motor'; readonly mensaje: string }
  | { readonly de: 'identidad'; readonly antes: { readonly titulo: string; readonly autor: string } }
  | { readonly de: 'sinFuentes' }
  | { readonly de: 'portadaSinTexto' }

/** Por que se arregla una imagen en el lote, con los nombres de las afectadas. */
export interface Motivo {
  readonly clave: ClaveGrupo
  readonly nombres: readonly string[]
}

export interface Renglon {
  readonly dice: QueDice
  /** Impide preparar los archivos. */
  readonly impide: boolean
  /** Cuantas veces pasa: para hablar de una o de varias. */
  readonly n: number
  /** La unica tienda a la que le importa, o null si es a las dos. */
  readonly solo: Tienda | null
  /** Sin repetir. */
  readonly sitios: readonly Sitio[]
}

export interface RevisionDeDescarga {
  /** El libro sale roto o incompleto, o ni sale. */
  readonly arreglar: readonly Renglon[]
  /** Se puede publicar asi. */
  readonly mirar: readonly Renglon[]
}

/** El orden: lo que impide, lo que rompe, lo que se arregla con un clic, lo que avisa y lo que solo informa. */
const ORDEN = { bloquea: 0, error: 1, lote: 2, aviso: 3, nota: 4 } as const
type NivelDeRenglon = keyof typeof ORDEN

const deLaApp = (c: ClaveProblema): c is SoloDeLaApp =>
  c === 'sinTitulo' || c === 'sinTexto' || c === 'capituloSinTitulo' || c === 'paginaSinTitulo' || c === 'mediosPesan' || c === 'mediosPasanLimite'

const soloDe = (c: ClaveGrupo): Tienda | null => {
  const t = tiendasDe(c)
  return t.length === 1 ? (t[0] ?? null) : null
}

const mismoSitio = (a: Destino | null, b: Destino | null): boolean => JSON.stringify(a) === JSON.stringify(b)

/** Los avisos que hablan de la imagen en si, y no de donde esta puesta. */
const DE_IMAGEN: readonly ClaveGrupo[] = ['transparencia', 'cmyk', 'p3', 'pixeles', 'portadaLadoCorto', 'portadaBaja', 'resolucion', 'horizontal', 'proporcion', 'peso', 'logoOpaco']

interface EnObras {
  readonly dice: QueDice
  readonly nivel: NivelDeRenglon
  readonly solo: Tienda | null
  n: number
  readonly sitios: Sitio[]
}

export function revisionDeDescarga({
  p,
  imagenes,
  medios,
  generado,
  nombres: n,
}: {
  p: Proyecto
  imagenes: ReadonlyMap<string, Imagen>
  medios: ReadonlyMap<string, Medio>
  /** Lo que salio al preparar los EPUB de este libro, o null si aun no estan. */
  generado: Generado | null
  nombres: Nombres
}): RevisionDeDescarga {
  const obras = new Map<string, EnObras>()
  const apuntar = (clave: string, dice: QueDice, nivel: NivelDeRenglon, sitios: readonly Sitio[], solo: Tienda | null = null): void => {
    const ya = obras.get(clave)
    const x = ya ?? { dice, nivel, solo, n: 0, sitios: [] }
    if (!ya) obras.set(clave, x)
    x.n += Math.max(1, sitios.length)
    for (const s of sitios) if (!x.sitios.some((y) => y.que === s.que && mismoSitio(y.ir, s.ir))) x.sitios.push(s)
  }
  const deGrupo = (clave: Exclude<ClaveGrupo, 'otro'>, nivel: NivelDeRenglon, sitios: readonly Sitio[]): void =>
    apuntar(clave, { de: 'grupo', clave }, nivel, sitios, soloDe(clave))

  // -- lo que sabe la app -------------------------------------------------------
  for (const x of revisar(p, imagenes, medios, n)) {
    // De un capitulo se dice cual; del titulo o del texto entero no hay mas que uno.
    const cual = x.ir !== undefined && x.clave !== 'sinTexto' && !('dato' in x.ir)
    const sitios: Sitio[] = x.ir ? [{ que: cual ? x.que : '', ir: x.ir }] : []
    if (deLaApp(x.clave)) apuntar(x.clave, { de: 'problema', clave: x.clave }, x.nivel, sitios)
    else deGrupo(x.clave, x.nivel, sitios)
  }

  // -- las imagenes: las que la app sabe, mas las que solo vio el motor -----------
  const k = entregaKindle(p)
  const viajan = idsParaKindle(p)
  /** Lo que ya contesta el JPEG de Kindle: seguir diciendolo mandaria a arreglar lo que esta hecho. */
  const resuelto = (clave: ClaveGrupo, id: string): boolean =>
    seArreglaEnKindle(clave) && (k.comprimir || (p.kindlePorImagen?.[id] !== undefined && viajan.has(id)))
  const afectadas = new Map<ClaveGrupo, { nivel: NivelDeRenglon; ids: Set<string> }>()
  const afectar = (clave: ClaveGrupo, nivel: NivelDeRenglon, id: string): void => {
    if (!imagenes.has(id) || resuelto(clave, id)) return
    const x = afectadas.get(clave) ?? { nivel, ids: new Set<string>() }
    x.ids.add(id)
    afectadas.set(clave, x)
  }
  for (const x of pendientesDeImagenes(p, imagenes)) for (const id of x.imagenes) afectar(x.clave, x.nivel, id)

  const grupos = generado ? agrupar(generado.motor.diagnosticos) : []
  const idDeRuta = new Map([...(generado?.exportado.rutas ?? [])].map(([id, ruta]) => [ruta, id]))
  for (const g of grupos) {
    if (!DE_IMAGEN.includes(g.clave)) continue
    for (const e of g.elementos) {
      const id = idDeRuta.get(e)
      if (id !== undefined) afectar(g.clave, g.nivel, id)
    }
  }

  // -- lo que Pubteca arregla sola, en un renglon con su boton --------------------
  const nombre = (id: string): string => imagenes.get(id)?.nombreOriginal ?? id
  const delLote = new Set<string>()
  for (const [clave, x] of afectadas) {
    if (!arreglableEnLote(clave)) continue
    for (const id of x.ids) if (cambiaEnLote(imagenes.get(id) as Imagen)) delLote.add(id)
  }
  const motivos: Motivo[] = []
  for (const [clave, x] of afectadas) {
    if (!arreglableEnLote(clave)) continue
    const suyas = [...x.ids].filter((id) => delLote.has(id) || clave === 'peso')
    if (suyas.length > 0) motivos.push({ clave, nombres: suyas.map(nombre) })
    for (const id of suyas) x.ids.delete(id)
  }
  if (motivos.length > 0) {
    // Reducirla no siempre la deja ligera. Lo que falte lo pone el JPEG de Kindle,
    // que es la unica tienda a la que le importa el peso: un solo clic para todo.
    const comprimir = motivos.some((m) => m.clave === 'peso')
    obras.set('lote', { dice: { de: 'lote', imagenes: [...delLote], comprimir, motivos }, nivel: 'lote', solo: null, n: delLote.size, sitios: [] })
  }

  const usos = imagenesUsadas(p, n)
  for (const [clave, x] of afectadas) {
    if (clave === 'otro' || x.ids.size === 0) continue
    deGrupo(
      clave,
      x.nivel,
      [...x.ids].map((id) => {
        const uso = usos.find((u) => u.id === id)
        return { que: uso ? `${nombre(id)} · ${uso.que}` : nombre(id), ir: uso?.ir ?? null }
      }),
    )
  }

  // -- lo demas que dice el motor -------------------------------------------------
  if (generado) {
    const { motor, exportado } = generado
    const legibles = nombresLegibles(p, imagenes, exportado.nombres, n)
    if (motor.bloqueado !== null) apuntar('bloqueado', { de: 'motor', mensaje: motor.bloqueado }, 'bloquea', [])
    for (const g of grupos) {
      // Que el audio y el video no van en Kindle no es algo que mirar: se dice
      // junto al archivo de Kindle, que es donde importa.
      if (DE_IMAGEN.includes(g.clave) || g.clave === 'soloApple') continue
      if (g.clave === 'otro') {
        for (const m of g.mensajes) apuntar(`motor:${m}`, { de: 'motor', mensaje: m }, g.nivel, [])
        continue
      }
      const fijo = IR_DESDE_EPUB[g.clave]
      const sitios = fijo ? [{ que: '', ir: fijo }] : g.elementos.map((e) => sitioDeElemento(e, p, exportado, legibles, n))
      // Lo que la app ya dijo de ese capitulo no se cuenta otra vez.
      const dichos = obras.get(g.clave)?.sitios ?? []
      const nuevos = sitios.filter((s) => !dichos.some((d) => mismoSitio(d.ir, s.ir)))
      if (nuevos.length > 0 || dichos.length === 0) deGrupo(g.clave, g.nivel, nuevos)
    }
    for (const [i, perdida] of exportado.avisos.entries()) apuntar(`perdida:${i}`, { de: 'perdida', perdida }, 'aviso', [])
    if (generado.portadaConTexto === 'fallo') apuntar('portadaSinTexto', { de: 'portadaSinTexto' }, 'aviso', [{ que: '', ir: { seccion: 'cubierta' } }], 'apple')
    if (generado.sinFuentes) apuntar('sinFuentes', { de: 'sinFuentes' }, 'nota', [], 'apple')
  }

  // Con el titulo en blanco ya se pide el titulo: decir ademas que cambio sobra.
  const identidad = p.datos.titulo.trim() === '' ? null : cambioDeIdentidad(p)
  if (identidad) apuntar('identidad', { de: 'identidad', antes: identidad.antes }, 'aviso', [{ que: '', ir: { dato: 'titulo' } }])

  const todos = [...obras.values()].sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel])
  const renglon = (x: EnObras): Renglon => ({ dice: x.dice, impide: x.nivel === 'bloquea', n: x.n, solo: x.solo, sitios: x.sitios })
  return {
    arreglar: todos.filter((x) => ORDEN[x.nivel] <= ORDEN.error).map(renglon),
    mirar: todos.filter((x) => ORDEN[x.nivel] > ORDEN.error).map(renglon),
  }
}

/**
 * Donde esta lo que el motor nombra por su archivo: «capitulos/cap03.md»,
 * «capitulos/cap03.md → cap03-02», «extras/nota.md», «medios/cap01-v01.m4v».
 */
function sitioDeElemento(elemento: string, p: Proyecto, exportado: Generado['exportado'], legibles: ReadonlyMap<string, string>, n: Nombres): Sitio {
  const ruta = elemento.split(' → ')[0] as string
  const legible = legibles.get(elemento)
  for (const [i, c] of p.capitulos.entries()) {
    const suyo =
      ruta === `capitulos/${exportado.archivosCapitulos.get(c.id)}` ||
      c.bloques.some((b) => (esMedio(b) ? exportado.rutasMedios.get(b.medioId) === ruta : b.tipo === 'ilustracion' && exportado.rutas.get(b.imagenId) === ruta)) ||
      c.aperturas.some((a) => exportado.rutas.get(a.imagenId) === ruta)
    if (suyo) return { que: legible ?? nombreDeCapitulo(c, i, n), ir: { capitulo: c.id } }
  }
  for (const x of p.extras) {
    const suyo = ruta === `extras/${exportado.archivosExtras.get(x.id)}` || x.bloques.some((b) => b.tipo === 'ilustracion' && exportado.rutas.get(b.imagenId) === ruta)
    if (suyo) return { que: legible ?? nombreDeExtra(x, n), ir: { extra: x.id } }
  }
  const enPortada = [...Object.values(p.portada), ...p.laminas].some((id) => id !== undefined && exportado.rutas.get(id) === ruta)
  return { que: legible ?? elemento, ir: enPortada ? { seccion: 'portada' } : null }
}

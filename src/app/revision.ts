/**
 * Lo que la app comprueba ANTES de llamar al motor, y como nombra las cosas
 * para que el autor las reconozca.
 *
 * Casi nada bloquea. Solo lo que haria un libro roto o distinto de lo que el
 * autor ve en pantalla: sin titulo, sin texto, o un capitulo sin cabecera (el
 * motor tomaria su primer parrafo como titulo). Todo lo demas avisa y deja
 * generar, igual que el generador original.
 */
import { identificador } from '../core/identificador'
import { revisarImagen, type RolImagen } from '../core/imagen-validacion'
import { Diagnosticos } from '../core/mensajes'
import { agrupar, tiendasDe, type Grupo, type Nivel, type Tienda } from './avisos'
import { arreglableEnLote, seArreglaEnKindle } from './imagen-ajuste'
import { partirCabecera } from './importar/dialecto'
import { capituloConTexto } from './estado'
import type { Destino } from './navegacion'
import { idsParaKindle, pesoDeMedios } from './entrega'
import { ui as es } from '../i18n/es'
import type { Ui } from '../i18n'
import { esMedio, textoDeTramos, type Capitulo, type Extra, type Imagen, type Medio, type Proyecto } from './modelo'

export type ClaveProblema =
  | 'sinTitulo'
  | 'sinTexto'
  | 'capituloSinTitulo'
  | 'paginaSinTitulo'
  | 'faltaImagen'
  | 'capituloVacio'
  /** Un audio o un video que el libro usa y no esta en este navegador. */
  | 'faltaMedio'
  /** Con el audio y el video, el EPUB de Apple Books pasa de lo recomendado (500 MB). */
  | 'mediosPesan'
  /** ... o de lo que Apple acepta (2 GB). Bloquea: la tienda lo rechazaria. */
  | 'mediosPasanLimite'
  /** Un video sin poster: Apple no lo acepta. */
  | 'sinPoster'

export interface Problema {
  readonly clave: ClaveProblema
  /** `bloquea` impide generar; `error` y `aviso` no. */
  readonly nivel: 'bloquea' | 'error' | 'aviso'
  /** Donde ir para arreglarlo. */
  readonly ir?: Destino
  /** A que se refiere, con el nombre que ve el autor. */
  readonly que: string
}

/** Como se llama cada cosa del libro cuando el autor no le ha puesto nombre, en el idioma de la interfaz. */
export type Nombres = Ui['nombres']

/** Como se llama un capitulo en la interfaz: su etiqueta y su titulo, o su numero. */
export function nombreDeCapitulo(c: Capitulo, indice: number, n: Nombres = es.nombres): string {
  const titulo = textoDeTramos(c.titulo).trim()
  if (c.etiqueta && titulo) return `${c.etiqueta}: ${titulo}`
  return c.etiqueta || titulo || n.capituloSinTitulo(indice + 1)
}

export function nombreDeExtra(x: Extra, n: Nombres = es.nombres): string {
  if (x.tipo === 'dedicatoria') return n.dedicatoria
  if (x.tipo === 'epigrafe') return n.epigrafe
  return textoDeTramos(x.titulo).trim() || n.paginaSinTitulo
}

/**
 * Si la etiqueta la reconoce el libro como etiqueta.
 *
 * El motor solo separa «Capitulo N», «Cap. N», «Prologo», «Epilogo» e
 * «Interludio». Cualquier otra cosa («Parte uno») sale pegada al titulo, y la
 * interfaz lo tiene que decir en vez de ensenar una cabecera que no existira.
 */
export function etiquetaReconocida(etiqueta: string): boolean {
  if (etiqueta.trim() === '') return true
  return partirCabecera(`${etiqueta}: x`).etiqueta === etiqueta
}

function imagenesUsadas(p: Proyecto, n: Nombres): { id: string; ir: Problema['ir']; que: string }[] {
  const usadas: { id: string; ir: Problema['ir']; que: string }[] = []
  for (const [i, c] of p.capitulos.entries()) {
    const nombre = nombreDeCapitulo(c, i, n)
    for (const a of c.aperturas) usadas.push({ id: a.imagenId, ir: { capitulo: c.id }, que: nombre })
    for (const b of c.bloques) {
      if (b.tipo === 'ilustracion') usadas.push({ id: b.imagenId, ir: { capitulo: c.id }, que: nombre })
      // El poster de un video es una imagen del almacen como cualquier otra.
      if (b.tipo === 'video' && b.posterId !== null) usadas.push({ id: b.posterId, ir: { capitulo: c.id }, que: nombre })
    }
  }
  for (const x of p.extras) {
    for (const b of x.bloques) {
      if (b.tipo === 'ilustracion') usadas.push({ id: b.imagenId, ir: { extra: x.id }, que: nombreDeExtra(x, n) })
    }
  }
  for (const id of [...p.laminas, ...Object.values(p.portada)]) {
    usadas.push({ id, ir: { seccion: 'portada' }, que: n.portadaYLaminas })
  }
  return usadas
}

export function revisar(
  p: Proyecto,
  imagenes: ReadonlyMap<string, Imagen>,
  medios: ReadonlyMap<string, Medio> = new Map(),
  n: Nombres = es.nombres,
): Problema[] {
  const r: Problema[] = []
  if (p.datos.titulo.trim() === '') r.push({ clave: 'sinTitulo', nivel: 'bloquea', ir: { dato: 'titulo' }, que: n.libro })
  if (!p.capitulos.some(capituloConTexto)) r.push({ clave: 'sinTexto', nivel: 'bloquea', ir: { seccion: 'capitulos' }, que: n.libro })

  for (const [i, c] of p.capitulos.entries()) {
    if (!capituloConTexto(c)) {
      r.push({ clave: 'capituloVacio', nivel: 'aviso', ir: { capitulo: c.id }, que: nombreDeCapitulo(c, i, n) })
    } else if (!c.etiqueta.trim() && !textoDeTramos(c.titulo).trim()) {
      r.push({ clave: 'capituloSinTitulo', nivel: 'bloquea', ir: { capitulo: c.id }, que: nombreDeCapitulo(c, i, n) })
    }
  }
  for (const x of p.extras) {
    if (x.tipo === 'conTitulo' && !textoDeTramos(x.titulo).trim()) {
      r.push({ clave: 'paginaSinTitulo', nivel: 'bloquea', ir: { extra: x.id }, que: nombreDeExtra(x, n) })
    }
  }

  const vistas = new Set<string>()
  for (const u of imagenesUsadas(p, n)) {
    if (imagenes.has(u.id)) continue
    const clave = `${u.que}|${u.id}`
    if (vistas.has(clave)) continue
    vistas.add(clave)
    r.push({ clave: 'faltaImagen', nivel: 'error', ...(u.ir ? { ir: u.ir } : {}), que: u.que })
  }

  // Audio y video: el que no esta, y lo que pesa todo junto.
  for (const [i, c] of p.capitulos.entries()) {
    if (c.bloques.some((b) => esMedio(b) && !medios.has(b.medioId))) {
      r.push({ clave: 'faltaMedio', nivel: 'error', ir: { capitulo: c.id }, que: nombreDeCapitulo(c, i, n) })
    }
    if (c.bloques.some((b) => b.tipo === 'video' && b.posterId === null)) {
      r.push({ clave: 'sinPoster', nivel: 'error', ir: { capitulo: c.id }, que: nombreDeCapitulo(c, i, n) })
    }
  }
  const peso = pesoDeMedios(p, medios, imagenes)
  if (peso.nivel === 'bloquea') r.push({ clave: 'mediosPasanLimite', nivel: 'bloquea', que: n.libro })
  else if (peso.nivel === 'aviso') r.push({ clave: 'mediosPesan', nivel: 'aviso', que: n.libro })
  return r
}

export const bloquea = (problemas: readonly Problema[]): boolean => problemas.some((x) => x.nivel === 'bloquea')

/**
 * Si el libro ya se descargo con OTRA identidad.
 *
 * Sin ISBN, el identificador del EPUB sale de titulo|autor. Si el autor ya
 * publico y luego corrige el titulo, para Amazon y Apple es otro libro: las
 * resenas y las compras se quedan en el viejo. No se prohibe (antes de
 * publicar, corregir es lo normal), pero se avisa.
 */
export function cambioDeIdentidad(p: Proyecto): { antes: { titulo: string; autor: string } } | null {
  const d = p.descargado
  if (!d) return null
  const ahora = identificador(p.datos.titulo, p.datos.autor, p.datos.isbn)
  return ahora === d.uid ? null : { antes: { titulo: d.titulo, autor: d.autor } }
}

/**
 * Nombres legibles para lo que el motor llama por su ruta.
 *
 * El motor dice «ilustraciones/cap03-02.png»; el autor subio
 * «dibujo-tormenta.png» y lo ve en el capitulo «La tormenta». `nombres` es el
 * id -> nombre de archivo que decidio exportar().
 */
export function nombresLegibles(
  p: Proyecto,
  imagenes: ReadonlyMap<string, Imagen>,
  nombres: ReadonlyMap<string, string>,
  n: Nombres = es.nombres,
): Map<string, string> {
  const r = new Map<string, string>()
  const original = (id: string): string => {
    const suyo = imagenes.get(id)?.nombreOriginal
    return suyo ? ` (${suyo})` : ''
  }
  for (const [rol, id] of Object.entries(p.portada)) {
    const nombre = nombres.get(id)
    if (nombre) r.set(`portada/${nombre}`, `${n.roles[rol] ?? rol}${original(id)}`)
  }
  for (const [i, id] of p.laminas.entries()) {
    const nombre = nombres.get(id)
    if (nombre) r.set(`ilustraciones/${nombre}`, `${n.lamina(i + 1)}${original(id)}`)
  }
  for (const [i, c] of p.capitulos.entries()) {
    const nn = String(i + 1).padStart(2, '0')
    const cap = nombreDeCapitulo(c, i, n)
    r.set(`capitulos/cap${nn}.md`, cap)
    const ids = [...c.aperturas.map((a) => a.imagenId), ...c.bloques.flatMap((b) => (b.tipo === 'ilustracion' ? [b.imagenId] : []))]
    for (const [k, id] of ids.entries()) {
      const nombre = nombres.get(id)
      const legible = `${cap} · ${n.ilustracion(k + 1)}${original(id)}`
      if (nombre) r.set(`ilustraciones/${nombre}`, legible)
      // La nota de descripciones dice «capitulos/cap03.md → cap03-02».
      if (nombre) r.set(`capitulos/cap${nn}.md → ${nombre.replace(/\.(png|jpg)$/u, '')}`, legible)
    }
  }
  return r
}

/**
 * Los avisos de UNA imagen, para su tarjeta: los mismos que dara el motor al
 * generar, con el mismo codigo (`revisarImagen`), solo que antes.
 */
export function avisosDeImagen(imagen: Imagen, rol: RolImagen, kindleLaComprime = false): Grupo[] {
  const dg = new Diagnosticos()
  revisarImagen(
    imagen.nombreOriginal,
    {
      bytes: imagen.bytes,
      tipo: imagen.tipo,
      ancho: imagen.ancho,
      alto: imagen.alto,
      alfa: imagen.alfa ?? false,
      cmyk: imagen.cmyk ?? false,
      p3: imagen.p3 ?? false,
      impostor: null,
      truncada: false,
    },
    rol,
    dg,
  )
  const grupos = agrupar(dg)
  return kindleLaComprime ? grupos.filter((g) => !seArreglaEnKindle(g.clave)) : grupos
}

// ---------------------------------------------------------------------------
// Lo que queda por hacerle a las imagenes antes de descargar
// ---------------------------------------------------------------------------

/**
 * El papel con el que cada imagen entra al libro.
 *
 * Importa porque `revisarImagen` revisa distinto segun el papel: un logo no se
 * mira por CMYK ni por peso, y una portada tiene sus propios minimos. Revisar
 * la portada como si fuera una ilustracion le sacaria avisos que el motor no
 * va a dar.
 *
 * Una imagen usada en dos papeles se queda con el PRIMERO de esta lista, que
 * es el orden en que el motor la registra.
 */
export function rolesDeImagenes(p: Proyecto): Map<string, RolImagen> {
  const r = new Map<string, RolImagen>()
  const poner = (id: string, rol: RolImagen): void => {
    if (!r.has(id)) r.set(id, rol)
  }
  if (p.portada.portada !== undefined) poner(p.portada.portada, 'portada')
  if (p.portada.contraportada !== undefined) poner(p.portada.contraportada, 'portada')
  if (p.portada.logo !== undefined) poner(p.portada.logo, 'logo')
  if (p.portada.logoBlanco !== undefined) poner(p.portada.logoBlanco, 'logo')
  for (const id of p.laminas) poner(id, 'ilustracion')
  for (const c of p.capitulos) {
    for (const a of c.aperturas) poner(a.imagenId, 'ilustracion')
    for (const b of c.bloques) if (b.tipo === 'ilustracion') poner(b.imagenId, 'ilustracion')
    for (const b of c.bloques) if (b.tipo === 'video' && b.posterId !== null) poner(b.posterId, 'poster')
  }
  for (const x of p.extras) {
    for (const b of x.bloques) if (b.tipo === 'ilustracion') poner(b.imagenId, 'ilustracion')
  }
  return r
}

/** Un grupo de avisos de imagen con las imagenes que lo tienen. */
export interface Pendiente {
  readonly clave: Grupo['clave']
  readonly nivel: Nivel
  /** A que tiendas les importa. */
  readonly tiendas: readonly Tienda[]
  /** Los ids de las afectadas, en el orden del libro y sin repetir. */
  readonly imagenes: readonly string[]
  /** Si «Arreglarlas todas» puede con esto sin tocar el dibujo. */
  readonly enLote: boolean
}

/**
 * Lo que les queda por hacer a las imagenes del libro, agrupado.
 *
 * Es lo que la pantalla de descarga recuerda ANTES de preparar los EPUB. No
 * bloquea nada: un libro con imagenes grandes se publica igual, solo que mas
 * caro de entregar y peor de ver. Lo que no se puede es descubrirlo despues de
 * subirlo a KDP.
 *
 * Es el mismo codigo que la tarjeta de cada imagen (`avisosDeImagen`, que a su
 * vez es el del motor), solo que de todas a la vez: asi no hay dos opiniones
 * sobre si una imagen esta bien.
 */
export function pendientesDeImagenes(
  p: Proyecto,
  imagenes: ReadonlyMap<string, Imagen>,
): Pendiente[] {
  const grupos = new Map<Grupo['clave'], { nivel: Nivel; imagenes: string[] }>()
  const viajan = idsParaKindle(p)
  for (const [id, rol] of rolesDeImagenes(p)) {
    const imagen = imagenes.get(id)
    if (!imagen) continue
    // La que ya tiene su ajuste de Kindle esta contestada, aunque el de todas
    // siga apagado.
    const conPropio = p.kindlePorImagen?.[id] !== undefined && viajan.has(id)
    for (const g of avisosDeImagen(imagen, rol, conPropio)) {
      // «otro» no se agrupa ni se sabe arreglar: no es de esta pantalla.
      if (g.clave === 'otro') continue
      const ya = grupos.get(g.clave) ?? { nivel: g.nivel, imagenes: [] }
      if (!grupos.has(g.clave)) grupos.set(g.clave, ya)
      if (!ya.imagenes.includes(id)) ya.imagenes.push(id)
    }
  }
  return [...grupos].map(([clave, x]) => ({
    clave,
    nivel: x.nivel,
    tiendas: tiendasDe(clave),
    imagenes: x.imagenes,
    enLote: arreglableEnLote(clave),
  }))
}

/** Las imagenes que «Arreglarlas todas» va a tocar, sin repetir. */
export function imagenesDelLote(pendientes: readonly Pendiente[]): string[] {
  const ids: string[] = []
  for (const x of pendientes) {
    if (!x.enLote) continue
    for (const id of x.imagenes) if (!ids.includes(id)) ids.push(id)
  }
  return ids
}

/**
 * Lo que queda pendiente SOLO para Kindle.
 *
 * Son los que «Comprimirlas en JPEG para Kindle» contesta por si sola, y la
 * casilla esta en esta misma pantalla: la transparencia (el JPEG no la guarda,
 * que es lo que Kindle hace de todos modos) y el peso (la tarifa de Amazon se
 * cobra por MB, y comprimir es justo eso).
 *
 * Lo que ademas le pasa a Apple Books NO esta aqui: comprimir para Kindle no
 * arregla un color en P3 ni una imagen borrosa en el otro EPUB.
 */
export function pendientesDeKindle(pendientes: readonly Pendiente[]): Pendiente[] {
  return pendientes.filter((x) => x.tiendas.length === 1 && x.tiendas[0] === 'kindle')
}

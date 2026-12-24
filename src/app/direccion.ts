/**
 * Que pantalla dice cada direccion, y que hacer cuando el autor pulsa «Atras»,
 * «Adelante» o recarga. Sin React y sin navegador: quien habla con el historial
 * es `ui/historial.ts`, y aqui se decide.
 *
 * La pantalla va detras de `#`. GitHub Pages no reescribe rutas, asi que una
 * direccion como `/pubteca/libro/…` daria 404 al recargar; lo de detras de `#`
 * no sale del navegador. Lleva los ids de la app y nombres de pantalla fijos,
 * nunca el titulo del libro ni nada que escriba el autor.
 *
 * Los nombres de aqui son un contrato: una pestaña abierta los conserva aunque
 * la app se actualice por debajo.
 */
import { capituloConTexto, type Estado, type Seccion } from './estado'

/** Una pantalla de un libro. `parte` es el capitulo o la pagina extra que se ve. */
export interface Sitio {
  readonly seccion: Seccion
  readonly parte: string | null
}

export type Direccion =
  | { readonly tipo: 'inicio' }
  | ({ readonly tipo: 'libro'; readonly libro: string } & Sitio)
  /** La lista de capitulos de una importacion a medias. `libro`: al que se le añaden, si ya estaba abierto. */
  | { readonly tipo: 'importar'; readonly lista: string; readonly libro: string | null }

export const EN_EL_INICIO: Direccion = { tipo: 'inicio' }

/** Con `Record` y no con una lista: una pantalla nueva sin su nombre no compila. */
const NOMBRES: Readonly<Record<Seccion, string>> = {
  capitulos: 'capitulos',
  extras: 'extras',
  datos: 'datos',
  portada: 'portada',
  impreso: 'impreso',
  cubierta: 'cubierta',
  descargar: 'descargar',
  web: 'web',
}

/** Lo que va detras de la direccion de la app: vacio en el inicio. */
export function escribirDireccion(d: Direccion): string {
  if (d.tipo === 'inicio') return ''
  const trozos = d.tipo === 'libro' ? ['libro', d.libro, NOMBRES[d.seccion], d.parte] : ['importar', d.lista, d.libro]
  return `#${trozos.filter((t) => t !== null).map(encodeURIComponent).join('/')}`
}

/** Lo contrario. Lo que no se entiende (una direccion cortada al copiarla) es el inicio. */
export function leerDireccion(hash: string): Direccion {
  let trozos: string[]
  try {
    trozos = hash.replace(/^#/u, '').split('/').map(decodeURIComponent)
  } catch {
    return EN_EL_INICIO
  }
  const [que, id, tercero, parte] = trozos
  if (!id) return EN_EL_INICIO
  if (que === 'importar') return { tipo: 'importar', lista: id, libro: tercero || null }
  if (que !== 'libro') return EN_EL_INICIO
  // Un libro con una pantalla que no se conoce sigue siendo ese libro.
  const seccion = (Object.keys(NOMBRES) as Seccion[]).find((s) => NOMBRES[s] === tercero) ?? 'capitulos'
  return { tipo: 'libro', libro: id, seccion, parte: conPartes(seccion) ? parte || null : null }
}

const conPartes = (s: Seccion): boolean => s === 'capitulos' || s === 'extras'

export const mismaDireccion = (a: Direccion, b: Direccion): boolean => escribirDireccion(a) === escribirDireccion(b)

/** Donde esta el autor dentro del libro, tambien mientras revisa una importacion encima. */
export function sitioDe(e: Estado): Sitio {
  return { seccion: e.seccion, parte: e.seccion === 'capitulos' ? e.capituloActivo : e.seccion === 'extras' ? e.extraActivo : null }
}

/** La direccion de lo que se ve ahora. */
export function direccionDe(e: Estado): Direccion {
  if (e.pantalla === 'importar' && e.lista !== null) return { tipo: 'importar', lista: e.lista, libro: e.proyecto?.id ?? null }
  if (e.pantalla !== 'inicio' && e.proyecto) return { tipo: 'libro', libro: e.proyecto.id, ...sitioDe(e) }
  return EN_EL_INICIO
}

/** Si esa pantalla del libro ABIERTO sigue existiendo: un capitulo borrado, no. */
function sigueEstando(s: Sitio, e: Estado): boolean {
  const p = e.proyecto
  if (!p) return false
  if (s.seccion === 'capitulos') return s.parte === null ? p.capitulos.length === 0 : p.capitulos.some((c) => c.id === s.parte)
  return s.seccion !== 'extras' || s.parte === null || p.extras.some((x) => x.id === s.parte)
}

/**
 * La pantalla cambio porque el autor hizo algo dentro de Pubteca: si es una
 * parada mas para «Atras» o si ocupa el sitio de la de antes.
 *
 * Lo ocupa cuando a la de antes ya no se puede volver: la lista de una
 * importacion ya aplicada o descartada, o el capitulo que se acaba de borrar.
 */
export function alCambiarDePantalla(antes: Direccion, e: Estado): 'nada' | 'parada' | 'enSuSitio' {
  if (mismaDireccion(antes, direccionDe(e))) return 'nada'
  if (antes.tipo === 'importar') return 'enSuSitio'
  return antes.tipo === 'libro' && antes.libro === e.proyecto?.id && !sigueEstando(antes, e) ? 'enSuSitio' : 'parada'
}

export type Llegada =
  /** Ya se ve lo que dice la direccion. */
  | { readonly que: 'nada' }
  /** Ahi no hay nada que enseñar: se sigue en la misma direccion. */
  | { readonly que: 'saltar' }
  | { readonly que: 'inicio' }
  | { readonly que: 'mostrar'; readonly sitio: Sitio }
  | { readonly que: 'abrir'; readonly libro: string; readonly sitio: Sitio }
  | { readonly que: 'importar'; readonly lista: string; readonly libro: string | null }

/**
 * «Atras» o «Adelante» han dejado al navegador en `destino`, viniendo de
 * `antes`. `perdidos` son los libros y las listas que ya se busco y no estan.
 *
 * Se salta lo que ya no existe (un capitulo borrado) y lo que se ve igual que lo
 * de antes: pulsar «Atras» y que no pase nada parece que no funciona. Se compara
 * con la direccion de la que se viene y no con la pantalla, porque mientras se
 * abre otro libro la pantalla sigue siendo la del primero.
 */
export function alLlegar(destino: Direccion, antes: Direccion, e: Estado, perdidos: ReadonlySet<string>): Llegada {
  if (mismaDireccion(destino, antes)) return { que: 'saltar' }
  if (destino.tipo === 'inicio') return e.pantalla === 'inicio' ? { que: 'nada' } : { que: 'inicio' }
  if (destino.tipo === 'importar') {
    if (perdidos.has(destino.lista)) return { que: 'saltar' }
    return mismaDireccion(destino, direccionDe(e)) ? { que: 'nada' } : { que: 'importar', lista: destino.lista, libro: destino.libro }
  }
  if (perdidos.has(destino.libro)) return { que: 'saltar' }
  const sitio: Sitio = { seccion: destino.seccion, parte: destino.parte }
  if (e.proyecto?.id !== destino.libro) return { que: 'abrir', libro: destino.libro, sitio }
  if (!sigueEstando(sitio, e)) return { que: 'saltar' }
  return mismaDireccion(destino, direccionDe(e)) ? { que: 'nada' } : { que: 'mostrar', sitio }
}

/** Lo que se pierde si se va a `destino` (null: fuera de Pubteca), para preguntar antes. */
export function loQueSePierde(e: Estado, destino: Direccion | null, seGuarda: boolean): 'lista' | 'libro' | null {
  const p = e.proyecto
  const saleDelLibro = p !== null && !(destino && destino.tipo !== 'inicio' && destino.libro === p.id)
  // Un libro recien creado y en blanco no es trabajo perdido.
  if (!seGuarda && saleDelLibro && (p.capitulos.some(capituloConTexto) || p.extras.length > 0 || e.pasado.length > 0)) return 'libro'
  const saleDeLaLista = e.pantalla === 'importar' && !(destino?.tipo === 'importar' && destino.lista === e.lista)
  return saleDeLaLista && e.importacion?.corregida ? 'lista' : null
}

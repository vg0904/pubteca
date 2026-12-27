/**
 * Los estilos de libro: la letra, los margenes y el aire de la pagina ya
 * combinados, para quien no quiere decidirlos uno a uno.
 *
 * Un estilo solo pone la MAQUETACION. Donde se imprime, el tamaño, el papel, la
 * tinta, el ISBN y las paginas extra son del libro, y elegir otro estilo no los
 * toca. Los de aqui se nombran por su id y sus textos estan en la app (i18n); los
 * que guarda el autor llevan su nombre dentro.
 */
import type { ConfigImpreso } from './config'

/** Lo que pone un estilo. */
export const CAMPOS_DE_ESTILO = [
  'fuente',
  'cuerpo',
  'interlineado',
  'sangria',
  'alineacion',
  'margenes',
  'capituloEnImpar',
  'caida',
  'escena',
  'cabecera',
  'folio',
  'preliminares',
  'anteportada',
  'indice',
  'colofon',
] as const satisfies readonly (keyof ConfigImpreso)[]

export type CampoDeEstilo = (typeof CAMPOS_DE_ESTILO)[number]
export type Maquetacion = Pick<ConfigImpreso, CampoDeEstilo>

export const IDS_ESTILOS = ['clasico', 'elegante', 'moderno', 'grande', 'compacto'] as const
export type EstiloDeLibro = (typeof IDS_ESTILOS)[number]
export const ESTILO_POR_DEFECTO: EstiloDeLibro = 'clasico'

/** El de siempre: es lo que hacia Pubteca antes de que hubiera estilos, y no puede cambiar (los libros sin tocar lo llevan). */
const CLASICO: Maquetacion = {
  fuente: 'source-serif-4',
  cuerpo: 10.5,
  interlineado: 138,
  sangria: 1,
  alineacion: 'justificado',
  margenes: { interior: 22, exterior: 16, superior: 20, inferior: 22 },
  capituloEnImpar: true,
  caida: 'media',
  escena: 'adorno',
  cabecera: 'titulo',
  folio: 'arriba',
  preliminares: 'sin',
  anteportada: true,
  indice: false,
  colofon: false,
}

export const ESTILOS_DE_LIBRO: Readonly<Record<EstiloDeLibro, Maquetacion>> = {
  clasico: CLASICO,
  // Una letra antigua, margenes anchos, el titulo bajo y el numero al pie.
  elegante: { ...CLASICO, fuente: 'eb-garamond', cuerpo: 12, interlineado: 132, margenes: { interior: 24, exterior: 20, superior: 24, inferior: 28 }, caida: 'baja', cabecera: 'autor', folio: 'abajo' },
  // Sin cabeceras ni adornos, y con aire entre lineas.
  moderno: { ...CLASICO, fuente: 'literata', cuerpo: 10, interlineado: 150, margenes: { interior: 22, exterior: 17, superior: 18, inferior: 25 }, caida: 'alta', escena: 'blanco', cabecera: 'ninguna', folio: 'abajo' },
  // Para leer sin esfuerzo: letra grande y nada mas en la pagina que el texto y su numero.
  grande: { ...CLASICO, fuente: 'literata', cuerpo: 12, interlineado: 145, margenes: { interior: 19, exterior: 13, superior: 19, inferior: 27 }, cabecera: 'ninguna', folio: 'abajo' },
  // Menos paginas: cuesta menos de imprimir. Sin cabecera, el margen de arriba puede ser menor.
  compacto: { ...CLASICO, fuente: 'crimson-pro', cuerpo: 11, interlineado: 120, margenes: { interior: 20, exterior: 16, superior: 14, inferior: 23 }, capituloEnImpar: false, caida: 'alta', cabecera: 'ninguna', folio: 'abajo', anteportada: false },
}

/** Un estilo que guardo el autor. */
export interface EstiloPropio {
  readonly id: string
  readonly nombre: string
  readonly valores: Maquetacion
}

export const esEstiloDeLibro = (id: string): id is EstiloDeLibro => (IDS_ESTILOS as readonly string[]).includes(id)

export function maquetacionDe(c: Maquetacion): Maquetacion {
  return Object.fromEntries(CAMPOS_DE_ESTILO.map((k) => [k, c[k]])) as unknown as Maquetacion
}

/** Lo que dice el estilo elegido: contra esto se mira que ha cambiado el autor, y a esto se vuelve. */
export function baseDe(c: Pick<ConfigImpreso, 'estilo' | 'propio'>): Maquetacion {
  if (c.propio && c.propio.id === c.estilo) return c.propio.valores
  return ESTILOS_DE_LIBRO[esEstiloDeLibro(c.estilo) ? c.estilo : ESTILO_POR_DEFECTO]
}

/** Si un campo dice lo mismo en las dos. */
export function igualEn(a: Maquetacion, b: Maquetacion, k: CampoDeEstilo): boolean {
  if (k !== 'margenes') return a[k] === b[k]
  return a.margenes.interior === b.margenes.interior && a.margenes.exterior === b.margenes.exterior && a.margenes.superior === b.margenes.superior && a.margenes.inferior === b.margenes.inferior
}

/** Los cambios que ponen un estilo en un libro. Uno propio viaja entero: el libro no depende de que siga guardado. */
export function ponerEstilo(e: EstiloDeLibro | EstiloPropio): Partial<ConfigImpreso> {
  return typeof e === 'string' ? { ...ESTILOS_DE_LIBRO[e], estilo: e } : { ...maquetacionDe(e.valores), estilo: e.id, propio: { id: e.id, nombre: e.nombre, valores: maquetacionDe(e.valores) } }
}

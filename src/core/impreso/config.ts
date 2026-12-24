/**
 * Las opciones del libro impreso, con su valor por defecto profesional.
 *
 * Vive en el core porque la leen tres sitios que no se pueden contradecir: la
 * app (lo guarda en el `Proyecto` y lo enseña), la copia (.zip) al abrirse, y
 * el compositor. `normalizarConfig` es la unica puerta: un campo que falta o
 * que no se entiende toma su valor por defecto, y un numero raro se recorta a
 * su rango. Nada de lo que venga de un archivo puede costarle el libro al
 * autor (la misma regla que la entrega de Kindle).
 */
import { revisarIsbn } from './ean13'
import { CORTE_POR_DEFECTO, CORTES, DESTINOS, soloPapelBlanco, TINTAS, type Destino, type Papel, type Tinta } from './formatos'
import { FAMILIA_POR_DEFECTO, FAMILIAS, familia } from './familias'
import { ESTILO_POR_DEFECTO, ESTILOS_DE_LIBRO, esEstiloDeLibro, type EstiloPropio, type Maquetacion } from './estilos'

/** Los margenes que elige el autor, en milimetros. El interior es el del lomo (medianil). */
export interface Margenes {
  readonly interior: number
  readonly exterior: number
  readonly superior: number
  readonly inferior: number
}

export type DondeExtra = 'inicio' | 'final'

/**
 * Donde va una pagina extra en el impreso, y si va. El impreso puede tener su
 * propio orden: la dedicatoria al final, un «Sobre el autor» solo en el EPUB.
 */
export interface ExtraImpreso {
  /** En la app, el id del extra; en el core, el nombre de su archivo en `extras/`. */
  readonly id: string
  readonly donde: DondeExtra
  readonly incluir: boolean
}

export type Caida = 'alta' | 'media' | 'baja'

/** Cuanto baja el titulo de una apertura, en fraccion de la pagina. */
export const CAIDAS: Readonly<Record<Caida, number>> = { alta: 0.16, media: 0.28, baja: 0.4 }

export interface ConfigImpreso {
  readonly destino: Destino
  /** Un id de `CORTES`, o `personalizado`. */
  readonly corte: string
  /** El de una imprenta local, en milimetros. Solo cuenta con `corte: 'personalizado'`. */
  readonly personalizado: { readonly ancho: number; readonly alto: number }
  /** El que elige el autor. Con que papel se cuenta de verdad: `papelDe`. */
  readonly papel: Papel
  readonly tinta: Tinta
  readonly fuente: string
  /** En puntos. */
  readonly cuerpo: number
  /** En % del cuerpo. */
  readonly interlineado: number
  /** Sangria de primera linea, en em. */
  readonly sangria: number
  readonly alineacion: 'justificado' | 'bandera'
  readonly margenes: Margenes
  readonly capituloEnImpar: boolean
  readonly caida: Caida
  /** Que va en la cabecera de las paginas pares; en las impares, el capitulo. */
  readonly cabecera: 'titulo' | 'autor' | 'ninguna'
  readonly folio: 'arriba' | 'abajo'
  /** Los preliminares sin numero (lo de casi todas las novelas) o en romanos (Chicago). */
  readonly preliminares: 'sin' | 'romanos'
  /** El cambio de escena: con su adorno, o con una linea en blanco (que se pinta con adorno si cae arriba o al pie). */
  readonly escena: 'adorno' | 'blanco'
  readonly anteportada: boolean
  readonly indice: boolean
  readonly colofon: boolean
  /** Si van las laminas: con la tinta del interior (`grises`, su nombre de cuando no habia color), o fuera. */
  readonly laminas: 'grises' | 'omitir'
  /** El ISBN del impreso: cada formato lleva el suyo, distinto del del EPUB. */
  readonly isbn: string
  /**
   * El estilo de libro del que parte la maquetacion: uno de `ESTILOS_DE_LIBRO` o
   * el id de `propio`. No manda sobre lo de arriba: dice contra que comparar.
   */
  readonly estilo: string
  /** El orden propio de las paginas extra. Sin el, el del EPUB. */
  readonly extras?: readonly ExtraImpreso[]
  /** El estilo que guardo el autor, entero: en otro navegador el libro no lo encontraria en su lista. */
  readonly propio?: EstiloPropio
}

export const CONFIG_IMPRESO_POR_DEFECTO: ConfigImpreso = {
  destino: 'kdp',
  corte: CORTE_POR_DEFECTO,
  personalizado: { ancho: 170, alto: 230 },
  papel: 'crema',
  tinta: 'negro',
  fuente: FAMILIA_POR_DEFECTO,
  cuerpo: familia(FAMILIA_POR_DEFECTO).cuerpo,
  interlineado: familia(FAMILIA_POR_DEFECTO).interlineado,
  sangria: 1,
  alineacion: 'justificado',
  margenes: { interior: 22, exterior: 16, superior: 20, inferior: 22 },
  capituloEnImpar: true,
  caida: 'media',
  cabecera: 'titulo',
  folio: 'arriba',
  preliminares: 'sin',
  escena: 'adorno',
  anteportada: true,
  indice: false,
  colofon: false,
  laminas: 'grises',
  isbn: '',
  estilo: ESTILO_POR_DEFECTO,
}

/** Los rangos que admite cada numero. Fuera de ellos ya no es un libro, es un error de tecleo. */
export const RANGOS = {
  cuerpo: { min: 7, max: 16, paso: 0.5 },
  interlineado: { min: 110, max: 170, paso: 1 },
  sangria: { min: 0, max: 4, paso: 0.1 },
  margen: { min: 0, max: 50, paso: 0.5 },
  ladoPersonalizado: { min: 76, max: 432 },
} as const

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x)

function numero(v: unknown, def: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def
}

function uno<T extends string>(v: unknown, valores: readonly T[], def: T): T {
  return valores.includes(v as T) ? (v as T) : def
}

function siNo(v: unknown, def: boolean): boolean {
  return typeof v === 'boolean' ? v : def
}

/** La maquetacion tal como venga; lo que falte o no se entienda, de `d`. */
function normalizarMaquetacion(x: Record<string, unknown>, d: Maquetacion): Maquetacion {
  const m = esObjeto(x['margenes']) ? x['margenes'] : {}
  const margen = (k: keyof Margenes): number => numero(m[k], d.margenes[k], RANGOS.margen.min, RANGOS.margen.max)
  return {
    fuente: uno(x['fuente'], FAMILIAS.map((f) => f.id), d.fuente),
    cuerpo: numero(x['cuerpo'], d.cuerpo, RANGOS.cuerpo.min, RANGOS.cuerpo.max),
    interlineado: numero(x['interlineado'], d.interlineado, RANGOS.interlineado.min, RANGOS.interlineado.max),
    sangria: numero(x['sangria'], d.sangria, RANGOS.sangria.min, RANGOS.sangria.max),
    alineacion: uno(x['alineacion'], ['justificado', 'bandera'], d.alineacion),
    margenes: { interior: margen('interior'), exterior: margen('exterior'), superior: margen('superior'), inferior: margen('inferior') },
    capituloEnImpar: siNo(x['capituloEnImpar'], d.capituloEnImpar),
    caida: uno(x['caida'], ['alta', 'media', 'baja'], d.caida),
    cabecera: uno(x['cabecera'], ['titulo', 'autor', 'ninguna'], d.cabecera),
    folio: uno(x['folio'], ['arriba', 'abajo'], d.folio),
    preliminares: uno(x['preliminares'], ['sin', 'romanos'], d.preliminares),
    escena: uno(x['escena'], ['adorno', 'blanco'], d.escena),
    anteportada: siNo(x['anteportada'], d.anteportada),
    indice: siNo(x['indice'], d.indice),
    colofon: siNo(x['colofon'], d.colofon),
  }
}

/** Un estilo del autor, o null si no lo es: viene de un archivo o del almacen del navegador, y puede traer cualquier cosa. */
export function normalizarEstiloPropio(x: unknown): EstiloPropio | null {
  if (!esObjeto(x) || typeof x['id'] !== 'string' || typeof x['nombre'] !== 'string') return null
  const id = x['id'].slice(0, 80)
  const nombre = x['nombre'].trim().slice(0, LARGO_NOMBRE_ESTILO)
  // Un id que ya es de los de Pubteca los taparia.
  if (!id || !nombre || esEstiloDeLibro(id)) return null
  return { id, nombre, valores: normalizarMaquetacion(esObjeto(x['valores']) ? x['valores'] : {}, ESTILOS_DE_LIBRO[ESTILO_POR_DEFECTO]) }
}

/** Lo que cabe en su boton sin que haya que adivinarlo. */
export const LARGO_NOMBRE_ESTILO = 40

/** La configuracion tal como venga, completa y dentro de sus rangos. */
export function normalizarConfig(x: unknown, extraId: (viejo: string) => string = (v) => v): ConfigImpreso {
  const d = CONFIG_IMPRESO_POR_DEFECTO
  if (!esObjeto(x)) return d
  const per = esObjeto(x['personalizado']) ? x['personalizado'] : {}
  const lado = (k: 'ancho' | 'alto'): number => numero(per[k], d.personalizado[k], RANGOS.ladoPersonalizado.min, RANGOS.ladoPersonalizado.max)
  const extras = Array.isArray(x['extras'])
    ? x['extras'].flatMap((e): ExtraImpreso[] =>
        esObjeto(e) && typeof e['id'] === 'string'
          ? [{ id: extraId(e['id']), donde: e['donde'] === 'final' ? 'final' : 'inicio', incluir: e['incluir'] !== false }]
          : [],
      )
    : undefined
  const propio = normalizarEstiloPropio(x['propio'])
  const estilo = typeof x['estilo'] === 'string' && (esEstiloDeLibro(x['estilo']) || propio?.id === x['estilo']) ? x['estilo'] : d.estilo
  return {
    destino: uno(x['destino'], DESTINOS, d.destino),
    corte: uno(x['corte'], [...CORTES.map((c) => c.id), 'personalizado'], d.corte),
    personalizado: { ancho: lado('ancho'), alto: lado('alto') },
    papel: uno(x['papel'], ['crema', 'blanco'], d.papel),
    tinta: uno(x['tinta'], TINTAS, d.tinta),
    ...normalizarMaquetacion(x, d),
    laminas: uno(x['laminas'], ['grises', 'omitir'], d.laminas),
    isbn: typeof x['isbn'] === 'string' ? x['isbn'].trim().slice(0, 40) : d.isbn,
    estilo,
    ...(extras ? { extras } : {}),
    // Solo el que se usa: el de un estilo que ya se cambio no pinta nada aqui.
    ...(propio && propio.id === estilo ? { propio } : {}),
  }
}

/**
 * Cambia de letra. Si el autor no habia tocado el cuerpo ni el interlineado
 * (seguian los recomendados de la letra de antes), pasan a los de la nueva;
 * si los habia elegido el, se quedan. La misma regla que la linea de derechos
 * con el idioma.
 */
export function conFuente(c: ConfigImpreso, id: string): ConfigImpreso {
  const antes = familia(c.fuente)
  const nueva = familia(id)
  const intactos = c.cuerpo === antes.cuerpo && c.interlineado === antes.interlineado
  return intactos ? { ...c, fuente: nueva.id, cuerpo: nueva.cuerpo, interlineado: nueva.interlineado } : { ...c, fuente: nueva.id }
}

/**
 * El orden de las paginas extra en el impreso: el guardado, quitando las que
 * ya no existen y añadiendo al final de su grupo las nuevas (donde el EPUB las
 * tiene). Las de inicio primero; dentro de cada grupo, en el orden guardado.
 */
export function ordenDeExtras(
  c: ConfigImpreso,
  existentes: readonly { readonly id: string; readonly donde: DondeExtra }[],
): ExtraImpreso[] {
  const hay = new Map(existentes.map((e) => [e.id, e]))
  const guardados = (c.extras ?? []).filter((e) => hay.has(e.id))
  const vistos = new Set(guardados.map((e) => e.id))
  const nuevos = existentes.filter((e) => !vistos.has(e.id)).map((e) => ({ id: e.id, donde: e.donde, incluir: true }))
  const todos = [...guardados, ...nuevos]
  return [...todos.filter((e) => e.donde === 'inicio'), ...todos.filter((e) => e.donde === 'final')]
}

/**
 * El papel en que se imprime. A color, KDP e IngramSpark solo tienen blanco:
 * se cuenta con el aunque el autor eligiera crema, y su eleccion se conserva
 * para cuando vuelva a la tinta negra.
 */
export function papelDe(c: Pick<ConfigImpreso, 'destino' | 'papel' | 'tinta'>): Papel {
  return soloPapelBlanco(c.destino, c.tinta) ? 'blanco' : c.papel
}

/** El interlineado en puntos, redondeado a la centesima (el PDF no necesita mas). */
export function interlineaDe(c: Pick<ConfigImpreso, 'cuerpo' | 'interlineado'>): number {
  return Math.round(c.cuerpo * c.interlineado) / 100
}

/**
 * Un ISBN-13 de libro (978 o 979) o un ISBN-10, con su digito de control bien.
 * Guiones y espacios no cuentan. Lo que falla, con detalle: `revisarIsbn`.
 */
export function isbnValido(isbn: string): boolean {
  return revisarIsbn(isbn).estado === 'bien'
}

/**
 * El estado de la pantalla de IMPORTAR, puro y sin navegador.
 *
 * Una importacion es una propuesta que el autor corrige antes de aplicar nada:
 * el documento como lista plana de bloques, los cortes (los que propone la app
 * y los que pone el autor) y lo que hubo que descartar. Cada clic en «Cortar
 * aqui» o «No cortar aqui» pasa por `reducirImportacion`, y la vista entera se
 * recalcula con `vistaImportacion`, que es `aplicarCortes` sobre los cortes
 * marcados. Nada toca el proyecto hasta que el autor confirma.
 *
 * La deteccion acierta mucho pero nunca siempre. Lo que salva el caso real no
 * es acertar siempre: es que corregirla cueste un clic, y que se vea.
 */
import type { InfoImagen } from '../core/imagen-inspeccion'
import { inspeccionarImagen } from '../core/imagen-inspeccion'
import { RE_ESCENA, RE_TITULO } from '../core/parser'
import { ordenarNatural } from '../core/texto'
import {
  aplicarCortes,
  cabeceraSugerida,
  finDeCabecera,
  vieneMarcado,
  type Aplicado,
  type CorteSugerido,
  type Descartado,
  type Propuesta,
} from './importar/docx'
import { capituloDesdeDialecto, partirCabecera, resumir, type ResumenImportacion } from './importar/dialecto'
import { encabezadoDe, encabezaIndice, lineasDelIndice, sinPagina } from './importar/indice'
import { proponerDatos } from './importar/portadilla'
import { textoDeTramos, type Bloque, type Capitulo, type Extra, type Tramo } from './modelo'

/** Una imagen que vino con la importacion, ya inspeccionada por sus bytes. */
export interface ImagenImportada {
  readonly id: string
  readonly nombreOriginal: string
  readonly bytes: Uint8Array
  readonly info: InfoImagen
}

/** Que hacer con lo que hay antes del primer capitulo. */
export type DestinoHuerfanos = 'dedicatoria' | 'fuera'

/** Un corte con su `marcado` siempre explicito: aqui es el estado de una casilla. */
export interface Corte extends CorteSugerido {
  readonly marcado: boolean
  /**
   * Es una linea del indice escrito a mano al principio del documento, o la que
   * lo encabeza, no una cabecera de verdad (ver `sinIndice`). Entra sin marcar, y
   * la interfaz lo dice en vez de hablar de un salto de pagina que no hay.
   */
  readonly esIndice?: boolean
}

/** El titulo y el autor que se leyeron en la primera pagina, y lo que el autor corrige. */
export interface DatosPropuestos {
  readonly titulo: string
  readonly autor: string
  /** La casilla: solo entran en «Datos del libro» si sigue marcada al importar. */
  readonly usar: boolean
  /** Las lineas de donde salieron, en `bloques`. */
  readonly lineas: readonly number[]
}

export interface Importacion {
  readonly origen: 'docx' | 'texto'
  /** El nombre del archivo, o «Texto pegado». */
  readonly nombre: string
  readonly bloques: readonly Bloque[]
  /** Ordenados por indice. Incluye los sugeridos sin marcar. */
  readonly cortes: readonly Corte[]
  readonly imagenes: readonly ImagenImportada[]
  readonly descartado: readonly Descartado[]
  /** Nombres de imagen que piden las marcas de un `.md` y no venian. */
  readonly faltan: readonly string[]
  /**
   * Imagenes que vinieron con los archivos pero no las pide ninguna marca. No
   * se importan (no se sabe donde van), pero se dice: nunca en silencio.
   */
  readonly sobrantes: readonly string[]
  readonly huerfanos: DestinoHuerfanos
  /** `null` si no se reconocieron, o si el libro ya tiene los suyos. */
  readonly datos: DatosPropuestos | null
  /** Que capitulo se esta mirando en la vista previa. */
  readonly viendo: number
  /**
   * Las secciones con el texto desplegado: el `indice` de su corte, o `ANTES`.
   * Lo normal es ninguna, que el autor viene a confirmar una lista de capitulos
   * y no a recorrer la novela.
   */
  readonly abiertos: readonly number[]
  /** Las secciones con sus dudas desplegadas, cuando van juntas (ver importar/lista.ts). */
  readonly dudasAbiertas: readonly number[]
  /** Si se ven las lineas del indice escrito a mano. */
  readonly indiceAbierto: boolean
  /** Si el autor ya cambio algo de lo propuesto. Desplegar para mirar no cuenta. */
  readonly corregida: boolean
}

/** La seccion con lo que hay antes del primer capitulo: la unica sin corte. */
export const ANTES = -1

export type AccionImportacion =
  | { readonly tipo: 'marcar'; readonly indice: number; readonly marcado: boolean }
  | { readonly tipo: 'cortarAqui'; readonly indice: number }
  | { readonly tipo: 'lineaSiguiente'; readonly indice: number; readonly usar: boolean }
  | { readonly tipo: 'quitarVacios' }
  | { readonly tipo: 'huerfanos'; readonly destino: DestinoHuerfanos }
  | { readonly tipo: 'datos'; readonly cambios: Partial<Omit<DatosPropuestos, 'lineas'>> }
  | { readonly tipo: 'abrir'; readonly seccion: number; readonly abierta: boolean }
  | { readonly tipo: 'abrirDudas'; readonly seccion: number; readonly abierta: boolean }
  | { readonly tipo: 'abrirIndice'; readonly abierto: boolean }

const textoDe = (b: Bloque | undefined): string =>
  b && (b.tipo === 'parrafo' || b.tipo === 'subtitulo') ? textoDeTramos(b.tramos) : ''

const esTexto = (b: Bloque | undefined): boolean =>
  b !== undefined && (b.tipo === 'parrafo' || b.tipo === 'subtitulo')

/**
 * La cabecera de un corte en una linea o en dos.
 *
 * En una linea: «Capitulo 3: El bosque» se parte en etiqueta y titulo, y
 * cualquier otra cosa es titulo entero. En dos: la linea es la etiqueta y la
 * siguiente el titulo, que es como se escribe en Word.
 */
export function cabeceraDe(
  bloques: readonly Bloque[],
  indice: number,
  dosLineas: boolean,
): { etiqueta: string; titulo: string; finCabecera: number } {
  const texto = textoDe(bloques[indice])
  if (dosLineas && esTexto(bloques[indice + 1])) {
    return { etiqueta: texto, titulo: textoDe(bloques[indice + 1]), finCabecera: indice + 1 }
  }
  const partida = partirCabecera(texto)
  return { etiqueta: partida.etiqueta, titulo: partida.titulo, finCabecera: indice }
}

/** Si el corte usa la linea siguiente como titulo. */
export const usaLineaSiguiente = (c: CorteSugerido): boolean => finDeCabecera(c) > c.indice

/**
 * Deja los cortes sin solapes: una cabecera de dos lineas no puede tragarse la
 * linea donde empieza otro corte marcado, o saldria un capitulo vacio con el
 * titulo del anterior. La de dos lineas vuelve a ser de una, sea cual sea el
 * corte que el autor acaba de tocar: asi ninguno de los dos desaparece.
 */
function sinSolapes(cortes: readonly Corte[], bloques: readonly Bloque[]): Corte[] {
  const marcados = new Set(cortes.filter((c) => c.marcado).map((c) => c.indice))
  return cortes.map((c) =>
    c.marcado && usaLineaSiguiente(c) && marcados.has(finDeCabecera(c))
      ? { ...c, ...cabeceraDe(bloques, c.indice, false) }
      : c,
  )
}

function ordenar(cortes: readonly Corte[]): Corte[] {
  return [...cortes].sort((a, b) => a.indice - b.indice)
}

/**
 * Si una linea tiene la forma de una cabecera de capitulo («Capitulo 3: El
 * bosque», «Prologo»). Es la misma prueba para proponer un corte por linea y
 * para decidir si la primera linea de un archivo es un titulo: tienen que
 * contestar lo mismo o el autor ve dos criterios distintos.
 */
const pareceCabecera = (texto: string): boolean =>
  partirCabecera(texto).etiqueta !== '' || RE_TITULO.test(texto)

/**
 * Clave con la que se reconoce la MISMA cabecera en dos sitios del documento.
 *
 * Un indice lleva casi siempre el numero de pagina detras del titulo, separado
 * por un tabulador o por una fila de puntos: «Capitulo 1: Llegada ..... 4». Sin
 * quitarlo, la linea del indice y la cabecera de verdad no se reconocerian como
 * la misma y el indice se colaria entero como capitulos.
 */
function claveDeCabecera(c: Corte): string {
  const limpiar = (t: string): string => sinPagina(t).replace(/\s+/gu, ' ').toLowerCase()
  return `${limpiar(c.etiqueta)}\u0000${limpiar(c.titulo)}`
}

/**
 * Deja sin marcar el INDICE escrito a mano del principio del documento.
 *
 * Es el fallo mas visible al importar un libro entero. El autor escribe la
 * lista de capitulos en la primera pagina —«Capitulo 1: Llegada», «Capitulo 2:
 * Indagacion», veinte lineas— y cada una parece una cabecera. Salian veinte
 * capitulos de mas; los vacios se podian quitar de un clic, pero el ULTIMO de
 * la lista NO esta vacio: se tragaba todo lo que va hasta el primer capitulo de
 * verdad (la advertencia, la carta al lector) y lo publicaba con el titulo
 * equivocado, mientras el capitulo bueno aparecia otra vez mas abajo. Medido
 * con un manuscrito real de dieciseis capitulos: treinta y tres capitulos, de
 * los cuales dieciseis sobraban y uno llevaba texto ajeno.
 *
 * Lo que de verdad define un indice no es que sus capitulos salgan vacios, es
 * que sus lineas son las cabeceras del libro DICHAS DOS VECES. Asi que una
 * linea es del indice cuando cumple las dos cosas:
 *
 *   - esta en la tirada de cabeceras del PRINCIPIO sin texto entre ellas (la
 *     ultima incluida: es la que se tragaba el arranque del libro), y
 *   - su cabecera vuelve a aparecer MAS ADELANTE en otro corte.
 *
 * Con las dos, un hueco a media novela —«Capitulo 9: Presa (No escrito)»— no se
 * toca, y la cabecera de verdad que va pegada al indice tampoco: esa no se
 * repite despues. Hace falta mas de una para creerselo: una linea repetida
 * suelta no es un indice.
 *
 * La linea que lo ENCABEZA («Índice») no se repite, y si el indice va en su
 * propia pagina el salto la proponia como capitulo 1, con todas las demas de
 * texto. Se va con ellas, pero solo si las hay: un capitulo titulado «Contenido»
 * con su prosa debajo sigue siendo un capitulo.
 *
 * No se borran: se quedan sin marcar y con su motivo a la vista, porque la
 * deteccion nunca acierta siempre y marcar uno tiene que costar un clic.
 */
function sinIndice(cortes: readonly Corte[], bloques: readonly Bloque[]): Corte[] {
  const hayTexto = (desde: number, hasta: number): boolean =>
    bloques.slice(desde, hasta).some((b) => b.tipo !== 'escena')
  // Debajo de «Índice» puede ir una entrada que no parece una cabecera
  // («¡Advertencia!»): es del indice, no texto que corte la tirada.
  const encabeza = (c: Corte): boolean => encabezaIndice(textoDe(bloques[c.indice]))
  let fin = 1
  while (
    fin < cortes.length &&
    (encabeza(cortes[fin - 1] as Corte) ||
      !hayTexto(finDeCabecera(cortes[fin - 1] as Corte) + 1, (cortes[fin] as Corte).indice))
  ) {
    fin += 1
  }

  const claves = cortes.map(claveDeCabecera)
  const ultima = new Map<string, number>()
  claves.forEach((k, i) => ultima.set(k, i))
  const delIndice = cortes.map(
    (_c, i) => i < fin && (ultima.get(claves[i] as string) as number) > i,
  )
  if (delIndice.filter(Boolean).length < 2) return [...cortes]
  const encabezado = encabezadoDe(bloques, cortes, (cortes[delIndice.indexOf(true)] as Corte).indice)
  return cortes.map((c, i) => (delIndice[i] || c.indice === encabezado ? { ...c, marcado: false, esIndice: true } : c))
}

/** El corte que empieza en `indice`, si lo hay. */
export function corteEn(imp: Importacion, indice: number): Corte | undefined {
  return imp.cortes.find((c) => c.indice === indice)
}

const indicesMarcados = (cortes: readonly Corte[]): number[] => cortes.filter((c) => c.marcado).map((c) => c.indice)

/** En que seccion cae una linea: el corte marcado que la abre, o `ANTES`. */
export const seccionDe = (imp: Importacion, indice: number): number =>
  indicesMarcados(imp.cortes).findLast((i) => i <= indice) ?? ANTES

/**
 * Cambia los cortes sin que el autor pierda el sitio.
 *
 * Partir un texto abierto deja abiertos los dos trozos: si el nuevo naciera
 * plegado, el autor veria desaparecer lo que estaba leyendo. Y unir dos deja el
 * de arriba como estaba. La vista previa se queda en el capitulo que se acaba
 * de tocar (`tocado`) o, si no es uno solo, en el que se estaba mirando.
 */
function conCortes(imp: Importacion, cambiados: readonly Corte[], tocado?: number): Importacion {
  const cortes = sinSolapes(ordenar(cambiados), imp.bloques)
  const antes = indicesMarcados(imp.cortes)
  const ahora = indicesMarcados(cortes)
  const heredar = (abiertas: readonly number[]): number[] =>
    [ANTES, ...ahora].filter((i) => abiertas.includes(i === ANTES || antes.includes(i) ? i : seccionDe(imp, i)))
  const abiertos = heredar(imp.abiertos)
  // Sin ningun capitulo no hay lista que mirar: hay que ver el texto para cortar.
  if (ahora.length === 0 && abiertos.length === 0) abiertos.push(ANTES)
  const mirado = tocado ?? antes[imp.viendo] ?? 0
  return {
    ...imp,
    cortes,
    abiertos,
    dudasAbiertas: heredar(imp.dudasAbiertas),
    viendo: Math.max(0, ahora.findLastIndex((i) => i <= mirado)),
  }
}

/** Lo que las lineas de antes del primer capitulo dicen del libro. */
function datosDe(imp: Pick<Importacion, 'bloques' | 'cortes'>): DatosPropuestos | null {
  const primero = indicesMarcados(imp.cortes)[0] ?? imp.bloques.length
  // La que encabeza el indice se queda: es donde acaba la portadilla.
  const delIndice = lineasDelIndice(imp)
  const previas = imp.bloques
    .slice(0, primero)
    .flatMap((b, indice) => (esTexto(b) && (delIndice.get(indice) ?? null) === null ? [{ indice, texto: textoDe(b) }] : []))
  const datos = proponerDatos(previas)
  return datos && { ...datos, usar: true }
}

/**
 * Los datos que se le preguntan al autor AHORA. Si corto un capitulo en una de
 * sus lineas, esa linea ya es la cabecera de un capitulo y la pregunta sobra.
 */
export function datosPropuestos(imp: Importacion): DatosPropuestos | null {
  const primero = indicesMarcados(imp.cortes)[0] ?? imp.bloques.length
  return imp.datos?.lineas.every((i) => i < primero) ? imp.datos : null
}

/**
 * Lo que puede ser la dedicatoria: ni el titulo y el autor, si van a «Datos del
 * libro», ni el indice escrito a mano, que Pubteca hace el suyo.
 */
function paraDedicatoria(imp: Importacion, bloques: readonly Bloque[]): readonly Bloque[] {
  const datos = datosPropuestos(imp)
  const ajenas = new Set([...(datos?.usar ? datos.lineas : []), ...lineasDelIndice(imp).keys()].map((i) => imp.bloques[i]?.id))
  return bloques.filter((b) => !ajenas.has(b.id))
}

/**
 * Como sale la pantalla la primera vez: todo plegado, salvo que haya un solo
 * capitulo o ninguno. Entonces la lista no dice nada y casi seguro faltan
 * cortes, asi que el texto sale a la vista.
 */
function desplegada(imp: Omit<Importacion, 'abiertos' | 'dudasAbiertas' | 'indiceAbierto' | 'viendo' | 'datos' | 'corregida'>): Importacion {
  const marcados = indicesMarcados(imp.cortes)
  return {
    ...imp,
    datos: datosDe(imp),
    viendo: 0,
    abiertos: marcados.length <= 1 ? [ANTES, ...marcados] : [],
    dudasAbiertas: [],
    indiceAbierto: false,
    corregida: false,
  }
}

const SOLO_MIRAR: ReadonlySet<AccionImportacion['tipo']> = new Set(['abrir', 'abrirDudas', 'abrirIndice'])

export function reducirImportacion(imp: Importacion, a: AccionImportacion): Importacion {
  const r = aplicar(imp, a)
  return r === imp || r.corregida || SOLO_MIRAR.has(a.tipo) ? r : { ...r, corregida: true }
}

function aplicar(imp: Importacion, a: AccionImportacion): Importacion {
  switch (a.tipo) {
    case 'marcar': {
      const corte = corteEn(imp, a.indice)
      if (!corte) return imp
      // Un corte que puso el autor y luego quita no era una sugerencia: se va.
      const cortes =
        !a.marcado && corte.motivo === 'manual'
          ? imp.cortes.filter((c) => c !== corte)
          : imp.cortes.map((c) => (c === corte ? { ...c, marcado: a.marcado } : c))
      return conCortes(imp, cortes, a.indice)
    }

    case 'cortarAqui': {
      if (corteEn(imp, a.indice)) return aplicar(imp, { tipo: 'marcar', indice: a.indice, marcado: true })
      // Un capitulo solo puede empezar en una linea de texto: su cabecera.
      if (!esTexto(imp.bloques[a.indice])) return imp
      const sugerida = cabeceraSugerida(imp.bloques, a.indice)
      // Si la linea siguiente ya es el comienzo de otro corte, no se la lleva.
      const cabecera =
        sugerida.finCabecera > a.indice && corteEn(imp, sugerida.finCabecera)
          ? cabeceraDe(imp.bloques, a.indice, false)
          : sugerida
      const nuevo: Corte = { indice: a.indice, ...cabecera, motivo: 'manual', marcado: true }
      return conCortes(imp, [...imp.cortes, nuevo], a.indice)
    }

    case 'lineaSiguiente': {
      const corte = corteEn(imp, a.indice)
      if (!corte) return imp
      // La linea siguiente no puede ser el titulo si es donde empieza otro corte.
      if (a.usar && (!esTexto(imp.bloques[a.indice + 1]) || corteEn(imp, a.indice + 1)?.marcado)) {
        return imp
      }
      const cabecera = cabeceraDe(imp.bloques, a.indice, a.usar)
      return {
        ...imp,
        cortes: imp.cortes.map((c) => (c === corte ? { ...c, ...cabecera } : c)),
      }
    }

    case 'quitarVacios': {
      const vacios = new Set(capitulosVacios(imp))
      if (vacios.size === 0) return imp
      // Dos o mas seguidos son un indice, que es lo que se le pregunta al autor:
      // se quedan como sus lineas, juntas y plegadas, y no como otras tantas
      // dudas. Uno suelto es un hueco de la novela y sigue a la vista.
      const marcados = indicesMarcados(imp.cortes)
      const seguidos = new Set(
        marcados.filter(
          (n, i) => vacios.has(n) && [marcados[i - 1], marcados[i + 1]].some((v) => v !== undefined && vacios.has(v)),
        ),
      )
      return conCortes(
        imp,
        imp.cortes
          .filter((c) => !(vacios.has(c.indice) && c.motivo === 'manual'))
          .map((c) =>
            vacios.has(c.indice) ? { ...c, marcado: false, esIndice: c.esIndice || seguidos.has(c.indice) } : c,
          ),
      )
    }

    case 'huerfanos':
      return { ...imp, huerfanos: a.destino }

    case 'datos':
      return imp.datos ? { ...imp, datos: { ...imp.datos, ...a.cambios } } : imp

    case 'abrir': {
      const otros = imp.abiertos.filter((i) => i !== a.seccion)
      if (!a.abierta) return { ...imp, abiertos: otros }
      const capitulo = indicesMarcados(imp.cortes).indexOf(a.seccion)
      return { ...imp, abiertos: [...otros, a.seccion], viendo: capitulo === -1 ? imp.viendo : capitulo }
    }

    case 'abrirDudas': {
      const otras = imp.dudasAbiertas.filter((i) => i !== a.seccion)
      return { ...imp, dudasAbiertas: a.abierta ? [...otras, a.seccion] : otras }
    }

    case 'abrirIndice':
      return { ...imp, indiceAbierto: a.abierto }
  }
}

/** Ids deterministas para la vista previa: la vista se recalcula en cada clic. */
function idsDeVista(): (prefijo: string) => string {
  let n = 0
  return (prefijo) => `vista-${prefijo}-${++n}`
}

export interface VistaImportacion {
  readonly capitulos: readonly Capitulo[]
  /** El indice, en `bloques`, del corte de cada capitulo. */
  readonly indices: readonly number[]
  readonly huerfanos: readonly Bloque[]
  readonly resumen: ResumenImportacion
}

/**
 * Los capitulos que salen de los cortes marcados, sin las lineas del indice.
 *
 * Con una dedicatoria en su pagina que se tomo por un capitulo («Para mi
 * madre»), el indice que va detras quedaba como su texto: se publicaba ahi, y el
 * capitulo dejaba de avisar de que esta vacio. Si el autor corta en «Índice» es
 * que quiere el suyo, y entonces si lleva sus lineas.
 */
function repartir(imp: Importacion, nuevoId: (prefijo: string) => string): Aplicado & { readonly marcados: readonly Corte[] } {
  const marcados = imp.cortes.filter((c) => c.marcado)
  const { capitulos, huerfanos } = aplicarCortes(imp.bloques, marcados, nuevoId)
  const delIndice = new Set([...lineasDelIndice(imp).keys()].map((i) => imp.bloques[i]?.id))
  return {
    marcados,
    huerfanos,
    capitulos: capitulos.map((c, k) =>
      encabezaIndice(textoDe(imp.bloques[marcados[k]?.indice ?? -1])) ? c : { ...c, bloques: c.bloques.filter((b) => !delIndice.has(b.id)) },
    ),
  }
}

/** Lo que saldria si el autor confirmara ahora mismo. */
export function vistaImportacion(imp: Importacion): VistaImportacion {
  const { capitulos, huerfanos, marcados } = repartir(imp, idsDeVista())
  return {
    capitulos,
    indices: marcados.map((c) => c.indice),
    huerfanos,
    resumen: resumir(capitulos),
  }
}

/**
 * Los cortes marcados cuyo capitulo no tiene ni una linea de texto.
 *
 * Es la huella de un indice escrito a mano al principio del Word: cada linea
 * «Capitulo 3: ...» parece una cabecera, y salen veinte capitulos vacios.
 * `sinIndice` quita solo el indice que REPITE las cabeceras del libro; cuando no
 * las repite (un indice de etiquetas sueltas, «Capitulo 1», «Capitulo 2») esta
 * sigue siendo la via, con «Quitar esos cortes» a un clic.
 */
export function capitulosVacios(imp: Importacion): number[] {
  const v = vistaImportacion(imp)
  return v.capitulos.flatMap((c, i) =>
    c.bloques.some((b) => b.tipo !== 'escena') || c.aperturas.length > 0 ? [] : [v.indices[i] as number],
  )
}

/** Si un bloque del documento es solo un simbolo de cambio de escena («* * *», «#»). */
function esLineaDeEscena(b: Bloque): boolean {
  if (b.tipo !== 'parrafo') return false
  const t = textoDeTramos(b.tramos).trim()
  return t === '#' || RE_ESCENA.test(t)
}

/**
 * Un parrafo que solo es «* * *» es un cambio de escena: es lo que el escritor
 * escribe en Word para marcarlo. Sin esto llegaba al EPUB como un parrafo con
 * sangria y tres asteriscos. Se cambia en el mismo sitio, asi que los indices
 * de los cortes siguen valiendo; un corte que cayera ahi se descarta.
 */
function escenasDeLinea(bloques: readonly Bloque[]): Bloque[] {
  return bloques.map((b) => (esLineaDeEscena(b) ? { id: b.id, tipo: 'escena' as const } : b))
}

/** Desde la propuesta del importador de Word. */
export function desdePropuesta(propuesta: Propuesta, nombre: string, tieneDedicatoria: boolean): Importacion {
  const bloques = escenasDeLinea(propuesta.bloques)
  const cortes: Corte[] = propuesta.cortes
    .filter((c) => esTexto(bloques[c.indice]))
    .map((c) => ({ ...c, marcado: vieneMarcado(c) }))
  const imp = desplegada({
    origen: 'docx',
    nombre,
    bloques,
    cortes: sinIndice(ordenar(cortes), bloques),
    imagenes: propuesta.imagenes.map((i) => ({
      id: i.id,
      nombreOriginal: i.nombreOriginal,
      bytes: i.bytes,
      info: inspeccionarImagen(i.bytes),
    })),
    descartado: propuesta.descartado,
    faltan: [],
    sobrantes: [],
    huerfanos: 'fuera',
  })
  return { ...imp, huerfanos: destinoInicial(imp, tieneDedicatoria) }
}

/**
 * Lo que hay antes del primer capitulo va por defecto a la dedicatoria, si es
 * corto y el libro no tiene ya una: borrar una pagina de mas es un clic, y
 * recuperar un texto que no se importo no se puede.
 */
function destinoInicial(imp: Importacion, tieneDedicatoria: boolean): DestinoHuerfanos {
  if (tieneDedicatoria) return 'fuera'
  const textos = paraDedicatoria(imp, vistaImportacion(imp).huerfanos).filter(esTexto)
  return textos.length > 0 && textos.length <= 6 ? 'dedicatoria' : 'fuera'
}

/** Cortes sugeridos por linea («Capitulo 3: ...», «Prologo») en una lista de bloques. */
function cortesPorLinea(bloques: readonly Bloque[], desde: number, hasta: number): Corte[] {
  const cortes: Corte[] = []
  let i = desde
  while (i < hasta) {
    const texto = textoDe(bloques[i])
    if (bloques[i]?.tipo === 'parrafo' && pareceCabecera(texto)) {
      const cabecera = cabeceraSugerida(bloques, i)
      const fin = Math.min(cabecera.finCabecera, hasta - 1)
      cortes.push({
        indice: i,
        ...(fin === cabecera.finCabecera ? cabecera : cabeceraDe(bloques, i, false)),
        motivo: 'lineaCapitulo',
        marcado: true,
      })
      i = fin + 1
      continue
    }
    i += 1
  }
  return cortes
}

const p = (id: string, tramos: readonly Tramo[]): Bloque => ({ id, tipo: 'parrafo', tramos })

/**
 * Desde uno o varios `.md`/`.txt` en el dialecto del generador.
 *
 * Cada archivo empieza un capitulo (motivo `archivo`), en el orden natural de
 * sus nombres, que es el mismo en que los lee el motor. Dentro de un archivo
 * tambien se proponen cortes por linea: un unico `.md` con el libro entero es
 * tan comun como el `.docx` unico.
 *
 * Las marcas de ilustracion piden imagenes por NOMBRE. Las que vinieron entre
 * los archivos se emparejan como lo hace el motor (sin mayusculas ni
 * extension); las que no, quedan en `faltan` para decirlo.
 */
export function desdeDialecto(
  archivos: readonly { readonly nombre: string; readonly texto: string }[],
  imagenes: readonly ImagenImportada[],
  nuevoId: (prefijo: string) => string,
): Importacion {
  const porNombre = new Map(archivos.map((a) => [a.nombre, a]))
  const porStem = new Map(
    imagenes.map((i) => [i.nombreOriginal.toLowerCase().replace(/\.(png|jpe?g)$/u, ''), i]),
  )
  const faltan = new Set<string>()
  const pedidas = new Set<string>()
  const resolver = (nombre: string): string => {
    const clave = nombre.trim().toLowerCase().replace(/\.(png|jpe?g)$/u, '')
    const img = porStem.get(clave)
    if (img) {
      pedidas.add(img.id)
      return img.id
    }
    faltan.add(nombre)
    return nombre
  }

  const bloques: Bloque[] = []
  const cortes: Corte[] = []
  for (const nombre of ordenarNatural([...porNombre.keys()])) {
    const cap = capituloDesdeDialecto((porNombre.get(nombre) as { texto: string }).texto)
    if (!cap) continue
    const inicioAperturas = bloques.length
    for (const a of cap.aperturas) {
      bloques.push({ id: nuevoId('b'), tipo: 'ilustracion', imagenId: resolver(a.imagenId), alt: a.alt, decorativa: false })
    }
    const indice = bloques.length
    // La cabecera se aplana en una o dos lineas para que el autor la vea como
    // en su archivo y `aplicarCortes` conserve los tramos del titulo.
    if (cap.etiqueta) {
      bloques.push(p(nuevoId('b'), [{ texto: cap.etiqueta, marcas: [] }]))
      bloques.push(p(nuevoId('b'), cap.titulo))
    } else {
      bloques.push(p(nuevoId('b'), cap.titulo))
    }
    const finCabecera = bloques.length - 1
    const desde = bloques.length
    for (const b of cap.bloques) {
      bloques.push(b.tipo === 'ilustracion' ? { ...b, imagenId: resolver(b.imagenId) } : b)
    }
    const dentro = cortesPorLinea(bloques, desde, bloques.length)
    // UN SOLO archivo con el libro entero dentro: su primera linea no es el
    // titulo de un capitulo, es el titulo del libro, una advertencia o una
    // carta al lector. `parsear` la consume SIEMPRE como titulo, que es lo que
    // hace falta cuando cada archivo es un capitulo; al traerse el libro entero
    // en un .txt daba un capitulo de mas con el titulo equivocado y no se
    // preguntaba nunca que hacer con lo que va antes del primero. Si esa linea
    // no tiene forma de cabecera y el archivo trae capitulos dentro, no se
    // corta ahi: el arranque se queda como lineas normales y pasa a huerfanos,
    // exactamente igual que al PEGAR el mismo texto. Con varios archivos no se
    // toca, que ahi cada archivo ES un capitulo.
    const suelta =
      archivos.length === 1 &&
      dentro.length > 0 &&
      !cap.etiqueta &&
      !pareceCabecera(textoDeTramos(cap.titulo))
    if (!suelta) {
      cortes.push({
        indice,
        finCabecera,
        etiqueta: cap.etiqueta,
        titulo: textoDeTramos(cap.titulo),
        motivo: 'archivo',
        marcado: true,
        inicioAperturas,
      })
    }
    cortes.push(...dentro)
  }

  return desplegada({
    origen: 'texto',
    nombre: archivos.length === 1 ? (archivos[0] as { nombre: string }).nombre : `${archivos.length} archivos`,
    bloques,
    cortes: sinIndice(ordenar(cortes), bloques),
    imagenes,
    descartado: [],
    faltan: [...faltan],
    sobrantes: imagenes.filter((i) => !pedidas.has(i.id)).map((i) => i.nombreOriginal),
    huerfanos: 'fuera',
  })
}

/**
 * Desde texto pegado o una lista de parrafos ya leidos: cada parrafo es un
 * bloque, los «* * *» son cambios de escena y los cortes se proponen por linea.
 */
export function desdeParrafos(
  parrafos: readonly (readonly Tramo[])[],
  nombre: string,
  nuevoId: (prefijo: string) => string,
  tieneDedicatoria: boolean,
): Importacion {
  const bloques = escenasDeLinea(
    parrafos.filter((t) => textoDeTramos(t).trim() !== '').map((t) => p(nuevoId('b'), t)),
  )
  const imp = desplegada({
    origen: 'texto',
    nombre,
    bloques,
    cortes: sinIndice(cortesPorLinea(bloques, 0, bloques.length), bloques),
    imagenes: [],
    descartado: [],
    faltan: [],
    sobrantes: [],
    huerfanos: 'fuera',
  })
  return { ...imp, huerfanos: destinoInicial(imp, tieneDedicatoria) }
}

export interface Resultado {
  readonly capitulos: readonly Capitulo[]
  readonly extras: readonly Extra[]
  /** El titulo y el autor confirmados, para «Datos del libro». */
  readonly datos: { readonly titulo: string; readonly autor: string } | null
  /** Solo las imagenes que se usan y que el EPUB puede llevar (PNG o JPG). */
  readonly imagenes: readonly ImagenImportada[]
  /** Las que venian pero no son PNG ni JPG. Se dicen, no se tiran en silencio. */
  readonly inservibles: readonly ImagenImportada[]
}

/** El nombre con el que se ve una imagen que el EPUB no puede llevar. */
function nombreInservible(i: ImagenImportada): string {
  const formato = i.info.impostor && i.info.impostor !== 'desconocido' ? i.info.impostor.toUpperCase() : 'formato desconocido'
  return `${i.nombreOriginal} (${formato})`
}

/**
 * Lo que entra al proyecto al confirmar, con ids NUEVOS para todo.
 *
 * Los ids de la importacion pueden repetirse entre sesiones (los del dialecto
 * salen de un contador), y dos bloques con el mismo id en un proyecto se
 * pisarian en el editor.
 */
export function resultadoImportacion(imp: Importacion, nuevoId: (prefijo: string) => string): Resultado {
  const { capitulos, huerfanos } = repartir(imp, nuevoId)

  const porId = new Map(imp.imagenes.map((i) => [i.id, i]))
  const usadas = new Set<string>()
  const inservibles = new Map<string, ImagenImportada>()
  const imagen = (id: string): string => {
    const i = porId.get(id)
    if (!i) return id
    if (i.info.tipo === null) {
      inservibles.set(i.id, i)
      return nombreInservible(i)
    }
    usadas.add(id)
    return id
  }
  const rehacer = (b: Bloque): Bloque =>
    b.tipo === 'ilustracion' ? { ...b, id: nuevoId('b'), imagenId: imagen(b.imagenId) } : { ...b, id: nuevoId('b') }

  const caps: Capitulo[] = capitulos.map((c) => ({
    ...c,
    aperturas: c.aperturas.map((a) => ({ imagenId: imagen(a.imagenId), alt: a.alt })),
    bloques: c.bloques.map(rehacer),
  }))

  const extras: Extra[] = []
  if (imp.huerfanos === 'dedicatoria') {
    // La dedicatoria solo lleva parrafos y versos: el motor ignora lo demas,
    // asi que el subtitulo pasa a parrafo y no se cuela nada que no saldria.
    const bloques = paraDedicatoria(imp, huerfanos).flatMap((b): Bloque[] =>
      b.tipo === 'parrafo' || b.tipo === 'versos'
        ? [{ ...b, id: nuevoId('b') }]
        : b.tipo === 'subtitulo'
          ? [{ id: nuevoId('b'), tipo: 'parrafo', tramos: b.tramos }]
          : [],
    )
    if (bloques.length > 0) {
      extras.push({
        id: nuevoId('extra'),
        donde: 'inicio',
        tipo: 'dedicatoria',
        titulo: [],
        bloques,
        nombreArchivo: 'dedicatoria',
      })
    }
  }

  const datos = datosPropuestos(imp)
  return {
    capitulos: caps,
    extras,
    datos: datos?.usar ? { titulo: datos.titulo.trim(), autor: datos.autor.trim() } : null,
    imagenes: imp.imagenes.filter((i) => usadas.has(i.id)),
    inservibles: [...inservibles.values()],
  }
}

/**
 * La lista de la pantalla de IMPORTAR: que se ve de cada capitulo sin abrirlo.
 *
 * Antes se enseñaba el documento entero, una linea debajo de otra. Medido con
 * una novela inventada de 22 capitulos: 40.000 px de alto y 952 botones para
 * confirmar 22 cortes. Ahora cada capitulo es una fila con el texto plegado.
 *
 * Plegar tiene un peligro: el capitulo que la app NO detecto queda escondido
 * dentro de otro, y el autor no lo ve faltar. Por eso cada fila saca fuera sus
 * PISTAS —los saltos de pagina sin marcar y las lineas sueltas que parecen un
 * titulo— y `buscarLineas` encuentra las que no dejaron ninguna.
 *
 * Todo sale de `Importacion` y es puro: aqui no se decide ningun corte, solo
 * que se enseña de cada uno.
 */
import { RE_TITULO } from '../../core/parser'
import {
  ANTES,
  capitulosVacios,
  seccionDe,
  vistaImportacion,
  type Corte,
  type Importacion,
  type VistaImportacion,
} from '../importacion'
import { textoDeTramos, type Bloque } from '../modelo'
import { finDeCabecera, pareceTitulo, type MotivoCorte } from './docx'

/** Por que una linea que no esta cortada podria empezar un capitulo. */
export type MotivoDuda = MotivoCorte | 'lineaSuelta'

export interface Linea {
  readonly tipo: 'linea'
  readonly indice: number
  /** Si lleva «Cortar aqui»: es texto y no es ya la cabecera de un capitulo. */
  readonly cortable: boolean
  readonly cabecera: boolean
  readonly duda: MotivoDuda | null
}

/** Las lineas seguidas de un indice escrito a mano, que se pliegan en una. */
export interface LineasDeIndice {
  readonly tipo: 'indice'
  readonly lineas: readonly Linea[]
  /** Cuantos capitulos nombra. Una cabecera en dos lineas cuenta una vez. */
  readonly cuantas: number
}

/** Una linea que podria empezar un capitulo, y por que. */
export interface Duda {
  readonly tipo: 'duda'
  readonly indice: number
  readonly motivo: MotivoDuda
}

/** Lo que se ve de una seccion sin abrirla, aparte de su nombre. */
export type Pista = Duda | { readonly tipo: 'dudas'; readonly dudas: readonly Duda[] } | LineasDeIndice

export interface Seccion {
  /** El `indice` de su corte, o `ANTES`. Es lo que lleva la accion `abrir`. */
  readonly clave: number
  readonly corte: Corte | null
  /** El numero de orden del capitulo, desde 1. En `ANTES`, 0. */
  readonly numero: number
  readonly abierta: boolean
  readonly parrafos: number
  readonly vacia: boolean
  /** Todas sus lineas, en orden. Entre todas las secciones esta el documento entero. */
  readonly piezas: readonly (Linea | LineasDeIndice)[]
  readonly pistas: readonly Pista[]
}

const esTexto = (b: Bloque | undefined): b is Extract<Bloque, { tipo: 'parrafo' | 'subtitulo' }> =>
  b?.tipo === 'parrafo' || b?.tipo === 'subtitulo'

/** El texto de una linea del documento, o nada si no es de texto. */
export const textoDeLinea = (b: Bloque | undefined): string => (esTexto(b) ? textoDeTramos(b.tramos).trim() : '')

const sinTildes = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Un capitulo marcado solo con su numero: «4», «IV», «4.». */
const RE_NUMERO_SOLO = /^(?:\p{Nd}{1,3}|[IVXLC]{1,7})[.)]?$/u

/**
 * Mas estricto que `pareceTitulo`, que se usa donde ya hay otra señal (la linea
 * de despues de «CAPITULO UNO»). Aqui la linea va sola, y en una novela casi
 * todo lo corto es dialogo: lo que acaba en signo o abre comillas no cuenta.
 */
function pintaDeTitulo(b: Bloque | undefined): boolean {
  const t = textoDeLinea(b)
  if (RE_NUMERO_SOLO.test(t) || RE_TITULO.test(t)) return true
  return pareceTitulo(t) && !/[?!…»”’"')\]]$/u.test(t) && !/^[“‘¿¡[]/u.test(t)
}

/** Una linea corta sin cerrar: un verso, un mensaje, un nombre de una lista. */
function sinCerrar(b: Bloque | undefined): boolean {
  const t = textoDeLinea(b)
  return t !== '' && t.length <= 70 && !/^[—–-]/u.test(t) && !/[.!?…:»”"]$/u.test(t)
}

/**
 * Las lineas sueltas que parecen el titulo de un capitulo sin detectar: «La
 * tormenta», «4».
 *
 * SUELTAS de verdad, con texto normal delante y detras. Una tirada de lineas
 * cortas es un poema, una lista o la portadilla; y basta con que la vecina este
 * sin cerrar, que un verso suele seguir en minuscula. Tampoco cuentan la que se
 * repite por el libro («Tu madre», al pie de cada carta: un titulo no se repite,
 * salvo que sea un numero, que cada parte puede empezar por el 1), la que va
 * pegada a una cabecera («Lisboa, 1936»), ni la primera del documento, que es el
 * titulo del libro, ni un «Titulo 2» de Word: ahi el autor ya ha dicho que es un
 * subtitulo, y un libro que los use llenaria la lista de dudas.
 */
export function lineasSueltas(imp: Importacion): number[] {
  const deCabecera = new Set<number>()
  for (const c of imp.cortes) for (let i = c.indice; i <= finDeCabecera(c); i += 1) deCabecera.add(i)
  const sueltas = imp.bloques.flatMap((b, i) => {
    const siguiente = imp.bloques[i + 1]
    const suelta =
      i > 0 &&
      b.tipo === 'parrafo' &&
      siguiente !== undefined &&
      siguiente.tipo !== 'escena' &&
      ![i - 1, i, i + 1].some((x) => deCabecera.has(x)) &&
      pintaDeTitulo(b) &&
      ![imp.bloques[i - 1], siguiente].some((v) => pintaDeTitulo(v) || sinCerrar(v))
    return suelta ? [i] : []
  })
  const veces = new Map<string, number>()
  const textos = sueltas.map((i) => sinTildes(textoDeLinea(imp.bloques[i])))
  for (const t of textos) veces.set(t, (veces.get(t) ?? 0) + 1)
  return sueltas.filter((i, k) => veces.get(textos[k] as string) === 1 || RE_NUMERO_SOLO.test(textoDeLinea(imp.bloques[i])))
}

/** Junta las lineas seguidas del indice. Lo demas se queda como estaba. */
function plegarIndice(lineas: readonly Linea[], delIndice: ReadonlyMap<number, number>): (Linea | LineasDeIndice)[] {
  const piezas: (Linea | LineasDeIndice)[] = []
  let tirada: Linea[] = []
  const cerrar = (): void => {
    if (tirada.length === 0) return
    const cuantas = new Set(tirada.map((l) => delIndice.get(l.indice))).size
    piezas.push({ tipo: 'indice', lineas: tirada, cuantas })
    tirada = []
  }
  for (const l of lineas) {
    if (!l.cabecera && delIndice.has(l.indice)) {
      tirada.push(l)
      continue
    }
    cerrar()
    piezas.push(l)
  }
  cerrar()
  return piezas
}

/**
 * Cuantas dudas de la app caben enteras en la lista, contando todo el libro.
 *
 * Medido con una novela inventada de 22 capitulos y tres cartas en cada uno,
 * cada carta en su pagina: 88 filas de dudas y siete pantallas de lista. Con
 * mas de estas, las de cada capitulo se juntan en una linea, y la lista no pasa
 * de dos pantallas haya las que haya.
 */
const DUDAS_ENTERAS = 6

/**
 * Si la duda es un corte que propuso la app y quito el autor. Esas van siempre
 * enteras: el autor acaba de tocarlo y devolverlo tiene que costar un clic. La
 * app solo propone SIN marcar los saltos de pagina ante una linea que no parece
 * un titulo (ver `propuestaDesdeHtml`).
 */
const laQuitoElAutor = (imp: Importacion, d: Duda): boolean =>
  d.motivo !== 'lineaSuelta' && (d.motivo !== 'saltoDePagina' || pareceTitulo(textoDeLinea(imp.bloques[d.indice])))

/** Las dudas de unas lineas. Las del indice no lo son: ya se sabe lo que son. */
const dudasDe = (piezas: readonly (Linea | LineasDeIndice)[]): Duda[] =>
  piezas.flatMap((p) => (p.tipo === 'linea' && p.duda ? [{ tipo: 'duda', indice: p.indice, motivo: p.duda }] : []))

/** Las pistas de una seccion, en el orden del documento. */
function pistasDe(imp: Importacion, s: Omit<Seccion, 'pistas'>, juntas: boolean): Pista[] {
  const agrupadas = juntas ? dudasDe(s.piezas).filter((d) => !laQuitoElAutor(imp, d)) : []
  return s.piezas.flatMap((p): Pista[] => {
    // Con el texto abierto, el indice ya esta en su sitio.
    if (p.tipo === 'indice') return s.abierta ? [] : [p]
    const k = agrupadas.findIndex((d) => d.indice === p.indice)
    if (k === -1) return dudasDe([p])
    return k === 0 ? [{ tipo: 'dudas', dudas: agrupadas }] : []
  })
}

/** La lista entera: lo de antes del primer capitulo, si hay algo, y los capitulos. */
export function seccionesDe(imp: Importacion, vista: VistaImportacion = vistaImportacion(imp)): Seccion[] {
  const cortes = new Map(imp.cortes.map((c) => [c.indice, c]))
  const sueltas = new Set(lineasSueltas(imp))
  const vacios = new Set(capitulosVacios(imp))
  /** Cada linea del indice, con el corte sin marcar al que pertenece. */
  const delIndice = new Map<number, number>()
  for (const c of imp.cortes) {
    if (!c.esIndice || c.marcado) continue
    for (let i = c.indice; i <= finDeCabecera(c); i += 1) delIndice.set(i, c.indice)
  }

  const seccion = (corte: Corte | null, numero: number, desde: number, hasta: number, parrafos: number): Omit<Seccion, 'pistas'> => {
    const clave = corte?.indice ?? ANTES
    const abierta = imp.abiertos.includes(clave)
    const lineas = imp.bloques.slice(desde, hasta).map((b, k): Linea => {
      const indice = desde + k
      const cabecera = corte !== null && indice >= corte.indice && indice <= finDeCabecera(corte)
      const dudoso = cortes.get(indice)
      const duda = cabecera ? null : (dudoso?.motivo ?? (sueltas.has(indice) ? 'lineaSuelta' : null))
      return { tipo: 'linea', indice, cabecera, cortable: esTexto(b) && !cabecera, duda }
    })
    return { clave, corte, numero, abierta, parrafos, vacia: vacios.has(clave), piezas: plegarIndice(lineas, delIndice) }
  }

  const marcados = imp.cortes.filter((c) => c.marcado)
  // Las laminas que abren un capitulo van ANTES de su cabecera y son suyas.
  const inicios = marcados.map((c, k) => c.indice - (vista.capitulos[k]?.aperturas.length ?? 0))
  const antes = vista.huerfanos.length
  const secciones = [
    ...(antes > 0 ? [seccion(null, 0, 0, antes, vista.huerfanos.filter((b) => b.tipo === 'parrafo').length)] : []),
    ...marcados.map((c, k) =>
      seccion(
        c,
        k + 1,
        inicios[k] as number,
        inicios[k + 1] ?? imp.bloques.length,
        vista.capitulos[k]?.bloques.filter((b) => b.tipo === 'parrafo').length ?? 0,
      ),
    ),
  ]
  const deLaApp = secciones.flatMap((s) => dudasDe(s.piezas)).filter((d) => !laQuitoElAutor(imp, d))
  return secciones.map((s) => ({ ...s, pistas: pistasDe(imp, s, deLaApp.length > DUDAS_ENTERAS) }))
}

/** Un trozo de una linea para citarla en la lista, cortado entre palabras. */
export function recorte(texto: string, largo = 70): string {
  if (texto.length <= largo) return texto
  const corto = texto.slice(0, largo)
  const espacio = corto.lastIndexOf(' ')
  return `${corto.slice(0, espacio > 0 ? espacio : largo).replace(/[\s.,;:]+$/u, '')}…`
}

/** Con que empieza una seccion, para reconocerla plegada. Sin las lineas del indice. */
export function asomo(imp: Importacion, s: Seccion): string {
  const textos = s.piezas.flatMap((p) => (p.tipo === 'linea' ? [textoDeLinea(imp.bloques[p.indice])] : []))
  return recorte(textos.filter(Boolean).slice(0, 4).join(' · '), 140)
}

export interface Encontrada {
  readonly indice: number
  /** La seccion donde esta. */
  readonly seccion: number
  /** `libre` se puede cortar; `corte` ya empieza un capitulo; `titulo` es la segunda linea de su cabecera. */
  readonly estado: 'libre' | 'corte' | 'titulo'
}

/**
 * Las lineas que llevan lo que el autor recuerda del titulo que falta.
 *
 * Las mas CORTAS primero: el autor busca un titulo, y un titulo es la linea mas
 * corta de las que llevan esa palabra. En orden de documento, «Lamparas» salia
 * detras de todos los parrafos donde alguien enciende una.
 *
 * Las del indice escrito a mano no salen: dicen los mismos titulos, son igual
 * de cortas y taparian la linea de verdad.
 */
export function buscarLineas(
  imp: Importacion,
  consulta: string,
  maximo = 6,
): { readonly lineas: readonly Encontrada[]; readonly total: number } {
  const palabras = sinTildes(consulta).split(/\s+/u).filter(Boolean)
  if (palabras.length === 0) return { lineas: [], total: 0 }
  const fuera = new Set<number>()
  const cabeceras = new Map<number, Encontrada['estado']>()
  for (const c of imp.cortes) {
    for (let i = c.indice; i <= finDeCabecera(c); i += 1) {
      if (c.marcado) cabeceras.set(i, i === c.indice ? 'corte' : 'titulo')
      else if (c.esIndice) fuera.add(i)
    }
  }
  const lineas = imp.bloques
    .flatMap((b, indice) => {
      if (fuera.has(indice) && !cabeceras.has(indice)) return []
      const texto = sinTildes(textoDeLinea(b))
      return texto !== '' && palabras.every((p) => texto.includes(p)) ? [{ indice, largo: texto.length }] : []
    })
    .sort((a, b) => a.largo - b.largo || a.indice - b.indice)
  return {
    total: lineas.length,
    lineas: lineas.slice(0, maximo).map(({ indice }) => ({
      indice,
      seccion: seccionDe(imp, indice),
      estado: cabeceras.get(indice) ?? 'libre',
    })),
  }
}

/**
 * Que se puede hacer con el titulo de un corte: devolver al texto la linea
 * siguiente, usarla de titulo, o nada.
 *
 * Usarla solo se ofrece cuando la linea es una etiqueta sola («CAPITULO 3») y la
 * siguiente tiene pinta de titulo: ofrecerlo siempre invitaba a convertir el
 * primer parrafo en titulo de un clic.
 */
export function cambioDeTitulo(imp: Importacion, corte: Corte): 'esTexto' | 'usarSiguiente' | null {
  if (corte.motivo === 'archivo') return null
  if (finDeCabecera(corte) > corte.indice) return 'esTexto'
  const siguiente = imp.bloques[corte.indice + 1]
  const suelta = corte.etiqueta === '' && RE_TITULO.test(corte.titulo)
  return suelta && esTexto(siguiente) && pareceTitulo(textoDeTramos(siguiente.tramos)) ? 'usarSiguiente' : null
}

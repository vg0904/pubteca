/**
 * El estado de la app, como reductor PURO.
 *
 * La interfaz no tiene oraculo: no hay un Python contra el que comparar lo que
 * pasa al pulsar Intro en mitad de un parrafo. Lo que sostiene la calidad es
 * que TODA la logica viva aqui, sin React y sin navegador, y que se pruebe en
 * node. Los componentes solo pintan el estado y despachan acciones.
 *
 * Reglas:
 *   - Nada de reloj ni azar dentro: los ids nuevos y la hora llegan en la
 *     accion. Asi el reductor es determinista y React puede llamarlo dos
 *     veces (StrictMode lo hace) sin efectos raros.
 *   - El foco tambien es estado: despues de partir un parrafo el cursor tiene
 *     que ir al nuevo, y eso se decide aqui y se prueba aqui. El editor solo
 *     lo aplica.
 *   - Deshacer guarda instantaneas del proyecto, que es inmutable, asi que
 *     cuestan poco. Lo que se escribe seguido en el mismo sitio se deshace de
 *     una vez.
 */
import { CONFIG_IMPRESO_POR_DEFECTO, conFuente, normalizarConfig, type ConfigImpreso } from '../core/impreso/config'
import { CONFIG_CUBIERTA_POR_DEFECTO, normalizarCubierta, type Ajuste, type ConfigCubierta, type EstiloId, type PiezaContra, type Punto, type QuePieza } from '../core/impreso/cubierta-config'
import { CONFIG_WEB_POR_DEFECTO, normalizarWeb, type ConfigWeb } from '../core/web/config'
import { nombreSeguro } from '../core/texto'
import { textosLibro } from '../core/textos-libro'
import { etiquetaNumerada, idiomaDeCabeceras } from './etiquetas'
import type { Sitio } from './direccion'
import { reducirImportacion, type AccionImportacion, type Importacion } from './importacion'
import { KINDLE_PROPIO_POR_DEFECTO, type KindlePropio } from './imagen-ajuste'
import {
  datosEnIdioma,
  ENTREGA_KINDLE_POR_DEFECTO,
  versionNecesaria,
  idsDeImagenes,
  textoDeTramos,
  type Bloque,
  type Capitulo,
  type DatosLibro,
  type DondeExtra,
  type EntregaKindle,
  type Extra,
  type Imagen,
  type Proyecto,
  type RolPortada,
  type TipoExtra,
  type Tramo,
} from './modelo'
import { canonicos, igualesTramos, limpiarTexto, longitud, partir, plano, prefijoComun, recortar, sustituir, unir } from './tramos'
import type { PosVerso } from './versos'

export type Pantalla = 'inicio' | 'importar' | 'libro'
export type Seccion = 'capitulos' | 'extras' | 'datos' | 'portada' | 'impreso' | 'cubierta' | 'descargar' | 'web'

/** Lo que se escribe en «Datos del libro» y es texto. */
export type CampoDeDatos = {
  [K in keyof DatosLibro]: string extends DatosLibro[K] ? K : never
}[keyof DatosLibro]

/** El contenedor de una lista de bloques: un capitulo o un extra. */
export type Donde =
  | { readonly tipo: 'capitulo'; readonly id: string }
  | { readonly tipo: 'extra'; readonly id: string }

export type Posicion = number | 'inicio' | 'fin'

/**
 * A donde va el cursor despues de una accion.
 *
 * `objetivo` es el id de un bloque, `titulo:<id del contenedor>` para el
 * titulo, `verso:<id del bloque>:<estrofa>:<verso>` para un verso, o
 * `dato:<campo>` para un campo de «Datos del libro».
 */
export interface Foco {
  readonly objetivo: string
  readonly posicion: Posicion
  /** Cambia en cada peticion: pedir dos veces el mismo sitio tambien mueve el cursor. */
  readonly seq: number
}

export const objetivoTitulo = (id: string): string => `titulo:${id}`
export const objetivoVerso = (bloque: string, p: { estrofa: number; verso: number }): string =>
  `verso:${bloque}:${p.estrofa}:${p.verso}`
/** El ISBN del impreso no es de «Datos del libro»: cada formato lleva el suyo. */
export const OBJETIVO_ISBN = 'isbn-impreso'
export const objetivoDato = (campo: keyof DatosLibro): string => `dato:${campo}`

interface Instantanea {
  readonly proyecto: Proyecto
  readonly seccion: Seccion
  readonly capituloActivo: string | null
  readonly extraActivo: string | null
  /** Que se toco: para devolver ahi el cursor al deshacer. */
  readonly objetivo: string | null
  readonly ahora: number
}

export interface Estado {
  readonly pantalla: Pantalla
  readonly proyecto: Proyecto | null
  /** Los metadatos de las imagenes del proyecto. Los bytes viven en el almacen. */
  readonly imagenes: ReadonlyMap<string, Imagen>
  readonly seccion: Seccion
  readonly capituloActivo: string | null
  readonly extraActivo: string | null
  /** El bloque sobre el que actua la barra de formato. */
  readonly bloqueActivo: string | null
  readonly foco: Foco | null
  readonly importacion: Importacion | null
  /** El id de esa importacion, para su direccion y para guardarla a medias. */
  readonly lista: string | null
  readonly pasado: readonly Instantanea[]
  readonly futuro: readonly Instantanea[]
  /** El grupo de la ultima edicion, para juntar lo que se escribe seguido. */
  readonly ultimoGrupo: string | null
  readonly seq: number
}

/** Cuanto tiempo se juntan las pulsaciones seguidas en un solo «deshacer». */
export const VENTANA_DESHACER = 1500
/** Cuantos pasos se pueden deshacer. */
export const LIMITE_DESHACER = 200

export const ESTADO_INICIAL: Estado = {
  pantalla: 'inicio',
  proyecto: null,
  imagenes: new Map(),
  seccion: 'capitulos',
  capituloActivo: null,
  extraActivo: null,
  bloqueActivo: null,
  foco: null,
  importacion: null,
  lista: null,
  pasado: [],
  futuro: [],
  ultimoGrupo: null,
  seq: 0,
}

export type Accion =
  // ciclo de vida
  /** `idioma` es el del LIBRO, que empieza siendo el de la interfaz. Se cambia en «Datos del libro». */
  | { readonly tipo: 'nuevoProyecto'; readonly id: string; readonly capitulo: string; readonly bloque: string; readonly idioma?: string }
  /** `sitio`: la pantalla en la que estaba, al recargar o volver con «Atras». Sin el, el primer capitulo. */
  | { readonly tipo: 'abrir'; readonly proyecto: Proyecto; readonly imagenes: readonly Imagen[]; readonly sitio?: Sitio }
  /** «Atras» y «Adelante» dentro del mismo libro. Sale tambien de la importacion que hubiera encima. */
  | { readonly tipo: 'mostrar'; readonly sitio: Sitio }
  | { readonly tipo: 'cerrar' }
  | { readonly tipo: 'irA'; readonly seccion: Seccion }
  /** A «Datos del libro», con el cursor en ese campo. */
  | { readonly tipo: 'irADato'; readonly campo: CampoDeDatos }
  /** A «Libro impreso», con el cursor en su ISBN. */
  | { readonly tipo: 'irAIsbn' }
  | { readonly tipo: 'abrirCapitulo'; readonly id: string }
  | { readonly tipo: 'abrirExtra'; readonly id: string }
  | { readonly tipo: 'activarBloque'; readonly bloque: string | null }
  // importar
  | { readonly tipo: 'empezarImportacion'; readonly lista: string; readonly importacion: Importacion }
  | { readonly tipo: 'importacion'; readonly accion: AccionImportacion }
  | { readonly tipo: 'cancelarImportacion' }
  | {
      readonly tipo: 'incorporar'
      /** Para crear el proyecto si se importo desde la pantalla de inicio. */
      readonly idProyecto: string
      /** El de la interfaz: vale para el libro si sus cabeceras no dicen otro. */
      readonly idioma?: string
      readonly capitulos: readonly Capitulo[]
      readonly extras: readonly Extra[]
      readonly imagenes: readonly Imagen[]
      /** El titulo y el autor que traia el manuscrito, ya confirmados. */
      readonly datos?: { readonly titulo: string; readonly autor: string }
    }
  // capitulos
  | { readonly tipo: 'nuevoCapitulo'; readonly id: string; readonly bloque: string; readonly despuesDe?: string }
  | { readonly tipo: 'borrarCapitulo'; readonly id: string }
  | { readonly tipo: 'moverCapitulo'; readonly id: string; readonly a: number }
  | { readonly tipo: 'etiqueta'; readonly capitulo: string; readonly texto: string; readonly ahora: number }
  | { readonly tipo: 'titulo'; readonly donde: Donde; readonly tramos: readonly Tramo[]; readonly ahora: number }
  | { readonly tipo: 'renumerar' }
  // bloques
  | {
      readonly tipo: 'texto'
      readonly donde: Donde
      readonly bloque: string
      readonly tramos: readonly Tramo[]
      readonly ahora: number
      /** Poner o quitar cursiva o negrita: se deshace solo, no con lo escrito. */
      readonly formato?: boolean
    }
  | { readonly tipo: 'partir'; readonly donde: Donde; readonly bloque: string; readonly offset: number; readonly nuevoId: string }
  | { readonly tipo: 'unirConAnterior'; readonly donde: Donde; readonly bloque: string }
  | { readonly tipo: 'unirConSiguiente'; readonly donde: Donde; readonly bloque: string }
  | { readonly tipo: 'insertar'; readonly donde: Donde; readonly indice: number; readonly bloque: Bloque }
  | {
      readonly tipo: 'pegar'
      readonly donde: Donde
      readonly bloque: string
      readonly inicio: number
      readonly fin: number
      /** Lo pegado, ya convertido en parrafos y cambios de escena. */
      readonly bloques: readonly Bloque[]
      readonly nuevoId: string
    }
  /** `nuevoId` es para el parrafo vacio que queda si era el unico bloque: con el
      id del borrado, «Deshacer» ya no sabria distinguirlos. */
  | { readonly tipo: 'borrarBloque'; readonly donde: Donde; readonly bloque: string; readonly nuevoId?: string }
  | { readonly tipo: 'moverBloque'; readonly donde: Donde; readonly bloque: string; readonly delta: -1 | 1 }
  | {
      readonly tipo: 'convertir'
      readonly donde: Donde
      readonly bloque: string
      readonly a: 'parrafo' | 'subtitulo' | 'versos'
      /** Ids para los parrafos que salen al deshacer unos versos en varios. */
      readonly ids: readonly string[]
    }
  | {
      readonly tipo: 'versos'
      readonly donde: Donde
      readonly bloque: string
      readonly estrofas: readonly (readonly Tramo[])[]
      readonly foco?: PosVerso
      readonly ahora: number
    }
  | { readonly tipo: 'salirDeVersos'; readonly donde: Donde; readonly bloque: string; readonly estrofas: readonly (readonly Tramo[])[]; readonly nuevoId: string }
  | {
      readonly tipo: 'ilustracion'
      readonly donde: Donde
      readonly bloque: string
      readonly cambios: { readonly alt?: string; readonly decorativa?: boolean; readonly imagenId?: string }
      readonly ahora: number
    }
  /** La descripcion, si es decorativo, o el poster de un audio o un video. */
  | {
      readonly tipo: 'medio'
      readonly donde: Donde
      readonly bloque: string
      readonly cambios: { readonly alt?: string; readonly decorativa?: boolean; readonly posterId?: string }
      readonly ahora: number
    }
  | { readonly tipo: 'aApertura'; readonly capitulo: string; readonly bloque: string }
  | { readonly tipo: 'deApertura'; readonly capitulo: string; readonly indice: number; readonly nuevoId: string }
  | { readonly tipo: 'quitarApertura'; readonly capitulo: string; readonly indice: number }
  | { readonly tipo: 'aperturaAlt'; readonly capitulo: string; readonly indice: number; readonly alt: string; readonly ahora: number }
  // imagenes, portada y laminas
  | { readonly tipo: 'registrarImagenes'; readonly imagenes: readonly Imagen[] }
  | { readonly tipo: 'sustituirImagen'; readonly viejo: string; readonly nuevo: string }
  | { readonly tipo: 'portada'; readonly cambios: Readonly<Partial<Record<RolPortada, string | null>>> }
  | { readonly tipo: 'anadirLamina'; readonly imagenId: string }
  | { readonly tipo: 'quitarLamina'; readonly indice: number }
  | { readonly tipo: 'moverLamina'; readonly indice: number; readonly delta: -1 | 1 }
  // extras
  | { readonly tipo: 'nuevoExtra'; readonly id: string; readonly clase: TipoExtra; readonly donde: DondeExtra; readonly bloque: string }
  | { readonly tipo: 'borrarExtra'; readonly id: string }
  | { readonly tipo: 'moverExtra'; readonly id: string; readonly delta: -1 | 1 }
  | { readonly tipo: 'dondeExtra'; readonly id: string; readonly donde: DondeExtra }
  // datos del libro
  | { readonly tipo: 'dato'; readonly campo: keyof DatosLibro; readonly valor: string | boolean; readonly ahora: number }
  | { readonly tipo: 'entregaKindle'; readonly cambios: Partial<EntregaKindle>; readonly ahora: number }
  /** Las opciones de la cubierta impresa. */
  | { readonly tipo: 'cubierta'; readonly cambios: Partial<ConfigCubierta>; readonly ahora: number }
  /** Mover a mano una pieza de la portada en un estilo (null: a su sitio). Cada arrastre, un paso de deshacer. */
  | { readonly tipo: 'moverPieza'; readonly estilo: EstiloId; readonly pieza: QuePieza; readonly a: Punto | null; readonly ahora: number }
  /** Mover o cambiar de tamaño una pieza de la contraportada (null: como la pone el estilo). Un paso de deshacer por pieza. */
  | { readonly tipo: 'ajustarContra'; readonly pieza: PiezaContra; readonly a: Ajuste | null; readonly ahora: number }
  /** Las opciones del libro para la web: lo que no se publica y los enlaces. */
  | { readonly tipo: 'web'; readonly cambios: Partial<ConfigWeb>; readonly ahora: number }
  /** Las opciones del libro impreso. Cambiar de letra arrastra su cuerpo recomendado (ver `conFuente`). */
  | { readonly tipo: 'impreso'; readonly cambios: Partial<ConfigImpreso>; readonly ahora: number }
  // El ajuste propio de UNA imagen para Kindle. `cambios` a null lo quita y
  // la imagen vuelve a seguir el ajuste general.
  | {
      readonly tipo: 'kindleDeImagen'
      readonly imagen: string
      readonly cambios: Partial<KindlePropio> | null
      readonly ahora: number
    }
  | { readonly tipo: 'descargado'; readonly uid: string; readonly cuando: number }
  /** `libro`: de cual es. Al terminar una copia larga puede haber otro abierto, y ese no la tiene. */
  | { readonly tipo: 'copiaGuardada'; readonly libro: string; readonly cuando: number }
  // Devolver algo borrado SIN deshacer lo que se hizo despues. Es el «Deshacer»
  // de los avisos: el de la barra deshace lo ultimo, y entre borrar un capitulo
  // y pulsar el boton del aviso el autor ha podido escribir o borrar otro.
  | { readonly tipo: 'devolverCapitulo'; readonly id: string }
  | { readonly tipo: 'devolverExtra'; readonly id: string }
  | { readonly tipo: 'devolverBloque'; readonly donde: Donde; readonly bloque: string }
  | { readonly tipo: 'devolverApertura'; readonly capitulo: string; readonly indice: number; readonly apertura: Capitulo['aperturas'][number] }
  // historia
  | { readonly tipo: 'deshacer' }
  | { readonly tipo: 'rehacer' }

// ---------------------------------------------------------------------------
// Utilidades sobre el proyecto
// ---------------------------------------------------------------------------

const parrafoVacio = (id: string): Bloque => ({ id, tipo: 'parrafo', tramos: [] })

export const esBloqueDeTexto = (
  b: Bloque | undefined,
): b is Extract<Bloque, { tipo: 'parrafo' | 'subtitulo' }> =>
  b !== undefined && (b.tipo === 'parrafo' || b.tipo === 'subtitulo')

/** Si un capitulo tiene algo escrito. Uno vacio se reemplaza al importar. */
export function capituloConTexto(c: Capitulo): boolean {
  if (textoDeTramos(c.titulo).trim() !== '' || c.aperturas.length > 0) return true
  return c.bloques.some((b) =>
    esBloqueDeTexto(b)
      ? textoDeTramos(b.tramos).trim() !== ''
      : b.tipo === 'versos'
        ? b.estrofas.some((e) => e.some((v) => v.texto.trim() !== ''))
        : true,
  )
}

export function proyectoVacio(id: string, capitulo: string, bloque: string, idioma = 'es'): Proyecto {
  return {
    id,
    // Un libro nuevo no tiene medios: el formato minimo. Ver VERSION_PROYECTO.
    version: versionNecesaria({ capitulos: [], extras: [] }),
    datos: datosEnIdioma(idioma),
    capitulos: [{ id: capitulo, etiqueta: etiquetaNumerada(idioma, 1), titulo: [], aperturas: [], bloques: [parrafoVacio(bloque)] }],
    extras: [],
    laminas: [],
    portada: {},
  }
}

function bloquesDe(p: Proyecto, donde: Donde): readonly Bloque[] | undefined {
  return donde.tipo === 'capitulo'
    ? p.capitulos.find((c) => c.id === donde.id)?.bloques
    : p.extras.find((x) => x.id === donde.id)?.bloques
}

function conBloques(p: Proyecto, donde: Donde, f: (bloques: readonly Bloque[]) => readonly Bloque[]): Proyecto {
  if (donde.tipo === 'capitulo') {
    return {
      ...p,
      capitulos: p.capitulos.map((c) => (c.id === donde.id ? { ...c, bloques: f(c.bloques) } : c)),
    }
  }
  return {
    ...p,
    extras: p.extras.map((x) => (x.id === donde.id ? { ...x, bloques: f(x.bloques) } : x)),
  }
}

function conCapitulo(p: Proyecto, id: string, f: (c: Capitulo) => Capitulo): Proyecto {
  return { ...p, capitulos: p.capitulos.map((c) => (c.id === id ? f(c) : c)) }
}

/** Donde esta un bloque, en todo el proyecto. Los ids son unicos en el proyecto. */
export function buscarBloque(
  p: Proyecto,
  id: string,
): { donde: Donde; indice: number; bloque: Bloque } | null {
  for (const c of p.capitulos) {
    const i = c.bloques.findIndex((b) => b.id === id)
    if (i !== -1) return { donde: { tipo: 'capitulo', id: c.id }, indice: i, bloque: c.bloques[i] as Bloque }
  }
  for (const x of p.extras) {
    const i = x.bloques.findIndex((b) => b.id === id)
    if (i !== -1) return { donde: { tipo: 'extra', id: x.id }, indice: i, bloque: x.bloques[i] as Bloque }
  }
  return null
}

/** El texto plano de lo que senala un objetivo de foco, para colocar el cursor al deshacer. */
function textoDeObjetivo(p: Proyecto, objetivo: string): string | null {
  if (objetivo.startsWith('titulo:')) {
    const id = objetivo.slice('titulo:'.length)
    const c = p.capitulos.find((x) => x.id === id) ?? p.extras.find((x) => x.id === id)
    return c ? textoDeTramos(c.titulo) : null
  }
  if (objetivo.startsWith('dato:')) {
    const v = p.datos[objetivo.slice('dato:'.length) as keyof DatosLibro]
    return typeof v === 'string' ? v : null
  }
  const b = buscarBloque(p, objetivo)?.bloque
  if (!b) return null
  return esBloqueDeTexto(b) ? textoDeTramos(b.tramos) : ''
}

const RE_NUMERADA = /^(cap[ií]tulo|cap\.|chapter)(\s+)(\p{Nd}+)$/iu

/**
 * Pone en orden los numeros de las etiquetas «Capitulo N». Solo toca las que
 * son exactamente eso: «Prologo», «Interludio» o una etiqueta con letra se
 * quedan como estan, y no cuentan.
 */
export function renumerar(capitulos: readonly Capitulo[]): Capitulo[] {
  let n = 0
  return capitulos.map((c) => {
    const m = RE_NUMERADA.exec(c.etiqueta)
    if (!m) return c
    n += 1
    const etiqueta = `${m[1]}${m[2]}${n}`
    return etiqueta === c.etiqueta ? c : { ...c, etiqueta }
  })
}

/** Si al reordenar los «Capitulo N» se quedaron fuera de orden. */
export function numeracionDesordenada(capitulos: readonly Capitulo[]): boolean {
  return renumerar(capitulos).some((c, i) => c !== capitulos[i])
}

/** La etiqueta de un capitulo nuevo: el siguiente numero, si el libro numera. */
export function etiquetaSiguiente(capitulos: readonly Capitulo[], idioma = 'es'): string {
  if (capitulos.length === 0) return etiquetaNumerada(idioma, 1)
  let max = 0
  let palabra = ''
  for (const c of capitulos) {
    const m = RE_NUMERADA.exec(c.etiqueta)
    if (m) {
      max = Math.max(max, Number.parseInt(m[3] as string, 10))
      palabra = `${m[1]}${m[2]}`
    }
  }
  return palabra ? `${palabra}${max + 1}` : ''
}

/**
 * El nombre de archivo de cada extra.
 *
 * El motor ENRUTA los extras por el nombre y los ORDENA por el nombre, asi que
 * el nombre no es un detalle:
 *   - lleva el numero de orden delante, o «Sobre el autor» saldria antes que
 *     «Agradecimientos» solo por el alfabeto;
 *   - no puede contener «dedicatoria» ni «epigrafe», o una pagina titulada
 *     «Epigrafes y citas» se convertiria en el epigrafe del libro.
 */
export function nombresDeExtras(extras: readonly Extra[]): Extra[] {
  let inicio = 0
  let final = 0
  return extras.map((x) => {
    if (x.tipo === 'dedicatoria' || x.tipo === 'epigrafe') {
      const nombreArchivo = x.tipo
      return x.nombreArchivo === nombreArchivo && x.donde === 'inicio' ? x : { ...x, donde: 'inicio', nombreArchivo }
    }
    const n = x.donde === 'inicio' ? ++inicio : ++final
    const slug =
      nombreSeguro(textoDeTramos(x.titulo))
        .replace(/\./g, '')
        .replace(/dedicatoria|epigrafe/g, 'pagina')
        .replace(/^-+|-+$/g, '') || 'pagina'
    const nombreArchivo = `${String(n).padStart(2, '0')}-${slug === 'archivo' ? 'pagina' : slug}`
    return x.nombreArchivo === nombreArchivo ? x : { ...x, nombreArchivo }
  })
}

/** Los extras en el orden en que salen en el libro: inicio, luego final. */
export function ordenarExtras(extras: readonly Extra[]): Extra[] {
  const peso = (x: Extra): number => (x.tipo === 'dedicatoria' ? 0 : x.tipo === 'epigrafe' ? 1 : x.donde === 'inicio' ? 2 : 3)
  return [...extras].map((x, i) => ({ x, i })).sort((a, b) => peso(a.x) - peso(b.x) || a.i - b.i).map((e) => e.x)
}

function conExtras(p: Proyecto, extras: readonly Extra[]): Proyecto {
  return { ...p, extras: nombresDeExtras(ordenarExtras(extras)) }
}

/** Una verso del modelo: un tramo con el texto limpio y las marcas canonicas. */
function versoCanonico(v: Tramo): Tramo {
  return {
    texto: limpiarTexto(v.texto),
    marcas: (['cursiva', 'negrita'] as const).filter((m) => v.marcas.includes(m)),
  }
}

/** Unos tramos convertidos en UN verso: se conserva el enfasis si es uniforme. */
function comoVerso(tramos: readonly Tramo[]): Tramo {
  const t = canonicos(tramos)
  const primeras = t[0]?.marcas ?? []
  const uniforme = t.every((x) => x.marcas.length === primeras.length && x.marcas.every((m) => primeras.includes(m)))
  return { texto: plano(t), marcas: uniforme ? [...primeras] : [] }
}

// ---------------------------------------------------------------------------
// El reductor
// ---------------------------------------------------------------------------

function pedirFoco(e: Estado, objetivo: string, posicion: Posicion): Pick<Estado, 'foco' | 'seq'> {
  return { foco: { objetivo, posicion, seq: e.seq + 1 }, seq: e.seq + 1 }
}

interface Opciones {
  /** Las ediciones con el mismo grupo dentro de la ventana se deshacen juntas. */
  readonly grupo?: string
  readonly ahora?: number
  /** Que se toco, para devolver ahi el cursor al deshacer. */
  readonly objetivo?: string | null
}

/** Aplica un cambio al proyecto guardando la instantanea para deshacer. */
function cambiar(e: Estado, proyecto: Proyecto, o: Opciones = {}): Estado {
  if (!e.proyecto || proyecto === e.proyecto) return e
  const grupo = o.grupo ?? null
  const ahora = o.ahora ?? 0
  const tope = e.pasado[e.pasado.length - 1]
  const juntar =
    grupo !== null && e.ultimoGrupo === grupo && tope !== undefined && ahora - tope.ahora < VENTANA_DESHACER
  const pasado = juntar
    ? e.pasado
    : [
        ...e.pasado,
        {
          proyecto: e.proyecto,
          seccion: e.seccion,
          capituloActivo: e.capituloActivo,
          extraActivo: e.extraActivo,
          objetivo: o.objetivo ?? null,
          ahora,
        },
      ].slice(-LIMITE_DESHACER)
  return { ...e, proyecto, pasado, futuro: [], ultimoGrupo: grupo }
}

/**
 * Lo que NO se deshace: son hechos del mundo, no ediciones. Deshacer una
 * errata no puede olvidar que el libro ya se descargo o que hay copia.
 */
function conservarHechos(restaurado: Proyecto, actual: Proyecto): Proyecto {
  return { ...restaurado, ultimaCopia: actual.ultimaCopia, descargado: actual.descargado }
}

function viajar(e: Estado, desde: 'pasado' | 'futuro'): Estado {
  const pila = e[desde]
  const snap = pila[pila.length - 1]
  if (!snap || !e.proyecto) return e
  const actual: Instantanea = {
    proyecto: e.proyecto,
    seccion: e.seccion,
    capituloActivo: e.capituloActivo,
    extraActivo: e.extraActivo,
    objetivo: snap.objetivo,
    ahora: snap.ahora,
  }
  const proyecto = conservarHechos(snap.proyecto, e.proyecto)
  let foco: Pick<Estado, 'foco' | 'seq'> = { foco: null, seq: e.seq }
  if (snap.objetivo) {
    const antes = textoDeObjetivo(e.proyecto, snap.objetivo)
    const despues = textoDeObjetivo(proyecto, snap.objetivo)
    if (despues !== null) foco = pedirFoco(e, snap.objetivo, prefijoComun(antes ?? '', despues))
  }
  const otra = desde === 'pasado' ? 'futuro' : 'pasado'
  return {
    ...e,
    proyecto,
    seccion: snap.seccion,
    capituloActivo: snap.capituloActivo,
    extraActivo: snap.extraActivo,
    [desde]: pila.slice(0, -1),
    [otra]: [...e[otra], actual],
    ultimoGrupo: null,
    ...foco,
  }
}

/**
 * Una lista del proyecto con lo borrado otra vez en su sitio, o null si no hay
 * nada que devolver (ya esta, o no se borro en esta sesion).
 *
 * Lo borrado se saca de la historia, asi que el aviso solo tiene que recordar
 * un id. El sitio es detras de su vecino de antes que siga estando, y detras
 * tambien de los que se devolvieron primero: al borrar el 3 y luego el 4, la
 * foto donde esta el 4 ya no tiene al 3, y hay que mirar una mas vieja para
 * saber que el 3 iba delante.
 */
function conDevuelto<T extends { readonly id: string }>(
  e: Estado,
  id: string,
  listaDe: (p: Proyecto) => readonly T[] | undefined,
): { readonly lista: readonly T[]; readonly foto: readonly T[] } | null {
  const ahora = e.proyecto ? listaDe(e.proyecto) : undefined
  if (!ahora || ahora.some((x) => x.id === id)) return null
  const fotos = e.pasado
    .map((s) => listaDe(s.proyecto) ?? [])
    .filter((l) => l.some((x) => x.id === id))
    .reverse()
  const foto = fotos[0]
  if (!foto) return null
  const i = foto.findIndex((x) => x.id === id)
  const estan = new Set(ahora.map((x) => x.id))
  const previo = foto.slice(0, i).findLast((x) => estan.has(x.id))
  const ibaDelante = (otro: string): boolean => {
    for (const l of fotos) {
      const j = l.findIndex((x) => x.id === otro)
      if (j !== -1) return j < l.findIndex((x) => x.id === id)
    }
    return false
  }
  let sitio = previo ? ahora.findIndex((x) => x.id === previo.id) + 1 : 0
  while (sitio < ahora.length && ibaDelante((ahora[sitio] as T).id)) sitio++
  return { lista: [...ahora.slice(0, sitio), foto[i] as T, ...ahora.slice(sitio)], foto }
}

/** Abre el proyecto en el editor, con la historia limpia. */
function abrirEn(e: Estado, proyecto: Proyecto, imagenes: ReadonlyMap<string, Imagen>): Estado {
  return {
    ...e,
    pantalla: 'libro',
    proyecto,
    imagenes,
    seccion: 'capitulos',
    capituloActivo: proyecto.capitulos[0]?.id ?? null,
    extraActivo: null,
    bloqueActivo: null,
    importacion: null,
    lista: null,
    pasado: [],
    futuro: [],
    ultimoGrupo: null,
  }
}

/** Lleva a una pantalla del libro. Si su capitulo ya no esta, se queda en el que hubiera. */
function enSitio(e: Estado, { seccion, parte }: Sitio): Estado {
  const p = e.proyecto
  return {
    ...e,
    pantalla: 'libro',
    importacion: null,
    lista: null,
    seccion,
    capituloActivo: seccion === 'capitulos' && p?.capitulos.some((c) => c.id === parte) ? parte : e.capituloActivo,
    extraActivo: seccion !== 'extras' ? e.extraActivo : p?.extras.some((x) => x.id === parte) ? parte : null,
    bloqueActivo: null,
  }
}

export function reducir(e: Estado, a: Accion): Estado {
  const p = e.proyecto

  switch (a.tipo) {
    // -- ciclo de vida -----------------------------------------------------
    case 'nuevoProyecto': {
      const nuevo = abrirEn(e, proyectoVacio(a.id, a.capitulo, a.bloque, a.idioma), new Map())
      // Entrada directa a un capitulo vacio con el cursor puesto: los datos
      // del libro no se piden al empezar, tienen su pantalla y la barra los pide.
      return { ...nuevo, ...pedirFoco(e, objetivoTitulo(a.capitulo), 'inicio') }
    }
    case 'abrir': {
      const abierto = abrirEn(e, a.proyecto, new Map(a.imagenes.map((i) => [i.id, i])))
      return a.sitio ? enSitio(abierto, a.sitio) : abierto
    }
    case 'mostrar':
      return p ? enSitio(e, a.sitio) : e
    case 'cerrar':
      return { ...ESTADO_INICIAL, seq: e.seq }
    case 'irA':
      return { ...e, seccion: a.seccion, bloqueActivo: null }
    case 'irADato':
      return p ? { ...e, seccion: 'datos', bloqueActivo: null, ...pedirFoco(e, objetivoDato(a.campo), 'fin') } : e
    case 'irAIsbn':
      return p ? { ...e, seccion: 'impreso', bloqueActivo: null, ...pedirFoco(e, OBJETIVO_ISBN, 'fin') } : e
    case 'abrirCapitulo':
      return p?.capitulos.some((c) => c.id === a.id)
        ? { ...e, seccion: 'capitulos', capituloActivo: a.id, bloqueActivo: null }
        : e
    case 'abrirExtra':
      return p?.extras.some((x) => x.id === a.id)
        ? { ...e, seccion: 'extras', extraActivo: a.id, bloqueActivo: null }
        : e
    case 'activarBloque':
      return e.bloqueActivo === a.bloque ? e : { ...e, bloqueActivo: a.bloque }

    // -- importar ----------------------------------------------------------
    case 'empezarImportacion':
      // Al importar mas capitulos en un libro con sus datos puestos, no se pregunta
      // por ellos: lo que hay lo escribio el autor.
      return { ...e, pantalla: 'importar', lista: a.lista, importacion: p && (p.datos.titulo.trim() || p.datos.autor.trim()) ? { ...a.importacion, datos: null } : a.importacion }
    case 'importacion':
      return e.importacion ? { ...e, importacion: reducirImportacion(e.importacion, a.accion) } : e
    case 'cancelarImportacion':
      return { ...e, pantalla: p ? 'libro' : 'inicio', importacion: null, lista: null }
    case 'incorporar': {
      const imagenes = new Map(e.imagenes)
      for (const i of a.imagenes) imagenes.set(i.id, i)
      const primero = a.capitulos[0]?.id ?? null
      const conDatos = (d: DatosLibro): DatosLibro =>
        a.datos ? { ...d, titulo: limpiarTexto(a.datos.titulo) || d.titulo, autor: limpiarTexto(a.datos.autor) || d.autor } : d
      if (!p) {
        const base = proyectoVacio(a.idProyecto, '', '', idiomaDeCabeceras(a.capitulos, a.idioma ?? 'es'))
        const nuevo = conExtras({ ...base, datos: conDatos(base.datos), capitulos: [...a.capitulos] }, a.extras)
        return { ...abrirEn(e, nuevo, imagenes), capituloActivo: primero }
      }
      // Si el libro solo tiene capitulos vacios (el «Libro nuevo» recien
      // creado), lo importado los reemplaza en vez de quedar detras.
      const capitulos = p.capitulos.some(capituloConTexto) ? [...p.capitulos, ...a.capitulos] : [...a.capitulos]
      const hayDedicatoria = p.extras.some((x) => x.tipo === 'dedicatoria')
      const hayEpigrafe = p.extras.some((x) => x.tipo === 'epigrafe')
      const extras = [
        ...p.extras,
        ...a.extras.filter(
          (x) => !(x.tipo === 'dedicatoria' && hayDedicatoria) && !(x.tipo === 'epigrafe' && hayEpigrafe),
        ),
      ]
      const tras = cambiar(e, conExtras({ ...p, datos: conDatos(p.datos), capitulos }, extras))
      return {
        ...tras,
        pantalla: 'libro',
        importacion: null,
        lista: null,
        imagenes,
        seccion: 'capitulos',
        capituloActivo: primero ?? e.capituloActivo,
        ultimoGrupo: null,
      }
    }
    case 'registrarImagenes': {
      const imagenes = new Map(e.imagenes)
      for (const i of a.imagenes) imagenes.set(i.id, i)
      return { ...e, imagenes }
    }
  }

  // Todo lo que sigue edita un proyecto abierto.
  if (!p) return e

  switch (a.tipo) {
    // -- capitulos ---------------------------------------------------------
    case 'nuevoCapitulo': {
      const nuevo: Capitulo = {
        id: a.id,
        etiqueta: etiquetaSiguiente(p.capitulos, p.datos.idioma),
        titulo: [],
        aperturas: [],
        bloques: [parrafoVacio(a.bloque)],
      }
      const i = a.despuesDe ? p.capitulos.findIndex((c) => c.id === a.despuesDe) : -1
      const capitulos = [...p.capitulos]
      capitulos.splice(i === -1 ? capitulos.length : i + 1, 0, nuevo)
      return {
        ...cambiar(e, { ...p, capitulos }),
        seccion: 'capitulos',
        capituloActivo: a.id,
        ...pedirFoco(e, objetivoTitulo(a.id), 'inicio'),
      }
    }
    case 'borrarCapitulo': {
      const i = p.capitulos.findIndex((c) => c.id === a.id)
      if (i === -1) return e
      const capitulos = p.capitulos.filter((c) => c.id !== a.id)
      const vecino = capitulos[Math.min(i, capitulos.length - 1)]?.id ?? null
      return {
        ...cambiar(e, { ...p, capitulos }),
        capituloActivo: e.capituloActivo === a.id ? vecino : e.capituloActivo,
      }
    }
    case 'devolverCapitulo': {
      const r = conDevuelto(e, a.id, (x) => x.capitulos)
      if (!r) return e
      // Se va a el, como al deshacer desde la barra: que se vea que ha vuelto.
      return { ...cambiar(e, { ...p, capitulos: r.lista }), seccion: 'capitulos', capituloActivo: a.id, bloqueActivo: null }
    }
    case 'moverCapitulo': {
      const i = p.capitulos.findIndex((c) => c.id === a.id)
      if (i === -1) return e
      const destino = Math.max(0, Math.min(a.a, p.capitulos.length - 1))
      if (destino === i) return e
      const capitulos = [...p.capitulos]
      const [c] = capitulos.splice(i, 1)
      capitulos.splice(destino, 0, c as Capitulo)
      return cambiar(e, { ...p, capitulos })
    }
    case 'etiqueta': {
      const texto = limpiarTexto(a.texto)
      return cambiar(e, conCapitulo(p, a.capitulo, (c) => ({ ...c, etiqueta: texto })), {
        grupo: `etiqueta:${a.capitulo}`,
        ahora: a.ahora,
      })
    }
    case 'titulo': {
      const tramos = canonicos(a.tramos)
      const objetivo = objetivoTitulo(a.donde.id)
      const o = { grupo: objetivo, ahora: a.ahora, objetivo }
      if (a.donde.tipo === 'capitulo') {
        return cambiar(e, conCapitulo(p, a.donde.id, (c) => ({ ...c, titulo: tramos })), o)
      }
      const id = a.donde.id
      return cambiar(e, conExtras(p, p.extras.map((x) => (x.id === id ? { ...x, titulo: tramos } : x))), o)
    }
    case 'renumerar':
      return cambiar(e, { ...p, capitulos: renumerar(p.capitulos) })

    // -- bloques -----------------------------------------------------------
    case 'texto': {
      const tramos = canonicos(a.tramos)
      const actual = buscarBloque(p, a.bloque)?.bloque
      if (esBloqueDeTexto(actual) && igualesTramos(actual.tramos, tramos)) return e
      return cambiar(
        e,
        conBloques(p, a.donde, (bs) =>
          bs.map((b) => (b.id === a.bloque && esBloqueDeTexto(b) ? { ...b, tramos } : b)),
        ),
        a.formato
          ? { objetivo: a.bloque }
          : { grupo: `texto:${a.bloque}`, ahora: a.ahora, objetivo: a.bloque },
      )
    }

    case 'partir': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      if (!bs || !esBloqueDeTexto(b)) return e
      const [antes, despues] = partir(b.tramos, a.offset)
      // Intro al final de un subtitulo sigue en un parrafo: lo que viene detras
      // de un subtitulo es texto, no otro subtitulo.
      const tipo = b.tipo === 'subtitulo' && despues.length === 0 ? 'parrafo' : b.tipo
      const nuevo: Bloque = { id: a.nuevoId, tipo, tramos: despues }
      const lista = [...bs]
      lista.splice(i, 1, { ...b, tramos: antes }, nuevo)
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: a.bloque }),
        bloqueActivo: a.nuevoId,
        ...pedirFoco(e, a.nuevoId, 'inicio'),
      }
    }

    case 'unirConAnterior': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      if (!bs || !b || i === -1) return e
      if (i === 0) {
        // Al principio del capitulo: se sube al titulo, sin borrar nada.
        return { ...e, ...pedirFoco(e, objetivoTitulo(a.donde.id), 'fin') }
      }
      const previo = bs[i - 1] as Bloque
      const vacio = !esBloqueDeTexto(b) || longitud(b.tramos) === 0
      if (esBloqueDeTexto(previo) && esBloqueDeTexto(b)) {
        const lista = [...bs]
        lista.splice(i - 1, 2, { ...previo, tramos: unir(previo.tramos, b.tramos) })
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: previo.id }),
          bloqueActivo: previo.id,
          ...pedirFoco(e, previo.id, longitud(previo.tramos)),
        }
      }
      if (previo.tipo === 'escena') {
        // Borrar justo detras de un cambio de escena lo quita: es la tecla
        // que el autor espera, y se puede deshacer.
        const lista = bs.filter((x) => x.id !== previo.id)
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: b.id }),
          ...pedirFoco(e, b.id, 'inicio'),
        }
      }
      // Detras de una ilustracion o de unos versos: un parrafo vacio se va, y
      // uno con texto deja el cursor en el bloque de antes. Una ilustracion
      // NUNCA se borra con la tecla de borrar: perderla por un descuido es caro.
      if (vacio && esBloqueDeTexto(b)) {
        const lista = bs.filter((x) => x.id !== b.id)
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista)),
          bloqueActivo: previo.id,
          ...pedirFoco(e, previo.id, 'fin'),
        }
      }
      return { ...e, bloqueActivo: previo.id, ...pedirFoco(e, previo.id, 'fin') }
    }

    case 'unirConSiguiente': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      const siguiente = bs?.[i + 1]
      if (!bs || !esBloqueDeTexto(b) || !siguiente) return e
      if (esBloqueDeTexto(siguiente)) {
        const lista = [...bs]
        lista.splice(i, 2, { ...b, tramos: unir(b.tramos, siguiente.tramos) })
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: b.id }),
          ...pedirFoco(e, b.id, longitud(b.tramos)),
        }
      }
      if (siguiente.tipo === 'escena') {
        return {
          ...cambiar(e, conBloques(p, a.donde, (l) => l.filter((x) => x.id !== siguiente.id)), { objetivo: b.id }),
          ...pedirFoco(e, b.id, longitud(b.tramos)),
        }
      }
      return e
    }

    case 'insertar': {
      const bs = bloquesDe(p, a.donde)
      if (!bs) return e
      const lista = [...bs]
      lista.splice(Math.max(0, Math.min(a.indice, lista.length)), 0, a.bloque)
      const objetivo = a.bloque.tipo === 'versos' ? objetivoVerso(a.bloque.id, { estrofa: 0, verso: 0 }) : a.bloque.id
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista)),
        bloqueActivo: a.bloque.id,
        ...pedirFoco(e, objetivo, 'inicio'),
      }
    }

    case 'pegar': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      if (!bs || !esBloqueDeTexto(b) || a.bloques.length === 0) return e
      const pegado = [...a.bloques]
      const primero = pegado[0] as Bloque
      // Un solo parrafo: se pega dentro, sin partir nada.
      if (pegado.length === 1 && primero.tipo === 'parrafo') {
        const tramos = sustituir(b.tramos, a.inicio, a.fin, primero.tramos)
        const lista = bs.map((x) => (x.id === b.id ? { ...b, tramos } : x))
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: b.id }),
          ...pedirFoco(e, b.id, Math.min(a.inicio, a.fin) + longitud(canonicos(primero.tramos))),
        }
      }
      // Varios: lo de antes del cursor se queda con el primer parrafo pegado,
      // y lo de despues se va con el ultimo.
      const total = longitud(b.tramos)
      let antes = recortar(b.tramos, 0, a.inicio)
      const despues = recortar(b.tramos, a.fin, total)
      if (primero.tipo === 'parrafo') {
        antes = unir(antes, canonicos(primero.tramos))
        pegado.shift()
      }
      const ultimo = pegado[pegado.length - 1]
      let cola: Bloque = { id: a.nuevoId, tipo: 'parrafo', tramos: despues }
      let offset = 0
      if (ultimo && ultimo.tipo === 'parrafo') {
        pegado.pop()
        const t = canonicos(ultimo.tramos)
        cola = { id: a.nuevoId, tipo: 'parrafo', tramos: unir(t, despues) }
        offset = longitud(t)
      }
      const lista = [...bs]
      lista.splice(i, 1, { ...b, tramos: antes }, ...pegado, cola)
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista), { objetivo: b.id }),
        bloqueActivo: cola.id,
        ...pedirFoco(e, cola.id, offset),
      }
    }

    case 'borrarBloque': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      if (!bs || i === -1) return e
      let lista = bs.filter((b) => b.id !== a.bloque)
      // Nunca se queda sin donde escribir: un capitulo sin bloques no tiene
      // cursor posible.
      if (lista.length === 0) {
        if (esBloqueDeTexto(bs[0]) && longitud(bs[0].tramos) === 0) return e
        const id = a.nuevoId ?? a.bloque
        lista = [parrafoVacio(id)]
        return {
          ...cambiar(e, conBloques(p, a.donde, () => lista)),
          bloqueActivo: id,
          ...pedirFoco(e, id, 'inicio'),
        }
      }
      const vecino = lista[Math.max(0, i - 1)] as Bloque
      const objetivo = vecino.tipo === 'versos' ? objetivoVerso(vecino.id, ultimoVerso(vecino)) : vecino.id
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista)),
        bloqueActivo: vecino.id,
        ...pedirFoco(e, objetivo, i === 0 ? 'inicio' : 'fin'),
      }
    }

    case 'devolverBloque': {
      const r = conDevuelto(e, a.bloque, (x) => bloquesDe(x, a.donde))
      if (!r) return e
      // El parrafo vacio que se puso para no dejar el capitulo sin cursor ya
      // sobra; uno que el autor tenia de antes, o en el que ha escrito, no.
      const relleno = bloquesDe(p, a.donde)?.length === 1 ? bloquesDe(p, a.donde)?.[0] : undefined
      const sobra =
        esBloqueDeTexto(relleno) && longitud(relleno.tramos) === 0 && !r.foto.some((b) => b.id === relleno.id)
      const lista = sobra ? r.lista.filter((b) => b.id !== relleno.id) : r.lista
      const b = lista.find((x) => x.id === a.bloque) as Bloque
      const objetivo = b.tipo === 'versos' ? objetivoVerso(b.id, ultimoVerso(b)) : b.id
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista)),
        ...(a.donde.tipo === 'capitulo'
          ? { seccion: 'capitulos' as const, capituloActivo: a.donde.id }
          : { seccion: 'extras' as const, extraActivo: a.donde.id }),
        bloqueActivo: b.id,
        ...pedirFoco(e, objetivo, 'fin'),
      }
    }

    case 'moverBloque': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const j = i + a.delta
      if (!bs || i === -1 || j < 0 || j >= bs.length) return e
      const lista = [...bs]
      ;[lista[i], lista[j]] = [lista[j] as Bloque, lista[i] as Bloque]
      return cambiar(e, conBloques(p, a.donde, () => lista))
    }

    case 'convertir': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      if (!bs || !b) return e
      let nuevos: Bloque[]
      if (esBloqueDeTexto(b)) {
        if (a.a === 'versos') {
          nuevos = [{ id: b.id, tipo: 'versos', estrofas: [[comoVerso(b.tramos)]] }]
        } else if (a.a !== b.tipo) {
          nuevos = [{ id: b.id, tipo: a.a, tramos: b.tramos }]
        } else {
          return e
        }
      } else if (b.tipo === 'versos' && a.a !== 'versos') {
        // Cada verso pasa a ser un parrafo: no se pierde ni una linea.
        const versos = b.estrofas.flat().filter((v) => v.texto.trim() !== '')
        const tipo = a.a
        nuevos = (versos.length > 0 ? versos : [{ texto: '', marcas: [] }]).map((v, k) => ({
          id: k === 0 ? b.id : (a.ids[k - 1] ?? `${b.id}-${k}`),
          tipo,
          tramos: canonicos([v]),
        }))
      } else {
        return e
      }
      const lista = [...bs]
      lista.splice(i, 1, ...nuevos)
      const objetivo =
        a.a === 'versos' ? objetivoVerso(b.id, { estrofa: 0, verso: 0 }) : b.id
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista)),
        ...pedirFoco(e, objetivo, 'fin'),
      }
    }

    case 'versos': {
      const estrofas = a.estrofas.map((x) => x.map(versoCanonico))
      const siguiente = cambiar(
        e,
        conBloques(p, a.donde, (bs) =>
          bs.map((b) => (b.id === a.bloque && b.tipo === 'versos' ? { ...b, estrofas } : b)),
        ),
        // Las teclas que cambian la forma (Intro, borrar) no se juntan con lo
        // que se escribe: cada una se deshace por separado.
        a.foco ? { objetivo: a.bloque } : { grupo: `versos:${a.bloque}`, ahora: a.ahora, objetivo: a.bloque },
      )
      return a.foco
        ? { ...siguiente, ...pedirFoco(e, objetivoVerso(a.bloque, a.foco), a.foco.offset) }
        : siguiente
    }

    case 'salirDeVersos': {
      const bs = bloquesDe(p, a.donde)
      const i = bs?.findIndex((b) => b.id === a.bloque) ?? -1
      const b = bs?.[i]
      if (!bs || !b || b.tipo !== 'versos') return e
      const lista = [...bs]
      lista.splice(i, 1, { ...b, estrofas: a.estrofas.map((x) => x.map(versoCanonico)) }, parrafoVacio(a.nuevoId))
      return {
        ...cambiar(e, conBloques(p, a.donde, () => lista)),
        bloqueActivo: a.nuevoId,
        ...pedirFoco(e, a.nuevoId, 'inicio'),
      }
    }

    case 'ilustracion': {
      const c = a.cambios
      const cambios = {
        ...(c.alt !== undefined ? { alt: limpiarTexto(c.alt) } : {}),
        ...(c.decorativa !== undefined ? { decorativa: c.decorativa } : {}),
        ...(c.imagenId !== undefined ? { imagenId: c.imagenId } : {}),
      }
      return cambiar(
        e,
        conBloques(p, a.donde, (bs) =>
          bs.map((b) => (b.id === a.bloque && b.tipo === 'ilustracion' ? { ...b, ...cambios } : b)),
        ),
        c.alt !== undefined && c.imagenId === undefined ? { grupo: `alt:${a.bloque}`, ahora: a.ahora } : {},
      )
    }

    case 'medio': {
      const c = a.cambios
      const comun = {
        ...(c.alt !== undefined ? { alt: limpiarTexto(c.alt) } : {}),
        ...(c.decorativa !== undefined ? { decorativa: c.decorativa } : {}),
      }
      return cambiar(
        e,
        conBloques(p, a.donde, (bs) =>
          bs.map((b) =>
            b.id !== a.bloque
              ? b
              : b.tipo === 'video'
                ? { ...b, ...comun, ...(c.posterId !== undefined ? { posterId: c.posterId } : {}) }
                : b.tipo === 'audio'
                  ? { ...b, ...comun }
                  : b,
          ),
        ),
        // Escribir la descripcion letra a letra es UN paso de deshacer, como
        // en una ilustracion.
        c.alt !== undefined && c.posterId === undefined ? { grupo: `alt:${a.bloque}`, ahora: a.ahora } : {},
      )
    }

    case 'aApertura': {
      const cap = p.capitulos.find((c) => c.id === a.capitulo)
      const b = cap?.bloques.find((x) => x.id === a.bloque)
      if (!cap || !b || b.tipo !== 'ilustracion') return e
      return cambiar(
        e,
        conCapitulo(p, a.capitulo, (c) => ({
          ...c,
          aperturas: [...c.aperturas, { imagenId: b.imagenId, alt: b.alt }],
          bloques: c.bloques.length > 1 ? c.bloques.filter((x) => x.id !== b.id) : [parrafoVacio(b.id)],
        })),
      )
    }
    case 'deApertura': {
      const cap = p.capitulos.find((c) => c.id === a.capitulo)
      const ap = cap?.aperturas[a.indice]
      if (!cap || !ap) return e
      const bloque: Bloque = { id: a.nuevoId, tipo: 'ilustracion', imagenId: ap.imagenId, alt: ap.alt, decorativa: false }
      return cambiar(
        e,
        conCapitulo(p, a.capitulo, (c) => ({
          ...c,
          aperturas: c.aperturas.filter((_, k) => k !== a.indice),
          bloques: [bloque, ...c.bloques],
        })),
      )
    }
    case 'quitarApertura':
      return cambiar(
        e,
        conCapitulo(p, a.capitulo, (c) => ({ ...c, aperturas: c.aperturas.filter((_, k) => k !== a.indice) })),
      )
    case 'devolverApertura': {
      const cap = p.capitulos.find((c) => c.id === a.capitulo)
      if (!cap || cap.aperturas.some((x) => x.imagenId === a.apertura.imagenId)) return e
      return {
        ...cambiar(
          e,
          conCapitulo(p, a.capitulo, (c) => ({
            ...c,
            aperturas: [...c.aperturas.slice(0, a.indice), a.apertura, ...c.aperturas.slice(a.indice)],
          })),
        ),
        seccion: 'capitulos',
        capituloActivo: a.capitulo,
      }
    }
    case 'aperturaAlt': {
      const alt = limpiarTexto(a.alt)
      return cambiar(
        e,
        conCapitulo(p, a.capitulo, (c) => ({
          ...c,
          aperturas: c.aperturas.map((x, k) => (k === a.indice ? { ...x, alt } : x)),
        })),
        { grupo: `apertura:${a.capitulo}:${a.indice}`, ahora: a.ahora },
      )
    }

    // -- portada y laminas ---------------------------------------------------
    case 'portada': {
      const portada: Partial<Record<RolPortada, string>> = { ...p.portada }
      for (const [rol, id] of Object.entries(a.cambios) as [RolPortada, string | null][]) {
        if (id === null) delete portada[rol]
        else portada[rol] = id
      }
      // Sin logo no hay version blanca que valga.
      if (!portada.logo) delete portada.logoBlanco
      if (!portada.sello) delete portada.selloBlanco
      if (!portada.isotipo) delete portada.isotipoBlanco
      return cambiar(e, { ...p, portada })
    }
    /**
     * Cambia una imagen por otra en TODO el proyecto.
     *
     * Es lo que aplica el ajuste de una imagen (recortarla, reducirla): sale
     * una imagen nueva, con su id, y aqui se apunta a ella en todos los sitios
     * donde se usaba la vieja. Los bytes de la vieja siguen en el almacen, asi
     * que «Deshacer» la devuelve entera; la limpieza de imagenes huerfanas se
     * las lleva la proxima vez que se abre el libro, cuando ya no hay historial.
     *
     * Vale para TODOS los papeles de una vez (ilustracion, apertura, lamina,
     * portada) a proposito: el autor arreglo ESA imagen, y si la estaba usando
     * en dos sitios espera verla arreglada en los dos.
     */
    case 'sustituirImagen': {
      // Sin esto, sustituir una imagen que el libro ya no usa devolveria un
      // proyecto nuevo igual al anterior y gastaria un paso de deshacer.
      if (a.viejo === a.nuevo || !idsDeImagenes(p).has(a.viejo)) return e
      const cambiarId = (id: string): string => (id === a.viejo ? a.nuevo : id)
      const enBloques = (bloques: readonly Bloque[]): readonly Bloque[] =>
        bloques.map((b) =>
          b.tipo === 'ilustracion' && b.imagenId === a.viejo
            ? { ...b, imagenId: a.nuevo }
            : b.tipo === 'video' && b.posterId === a.viejo
              ? { ...b, posterId: a.nuevo }
              : b,
        )
      const portada: Partial<Record<RolPortada, string>> = {}
      for (const [rol, id] of Object.entries(p.portada) as [RolPortada, string][]) portada[rol] = cambiarId(id)
      // El ajuste propio de Kindle va POR ID DE IMAGEN, asi que tambien se
      // muda: ajustar una imagen a la que el autor le habia dado uno lo perdia
      // en silencio, y dejaba la entrada vieja apuntando a un id que ya no
      // existe. Si la nueva ya trae el suyo, manda el suyo.
      const propios = p.kindlePorImagen
      const mudado = propios?.[a.viejo]
      let kindlePorImagen = propios
      if (propios && mudado !== undefined) {
        kindlePorImagen = { ...propios, [a.nuevo]: propios[a.nuevo] ?? mudado }
        delete (kindlePorImagen as Record<string, KindlePropio>)[a.viejo]
      }
      return cambiar(e, {
        ...p,
        capitulos: p.capitulos.map((c) => ({
          ...c,
          aperturas: c.aperturas.map((x) => (x.imagenId === a.viejo ? { ...x, imagenId: a.nuevo } : x)),
          bloques: enBloques(c.bloques),
        })),
        extras: p.extras.map((x) => ({ ...x, bloques: enBloques(x.bloques) })),
        laminas: p.laminas.map(cambiarId),
        portada,
        ...(kindlePorImagen ? { kindlePorImagen } : {}),
      })
    }
    case 'anadirLamina':
      return p.laminas.includes(a.imagenId) ? e : cambiar(e, { ...p, laminas: [...p.laminas, a.imagenId] })
    case 'quitarLamina':
      return cambiar(e, { ...p, laminas: p.laminas.filter((_, k) => k !== a.indice) })
    case 'moverLamina': {
      const j = a.indice + a.delta
      if (j < 0 || j >= p.laminas.length || !p.laminas[a.indice]) return e
      const laminas = [...p.laminas]
      ;[laminas[a.indice], laminas[j]] = [laminas[j] as string, laminas[a.indice] as string]
      return cambiar(e, { ...p, laminas })
    }

    // -- extras --------------------------------------------------------------
    case 'nuevoExtra': {
      // Solo puede haber UNA dedicatoria y UN epigrafe: el motor los encuentra
      // por el nombre del archivo, y el segundo pisaria al primero.
      if ((a.clase === 'dedicatoria' || a.clase === 'epigrafe') && p.extras.some((x) => x.tipo === a.clase)) {
        const existente = p.extras.find((x) => x.tipo === a.clase) as Extra
        return { ...e, seccion: 'extras', extraActivo: existente.id }
      }
      const extra: Extra = {
        id: a.id,
        donde: a.clase === 'conTitulo' ? a.donde : 'inicio',
        tipo: a.clase,
        titulo: [],
        bloques: [parrafoVacio(a.bloque)],
        nombreArchivo: '',
      }
      return {
        ...cambiar(e, conExtras(p, [...p.extras, extra])),
        seccion: 'extras',
        extraActivo: a.id,
        ...pedirFoco(e, a.clase === 'conTitulo' ? objetivoTitulo(a.id) : a.bloque, 'inicio'),
      }
    }
    case 'borrarExtra': {
      const i = p.extras.findIndex((x) => x.id === a.id)
      if (i === -1) return e
      const extras = p.extras.filter((x) => x.id !== a.id)
      return {
        ...cambiar(e, conExtras(p, extras)),
        extraActivo: e.extraActivo === a.id ? (extras[Math.min(i, extras.length - 1)]?.id ?? null) : e.extraActivo,
      }
    }
    case 'devolverExtra': {
      const r = conDevuelto(e, a.id, (x) => x.extras)
      const x = r?.lista.find((y) => y.id === a.id)
      // Si entretanto se creo otra dedicatoria (u otro epigrafe), no caben dos.
      if (!r || !x || (x.tipo !== 'conTitulo' && p.extras.some((y) => y.tipo === x.tipo))) return e
      return { ...cambiar(e, conExtras(p, r.lista)), seccion: 'extras', extraActivo: a.id, bloqueActivo: null }
    }
    case 'moverExtra': {
      const i = p.extras.findIndex((x) => x.id === a.id)
      const x = p.extras[i]
      const j = i + a.delta
      const otro = p.extras[j]
      // Solo se mueve dentro de su grupo: la dedicatoria y el epigrafe van en
      // su sitio fijo, y una pagina del final no pasa al principio por moverla.
      if (!x || !otro || x.tipo !== 'conTitulo' || otro.tipo !== 'conTitulo' || otro.donde !== x.donde) return e
      const extras = [...p.extras]
      ;[extras[i], extras[j]] = [otro, x]
      return cambiar(e, conExtras(p, extras))
    }
    case 'dondeExtra':
      return cambiar(
        e,
        conExtras(p, p.extras.map((x) => (x.id === a.id && x.tipo === 'conTitulo' ? { ...x, donde: a.donde } : x))),
      )

    // -- datos ----------------------------------------------------------------
    case 'entregaKindle': {
      const antes = p.kindle ?? ENTREGA_KINDLE_POR_DEFECTO
      const kindle: EntregaKindle = { ...antes, ...a.cambios }
      if (kindle.comprimir === antes.comprimir && kindle.calidad === antes.calidad && kindle.grises === antes.grises) {
        return e
      }
      // Mover el deslizador se deshace de una vez, como escribir: cada pixel
      // de recorrido no puede ser un paso de deshacer.
      return cambiar(e, { ...p, kindle }, { grupo: 'entregaKindle', ahora: a.ahora })
    }
    case 'impreso': {
      const antes = p.impreso ?? CONFIG_IMPRESO_POR_DEFECTO
      const { fuente, ...resto } = a.cambios
      const conLetra = fuente !== undefined && fuente !== antes.fuente ? conFuente(antes, fuente) : antes
      const impreso = normalizarConfig({ ...conLetra, ...resto })
      // Nada cambia: ni un paso de deshacer, ni un `impreso` que antes no estaba.
      if (JSON.stringify(impreso) === JSON.stringify(antes)) return e
      // Como el deslizador de Kindle: arrastrar el cuerpo es un solo paso.
      const grupo = `impreso:${Object.keys(a.cambios).sort().join(',')}`
      return cambiar(e, { ...p, impreso }, { grupo, ahora: a.ahora })
    }
    case 'web': {
      const antes = p.web ?? CONFIG_WEB_POR_DEFECTO
      const web = normalizarWeb({ ...antes, ...a.cambios })
      // Como el impreso: lo que no cambia nada no crea un `web` ni un paso de deshacer.
      if (JSON.stringify(web) === JSON.stringify(antes)) return e
      // Escribir un enlace se deshace de una vez, como escribir en el texto.
      return cambiar(e, { ...p, web }, { grupo: `web:${Object.keys(a.cambios).sort().join(',')}`, ahora: a.ahora })
    }
    case 'cubierta': {
      const antes = p.cubierta ?? CONFIG_CUBIERTA_POR_DEFECTO
      const cubierta = normalizarCubierta({ ...antes, ...a.cambios, tintas: { ...antes.tintas, ...(a.cambios.tintas ?? {}) } })
      if (JSON.stringify(cubierta) === JSON.stringify(antes)) return e
      return cambiar(e, { ...p, cubierta }, { grupo: `cubierta:${Object.keys(a.cambios).sort().join(',')}`, ahora: a.ahora })
    }
    case 'moverPieza': {
      const antes = p.cubierta ?? CONFIG_CUBIERTA_POR_DEFECTO
      const delEstilo: Partial<Record<QuePieza, Punto>> = { ...antes.mover[a.estilo] }
      if (a.a) delEstilo[a.pieza] = a.a
      else delete delEstilo[a.pieza]
      const cubierta = normalizarCubierta({ ...antes, mover: { ...antes.mover, [a.estilo]: delEstilo } })
      if (JSON.stringify(cubierta) === JSON.stringify(antes)) return e
      return cambiar(e, { ...p, cubierta }, { grupo: `moverPieza:${a.estilo}:${a.pieza}`, ahora: a.ahora })
    }
    case 'ajustarContra': {
      const antes = p.cubierta ?? CONFIG_CUBIERTA_POR_DEFECTO
      const contra: Partial<Record<PiezaContra, Ajuste>> = { ...antes.contra }
      if (a.a) contra[a.pieza] = a.a
      else delete contra[a.pieza]
      const cubierta = normalizarCubierta({ ...antes, contra })
      if (JSON.stringify(cubierta) === JSON.stringify(antes)) return e
      return cambiar(e, { ...p, cubierta }, { grupo: `ajustarContra:${a.pieza}`, ahora: a.ahora })
    }
    case 'kindleDeImagen': {
      const propios = { ...(p.kindlePorImagen ?? {}) }
      const antes = propios[a.imagen]
      if (a.cambios === null) {
        if (antes === undefined) return e
        delete propios[a.imagen]
      } else {
        const nuevo: KindlePropio = { ...KINDLE_PROPIO_POR_DEFECTO, ...antes, ...a.cambios }
        if (antes && antes.calidad === nuevo.calidad && antes.grises === nuevo.grises && antes.ladoLargo === nuevo.ladoLargo) {
          return e
        }
        propios[a.imagen] = nuevo
      }
      // Como el deslizador de la entrega general: el recorrido entero es un
      // solo paso de deshacer, y cada imagen el suyo.
      return cambiar(e, { ...p, kindlePorImagen: propios }, { grupo: `kindleDeImagen:${a.imagen}`, ahora: a.ahora })
    }
    case 'dato': {
      // libro.txt es de una linea por clave: un salto de linea en la
      // descripcion partiria el archivo.
      const valor = typeof a.valor === 'string' ? limpiarTexto(a.valor) : a.valor
      const actual = p.datos[a.campo]
      if (typeof actual !== typeof valor || actual === valor) return e
      let datos: DatosLibro = { ...p.datos, [a.campo]: valor }
      // La linea de derechos que se propone va en el idioma del libro. Si el
      // autor no la ha tocado, cambia con el idioma; si la escribio el, no.
      if (a.campo === 'idioma' && typeof valor === 'string' && p.datos.derechos === textosLibro(p.datos.idioma).derechosPorDefecto) {
        datos = { ...datos, derechos: textosLibro(valor).derechosPorDefecto }
      }
      return cambiar(e, { ...p, datos }, { grupo: `dato:${a.campo}`, objetivo: objetivoDato(a.campo), ahora: a.ahora })
    }
    case 'descargado':
      return {
        ...e,
        proyecto: { ...p, descargado: { uid: a.uid, titulo: p.datos.titulo, autor: p.datos.autor, cuando: a.cuando } },
      }
    case 'copiaGuardada':
      return a.libro === p.id ? { ...e, proyecto: { ...p, ultimaCopia: a.cuando } } : e

    // -- historia ---------------------------------------------------------------
    case 'deshacer':
      return viajar(e, 'pasado')
    case 'rehacer':
      return viajar(e, 'futuro')
  }
  return e
}

/** El ultimo verso de un bloque de versos, para dejar ahi el cursor. */
function ultimoVerso(b: Extract<Bloque, { tipo: 'versos' }>): { estrofa: number; verso: number } {
  const estrofa = Math.max(0, b.estrofas.length - 1)
  return { estrofa, verso: Math.max(0, (b.estrofas[estrofa]?.length ?? 1) - 1) }
}

// ---------------------------------------------------------------------------
// Selectores
// ---------------------------------------------------------------------------

export function capituloActual(e: Estado): Capitulo | null {
  return e.proyecto?.capitulos.find((c) => c.id === e.capituloActivo) ?? null
}

export function extraActual(e: Estado): Extra | null {
  return e.proyecto?.extras.find((x) => x.id === e.extraActivo) ?? null
}

/**
 * Lo que queda al pulsar «Deshacer» en un aviso, o null si ya no hay nada que
 * deshacer. Puede ser mas de una accion: «Arreglarlas todas» toca varias
 * imagenes, y su boton tiene que devolverlas todas.
 */
export function trasAviso(e: Estado, acciones: readonly Accion[]): Estado | null {
  const r = acciones.reduce(reducir, e)
  return r === e ? null : r
}

export const puedeDeshacer = (e: Estado): boolean => e.pasado.length > 0
export const puedeRehacer = (e: Estado): boolean => e.futuro.length > 0

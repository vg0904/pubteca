/**
 * Orquestacion. Port de generar_epub.py 958-1005 (Libro.construir).
 *
 * Es el unico sitio donde se decide el orden de construccion y las diferencias
 * entre las dos tiendas. No toca el disco ni el DOM: recibe un Proyecto y
 * devuelve los bytes de los dos EPUB.
 */
import { leerConfig } from './config'
import { cssLibro } from './css'
import { buscarFuentes, type Fuente } from './fuentes'
import { identificador } from './identificador'
import type { Registro } from './imagenes'
import { Libro, type Pagina } from './libro'
import { Diagnosticos } from './mensajes'
import { ncx } from './ncx'
import { marcaDeTiempo, opf } from './opf'
import { crc32 } from './crc32'
import { esFicha, type Archivo, type Proyecto } from './proyecto'
import { nombreSeguro } from './texto'
import {
  CONTAINER,
  OPCIONES_APPLE,
  escribirEpub,
  escribirEpubSegmentado,
  esEntradaHueco,
  tamanoDe,
  unirSegmentos,
  type EntradaSegmentada,
  type EntradaZip,
  type Segmento,
} from './zip'

export type Tienda = 'Kindle' | 'AppleBooks'

export interface Resultado {
  readonly tienda: Tienda
  readonly nombreArchivo: string
  /**
   * El EPUB en orden: bytes ya escritos y un hueco donde va cada audio o
   * video (ver `escribirZipSegmentado`). Sin medios, un solo trozo.
   */
  readonly segmentos: readonly Segmento[]
  /** Lo que pesa el EPUB entero, medios incluidos. */
  readonly tamano: number
  /**
   * El EPUB entero en memoria, si el motor tiene todos sus bytes: siempre que
   * el libro no tenga medios, o que se los pasen con sus bytes (Node, los
   * tests). Con medios que solo conoce por su `Ficha` (el navegador), null: el
   * archivo lo arma quien llama con los segmentos, sin copiar los videos.
   */
  readonly bytes: Uint8Array | null
  readonly imagenes: readonly Registro[]
}

export interface Construccion {
  readonly resultados: readonly Resultado[]
  readonly laminas: number
  readonly uid: string
  readonly libro: Libro
  readonly fuentes: readonly Fuente[]
  readonly diagnosticos: Diagnosticos
  /**
   * Motivo por el que NO se genero nada, o null si se genero.
   *
   * DIVERGENCIA: el Python, sin ningun capitulo valido, emite el error y
   * GENERA IGUAL un EPUB sin cuerpo, que ninguna tienda acepta. Aqui se
   * bloquea: mas vale no dar archivo que dar uno roto.
   */
  readonly bloqueado: string | null
}

export interface OpcionesConstruir {
  /** Se inyecta: el core no lee el reloj, o los golden tests no son reproducibles. */
  readonly ahora: Date
}

/** Las partes de un libro, en el orden en que se arman. */
export type ParteArmada = 'portada' | 'laminas' | 'portadilla' | 'derechos' | 'extrasInicio' | 'capitulos' | 'extrasFinal' | 'contraportada'

export interface Armado {
  readonly portadaImg: Registro | null
  readonly laminas: number
  /** Que paginas puso cada parte. El libro web las recoloca (`web/construir.ts`). */
  readonly paginas: Readonly<Record<ParteArmada, readonly Pagina[]>>
}

/**
 * Arma el libro, parte a parte. El orden es inamovible: es el orden del libro,
 * y esta en un solo sitio para los EPUB y para el libro web.
 */
export function armar(libro: Libro): Armado {
  const paginas = {} as Record<ParteArmada, readonly Pagina[]>
  const poner = <T>(parte: ParteArmada, hacer: () => T): T => {
    const desde = libro.paginas.length
    const r = hacer()
    paginas[parte] = libro.paginas.slice(desde)
    return r
  }
  const portadaImg = poner('portada', () => libro.portada())
  const laminas = poner('laminas', () => libro.laminasColor())
  poner('portadilla', () => libro.portadilla())
  poner('derechos', () => libro.derechos())
  poner('extrasInicio', () => libro.extras('inicio'))
  poner('capitulos', () => libro.capitulos())
  poner('extrasFinal', () => libro.extras('final'))
  poner('contraportada', () => libro.contraportada())
  return { portadaImg, laminas, paginas }
}

export function construir(proyecto: Proyecto, opciones: OpcionesConstruir): Construccion {
  const dg = new Diagnosticos()
  const cfg = leerConfig(proyecto.libroTxt, dg)
  const fuentes = buscarFuentes(proyecto.fuentes, dg)
  const libro = new Libro(proyecto, cfg, dg, opciones.ahora.getFullYear())

  const { portadaImg, laminas } = armar(libro)

  // Imagenes huerfanas: estan en ilustraciones/ pero nadie las marco.
  //
  // DIVERGENCIA: el Python compara por STEM en minusculas cruzando carpetas, asi
  // que un ilustraciones/logo.png sin marcar queda tapado por el portada/logo.png
  // que si entro, y el aviso no sale. El sintoma es la AUSENCIA de un aviso, que
  // es dificilisimo de detectar. Aqui se compara por ruta.
  const rutasUsadas = new Set([...libro.imagenes.usadas.values()].map((u) => u.origen.ruta))
  for (const [, p] of libro.imagenes.disponibles) {
    if (!rutasUsadas.has(p.ruta)) {
      dg.aviso(
        `ilustraciones/${p.nombre}: no está marcada en ningún capítulo, así que no entró al libro.`,
      )
    }
  }

  if (libro.imagenes.sinDescripcion.length > 0) {
    dg.nota(
      'Ilustraciones sin descripción (la leen los lectores de pantalla): ' +
        libro.imagenes.sinDescripcion.join('; '),
    )
  }

  // Audio y video: lo que no entro, lo que no tiene descripcion, y que Kindle
  // no los recibe. Ninguno de estos mensajes sale en un libro sin medios.
  const medioUsado = new Set([...libro.medios.usados.values()].map((u) => u.origen.ruta))
  for (const [, p] of libro.medios.disponibles) {
    if (!medioUsado.has(p.ruta)) {
      dg.aviso(`medios/${p.nombre}: no está marcado en ningún capítulo, así que no entró al libro.`)
    }
  }
  if (libro.medios.sinDescripcion.length > 0) {
    dg.nota(
      'Audio y video sin descripción (la leen los lectores de pantalla): ' +
        libro.medios.sinDescripcion.join('; '),
    )
  }
  const { videos, audios } = libro.medios.cuenta()
  if (videos + audios > 0) {
    const partes = [
      ...(videos > 0 ? [`${videos} ${videos === 1 ? 'video' : 'videos'}`] : []),
      ...(audios > 0 ? [`${audios} ${audios === 1 ? 'audio' : 'audios'}`] : []),
    ]
    dg.nota(
      `${partes.join(' y ')} solo van en el EPUB de Apple Books: KDP no acepta libros con audio ni video, ` +
        'así que el de Kindle sale sin ellos.',
    )
  }

  const hayCapitulos = libro.resumenCaps.length > 0
  if (!hayCapitulos) {
    return {
      resultados: [],
      laminas,
      uid: '',
      libro,
      fuentes,
      diagnosticos: dg,
      bloqueado:
        'El libro no tiene ningún capítulo con texto, así que no se puede generar un EPUB válido.',
    }
  }

  const uid = identificador(cfg.titulo, cfg.autor, cfg.isbn)
  const base = nombreSeguro(cfg.titulo).replaceAll('-', '_') || 'libro'
  const ahora = marcaDeTiempo(opciones.ahora)
  const todasConAlt = libro.imagenes.sinDescripcion.length === 0

  // Apple Books: Baskerville del sistema mas la fuente incluida de respaldo.
  // Kindle: SIN fuente, el lector usa la suya. Asi el archivo pesa menos y
  // baja la tarifa de entrega.
  const medios = [...libro.medios.usados.values()]
  const cssApple = cssLibro(fuentes, (cfg.fuente ?? '').trim(), medios.length > 0)
  const cssKindle = cssLibro([], '')

  const resultados: Resultado[] = []
  for (const [tienda, esApple] of [
    ['Kindle', false],
    ['AppleBooks', true],
  ] as const) {
    const paginas: Pagina[] = libro.paginas.filter(
      (p) => (esApple ? !p.soloKindle : p.seccion !== 'portada' && !p.soloApple),
    )
    const imgs = [...libro.imagenes.usadas.values()].filter(
      (u) => esApple || (u !== portadaImg && !u.soloApple),
    )

    const archivos: EntradaSegmentada[] = [{ ruta: 'META-INF/container.xml', datos: utf8(CONTAINER) }]
    if (esApple && fuentes.length > 0) {
      archivos.push({
        ruta: 'META-INF/com.apple.ibooks.display-options.xml',
        datos: utf8(OPCIONES_APPLE),
      })
    }

    archivos.push(
      {
        ruta: 'OEBPS/content.opf',
        datos: utf8(
          opf({
            cfg,
            idioma: libro.idioma,
            paginas,
            imagenes: imgs,
            fuentes,
            portadaImg,
            conPortada: esApple,
            uid,
            inicioLectura: libro.inicioLectura,
            todasConAlt,
            ahora,
            ...(esApple && medios.length > 0 ? { medios } : {}),
          }),
        ),
      },
      { ruta: 'OEBPS/toc.ncx', datos: utf8(ncx(libro.indice, cfg.titulo, libro.idioma, uid)) },
      {
        ruta: 'OEBPS/texto/nav.xhtml',
        datos: utf8(libro.nav(esApple && portadaImg !== null, esApple)),
      },
      { ruta: 'OEBPS/estilos/estilo.css', datos: utf8(esApple ? cssApple : cssKindle) },
    )

    for (const p of paginas) {
      archivos.push({
        ruta: `OEBPS/${p.href}`,
        datos: utf8(esApple ? p.contenido : (p.contenidoKindle ?? p.contenido)),
      })
    }
    for (const u of imgs) {
      archivos.push({ ruta: `OEBPS/${u.href}`, datos: u.origen.bytes })
    }
    if (esApple) {
      // Los audios y videos van como HUECO: el motor solo pone su cabecera.
      for (const m of medios) {
        const o = m.origen
        archivos.push({
          ruta: `OEBPS/${m.href}`,
          hueco: esFicha(o)
            ? { medio: o.ruta, tamano: o.tamano, crc32: o.crc32 }
            : { medio: o.ruta, tamano: o.bytes.length, crc32: crc32(o.bytes) },
        })
      }
      for (const f of fuentes) {
        archivos.push({ ruta: `OEBPS/${f.href}`, datos: f.origen.bytes })
      }
    }

    comprobarReferencias(archivos, dg, tienda)

    // Sin medios, el zip de siempre (y los golden tests lo fijan). Con medios,
    // en segmentos; y si el motor tiene sus bytes, tambien el archivo entero.
    let segmentos: Segmento[]
    let bytes: Uint8Array | null
    if (archivos.some(esEntradaHueco)) {
      segmentos = escribirEpubSegmentado(archivos, opciones.ahora)
      const conBytes = new Map(medios.flatMap((m) => (esFicha(m.origen) ? [] : [[m.origen.ruta, m.origen] as const])))
      bytes =
        conBytes.size === medios.length ? unirSegmentos(segmentos, (r) => (conBytes.get(r) as Archivo).bytes) : null
    } else {
      bytes = escribirEpub(archivos as EntradaZip[], opciones.ahora)
      segmentos = [bytes]
    }

    resultados.push({
      tienda,
      nombreArchivo: `${base}_${tienda}.epub`,
      segmentos,
      tamano: tamanoDe(segmentos),
      bytes,
      imagenes: imgs,
    })
  }

  return { resultados, laminas, uid, libro, fuentes, diagnosticos: dg, bloqueado: null }
}

function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s)
}

/**
 * Comprueba que ninguna pagina incluida referencie un recurso que no esta en
 * el paquete de su tienda.
 *
 * DIVERGENCIA que tapa un agujero real: `registrar` devuelve el registro
 * cacheado sin actualizar sus banderas, asi que si el autor usa portada/logo.png
 * TAMBIEN como ilustracion de un capitulo, el registro se queda con soloApple y
 * en Kindle la imagen se excluye del ZIP mientras la pagina que la muestra si
 * entra: un recurso ausente, y EPUBCheck lo rechaza. En la interfaz grafica va
 * a ser MAS facil caer en eso, porque reutilizar una imagen sera un clic.
 */
function comprobarReferencias(
  archivos: readonly EntradaSegmentada[],
  dg: Diagnosticos,
  tienda: Tienda,
): void {
  const presentes = new Set(archivos.map((a) => a.ruta.replace(/^OEBPS\//u, '')))
  const faltan = new Set<string>()
  const decodificador = new TextDecoder('utf-8')
  // Se escanea lo que REALMENTE se empaqueta para esta tienda, no el cuerpo de
  // Apple: la portadilla de Kindle lleva el titulo como texto y no referencia
  // ningun logo, asi que mirar el cuerpo equivocado da falsos positivos.
  //
  // Se mira todo `src` y todo `poster`, no solo los de <img>: un video trae
  // su archivo y su poster, y un audio su archivo.
  for (const a of archivos) {
    if (!a.ruta.endsWith('.xhtml') || esEntradaHueco(a)) continue
    for (const m of decodificador.decode(a.datos).matchAll(/\b(?:src|poster)="\.\.\/([^"]+)"/gu)) {
      const ruta = m[1] as string
      if (!presentes.has(ruta)) faltan.add(ruta)
    }
  }
  for (const ruta of faltan) {
    dg.error(
      `${ruta}: una página del EPUB de ${tienda} la muestra, pero el archivo no entró al paquete. ` +
        `Suele pasar al usar la misma imagen como logo y como ilustración.`,
    )
  }
}

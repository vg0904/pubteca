/**
 * Ensamblado del libro. Port de generar_epub.py 600-822 (clase Libro).
 *
 * Es el modulo que fija los nombres de archivo, los ids, los epub:type y el
 * orden de las paginas. Cada regla de aqui se compara contra la salida real
 * del Python en el golden test.
 */
import { CONFIG_DEFAULT, anio as calcularAnio, si, type Config } from './config'
import { Imagenes, type Registro } from './imagenes'
import { giradaPorExif } from './imagen-inspeccion'
import { Medios } from './medios'
import type { Diagnosticos } from './mensajes'
import { nav, type EntradaIndice } from './nav'
import { RE_SEPARADOR_TITULO, RE_TITULO, parsear, type Bloque } from './parser'
import { ilustracionSeguida, paginaImagen, xhtml } from './plantillas'
import { buscarEn, type Archivo, type Proyecto } from './proyecto'
import { secuencia, type ResolverMedio, type Tramo } from './secuencia'
import { enLinea, esc, nombreSeguro, ordenarNatural, textoPlano, valorDigitos } from './texto'
import { textosLibro, type TextosLibro } from './textos-libro'

export type Seccion = 'portada' | 'inicio' | 'capitulos' | 'final'

export interface Pagina {
  readonly id: string
  readonly href: string
  readonly seccion: Seccion
  readonly contenido: string
  /**
   * Solo cuando la version de Kindle necesita un cuerpo distinto: la
   * portadilla, y las paginas con audio o video (Kindle las recibe sin ellos).
   */
  readonly contenidoKindle?: string
  /** La pagina solo tenia audio o video: en Kindle no existe. */
  readonly soloApple?: boolean
  /**
   * En Apple Books esto va dentro de la pagina del audio que esta sonando, y
   * esta pagina no existe. Ver `seccionConTitulo`.
   */
  readonly soloKindle?: boolean
}

export interface ResumenCapitulo {
  readonly archivo: string
  readonly titulo: string
  readonly parrafos: number
  readonly ilustraciones: number
  readonly videos: number
  readonly audios: number
}

/**
 * Una unidad del libro tal como la escribio el autor (un capitulo, una pagina
 * extra) y las paginas en que el EPUB la partio: un capitulo con ilustraciones
 * son varias, porque cada dibujo va en la suya.
 *
 * El EPUB no lo necesita. El libro web si (`web/construir.ts`): en una pagina
 * web el capitulo se lee de corrido, asi que vuelve a juntarlas.
 */
export interface SeccionLibro {
  /** El nombre base de sus archivos: `cap01`, `extra-agradecimientos`. */
  readonly base: string
  readonly clase: 'capitulo' | 'extra' | 'dedicatoria' | 'epigrafe'
  /** Como sale en el indice: «Capitulo 1: La luz que no tocaba». */
  readonly titulo: string
  /** El archivo del que salio: `capitulos/cap01.md`, `extras/dedicatoria.md`. */
  readonly origen: string
  readonly paginas: readonly Pagina[]
}

export const EXT_TEXTO = ['.md', '.txt', '.markdown']
export const EXT_EXTRA = ['.md', '.txt']
export const EXT_IMG = ['.png', '.jpg', '.jpeg']

export class Libro {
  readonly cfg: Config
  readonly idioma: string
  /** Lo que el libro dice por su cuenta («Indice», «Edicion digital»...), en su idioma. */
  readonly t: TextosLibro
  readonly imagenes: Imagenes
  /** Audio y video, de `medios/`. Solo van en el EPUB de Apple Books. */
  readonly medios: Medios
  readonly paginas: Pagina[] = []
  readonly indice: EntradaIndice[] = []
  readonly resumenCaps: ResumenCapitulo[] = []
  /** Los extras y los capitulos, en el orden del libro, con sus paginas. */
  readonly secciones: SeccionLibro[] = []
  inicioLectura: string | null = null

  private readonly proyecto: Proyecto
  private readonly dg: Diagnosticos
  private readonly anioActual: number

  constructor(proyecto: Proyecto, cfg: Config, dg: Diagnosticos, anioActual: number) {
    this.proyecto = proyecto
    this.cfg = cfg
    this.dg = dg
    this.anioActual = anioActual
    this.idioma = cfg.idioma || 'es'
    this.t = textosLibro(this.idioma)
    this.imagenes = new Imagenes(proyecto.ilustraciones, dg)
    this.medios = new Medios(proyecto.medios ?? [], dg)
  }

  // -- utilidades ----------------------------------------------------------

  private agregar(
    nombre: string,
    titulo: string,
    cuerpo: string,
    seccion: Seccion,
    claseBody = '',
    cuerpoKindle?: string,
    // La portadilla a pagina completa es una IMAGEN en Apple Books y TEXTO en
    // Kindle, asi que cada uno necesita su clase de body. Sin esto, el body de
    // Kindle salia con `pagina-imagen` y su titulo se quedaba sin margenes.
    claseBodyKindle = claseBody,
    solo: Pick<Pagina, 'soloApple' | 'soloKindle'> = {},
  ): string {
    const href = `texto/${nombre}.xhtml`
    const pagina: Pagina = {
      id: `p-${nombre}`,
      href,
      seccion,
      contenido: xhtml(titulo, cuerpo, this.idioma, claseBody),
      ...(cuerpoKindle === undefined
        ? {}
        : { contenidoKindle: xhtml(titulo, cuerpoKindle, this.idioma, claseBodyKindle) }),
      ...solo,
    }
    this.paginas.push(pagina)
    return href
  }

  private paginaDeIlustracion(
    nombre: string,
    img: Registro,
    alt: string,
    titulo: string,
    seccion: Seccion,
    solo: Pick<Pagina, 'soloKindle'> = {},
  ): string {
    return this.agregar(nombre, titulo, paginaImagen(img.href, alt), seccion, 'pagina-imagen', undefined, undefined, solo)
  }

  anio(): string {
    return calcularAnio(this.cfg, this.anioActual)
  }

  /** El alt de una ilustracion, anotando las que se quedaron sin descripcion. */
  private alt(alt: string, nombre: string, donde: string): string {
    if (alt) return alt
    this.imagenes.sinDescripcion.push(`${donde} → ${nombre}`)
    return this.t.ilustracion
  }

  // -- partes del libro ----------------------------------------------------

  portada(): Registro | null {
    const p = buscarEn(this.proyecto.portada, 'portada', EXT_IMG)
    if (p === undefined) {
      this.dg.aviso(
        'No encontré portada/portada.png ni .jpg. El EPUB de Apple Books saldrá sin portada interna.',
      )
      return null
    }
    const img = this.imagenes.registrar(p, `portada/${p.nombre}`, { rol: 'portada' })
    if (img) {
      this.agregar(
        'portada',
        this.t.portada,
        paginaImagen(img.href, this.t.portadaDe(this.cfg.titulo), 'portada'),
        'portada',
        'pagina-imagen',
      )
    }
    return img
  }

  laminasColor(): number {
    const claves = [...this.imagenes.disponibles.keys()]
      .filter((k) => /^color-\p{Nd}+$/u.test(k))
      .map((k) => ({ k, n: valorDigitos(k.slice(k.indexOf('-') + 1)) }))
      .sort((a, b) => a.n - b.n)
      .map((x) => x.k)

    for (const [i, k] of claves.entries()) {
      const img = this.imagenes.buscar(k, 'láminas a color')
      if (img) {
        const n = i + 1
        const etiqueta = this.t.laminaColor(n)
        this.paginaDeIlustracion(
          `lamina-${String(n).padStart(2, '0')}`,
          img,
          etiqueta,
          etiqueta,
          'inicio',
        )
      }
    }
    return claves.length
  }

  /**
   * Si el diseño de la portadilla OCUPA LA PAGINA ENTERA.
   *
   * Dos cosas distintas se subian por el mismo sitio. Un LOGOTIPO es la pieza
   * del titulo, y Pubteca le pone debajo el subtitulo, el autor y el sello. Un
   * diseño de portadilla a pagina completa ya los trae dibujados, asi que
   * ponerlos otra vez los repite, y encima lo encoge al 88 % de ancho que le
   * toca a un logo.
   *
   * La clave no esta en CONFIG_DEFAULT a proposito: el Python no la conoce, y
   * `leerConfig` conserva igual las claves que no son suyas. Asi un proyecto
   * sin ella se comporta exactamente como antes.
   */
  private portadillaAPagina(): boolean {
    return (this.cfg['portadilla'] ?? '').trim().toLowerCase() === 'pagina'
  }

  portadilla(): void {
    const c = this.cfg
    const alt = esc(c.titulo)
    const aPagina = this.portadillaAPagina()
    const logo = buscarEn(this.proyecto.portada, 'logo', EXT_IMG)
    const logoB = buscarEn(this.proyecto.portada, 'logo-blanco', EXT_IMG)

    const img = logo
      ? this.imagenes.registrar(logo, `portada/${logo.nombre}`, { rol: 'logo', soloApple: true })
      : null
    // A pagina completa es una imagen normal: el modo oscuro no la cambia, asi
    // que la version blanca ni se registra ni se echa de menos.
    const imgB =
      img && logoB && !aPagina
        ? this.imagenes.registrar(logoB, `portada/${logoB.nombre}`, { rol: 'logo', soloApple: true })
        : null

    // Kindle: el titulo va como TEXTO, asi se adapta solo al modo oscuro.
    // Kindle no soporta prefers-color-scheme y pinta de blanco los fondos
    // transparentes, asi que un logo en imagen no le sirve.
    const tituloKindle = `<h1 class="titulo-libro">${alt}</h1>`
    let tituloApple: string
    if (img && imgB) {
      tituloApple =
        `<h1 class="titulo-libro con-logo">` +
        `<img class="logo logo-claro" src="../${img.href}" alt="${alt}"/>` +
        `<img class="logo logo-oscuro" src="../${imgB.href}" alt="${alt}"/></h1>`
    } else if (img && !aPagina) {
      this.dg.nota(
        'No hay portada/logo-blanco.png: en Apple Books con modo oscuro el logo negro casi no se verá.',
      )
      tituloApple =
        `<h1 class="titulo-libro con-logo">` +
        `<img class="logo" src="../${img.href}" alt="${alt}"/></h1>`
    } else {
      tituloApple = tituloKindle
    }

    const resto: string[] = []
    if (c.subtitulo) resto.push(`<p class="subtitulo-libro">${esc(c.subtitulo)}</p>`)
    if (c.autor) resto.push(`<p class="autor-libro">${esc(c.autor)}</p>`)
    if (c.sello) resto.push(`<p class="sello">${esc(c.sello)}</p>`)

    const cuerpo = (tituloHtml: string): string =>
      '<section epub:type="titlepage">\n<div class="portadilla">\n' +
      [tituloHtml, ...resto].join('\n') +
      '\n</div>\n</section>'

    // A pagina completa, Apple Books recibe la imagen SOLA, en la misma pagina
    // de imagen que una ilustracion: no se le añade nada porque el diseño ya lo
    // trae. Kindle sigue con su portadilla de texto: no recibe la imagen.
    if (aPagina && img) {
      this.agregar(
        'portadilla',
        c.titulo,
        `<section epub:type="titlepage">${paginaImagen(img.href, alt)}</section>`,
        'inicio',
        'pagina-imagen',
        cuerpo(tituloKindle),
        '',
      )
      return
    }

    this.agregar(
      'portadilla',
      c.titulo,
      cuerpo(tituloApple),
      'inicio',
      '',
      tituloKindle !== tituloApple ? cuerpo(tituloKindle) : undefined,
    )
  }

  derechos(): void {
    const c = this.cfg
    const lineas = [`<p><em>${esc(c.titulo)}</em></p>`]
    if (c.derechos) {
      const txt = c.derechos
        .replaceAll('{año}', this.anio())
        .replaceAll('{anio}', this.anio())
        .replaceAll('{autor}', c.autor)
        .replaceAll('{titulo}', c.titulo)
      lineas.push(`<p>${esc(txt)}</p>`)
    }
    if (c.isbn) lineas.push(`<p>ISBN: ${esc(c.isbn)}</p>`)
    if (c.sello) lineas.push(`<p>${esc(this.t.publicadoPor(c.sello))}</p>`)
    lineas.push(`<p>${esc(this.t.edicionDigital(this.anio()))}</p>`)
    this.agregar(
      'derechos',
      this.t.derechos,
      '<section epub:type="copyright-page">\n<div class="derechos">\n' +
        lineas.join('\n') +
        '\n</div>\n</section>',
      'inicio',
    )
  }

  extras(cuando: 'inicio' | 'final'): void {
    const porNombre = new Map(this.proyecto.extras.map((a) => [a.nombre, a]))
    for (const nombre of ordenarNatural([...porNombre.keys()])) {
      const p = porNombre.get(nombre) as Archivo
      if (!EXT_EXTRA.includes(p.suffix.toLowerCase())) continue

      const n = this.sinAcentosMin(p.stem)
      const esDedicatoria = n.includes('dedicatoria')
      const esEpigrafe = n.includes('epigrafe')
      const alInicio = n.startsWith('inicio') || esDedicatoria || esEpigrafe
      if (alInicio !== (cuando === 'inicio')) continue

      const base = `extra-${nombreSeguro(p.stem)}`
      const texto = new TextDecoder('utf-8').decode(p.bytes)

      if (esDedicatoria || esEpigrafe) {
        const { bloques } = parsear(texto, false)
        const parr = bloques
          .filter((b): b is Extract<Bloque, { html: string }> => b.tipo === 'p' || b.tipo === 'verso')
          .map((b) => `<p>${b.html}</p>`)
          .join('\n')
        const tipo = esDedicatoria ? 'dedication' : 'epigraph'
        const titulo = esDedicatoria ? this.t.dedicatoria : this.t.epigrafe
        this.agregar(
          base,
          titulo,
          `<section epub:type="${tipo}">\n<div class="dedicatoria">\n${parr}\n</div>\n</section>`,
          cuando,
        )
        this.secciones.push({
          base,
          clase: esDedicatoria ? 'dedicatoria' : 'epigrafe',
          titulo,
          origen: `extras/${p.nombre}`,
          paginas: this.paginas.slice(-1),
        })
        continue
      }

      const { titulo, antes, bloques } = parsear(texto)
      this.seccionConTitulo(
        base,
        titulo || p.stem,
        null,
        antes,
        bloques,
        `extras/${p.nombre}`,
        cuando,
        cuando === 'final' ? 'backmatter' : 'frontmatter',
      )
    }
  }

  /** `sin_acentos(stem.lower())`, que es como el Python clasifica los extras. */
  private sinAcentosMin(s: string): string {
    return s.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '')
  }

  seccionConTitulo(
    base: string,
    tituloCrudo: string,
    num: string | null,
    antes: readonly { nombre: string; alt: string }[],
    bloques: readonly Bloque[],
    donde: string,
    seccion: Seccion,
    epubType: string,
  ): { primera: string; ilustraciones: number; videos: number; audios: number } {
    const tituloTxt = textoPlano(tituloCrudo)
    const desde = this.paginas.length
    let primera: string | null = null
    let k = 0

    // Audio y video: el HTML que va en Apple Books, y su entrada en el indice.
    let videos = 0
    let audios = 0
    const medio: ResolverMedio = (b) => {
      const reg = this.medios.buscar(b.clase, b.nombre, donde, this.imagenes)
      if (!reg) return null
      const n = b.clase === 'video' ? ++videos : ++audios
      const id = `${b.clase}-${base}-${String(n).padStart(2, '0')}`
      if (!b.alt) this.medios.sinDescripcion.push(`${donde} → ${b.nombre}`)
      // La descripcion va en aria-label: es lo que lee un lector de pantalla
      // al llegar al reproductor. Sin descripcion, nada (no se inventa una).
      const aria = b.alt ? ` aria-label="${esc(b.alt)}"` : ''
      const html =
        reg.clase === 'video'
          ? `<div class="medio" id="${id}"><video src="../${reg.href}"` +
            (reg.poster ? ` poster="../${reg.poster.href}"` : '') +
            ` controls="controls"${aria}></video></div>`
          : `<div class="medio" id="${id}"><audio src="../${reg.href}" controls="controls"${aria}></audio></div>`
      const etiqueta = b.clase === 'video' ? this.t.video : this.t.audio
      return { html, id, entrada: b.alt ? `${etiqueta}: ${b.alt}` : `${etiqueta} ${n}` }
    }
    // Las mismas lineas sin los medios: lo que recibe Kindle.
    const sinMedios = (t: Extract<Tramo, { tipo: 'texto' }>): readonly string[] =>
      t.medios ? t.lineas.filter((_, i) => !t.medios?.some((m) => m.linea === i)) : t.lineas
    const hijos: EntradaIndice[] = []
    const anotar = (t: Extract<Tramo, { tipo: 'texto' }>, href: string): void => {
      for (const m of t.medios ?? []) hijos.push({ texto: m.entrada, href: `${href}#${m.id}` })
    }

    // Ilustraciones marcadas ANTES del titulo: van antes de la cabecera, para
    // que un capitulo pueda abrir con un dibujo.
    for (const a of antes) {
      const img = this.imagenes.buscar(a.nombre, donde)
      if (img) {
        k += 1
        const h = this.paginaDeIlustracion(
          `${base}-ilus${String(k).padStart(2, '0')}`,
          img,
          this.alt(a.alt, a.nombre, donde),
          this.t.ilustracionDe(tituloTxt),
          seccion,
        )
        primera = primera ?? h
      }
    }

    const hid = `h-${base}`
    let cab = '<div class="cabecera">\n'
    if (num) cab += `<p class="num-capitulo">${esc(num)}</p>\n`
    cab += `<h1 class="titulo-capitulo" id="${hid}">${enLinea(tituloCrudo)}</h1>\n</div>`

    const tramos = secuencia(bloques, this.cfg.separador_de_escena || '* * *', medio)

    // EL AUDIO Y LOS ARCHIVOS. Apple Books descarga el XHTML que queda dos
    // archivos atras, y con el calla su audio: pasada una ilustracion, que abre
    // archivo, la narracion del capitulo se cortaba. Asi que desde el primer
    // audio el capitulo sigue en UN archivo, con las ilustraciones dentro.
    // Comprobado en Libros (iOS y macOS 27.3): el mismo capitulo se corta
    // partido y no se corta entero. Ni el sonido de fondo de Apple ni los Media
    // Overlays sirven aqui: en un libro de texto fluido no suenan.
    //
    // Un video no cuenta: se mira parado, no de fondo. Y Kindle, que no lleva
    // audio, conserva sus paginas de siempre.
    const conAudio = tramos.findIndex((t) => t.tipo === 'texto' && t.medios?.some((m) => m.clase === 'audio'))
    const trasElAudio = (n: number): boolean => conAudio !== -1 && n > conAudio

    const laminas = tramos.map((t) => {
      const img = t.tipo === 'ilus' ? this.imagenes.buscar(t.nombre, donde) : null
      if (t.tipo !== 'ilus' || !img) return null
      k += 1
      return { nombre: `${base}-ilus${String(k).padStart(2, '0')}`, img, alt: this.alt(t.alt, t.nombre, donde) }
    })
    const seguido = tramos.flatMap((t, n) => {
      if (!trasElAudio(n)) return []
      if (t.tipo === 'texto') return t.lineas
      const l = laminas[n]
      if (!l) return []
      const { ancho, alto } = l.img.info
      const girada = giradaPorExif(l.img.origen.bytes)
      return [ilustracionSeguida(l.img.href, l.alt, girada ? alto : ancho, girada ? ancho : alto)]
    })
    /** Las lineas de un tramo en Apple Books. */
    const enApple = (t: Extract<Tramo, { tipo: 'texto' }>, n: number): readonly string[] =>
      n === conAudio ? [...t.lineas, ...seguido] : t.lineas

    const abrir =
      epubType === 'chapter'
        ? `<section epub:type="${epubType}" role="doc-chapter" aria-labelledby="${hid}">`
        : `<section epub:type="${epubType}" aria-labelledby="${hid}">`

    let i = 0
    let cuerpo = cab
    let cuerpoKindle: string | undefined
    const primerTramo = tramos[0]
    if (primerTramo && primerTramo.tipo === 'texto') {
      cuerpo += '\n' + enApple(primerTramo, 0).join('\n')
      if (primerTramo.medios) {
        const resto = sinMedios(primerTramo)
        cuerpoKindle = resto.length > 0 ? `${cab}\n${resto.join('\n')}` : cab
      }
      i = 1
    }

    const h = this.agregar(
      base,
      tituloTxt,
      `${abrir}\n${cuerpo}\n</section>`,
      seccion,
      '',
      cuerpoKindle === undefined ? undefined : `${abrir}\n${cuerpoKindle}\n</section>`,
    )
    primera = primera ?? h
    if (primerTramo && primerTramo.tipo === 'texto') anotar(primerTramo, h)

    let parte = 1
    // La pagina del audio: ahi estan los medios de todo lo que la sigue.
    let paginaDelAudio = h
    for (const [n, t] of tramos.entries()) {
      if (n < i) continue
      const solo = trasElAudio(n) ? { soloKindle: true } : {}
      if (t.tipo === 'ilus') {
        const l = laminas[n]
        if (l) this.paginaDeIlustracion(l.nombre, l.img, l.alt, this.t.ilustracionDe(tituloTxt), seccion, solo)
      } else if (trasElAudio(n)) {
        // Solo la vera Kindle, asi que va ya sin medios. El numero de parte
        // corre aunque se quede vacia: los nombres no cambian.
        parte += 1
        const resto = sinMedios(t)
        if (resto.length > 0) {
          const cuerpoParte = '<div class="continuacion">\n' + resto.join('\n') + '\n</div>'
          this.agregar(`${base}-${parte}`, tituloTxt, cuerpoParte, seccion, '', undefined, undefined, solo)
        }
        anotar(t, paginaDelAudio)
      } else {
        parte += 1
        const resto = sinMedios(t)
        const hp = this.agregar(
          `${base}-${parte}`,
          tituloTxt,
          '<div class="continuacion">\n' + enApple(t, n).join('\n') + '\n</div>',
          seccion,
          '',
          t.medios && resto.length > 0 ? '<div class="continuacion">\n' + resto.join('\n') + '\n</div>' : undefined,
          '',
          // Una pagina que solo tenia audio o video no existe en Kindle: le
          // quedaria un div vacio.
          resto.length === 0 ? { soloApple: true } : {},
        )
        if (n === conAudio) paginaDelAudio = hp
        anotar(t, hp)
      }
    }

    const enIndice = num ? `${num}: ${tituloTxt}` : tituloTxt
    this.indice.push({
      texto: enIndice,
      href: primera,
      ...(hijos.length > 0 ? { hijos } : {}),
    })
    this.secciones.push({
      base,
      clase: epubType === 'chapter' ? 'capitulo' : 'extra',
      titulo: enIndice,
      origen: donde,
      paginas: this.paginas.slice(desde),
    })
    // El Python declara aqui un n_ilus que solo cuenta las del cuerpo, pero
    // devuelve k (que cuenta todas). La variable muerta se ha borrado y se
    // devuelve el total, que es lo que el reporte usa.
    return { primera, ilustraciones: k, videos, audios }
  }

  capitulos(): void {
    const porNombre = new Map(
      this.proyecto.capitulos
        .filter((p) => EXT_TEXTO.includes(p.suffix.toLowerCase()))
        .map((a) => [a.nombre, a]),
    )
    const archivos = ordenarNatural([...porNombre.keys()]).map((n) => porNombre.get(n) as Archivo)

    if (archivos.length === 0) {
      this.dg.error('No hay capítulos en capitulos/ (se esperan archivos .md o .txt).')
      return
    }

    const nums: number[] = []
    for (const p of archivos) {
      const m = /\p{Nd}+/u.exec(p.stem)
      if (m) nums.push(valorDigitos(m[0]))
    }
    if (nums.length > 0) {
      const min = Math.min(...nums)
      const max = Math.max(...nums)
      const tiene = new Set(nums)
      const faltan: number[] = []
      for (let n = min; n <= max; n++) if (!tiene.has(n)) faltan.push(n)
      if (faltan.length > 0) {
        this.dg.nota(
          'Faltan capítulos en la numeración: ' +
            faltan.map((n) => `cap${String(n).padStart(2, '0')}`).join(', ') +
            '.',
        )
      }
    }

    for (const p of archivos) {
      const texto = new TextDecoder('utf-8').decode(p.bytes)
      const { titulo, antes, bloques } = parsear(texto)
      if (!titulo) {
        this.dg.aviso(`capitulos/${p.nombre}: está vacío, lo salté.`)
        continue
      }

      let num: string | null = null
      let tit = titulo
      const mPlano = RE_TITULO.exec(textoPlano(titulo))
      if (mPlano && mPlano[2]) {
        num = mPlano[1] as string
        // DIVERGENCIA: el Python vuelve a partir el titulo crudo por el PRIMER
        // separador, que con «Cap. 3: El bosque» es el punto de «Cap.», y el
        // titulo sale como «3: El bosque». Aqui se aplica la misma regex al
        // titulo crudo, que da el titulo correcto Y conserva su markdown.
        const mCrudo = RE_TITULO.exec(titulo)
        tit = (mCrudo?.[2] ?? mPlano[2]).trim()
      }

      const base = nombreSeguro(p.stem)
      const { primera, ilustraciones, videos, audios } = this.seccionConTitulo(
        base,
        tit,
        num,
        antes,
        bloques,
        `capitulos/${p.nombre}`,
        'capitulos',
        'chapter',
      )
      this.inicioLectura = this.inicioLectura ?? primera
      this.resumenCaps.push({
        archivo: p.nombre,
        titulo: textoPlano(titulo),
        parrafos: bloques.filter((b) => b.tipo === 'p').length,
        ilustraciones,
        videos,
        audios,
      })
    }
  }

  contraportada(): void {
    if (!si(this.cfg.incluir_contraportada ?? 'si')) return
    const p = buscarEn(this.proyecto.portada, 'contraportada', EXT_IMG)
    if (p === undefined) return
    const img = this.imagenes.registrar(p, `portada/${p.nombre}`, { rol: 'portada' })
    if (img) {
      this.paginaDeIlustracion(
        'contraportada',
        img,
        this.t.contraportadaDe(this.cfg.titulo),
        this.t.contraportada,
        'final',
      )
    }
  }

  /** `conMedios`: con las entradas de audio y video. Solo el de Apple Books. */
  nav(conPortada: boolean, conMedios = false): string {
    const indice = conMedios ? this.indice : this.indice.map((e) => ({ texto: e.texto, href: e.href }))
    return nav(indice, this.idioma, conPortada, this.inicioLectura)
  }
}

export { CONFIG_DEFAULT, RE_SEPARADOR_TITULO }

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CONFIG_CUBIERTA_POR_DEFECTO } from '../src/core/impreso/cubierta-config'
import {
  esperaDeCubierta,
  esperaDelInterior,
  huellaDeCubierta,
  huellaDeEpubs,
  huellaDeInterior,
  huellaDePortada,
  MAX_IMAGENES_SOLO,
  MAX_PIXELES_SOLO,
  nombreDePortada,
  sePreparaSolo,
} from '../src/app/descarga'
import { generarLibros, portadaParaKindle, type Generado } from '../src/app/generar'
import { ajusteEnLote, cambiaEnLote } from '../src/app/imagen-ajuste'
import { DATOS_POR_DEFECTO, VERSION_PROYECTO, type Bloque, type Capitulo, type Imagen, type Proyecto } from '../src/app/modelo'
import { mismaHuella, type Huella } from '../src/app/preparador'
import { Repositorio } from '../src/app/repositorio'
import { revisionDeDescarga, type QueDice, type Renglon, type RevisionDeDescarga } from '../src/app/revision-descarga'
import { ui as en } from '../src/i18n/en'
import { ui as es } from '../src/i18n/es'

const IMAGENES = join(import.meta.dirname, 'fixtures', 'imagenes')
const leer = (nombre: string): Uint8Array => new Uint8Array(readFileSync(join(IMAGENES, nombre)))
const AHORA = new Date('2026-03-01T09:30:00Z')

const parrafo = (id: string): Bloque => ({ id, tipo: 'parrafo', tramos: [{ texto: 'Había una vez.', marcas: [] }] })
const dibujo = (id: string, imagenId: string, alt = 'Un faro'): Bloque => ({ id, tipo: 'ilustracion', imagenId, alt, decorativa: false })
const capitulo = (n: number, bloques: readonly Bloque[] = [parrafo(`p${n}`)]): Capitulo => ({
  id: `c${n}`,
  etiqueta: `Capítulo ${n}`,
  titulo: [{ texto: `Marea ${n}`, marcas: [] }],
  aperturas: [],
  bloques,
})
const libro = (capitulos: readonly Capitulo[], mas: Partial<Proyecto> = {}): Proyecto => ({
  id: 'p',
  version: VERSION_PROYECTO,
  datos: { ...DATOS_POR_DEFECTO, titulo: 'El faro', autor: 'Clara Montes' },
  capitulos,
  extras: [],
  laminas: [],
  portada: {},
  ...mas,
})
const imagen = (id: string, mas: Partial<Imagen> = {}): Imagen => ({ id, nombreOriginal: `${id}.png`, tipo: 'png', bytes: 1000, ancho: 1600, alto: 2400, alfa: false, cmyk: false, p3: false, ...mas })
const mapa = (...x: readonly Imagen[]): Map<string, Imagen> => new Map(x.map((i) => [i.id, i]))

describe('de que sale cada archivo', () => {
  const p = libro([capitulo(1)], { kindle: { comprimir: true, calidad: 80, grises: false }, kindlePorImagen: {}, cubierta: CONFIG_CUBIERTA_POR_DEFECTO })

  /**
   * Cada parte del libro, y si cambiarla deja viejo el archivo. El tipo obliga a
   * decidirlo al añadir una: la que se olvide es un EPUB viejo que se descarga
   * como si fuera el de ahora.
   */
  const CAMBIA: Record<keyof Proyecto, { readonly epubs: boolean; readonly portada: boolean; readonly interior: boolean; readonly cubierta: boolean }> = {
    id: { epubs: true, portada: true, interior: true, cubierta: true },
    version: { epubs: false, portada: false, interior: false, cubierta: false },
    datos: { epubs: true, portada: true, interior: true, cubierta: true },
    capitulos: { epubs: true, portada: false, interior: true, cubierta: true },
    extras: { epubs: true, portada: false, interior: true, cubierta: true },
    laminas: { epubs: true, portada: false, interior: true, cubierta: true },
    portada: { epubs: true, portada: true, interior: true, cubierta: true },
    kindle: { epubs: true, portada: false, interior: false, cubierta: false },
    kindlePorImagen: { epubs: true, portada: false, interior: false, cubierta: false },
    // Solo si la portada de «Cubierta» va en el EPUB: ver el test siguiente.
    impreso: { epubs: false, portada: true, interior: true, cubierta: true },
    cubierta: { epubs: false, portada: true, interior: false, cubierta: true },
    web: { epubs: false, portada: false, interior: false, cubierta: false },
    ultimaCopia: { epubs: false, portada: false, interior: false, cubierta: false },
    deCopia: { epubs: false, portada: false, interior: false, cubierta: false },
    descargado: { epubs: false, portada: false, interior: false, cubierta: false },
  }

  const HUELLAS: Record<'epubs' | 'portada' | 'interior' | 'cubierta', (x: Proyecto, anio: number) => Huella> = {
    epubs: huellaDeEpubs,
    portada: huellaDePortada,
    interior: huellaDeInterior,
    cubierta: huellaDeCubierta,
  }

  it('lo que cambia el archivo lo deja viejo, y lo demas no lo tira', () => {
    for (const [parte, cambia] of Object.entries(CAMBIA)) {
      const otro = { ...p, [parte]: { otra: 'cosa' } } as unknown as Proyecto
      for (const [archivo, huella] of Object.entries(HUELLAS)) {
        expect(mismaHuella(huella(p, 2026), huella(otro, 2026)), `${archivo}: ${parte}`).toBe(!cambia[archivo as keyof typeof HUELLAS])
      }
    }
  })

  it('el año tambien: es el de la linea de derechos, y la medianoche de fin de año no cambia el libro', () => {
    expect(mismaHuella(huellaDeEpubs(p, 2026), huellaDeEpubs(p, 2027))).toBe(false)
    expect(mismaHuella(huellaDeInterior(p, 2026), huellaDeInterior(p, 2027))).toBe(false)
    expect(mismaHuella(huellaDeCubierta(p, 2026), huellaDeCubierta(p, 2027))).toBe(false)
  })

  it('con la portada de «Cubierta» en el EPUB, su estilo y el tamaño del impreso tambien cuentan', () => {
    const conEsa = { ...p, cubierta: { ...CONFIG_CUBIERTA_POR_DEFECTO, enEpub: true } }
    expect(mismaHuella(huellaDeEpubs(p, 2026), huellaDeEpubs(conEsa, 2026))).toBe(false)
    expect(mismaHuella(huellaDeEpubs(conEsa, 2026), huellaDeEpubs({ ...conEsa, cubierta: { ...conEsa.cubierta, estilo: 'cartel' } }, 2026))).toBe(false)
    expect(mismaHuella(huellaDeEpubs(conEsa, 2026), huellaDeEpubs({ ...conEsa, impreso: {} as NonNullable<Proyecto['impreso']> }, 2026))).toBe(false)
  })
})

describe('si se prepara solo', () => {
  const p = libro([capitulo(1, [parrafo('a'), dibujo('d1', 'i1'), dibujo('d2', 'i2')])])
  const mitad = MAX_IMAGENES_SOLO / 2

  it('el limite son los bytes de las imagenes que el libro usa', () => {
    expect(sePreparaSolo(p, mapa(imagen('i1', { bytes: mitad }), imagen('i2', { bytes: mitad })))).toBe(true)
    expect(sePreparaSolo(p, mapa(imagen('i1', { bytes: mitad }), imagen('i2', { bytes: mitad + 1 })))).toBe(false)
    // La que esta en el almacen y no en el libro no pesa: es de una vuelta de deshacer.
    expect(sePreparaSolo(p, mapa(imagen('i1'), imagen('i2'), imagen('suelta', { bytes: MAX_IMAGENES_SOLO * 2 })))).toBe(true)
  })

  it('un video no cuenta: no pasa por la memoria', () => {
    const conVideo = libro([capitulo(1, [parrafo('a'), { id: 'v', tipo: 'video', medioId: 'de-un-giga', posterId: null, alt: '', decorativa: true }])])
    expect(sePreparaSolo(conVideo, new Map())).toBe(true)
  })
})

describe('cuando se escriben los del papel', () => {
  it('el interior espera mas cuanto mas cuesta, y con demasiadas imagenes lo pide el autor', () => {
    const novela = esperaDelInterior(0)
    const ilustrado = esperaDelInterior(80_000_000)
    if (novela === null || ilustrado === null) throw new Error('estos se preparan solos')
    // Con cada paso de un deslizador se vuelve a empezar a contar: tiene que dar tiempo.
    expect(novela).toBeGreaterThanOrEqual(500)
    expect(ilustrado).toBeGreaterThan(novela)
    expect(esperaDelInterior(MAX_PIXELES_SOLO)).not.toBeNull()
    expect(esperaDelInterior(MAX_PIXELES_SOLO + 1)).toBeNull()
  })

  it('la cubierta en CMYK, que son segundos de calculo, espera mas que en RGB', () => {
    expect(esperaDeCubierta('cmyk')).toBeGreaterThan(esperaDeCubierta('rgb'))
  })
})

describe('la portada que se sube a KDP aparte', () => {
  it('sale en JPG, con sus medidas y un nombre que se reconoce', async () => {
    const p = libro([capitulo(1)])
    const repo = new Repositorio(null, 'p')
    const r = await portadaParaKindle(p, new Map(), repo, () => Promise.resolve({ imagen: imagen('x', { ancho: 1707, alto: 2560 }), bytes: new Uint8Array([1, 2, 3]) }))
    expect(r.blob.type).toBe('image/jpeg')
    expect(r.blob.size).toBe(3)
    expect([r.ancho, r.alto]).toEqual([1707, 2560])
    URL.revokeObjectURL(r.url)
    expect(nombreDePortada(p)).toMatch(/faro-portada-ebook\.jpg$/iu)
  })
})

// ---------------------------------------------------------------------------

/** Lo que dice cada renglon, por su clave: es lo que decide su texto. */
const claves = (renglones: readonly Renglon[]): string[] => renglones.map(({ dice }) => ('clave' in dice ? dice.clave : dice.de))
const renglon = (r: RevisionDeDescarga, clave: string): Renglon => {
  const x = [...r.arreglar, ...r.mirar].find(({ dice }) => ('clave' in dice ? dice.clave : dice.de) === clave)
  if (!x) throw new Error(`no esta ${clave}: ${claves([...r.arreglar, ...r.mirar]).join(', ')}`)
  return x
}
const revisar = (p: Proyecto, imagenes: ReadonlyMap<string, Imagen>, generado: Generado | null = null): RevisionDeDescarga =>
  revisionDeDescarga({ p, imagenes, medios: new Map(), generado, nombres: es.nombres })

describe('una sola revision, antes de preparar', () => {
  it('lo que impide va lo primero, y cada cosa en su monton', () => {
    const sinNombre: Capitulo = { ...capitulo(3), etiqueta: '', titulo: [] }
    const p = libro([capitulo(1, [parrafo('a'), dibujo('d', 'no-esta')]), sinNombre, { ...capitulo(4), titulo: [], bloques: [] }])
    const r = revisar({ ...p, datos: { ...p.datos, titulo: '' } }, new Map())
    expect(claves(r.arreglar)).toEqual(['sinTitulo', 'capituloSinTitulo', 'faltaImagen'])
    expect(r.arreglar.map((x) => x.impide)).toEqual([true, true, false])
    expect(claves(r.mirar)).toEqual(['capituloVacio'])
    expect(r.arreglar[0]?.sitios).toEqual([{ que: '', ir: { dato: 'titulo' } }])
    expect(renglon(r, 'faltaImagen').sitios).toEqual([{ que: 'Capítulo 1: Marea 1', ir: { capitulo: 'c1' } }])
  })

  it('lo que pasa en varios sitios es un renglon que lleva a todos', () => {
    const vacio = (n: number): Capitulo => ({ ...capitulo(n), titulo: [], bloques: [] })
    const x = renglon(revisar(libro([capitulo(1), vacio(2), vacio(3)]), new Map()), 'capituloVacio')
    expect(x.n).toBe(2)
    expect(x.sitios.map((s) => s.ir)).toEqual([{ capitulo: 'c2' }, { capitulo: 'c3' }])
  })

  it('dos dibujos que faltan en el mismo capitulo son dos, pero se va una vez', () => {
    const x = renglon(revisar(libro([capitulo(1, [parrafo('a'), dibujo('d1', 'x'), dibujo('d2', 'y')])]), new Map()), 'faltaImagen')
    expect(x.n).toBe(2)
    expect(x.sitios).toHaveLength(1)
  })

  it('de una imagen se dice cual es y donde esta', () => {
    const p = libro([capitulo(1), capitulo(2, [parrafo('a'), dibujo('d', 'carta')])])
    const x = renglon(revisar(p, mapa(imagen('carta', { ancho: 900, alto: 1350 }))), 'resolucion')
    expect(x.sitios).toEqual([{ que: 'carta.png · Capítulo 2: Marea 2', ir: { capitulo: 'c2' } }])
  })

  it('un libro sin nada que decir no dice nada', () => {
    expect(revisar(libro([capitulo(1)]), new Map())).toEqual({ arreglar: [], mirar: [] })
  })

  it('cambiar el titulo despues de descargar tambien esta aqui, y lleva a el', () => {
    const p = libro([capitulo(1)], { descargado: { uid: 'otro', titulo: 'La lámpara', autor: 'Clara Montes', cuando: 0 } })
    expect(renglon(revisar(p, new Map()), 'identidad').sitios).toEqual([{ que: '', ir: { dato: 'titulo' } }])
    // Borrado del todo, ya se pide: no hace falta decirlo dos veces.
    expect(claves(revisar({ ...p, datos: { ...p.datos, titulo: ' ' } }, new Map()).mirar)).toEqual([])
  })
})

describe('lo que Pubteca arregla sola', () => {
  const lote = (r: RevisionDeDescarga): Extract<QueDice, { de: 'lote' }> => renglon(r, 'lote').dice as Extract<QueDice, { de: 'lote' }>
  const con = (...x: readonly Imagen[]): Proyecto => libro([capitulo(1, [parrafo('a'), ...x.map((i, k) => dibujo(`d${k}`, i.id))])])

  it('va en un renglon con todos sus motivos, y no se repite suelto', () => {
    const grande = imagen('tormenta', { ancho: 3000, alto: 4500, bytes: 3_000_000, p3: true })
    const r = revisar(con(grande), mapa(grande))
    expect(lote(r)).toMatchObject({ imagenes: ['tormenta'], comprimir: true })
    expect(lote(r).motivos.map((m) => m.clave).sort()).toEqual(['p3', 'peso', 'pixeles'])
    expect(claves(r.mirar)).toEqual(['lote'])
    // Lo que se arregla con un clic va antes que lo que hay que ir a buscar.
    const conMas = revisar(con(imagen('carta', { ancho: 900, alto: 1350 }), grande), mapa(imagen('carta', { ancho: 900, alto: 1350 }), grande))
    expect(claves(conMas.mirar)).toEqual(['lote', 'resolucion'])
  })

  it('una en Display P3 que ya mide lo recomendado tambien se arregla', () => {
    // El boton la prometia y se la saltaba: solo miraba si cambiaban las medidas.
    const p3 = imagen('procreate', { p3: true })
    expect(ajusteEnLote(p3)).toMatchObject({ ancho: 1600, alto: 2400 })
    expect(cambiaEnLote(p3)).toBe(true)
    expect(cambiaEnLote(imagen('normal'))).toBe(false)
    expect(lote(revisar(con(p3), mapa(p3)))).toMatchObject({ imagenes: ['procreate'], comprimir: false })
  })

  it('una que solo pesa y no se puede reducir se arregla con el JPEG de Kindle', () => {
    const pesada = imagen('acuarela', { bytes: 3_000_000 })
    expect(lote(revisar(con(pesada), mapa(pesada)))).toMatchObject({ imagenes: [], comprimir: true })
  })

  it('lo que ya contesta el JPEG de Kindle no se sigue diciendo', () => {
    const x = imagen('acuarela', { bytes: 3_000_000, alfa: true })
    const otra = imagen('tinta', { alfa: true })
    const p = con(x, otra)
    expect(claves(revisar(p, mapa(x, otra)).mirar)).toEqual(['lote', 'transparencia'])
    expect(revisar({ ...p, kindle: { comprimir: true, calidad: 80, grises: false } }, mapa(x, otra)).mirar).toEqual([])
    // Con el general apagado, solo la que lleva su propio ajuste.
    const conPropio = revisar({ ...p, kindlePorImagen: { acuarela: { calidad: 80, grises: false, ladoLargo: 0 } } }, mapa(x, otra))
    expect(claves(conPropio.mirar)).toEqual(['transparencia'])
    expect(renglon(conPropio, 'transparencia').sitios.map((s) => s.que)).toEqual(['tinta.png · Capítulo 1: Marea 1'])
  })

  it('comprimir para Kindle no contesta una portada baja: sigue ahi', () => {
    const baja = imagen('portada', { ancho: 1500, alto: 2250 })
    const p = libro([capitulo(1)], { portada: { portada: 'portada' }, kindle: { comprimir: true, calidad: 80, grises: false } })
    expect(renglon(revisar(p, mapa(baja)), 'portadaBaja').sitios[0]?.ir).toEqual({ seccion: 'portada' })
  })

  it('lo que se arregla recortando no entra: en lote cortaria cabezas', () => {
    const apaisada = imagen('mapa', { ancho: 2400, alto: 1600 })
    expect(claves(revisar(con(apaisada), mapa(apaisada)).mirar)).toEqual(['horizontal'])
  })
})

describe('con lo que dice el motor, sin repetir', () => {
  /** El libro generado de verdad, con dibujos de verdad: lo que dice el motor no se inventa. */
  async function generar(p: Proyecto, archivos: Readonly<Record<string, string>>, metadatos: Partial<Imagen> = {}): Promise<{ g: Generado; imagenes: Map<string, Imagen> }> {
    const repo = new Repositorio(null, p.id)
    const imagenes = new Map<string, Imagen>()
    for (const [id, archivo] of Object.entries(archivos)) {
      const bytes = leer(archivo)
      // Las medidas y las banderas las pone el test: asi se ve que pasa cuando la app no las sabe.
      const info = { tipo: 'png', ancho: 1600, alto: 2400, alfa: false, cmyk: false, p3: false, impostor: null, truncada: false, bytes: bytes.length } as const
      const x = await repo.anadir(id, `${id}.png`, new Blob([bytes as Uint8Array<ArrayBuffer>]), info, 'png')
      const { alfa: _a, cmyk: _c, p3: _p, ...sinBanderas } = x
      imagenes.set(id, { ...sinBanderas, ...metadatos })
    }
    return { g: await generarLibros(p, imagenes, repo, AHORA), imagenes }
  }

  it('cada aviso sale una sola vez, lo digan los dos o uno solo', async () => {
    const p = libro([capitulo(1, [parrafo('a'), dibujo('d1', 'tinta', ''), dibujo('d2', 'no-esta')]), { ...capitulo(2), titulo: [], bloques: [] }])
    const { g, imagenes } = await generar(p, { tinta: 'alfa.png' }, { alfa: true, cmyk: false, p3: false })
    expect(g.motor.diagnosticos.errores.join()).toContain('la marca pide')
    const r = revisar(p, imagenes, g)
    const todas = claves([...r.arreglar, ...r.mirar])
    expect(todas).toEqual([...new Set(todas)])
    expect(claves(r.arreglar)).toEqual(['faltaImagen'])
    expect(renglon(r, 'faltaImagen').n).toBe(1)
    expect(renglon(r, 'transparencia').sitios).toHaveLength(1)
    // Lo que solo sabe el motor se añade, y tambien lleva a su sitio.
    expect(renglon(r, 'sinPortada').sitios).toEqual([{ que: '', ir: { seccion: 'portada' } }])
    expect(renglon(r, 'sinDescripcion').sitios[0]?.ir).toEqual({ capitulo: 'c1' })
  })

  it('lo que la app no tenia apuntado de una imagen lo pone el motor, con su nombre', async () => {
    const p = libro([capitulo(1), capitulo(2, [parrafo('a'), dibujo('d1', 'tinta')])])
    const { g, imagenes } = await generar(p, { tinta: 'alfa.png' })
    // Subida antes de que se apuntara la transparencia: la app sola no lo sabe.
    expect(claves(revisar(p, imagenes).mirar)).not.toContain('transparencia')
    expect(renglon(revisar(p, imagenes, g), 'transparencia').sitios).toEqual([{ que: 'tinta.png · Capítulo 2: Marea 2', ir: { capitulo: 'c2' } }])
  })

  it('lo que ya contesta el JPEG de Kindle no vuelve por el motor, que mira los originales', async () => {
    const p = libro([capitulo(1, [parrafo('a'), dibujo('d1', 'tinta')])], { kindlePorImagen: { tinta: { calidad: 80, grises: false, ladoLargo: 0 } } })
    const { g, imagenes } = await generar(p, { tinta: 'alfa.png' })
    expect(g.motor.diagnosticos.avisos.join()).toContain('transparencia')
    expect(claves(revisar(p, imagenes, g).mirar)).not.toContain('transparencia')
  })

  it('un mensaje que nadie reconoce no se pierde', async () => {
    const p = libro([capitulo(1)])
    const { g } = await generar(p, {})
    const raro: Generado = { ...g, motor: { ...g.motor, diagnosticos: { ...g.motor.diagnosticos, errores: ['Algo nuevo.'] } } }
    expect(revisar(p, new Map(), raro).arreglar).toMatchObject([{ dice: { de: 'motor', mensaje: 'Algo nuevo.' }, impide: false }])
    const bloqueado: Generado = { ...g, motor: { ...g.motor, bloqueado: 'No hay capítulos.' } }
    expect(revisar(p, new Map(), bloqueado).arreglar[0]).toMatchObject({ dice: { mensaje: 'No hay capítulos.' }, impide: true })
  })

  it('lo que no se pudo cargar o guardar tambien se dice aqui', async () => {
    const p = libro([capitulo(1)])
    const { g } = await generar(p, {})
    // En node no hay fuentes que traer: el caso de quien esta sin conexion.
    expect(g.sinFuentes).toBe(true)
    const perdida = { que: 'Título', porque: 'Se pierde.', sugerencia: 'Cámbialo.' }
    const r = revisar(p, new Map(), { ...g, portadaConTexto: 'fallo', exportado: { ...g.exportado, avisos: [perdida] } })
    expect(claves(r.mirar)).toEqual(expect.arrayContaining(['sinFuentes', 'portadaSinTexto', 'perdida']))
  })
})

describe('sus textos', () => {
  it('lo que solo dice la app habla de uno o de varios', () => {
    // Todo lo demas usa el texto de su grupo, que ya va en plural.
    for (const t of [es, en]) {
      for (const f of Object.values(t.descargar.revision.varios)) expect(f(3)).toContain('3')
    }
  })

  it('un aviso que le pasa a una sola cosa tiene su singular, tambien en ingles', () => {
    const conUno = (g: object): string[] => Object.entries(g).flatMap(([k, v]) => ('uno' in (v as object) ? [k] : []))
    expect(conUno(en.grupos)).toEqual(conUno(es.grupos))
    expect(conUno(es.grupos)).toEqual(expect.arrayContaining(['faltaImagen', 'capituloVacio', 'resolucion', 'peso', 'sinDescripcion']))
  })
})

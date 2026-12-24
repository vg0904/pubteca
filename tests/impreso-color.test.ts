import 'fake-indexeddb/auto'
import { unzlibSync } from 'fflate'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { archivosDeZip, leerCopia } from '../src/app/abrir-copia'
import { abrirAlmacen, guardarProyecto, leerProyecto } from '../src/app/almacen'
import { zipDeCopia } from '../src/app/copia'
import { datosDeCubierta } from '../src/app/cubierta/preparar'
import { separacionDe, separarYComprimir } from '../src/app/cubierta/cmyk-motor'
import { esperaDelInterior, MAX_PIXELES_COLOR_SOLO, MAX_PIXELES_SOLO } from '../src/app/descarga'
import { ESTADO_INICIAL, proyectoVacio, reducir } from '../src/app/estado'
import { exportar } from '../src/app/exportar'
import { sinColor } from '../src/app/impreso/color'
import { pdfDelInterior, type Compuesto } from '../src/app/impreso/interior'
import { versionNecesaria, type Imagen, type Proyecto } from '../src/app/modelo'
import { separarFilas } from '../src/core/impreso/color'
import { CONFIG_IMPRESO_POR_DEFECTO, normalizarConfig, papelDe } from '../src/core/impreso/config'
import { anchoDelLomo } from '../src/core/impreso/cubierta'
import { hayTinta, rangoDePaginas, type Tinta } from '../src/core/impreso/formatos'
import { leerPerfil } from '../src/core/impreso/icc'
import { escribirPdf, type ImagenPdf } from '../src/core/impreso/pdf'
import type { PaginaCompuesta } from '../src/core/impreso/tipos'
import { contenidoDePrueba, FECHA, fuentesDelRepo, libroCompletoDePrueba, libroImpresoDePrueba } from '../scripts/impreso-prueba'
import { comprobarPdfx, dic, leerPdf, nombreDe, objeto, paginas, resolver, texto } from '../scripts/leer-pdf'

// El interior a color: que pide cada tienda (papel, paginas, tamaños, lomo), las
// imagenes en CMYK dentro del PDF/X-1a, y que la opcion se guarda sin que una
// version vieja la tire.

const PERFIL = leerPerfil(new Uint8Array(readFileSync(join(import.meta.dirname, '..', 'public', 'perfiles', 'ISOcoated_v2_300_bas.icc'))))
const IN = 72

describe('lo que admite cada tienda', () => {
  it('KDP: las paginas de su tabla, segun el tamaño, el papel y la tinta', () => {
    const r = (papel: 'crema' | 'blanco', tinta: Tinta, corte: string): (number | undefined)[] => {
      const x = rangoDePaginas('kdp', papel, tinta, corte)
      return [x?.min, x?.max]
    }
    expect(r('blanco', 'negro', '6x9')).toEqual([24, 828])
    expect(r('crema', 'negro', '6x9')).toEqual([24, 776])
    expect(r('blanco', 'premium', '6x9')).toEqual([24, 828])
    expect(r('blanco', 'estandar', '6x9')).toEqual([72, 600])
    // Los grandes admiten menos hojas.
    expect(r('crema', 'negro', '8.25x8.25')).toEqual([24, 750])
    expect(r('blanco', 'negro', '8.5x11')).toEqual([24, 590])
    expect(r('blanco', 'premium', '8.27x11.69')).toEqual([24, 590])
    expect(r('blanco', 'negro', '8.27x11.69')).toEqual([24, 780])
    expect(rangoDePaginas('ingram', 'blanco', 'estandar', '6x9')).toBeNull()
  })

  it('los tamaños en que no imprimen esa clase de color', () => {
    expect(hayTinta('kdp', 'estandar', '8.27x11.69')).toBe(false)
    expect(hayTinta('kdp', 'premium', '8.27x11.69')).toBe(true)
    expect(hayTinta('ingram', 'premium', '5.25x8')).toBe(false)
    expect(hayTinta('ingram', 'estandar', '5.25x8')).toBe(true)
    expect(hayTinta('imprenta', 'premium', '5.25x8')).toBe(true)
  })

  it('a color el papel es blanco, y el crema que eligio el autor espera a que vuelva al negro', () => {
    const c = normalizarConfig({ papel: 'crema', tinta: 'premium' })
    expect(papelDe(c)).toBe('blanco')
    expect(c.papel).toBe('crema')
    expect(papelDe({ ...c, tinta: 'negro' })).toBe('crema')
    // Una imprenta tiene el papel que tenga: se le hace caso al autor.
    expect(papelDe({ ...c, destino: 'imprenta' })).toBe('crema')
  })

  it('el lomo: el papel del color premium es mas grueso, y la cubierta lo sabe', () => {
    expect(anchoDelLomo(300, 'blanco', 0, 'premium') / IN).toBeCloseTo(0.7041, 6)
    expect(anchoDelLomo(300, 'blanco', 0, 'estandar') / IN).toBeCloseTo(0.6756, 6)
    // El de la plantilla de la imprenta manda sobre todos.
    expect(anchoDelLomo(300, 'blanco', 40, 'premium')).toBe(40)
    const p: Proyecto = { ...proyectoVacio('p', 'c', 'b'), impreso: { ...CONFIG_IMPRESO_POR_DEFECTO, papel: 'crema', tinta: 'premium' } }
    expect(datosDeCubierta(p, new Map(), 300)).toMatchObject({ papel: 'blanco', tinta: 'premium' })
  })
})

describe('los avisos del color', () => {
  const codigos = (cambios: Parameters<typeof libroCompletoDePrueba>[0]): string[] => libroCompletoDePrueba(cambios).impreso.avisos.map((a) => a.codigo)

  it('un tamaño que la tienda no imprime en esa clase, y un libro corto para el estandar', () => {
    const a4 = libroCompletoDePrueba({ tinta: 'estandar', corte: '8.27x11.69' }).impreso.avisos
    expect(a4).toContainEqual({ codigo: 'tintaNoDisponible', destino: 'kdp', tinta: 'estandar' })
    expect(a4).toContainEqual(expect.objectContaining({ codigo: 'paginasFueraDeRango', min: 72, max: 600 }))
    expect(codigos({ tinta: 'premium', corte: '8.27x11.69' })).not.toContain('tintaNoDisponible')
    expect(codigos({ tinta: 'estandar', corte: '8.27x11.69', destino: 'imprenta' })).not.toContain('tintaNoDisponible')
  })

  it('pagar color sin una sola imagen se dice; con una, no; en blanco y negro, nunca', () => {
    const sin = (tinta: Tinta): string[] => {
      const contenido = libroSinImagenes()
      return libroCompletoDePrueba({ tinta }, FECHA, contenido).impreso.avisos.map((a) => a.codigo)
    }
    expect(sin('estandar')).toContain('colorSinImagenes')
    expect(sin('negro')).not.toContain('colorSinImagenes')
    expect(codigos({ tinta: 'estandar' })).not.toContain('colorSinImagenes')
  })
})

/** El libro de prueba, sin su ilustracion. */
function libroSinImagenes(): ReturnType<typeof contenidoDePrueba> {
  const c = contenidoDePrueba()
  return { ...c, capitulos: c.capitulos.map((x) => ({ ...x, antes: [], bloques: x.bloques.filter((b) => b.tipo !== 'ilus') })) }
}

describe('el PDF con imagenes en CMYK', () => {
  const ANCHO = 40
  const ALTO = 30
  // Un degradado de naranja a azul: con color de verdad en cada pixel.
  const rgba = new Uint8ClampedArray(ANCHO * ALTO * 4)
  for (let i = 0; i < ANCHO * ALTO; i++) rgba.set([250 - (i % ANCHO) * 5, 120, 20 + (i % ANCHO) * 5, 255], i * 4)
  const foto: ImagenPdf = { ancho: ANCHO, alto: ALTO, cmykComprimido: separarYComprimir(PERFIL, rgba, ANCHO, ALTO, 2.4) }
  const tinta: ImagenPdf = { ancho: 2, alto: 1, pixeles: new Uint8Array([0, 255]) }
  const letra = libroImpresoDePrueba().compuesto.paginas.find((p) => p.tipo === 'texto') as PaginaCompuesta
  const pagina = (numero_: number, id: string): PaginaCompuesta => ({ numero: numero_, folio: null, tipo: 'ilustracion', seccion: 0, ops: [{ op: 'imagen', id, x: 10, y: 10, ancho: 40, alto: 30 }], renglones: [] })
  const escribir = (ids: readonly string[]): ReturnType<typeof leerPdf> =>
    leerPdf(
      escribirPdf([...ids.map((id, i) => pagina(i + 1, id)), { ...letra, numero: ids.length + 1 }], {
        ancho: 432,
        alto: 648,
        fuentes: fuentesDelRepo(),
        imagenes: (id) => (id === 'foto' ? foto : tinta),
        titulo: 'A color',
        autor: 'Nadie',
        fecha: FECHA,
      }),
    )
  const condicion = (pdf: ReturnType<typeof leerPdf>): string => {
    const intentos = resolver(pdf, dic(resolver(pdf, pdf.trailer.get('Root'))).get('OutputIntents'))
    return texto(dic(resolver(pdf, intentos?.t === 'lista' ? intentos.v[0] : undefined)).get('OutputConditionIdentifier'))
  }

  it('sigue siendo PDF/X-1a, y mezcla las separadas con las que se quedan en gris', () => {
    const pdf = escribir(['foto', 'tinta'])
    expect(comprobarPdfx(pdf)).toEqual([])
    const xo = dic(dic(resolver(pdf, paginas(pdf)[0]?.get('Resources'))).get('XObject'))
    expect([...xo.values()].map((v) => nombreDe(objeto(pdf, v).dic.get('ColorSpace')))).toEqual(['DeviceCMYK', 'DeviceGray'])
  })

  it('la condicion de salida es la del perfil con que se separo; en gris, la de siempre', () => {
    expect(condicion(escribir(['foto']))).toBe('FOGRA39')
    expect(condicion(escribir(['tinta']))).toBe('CGATS TR 001')
  })

  it('los pixeles llegan enteros: las cuatro tintas que dio la separacion', () => {
    const esperado = new Uint8Array(ANCHO * ALTO * 4)
    separarFilas(separacionDe(PERFIL, 2.4), rgba, ANCHO, 0, ALTO, esperado)
    const crudo = unzlibSync((foto as { cmykComprimido: Uint8Array }).cmykComprimido)
    // Cada fila lleva delante su filtro: el flujo del PDF es el mismo, byte a byte.
    expect(crudo.length).toBe(ALTO * (ANCHO * 4 + 1))
    const pdf = escribir(['foto'])
    const xo = dic(dic(resolver(pdf, paginas(pdf)[0]?.get('Resources'))).get('XObject'))
    const img = objeto(pdf, [...xo.values()][0])
    expect(Buffer.from(img.flujo as Uint8Array).equals(Buffer.from(crudo))).toBe(true)
    expect(dic(img.dic.get('DecodeParms')).get('Columns')).toEqual({ t: 'numero', v: ANCHO })
  })

  it('el texto sigue en negro de una tinta', () => {
    const pdf = escribir(['foto'])
    const s = String.fromCharCode(...(objeto(pdf, paginas(pdf)[1]?.get('Contents')).flujo as Uint8Array))
    expect(s.startsWith('0 g\n')).toBe(true)
    expect(s).toContain('TJ')
    expect(s).not.toMatch(/\d k(\s|$)/u)
  })
})

describe('que imagen es de color', () => {
  const lisa = (n: number, f: (i: number) => readonly [number, number, number]): Uint8ClampedArray => {
    const r = new Uint8ClampedArray(n * 4)
    for (let i = 0; i < n; i++) r.set([...f(i), 255], i * 4)
    return r
  }

  it('un dibujo a tinta y una foto en grises, aunque el JPEG los manche un poco, se quedan en gris', () => {
    expect(sinColor(lisa(20_000, (i) => (i % 2 ? [0, 0, 0] : [255, 255, 255])))).toBe(true)
    expect(sinColor(lisa(20_000, (i) => [i % 256, Math.min(255, (i % 256) + 9), i % 256]))).toBe(true)
  })

  it('un sepia o un dibujo en negro con un detalle rojo son de color', () => {
    expect(sinColor(lisa(20_000, () => [180, 150, 110]))).toBe(false)
    expect(sinColor(lisa(20_000, (i) => (i < 40 ? [200, 20, 20] : [255, 255, 255])))).toBe(false)
  })
})

describe('preparar el PDF de un interior a color', () => {
  const imagen: Imagen = { id: 'faro', nombreOriginal: 'faro.png', tipo: 'png', bytes: 10, ancho: 1800, alto: 1200 }
  const compuesto = (tinta: Tinta, destino: 'kdp' | 'ingram'): Compuesto =>
    ({
      pedido: { config: { ...CONFIG_IMPRESO_POR_DEFECTO, tinta, destino } },
      impreso: { paginas: [{ ops: [{ op: 'imagen', id: 'c', x: 0, y: 0, ancho: 288, alto: 192 }] }] },
      idDeClave: new Map([['c', 'faro']]),
    }) as unknown as Compuesto
  const preparar = async (tinta: Tinta, destino: 'kdp' | 'ingram'): Promise<string[]> => {
    const usado: string[] = []
    await pdfDelInterior(compuesto(tinta, destino), proyectoVacio('p', 'c', 'b'), new Map([['faro', imagen]]), { blob: () => new Blob(['x']) }, 0, {
      gris: async (_b, m) => {
        usado.push(`gris ${m.ancho}`)
        return { ancho: 1, alto: 1, pixeles: new Uint8Array(1) }
      },
      color: async (_b, m, limite) => {
        usado.push(`color ${m.ancho} al ${limite * 100} %`)
        return { ancho: 1, alto: 1, cmykComprimido: new Uint8Array(1) }
      },
      pedir: async () => ({ tipo: 'pdf', id: 1, pdf: new Uint8Array(1) }),
    })
    return usado
  }

  it('las separa con la tinta maxima del destino, a 300 ppi; en blanco y negro van en gris', async () => {
    expect(await preparar('negro', 'ingram')).toEqual(['gris 1200'])
    expect(await preparar('estandar', 'ingram')).toEqual(['color 1200 al 240 %'])
    expect(await preparar('premium', 'kdp')).toEqual(['color 1200 al 300 %'])
  })

  it('separar tarda: a color se espera mas, y con menos imagenes ya lo pide el autor', () => {
    const [gris, color] = [esperaDelInterior(30_000_000), esperaDelInterior(30_000_000, 'estandar')]
    expect(color).toBeGreaterThan(gris as number)
    expect(esperaDelInterior(MAX_PIXELES_COLOR_SOLO, 'premium')).not.toBeNull()
    expect(esperaDelInterior(MAX_PIXELES_COLOR_SOLO + 1, 'premium')).toBeNull()
    expect(MAX_PIXELES_COLOR_SOLO).toBeLessThan(MAX_PIXELES_SOLO)
  })
})

describe('la tinta se guarda', () => {
  const abierto = reducir(ESTADO_INICIAL, { tipo: 'abrir', proyecto: { ...proyectoVacio('p-color', 'c', 'b') }, imagenes: [] })
  const aColor = reducir(abierto, { tipo: 'impreso', cambios: { tinta: 'premium' }, ahora: 0 })
  const libro = aColor.proyecto as Proyecto

  it('un libro a color pide formato 9 (un 8 lo haria en blanco y negro); los demas se guardan como antes', () => {
    expect(versionNecesaria(libro)).toBe(9)
    const negro = reducir(aColor, { tipo: 'impreso', cambios: { tinta: 'negro', cuerpo: 11 }, ahora: 9999 }).proyecto as Proyecto
    expect(versionNecesaria(negro)).toBe(3)
    // Uno guardado cuando no habia color no trae la tinta.
    const { tinta: _, ...viejo } = CONFIG_IMPRESO_POR_DEFECTO
    expect(versionNecesaria({ ...libro, impreso: viejo as never })).toBe(3)
    expect(normalizarConfig(viejo).tinta).toBe('negro')
    expect(normalizarConfig({ tinta: 'dorada' }).tinta).toBe('negro')
  })

  it('va y vuelve de IndexedDB y de la copia (.zip), y se deshace', async () => {
    const db = await abrirAlmacen()
    await guardarProyecto(db, libro, 1000)
    const leido = await leerProyecto(db, 'p-color')
    expect([leido?.version, leido?.impreso?.tinta]).toEqual([9, 'premium'])
    db.close()
    let n = 0
    const zip = zipDeCopia(exportar(libro, new Map(), new Map()), libro, new Map(), FECHA)
    const r = leerCopia(archivosDeZip(zip) as Map<string, Uint8Array>, (p) => `${p}-${++n}`)
    if (!r.ok) throw new Error(r.error)
    expect(r.copia.proyecto.impreso?.tinta).toBe('premium')
    expect(reducir(aColor, { tipo: 'deshacer' }).proyecto?.impreso).toBeUndefined()
  })
})

// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { finDeCabecera, importarDocx } from '../src/app/importar/docx'
import {
  asomo,
  buscarLineas,
  cambioDeTitulo,
  lineasSueltas,
  recorte,
  seccionesDe,
  textoDeLinea,
  type Linea,
  type Seccion,
} from '../src/app/importar/lista'
import {
  ANTES,
  corteEn,
  desdeDialecto,
  desdeParrafos,
  desdePropuesta,
  reducirImportacion,
  vistaImportacion,
  type AccionImportacion,
  type Importacion,
} from '../src/app/importacion'

/**
 * La lista de la pantalla de importar: que se ve de cada capitulo sin abrirlo.
 *
 * Lo que mas importa aqui es lo que NO se ve. Con el texto plegado, un capitulo
 * que la app no detecto queda escondido dentro de otro: estos tests vigilan que
 * siga habiendo como encontrarlo y que se pueda cortar en las mismas lineas que
 * cuando se enseñaba el documento entero.
 */

const FIXTURES = join(import.meta.dirname, 'fixtures', 'docx')

let n = 0
const nuevoId = (prefijo: string): string => `${prefijo}-${++n}`
beforeEach(() => {
  n = 0
})

const texto = (...lineas: string[]): Importacion =>
  desdeParrafos(lineas.map((x) => [{ texto: x, marcas: [] }]), 'x', nuevoId, false)

async function docx(archivo: string): Promise<Importacion> {
  const buf = readFileSync(join(FIXTURES, archivo))
  const bytes = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
  return desdePropuesta(await importarDocx(bytes, { nombreArchivo: archivo, nuevoId }), archivo, false)
}

const aplicar = (imp: Importacion, ...acciones: AccionImportacion[]): Importacion =>
  acciones.reduce(reducirImportacion, imp)

/** Una novela inventada de 22 capitulos, con la portadilla y el indice escrito a mano. */
const TITULOS = [
  'La sal', 'El faro', 'Cartas', 'El muelle', 'Niebla', 'La llave', 'Contraluz', 'Las gaviotas', 'Invierno',
  'El cuaderno azul', 'La estación', 'Marea baja', 'El remite', 'Lámparas', 'La isla', 'Un paraguas', 'Sin luna',
  'El pan', 'Escalones', 'La respuesta', 'El último barco', 'Amanece',
]
const cuerpo = (i: number): string[] =>
  Array.from({ length: 30 + (i % 7) }, (_, k) => (k % 3 === 0 ? '—Todavía no.' : `El agua subía despacio, ${k}.`))
const novela = (): Importacion =>
  texto(
    'La sal en las lámparas',
    'Marina Olvido',
    'Para quien se quedó en el muelle.',
    'Índice',
    ...TITULOS.map((t, i) => `Capítulo ${i + 1}: ${t}`),
    ...TITULOS.flatMap((t, i) => [`Capítulo ${i + 1}: ${t}`, ...cuerpo(i)]),
  )

const lineasDe = (s: Seccion): Linea[] => s.piezas.flatMap((p): readonly Linea[] => (p.tipo === 'linea' ? [p] : p.lineas))
const dichas = (imp: Importacion, clave: number): string[] => {
  const s = seccionesDe(imp).find((x) => x.clave === clave)
  return (s?.pistas ?? []).map((p) =>
    p.tipo === 'duda'
      ? `${p.motivo}: ${textoDeLinea(imp.bloques[p.indice])}`
      : p.tipo === 'sueltas'
        ? `sueltas: ${p.indices.length}`
        : `indice: ${p.cuantas}`,
  )
}

describe('la novela de 22 capitulos se confirma sin recorrerla', () => {
  it('una fila por capitulo, con su nombre, su motivo y sus parrafos, y todo plegado', () => {
    const imp = novela()
    const [antes, ...capitulos] = seccionesDe(imp)
    expect(capitulos.map((s) => s.corte?.titulo)).toEqual(TITULOS)
    expect(capitulos.map((s) => s.numero)).toEqual(TITULOS.map((_, i) => i + 1))
    expect(capitulos.map((s) => s.parrafos)).toEqual(TITULOS.map((_, i) => 30 + (i % 7)))
    expect(capitulos.every((s) => s.corte?.motivo === 'lineaCapitulo')).toBe(true)
    expect([antes, ...capitulos].some((s) => s?.abierta)).toBe(false)
  })

  it('el indice escrito a mano es UNA linea, y no ensucia el resto de la lista', () => {
    const imp = novela()
    expect(dichas(imp, ANTES)).toEqual(['indice: 22'])
    expect(seccionesDe(imp).slice(1).flatMap((s) => s.pistas)).toEqual([])
  })

  it('lo de antes del primer capitulo se reconoce plegado', () => {
    const imp = novela()
    expect(asomo(imp, seccionesDe(imp)[0] as Seccion)).toBe(
      'La sal en las lámparas · Marina Olvido · Para quien se quedó en el muelle. · Índice',
    )
  })
})

describe('ningun corte que se podia hacer deja de poder hacerse', () => {
  /** La regla de cuando se enseñaba el documento entero, copiada de aquella pantalla. */
  const cortablesDeAntes = (imp: Importacion): number[] =>
    imp.bloques.flatMap((b, i) => {
      const esTitulo = imp.cortes.some((c) => c.marcado && c.indice < i && finDeCabecera(c) >= i)
      return (b.tipo === 'parrafo' || b.tipo === 'subtitulo') && !corteEn(imp, i)?.marcado && !esTitulo ? [i] : []
    })

  const comprobar = (imp: Importacion): void => {
    const lineas = seccionesDe(imp).flatMap(lineasDe)
    // El documento entero, en orden y sin repetir: nada se queda sin sitio.
    expect(lineas.map((l) => l.indice)).toEqual(imp.bloques.map((_, i) => i))
    expect(lineas.filter((l) => l.cortable).map((l) => l.indice)).toEqual(cortablesDeAntes(imp))
    // Y cada seccion dice lo mismo que el capitulo que saldria.
    const caps = vistaImportacion(imp).capitulos
    expect(seccionesDe(imp).flatMap((s) => (s.corte ? [s.parrafos] : []))).toEqual(
      caps.map((c) => c.bloques.filter((b) => b.tipo === 'parrafo').length),
    )
  }

  /** Clics del autor en cualquier sitio, siempre los mismos. */
  function alAzar(imp: Importacion, semilla: number): AccionImportacion {
    const r = (semilla * 48271) % 2147483647
    const indice = r % Math.max(1, imp.bloques.length)
    const corte = imp.cortes[r % Math.max(1, imp.cortes.length)]?.indice ?? 0
    switch (semilla % 5) {
      case 0:
        return { tipo: 'marcar', indice: corte, marcado: r % 2 === 0 }
      case 1:
        return { tipo: 'lineaSiguiente', indice: corte, usar: r % 2 === 0 }
      case 2:
        return semilla % 25 === 2 ? { tipo: 'quitarVacios' } : { tipo: 'abrir', seccion: corte, abierta: true }
      default:
        return { tipo: 'cortarAqui', indice }
    }
  }

  it.each(readdirSync(FIXTURES).filter((f) => f.endsWith('.docx')))('en %s, tal cual y despues de cien clics', async (f) => {
    let imp = await docx(f)
    comprobar(imp)
    for (let i = 1; i <= 100; i += 1) {
      imp = reducirImportacion(imp, alAzar(imp, i))
      comprobar(imp)
    }
  })

  it('en la novela con indice, tambien', () => {
    let imp = novela()
    comprobar(imp)
    for (let i = 1; i <= 40; i += 1) {
      imp = reducirImportacion(imp, alAzar(imp, i))
      comprobar(imp)
    }
  })

  it('con las laminas de varios .md, cada una en la seccion de su capitulo', () => {
    const imp = desdeDialecto(
      [
        { nombre: 'cap01.md', texto: 'Capítulo 1: Uno\nTexto.\n[ilustración: final | el final]\n' },
        { nombre: 'cap02.md', texto: '[ilustración: apertura | la apertura]\nCapítulo 2: Dos\nMás texto.\n' },
      ],
      [],
      nuevoId,
    )
    comprobar(imp)
    expect(seccionesDe(imp).map((s) => lineasDe(s).map((l) => imp.bloques[l.indice]?.tipo))).toEqual([
      ['parrafo', 'parrafo', 'parrafo', 'ilustracion'],
      ['ilustracion', 'parrafo', 'parrafo', 'parrafo'],
    ])
  })
})

describe('el capitulo que la app no detecto se ve faltar con todo plegado', () => {
  it('un salto de pagina sin marcar sale en la fila de su capitulo', async () => {
    const imp = await docx('manuscrito-realista.docx')
    // Se quita la marca a mano: es como llegan los saltos ante una linea larga.
    const segundo = vistaImportacion(imp).indices[1] as number
    const conDuda: Importacion = {
      ...imp,
      cortes: imp.cortes.map((c) => (c.indice === segundo ? { ...c, marcado: false, motivo: 'saltoDePagina' } : c)),
    }
    const primero = vistaImportacion(conDuda).indices[0] as number
    expect(dichas(conDuda, primero)).toContain(`saltoDePagina: ${textoDeLinea(conDuda.bloques[segundo])}`)
  })

  it.each(['La tormenta', '4', 'IV', '12.'])('una linea suelta que parece un titulo, tambien: «%s»', (linea) => {
    const imp = texto('Capítulo 1: Uno', 'Llovía.', 'Mucho.', linea, 'El viento.', 'Capítulo 2: Dos', 'Fin.')
    expect(dichas(imp, 0)).toEqual([`lineaSuelta: ${linea}`])
    // Y un clic la vuelve capitulo, sin que quede como duda.
    const con = aplicar(imp, { tipo: 'cortarAqui', indice: 3 })
    expect(seccionesDe(con).map((s) => s.clave)).toEqual([0, 3, 5])
    expect(seccionesDe(con).flatMap((s) => s.pistas)).toEqual([])
    // Equivocarse cuesta otro: vuelve a salir donde estaba.
    expect(dichas(aplicar(con, { tipo: 'marcar', indice: 3, marcado: false }), 0)).toEqual([`lineaSuelta: ${linea}`])
  })

  it.each([
    ['dialogo sin raya', ['Llovía.', '¡Corre!', 'Corrió.']],
    ['dialogo entre comillas', ['Llovía.', '“Who is it”', 'Nadie contestó.']],
    ['una frase', ['Llovía.', 'Nadie contestó.', 'Corrió.']],
    ['un poema', ['Llovía.', 'La sal', 'El faro', 'La niebla', 'Corrió.']],
    ['la fecha pegada a la cabecera', ['Lisboa, 1936', 'Llovía.', 'Corrió.']],
    ['la ultima linea del capitulo', ['Llovía.', 'Corrió.', 'Fin']],
  ])('no se inventa dudas: %s', (_que, lineas) => {
    const imp = texto('Capítulo 1: Uno', ...lineas, 'Capítulo 2: Dos', 'Texto.')
    expect(lineasSueltas(imp)).toEqual([])
  })

  it('el titulo del libro, en la primera linea, no es un capitulo que falta', () => {
    expect(lineasSueltas(texto('La sal en las lámparas', 'Una novela.', 'Capítulo 1: Uno', 'Texto.'))).toEqual([])
  })

  it('un «Titulo 2» de Word es un subtitulo dicho por el autor, no una duda', async () => {
    const imp = await docx('capitulo-completo.docx')
    const parte = imp.bloques.findIndex((b) => b.tipo === 'subtitulo')
    expect(textoDeLinea(imp.bloques[parte])).toBe('Una parte')
    expect(lineasSueltas(imp)).toEqual([])
    // Y se puede cortar ahi igual que siempre.
    expect(seccionesDe(aplicar(imp, { tipo: 'cortarAqui', indice: parte }))).toHaveLength(2)
  })

  it('varias sueltas en un capitulo son una sola fila: un diario no llena la lista', () => {
    const dias = ['Lunes', 'Martes', 'Jueves'].flatMap((d) => [d, 'Llovía.', 'Mucho.'])
    const imp = texto('Capítulo 1: Uno', 'Texto.', ...dias, 'Capítulo 2: Dos', 'Texto.')
    expect(dichas(imp, 0)).toEqual(['sueltas: 3'])
  })

  it('un corte que quita el autor sigue a la vista, para devolverlo de un clic', () => {
    const imp = novela()
    const [primero, segundo] = vistaImportacion(imp).indices as [number, number]
    const sin = aplicar(imp, { tipo: 'marcar', indice: segundo, marcado: false })
    expect(dichas(sin, primero)).toEqual(['lineaCapitulo: Capítulo 2: El faro'])
    expect(seccionesDe(aplicar(sin, { tipo: 'cortarAqui', indice: segundo }))).toEqual(seccionesDe(imp))
  })

  it('con el capitulo abierto, el indice sale en su sitio y no dos veces', () => {
    const imp = aplicar(novela(), { tipo: 'abrir', seccion: ANTES, abierta: true })
    const antes = seccionesDe(imp)[0] as Seccion
    expect(antes.pistas).toEqual([])
    expect(antes.piezas.map((p) => p.tipo)).toEqual(['linea', 'linea', 'linea', 'linea', 'indice'])
  })
})

describe('el buscador de «¿Falta un capitulo?»', () => {
  const conLampara = (): Importacion =>
    texto(
      'Índice', 'Capítulo 1: El remite', 'Capítulo 2: La lámpara', 'Para Ana.',
      'Capítulo 1: El remite', 'Encendió la lámpara.', 'La LÁMPARA del faro', 'Llovía.',
      'Capítulo 2: La lámpara', 'Texto.',
    )
  const halladas = (imp: Importacion, q: string, maximo?: number): string[] =>
    buscarLineas(imp, q, maximo).lineas.map((l) => textoDeLinea(imp.bloques[l.indice]))

  it('sin tildes ni mayusculas, y las lineas mas cortas primero', () => {
    expect(halladas(conLampara(), ' lampara ')).toEqual([
      'La LÁMPARA del faro',
      'Encendió la lámpara.',
      'Capítulo 2: La lámpara',
    ])
  })

  it('las del indice no salen: dicen lo mismo y taparian la de verdad', () => {
    const imp = conLampara()
    expect(buscarLineas(imp, 'lampara').lineas.map((l) => l.indice)).not.toContain(2)
    // Salvo que el autor diga que esa si empieza un capitulo.
    const con = aplicar(imp, { tipo: 'marcar', indice: 2, marcado: true })
    expect(buscarLineas(con, 'lampara').lineas.map((l) => l.indice)).toContain(2)
  })

  it('dice donde esta cada una y si ya es un capitulo, sin cambiarla de sitio al cortar', () => {
    const imp = conLampara()
    expect(buscarLineas(imp, 'lampara').lineas[0]).toEqual({ indice: 6, seccion: 4, estado: 'libre' })
    const con = aplicar(imp, { tipo: 'cortarAqui', indice: 6 })
    expect(buscarLineas(con, 'lampara').lineas[0]).toEqual({ indice: 6, seccion: 6, estado: 'corte' })
  })

  it('el titulo en la segunda linea de una cabecera no se ofrece para cortar', () => {
    const imp = texto('CAPÍTULO UNO', 'El despertar', 'Llovía.')
    expect(buscarLineas(imp, 'despertar').lineas).toEqual([{ indice: 1, seccion: 0, estado: 'titulo' }])
  })

  it('todas las palabras, y dice cuantas deja fuera', () => {
    const imp = conLampara()
    expect(halladas(imp, 'faro lampara')).toEqual(['La LÁMPARA del faro'])
    expect(buscarLineas(imp, 'lampara', 1)).toMatchObject({ total: 3, lineas: [{ indice: 6 }] })
    expect(buscarLineas(imp, '  ')).toEqual({ lineas: [], total: 0 })
    expect(buscarLineas(imp, 'zepelín').total).toBe(0)
  })
})

describe('el titulo en la linea siguiente', () => {
  it('se ofrece lo contrario de lo que hay, y nada si no viene al caso', () => {
    const imp = texto('CAPÍTULO UNO', 'El despertar', 'Llovía.', 'Capítulo 2: Dos', 'Texto.')
    const [uno, dos] = imp.cortes
    expect(cambioDeTitulo(imp, uno!)).toBe('esTexto')
    expect(cambioDeTitulo(imp, dos!)).toBe(null)
    const una = aplicar(imp, { tipo: 'lineaSiguiente', indice: 0, usar: false })
    expect(cambioDeTitulo(una, una.cortes[0]!)).toBe('usarSiguiente')
  })
})

describe('recorte', () => {
  it('corta entre palabras, y no toca lo que cabe', () => {
    expect(recorte('El agua subía', 20)).toBe('El agua subía')
    expect(recorte('El agua subía, despacio', 16)).toBe('El agua subía…')
    expect(recorte('Esternocleidomastoideo', 8)).toBe('Esternoc…')
  })
})

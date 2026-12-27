import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { archivosDeZip, leerCopia } from '../src/app/abrir-copia'
import { abrirAlmacen, guardarProyecto, leerProyecto } from '../src/app/almacen'
import { zipDeCopia } from '../src/app/copia'
import { ESTADO_INICIAL, proyectoVacio, reducir, type Estado } from '../src/app/estado'
import { conEstilo, estiloNuevo, estilosDelLibro, leerEstilos, nombreRepetido, sinEstilo, textoDeEstilos } from '../src/app/estilos'
import { exportar } from '../src/app/exportar'
import { CAMPOS_DE_TEMA, TEMA_DE_AVISO, temasCambiados, volverATema } from '../src/app/impreso/temas'
import { versionNecesaria, type Extra, type Proyecto } from '../src/app/modelo'
import { CONFIG_IMPRESO_POR_DEFECTO, normalizarConfig, type ConfigImpreso } from '../src/core/impreso/config'
import { baseDe, CAMPOS_DE_ESTILO, ESTILOS_DE_LIBRO, IDS_ESTILOS, maquetacionDe, ponerEstilo } from '../src/core/impreso/estilos'
import { familia } from '../src/core/impreso/familias'
import { componerImpreso } from '../src/core/impreso/plan'
import { Fuente } from '../src/core/impreso/sfnt'
import type { Fuentes } from '../src/core/impreso/tipos'
import { contenidoDePrueba, FECHA } from '../scripts/impreso-prueba'

// Los estilos de libro: los de Pubteca, los que guarda el autor, y lo que «Más
// opciones» dice que ha cambiado respecto al estilo elegido.

const extra = (id: string, donde: 'inicio' | 'final'): Extra => ({ id, donde, tipo: 'dedicatoria', titulo: [], bloques: [], nombreArchivo: '' })
const libro: Proyecto = { ...proyectoVacio('p-estilos', 'c', 'b'), extras: [extra('ded', 'inicio'), extra('epi', 'inicio')], laminas: ['lamina'] }
const abierto: Estado = reducir(ESTADO_INICIAL, { tipo: 'abrir', proyecto: libro, imagenes: [] })
let reloj = 0
const con = (e: Estado, cambios: Partial<ConfigImpreso>): Estado => reducir(e, { tipo: 'impreso', cambios, ahora: (reloj += 60_000) })
const p = (e: Estado): Proyecto => e.proyecto as Proyecto

function fuentesDe(id: string): Fuentes {
  const f = (cara: string): Fuente => new Fuente(new Uint8Array(readFileSync(join(import.meta.dirname, '..', 'public', 'fuentes', 'impreso', `${familia(id).prefijo}-${cara}.ttf`))))
  return { regular: f('Regular'), cursiva: f('Italic'), negrita: f('Bold'), negritaCursiva: f('BoldItalic') }
}

describe('los estilos de Pubteca', () => {
  it('el Clásico es lo de siempre: un libro que nunca toco el impreso no cambia', () => {
    expect(maquetacionDe(CONFIG_IMPRESO_POR_DEFECTO)).toEqual(ESTILOS_DE_LIBRO.clasico)
    expect(CONFIG_IMPRESO_POR_DEFECTO.estilo).toBe('clasico')
    expect(temasCambiados(libro)).toEqual([])
  })

  it('cada uno da una linea comoda, y sin que haya que subirle un margen, en los tamaños de una novela', () => {
    const c0 = contenidoDePrueba()
    const cap = c0.capitulos[0] as (typeof c0.capitulos)[number]
    const parrafos = cap.bloques.filter((b) => b.tipo === 'p')
    // Paginas de sobra para que el medianil de KDP sea el de una novela de verdad.
    const contenido = { ...c0, capitulos: Array.from({ length: 12 }, () => ({ ...cap, bloques: Array.from({ length: 8 }, () => parrafos).flat() })) }
    for (const id of IDS_ESTILOS) {
      const fuentes = fuentesDe(ESTILOS_DE_LIBRO[id].fuente)
      for (const [corte, destino] of [['5x8', 'kdp'], ['5.5x8.5', 'kdp'], ['6x9', 'kdp'], ['6x9', 'ingram']]) {
        // El Clásico es de antes de los estilos: en IngramSpark se le suben dos margenes, y no se puede tocar.
        if (id === 'clasico' && destino === 'ingram') continue
        const r = componerImpreso(contenido, normalizarConfig({ ...ponerEstilo(id), corte, destino }), fuentes)
        const malos = r.avisos.filter((a) => a.codigo === 'medidaFuera' || a.codigo === 'margenSubido' || a.codigo === 'faltanGlifos')
        expect(malos, `${id} en ${corte} para ${destino}`).toEqual([])
      }
    }
  }, 30_000)

  it('ningun estilo es igual que otro, y todos estan dentro de los rangos', () => {
    const vistos = IDS_ESTILOS.map((id) => JSON.stringify(ESTILOS_DE_LIBRO[id]))
    expect(new Set(vistos).size).toBe(IDS_ESTILOS.length)
    for (const id of IDS_ESTILOS) expect(maquetacionDe(normalizarConfig(ESTILOS_DE_LIBRO[id]))).toEqual(ESTILOS_DE_LIBRO[id])
  })

  it('elegir uno cambia la maquetacion entera y nada de lo que es del libro', () => {
    const suyo = con(abierto, { destino: 'ingram', corte: '5x8', papel: 'blanco', tinta: 'premium', isbn: '978-84-09-12345-2', laminas: 'omitir' })
    const e = con(suyo, ponerEstilo('elegante'))
    expect(maquetacionDe(p(e).impreso as ConfigImpreso)).toEqual(ESTILOS_DE_LIBRO.elegante)
    expect(p(e).impreso).toMatchObject({ estilo: 'elegante', destino: 'ingram', corte: '5x8', papel: 'blanco', tinta: 'premium', isbn: '978-84-09-12345-2', laminas: 'omitir' })
    // Y se deshace de una vez.
    expect(p(reducir(e, { tipo: 'deshacer' })).impreso).toEqual(p(suyo).impreso)
  })
})

describe('que ha cambiado el autor', () => {
  it('los temas se reparten todos los campos de un estilo, sin repetir ninguno', () => {
    expect(Object.values(CAMPOS_DE_TEMA).flat().sort()).toEqual([...CAMPOS_DE_ESTILO].sort())
  })

  it('se compara con el estilo elegido: elegir «Elegante» no es cambiar la letra', () => {
    const e = con(abierto, ponerEstilo('elegante'))
    expect(temasCambiados(p(e))).toEqual([])
    expect(temasCambiados(p(con(e, { cuerpo: 11 })))).toEqual(['letra'])
    expect(temasCambiados(p(con(e, { margenes: { ...ESTILOS_DE_LIBRO.elegante.margenes, exterior: 21 }, folio: 'arriba' })))).toEqual(['margenes', 'numeros'])
  })

  it('dejar fuera una pagina extra, cambiarlas de orden o quitar las laminas es «qué páginas lleva»', () => {
    const [a, b] = [{ id: 'ded', donde: 'inicio' as const, incluir: true }, { id: 'epi', donde: 'inicio' as const, incluir: true }]
    expect(temasCambiados(p(con(abierto, { extras: [a, b] })))).toEqual([])
    expect(temasCambiados(p(con(abierto, { extras: [b, a] })))).toEqual(['paginas'])
    expect(temasCambiados(p(con(abierto, { extras: [{ ...a, incluir: false }, b] })))).toEqual(['paginas'])
    expect(temasCambiados(p(con(abierto, { laminas: 'omitir' })))).toEqual(['paginas'])
    // Sin laminas en el libro, esa opcion no se ve: no puede contar como cambiada.
    expect(temasCambiados({ ...p(con(abierto, { laminas: 'omitir' })), laminas: [] })).toEqual([])
  })

  it('volver atras deja ese tema como su estilo, y los demas como estaban', () => {
    let e = con(abierto, ponerEstilo('moderno'))
    e = con(e, { cuerpo: 11, caida: 'baja', indice: true, laminas: 'omitir', extras: [{ id: 'epi', donde: 'final', incluir: false }] })
    expect(temasCambiados(p(e))).toEqual(['letra', 'capitulos', 'paginas'])
    e = con(e, volverATema(p(e), 'letra'))
    expect(temasCambiados(p(e))).toEqual(['capitulos', 'paginas'])
    e = con(e, volverATema(p(e), 'paginas'))
    expect(temasCambiados(p(e))).toEqual(['capitulos'])
    expect(p(e).impreso?.caida).toBe('baja')
  })

  it('un aviso que se arregla en un tema escondido sabe cual abrir', () => {
    expect(TEMA_DE_AVISO.medidaFuera).toBe('letra')
    expect(TEMA_DE_AVISO.margenSubido).toBe('margenes')
    expect(TEMA_DE_AVISO.laminasOmitidas).toBe('paginas')
  })
})

describe('los estilos que guarda el autor', () => {
  const mio = estiloNuevo('e-1', '  Mis   novelas ', { ...ESTILOS_DE_LIBRO.elegante, cuerpo: 11 })

  it('sirve en otro libro, y desde ahi se mide lo que cambia', () => {
    expect(mio.nombre).toBe('Mis novelas')
    const e = con(abierto, ponerEstilo(mio))
    expect(p(e).impreso).toMatchObject({ estilo: 'e-1', cuerpo: 11, fuente: 'eb-garamond' })
    expect(temasCambiados(p(e))).toEqual([])
    expect(temasCambiados(p(con(e, { cuerpo: 12 })))).toEqual(['letra'])
    // Al pasar a uno de Pubteca, el suyo no se queda dentro del libro.
    expect(p(con(e, ponerEstilo('clasico'))).impreso?.propio).toBeUndefined()
  })

  it('el libro lo lleva entero: va en la copia (.zip) y en IndexedDB, aunque se borre de la lista', async () => {
    const q = p(con(abierto, ponerEstilo(mio)))
    // No hace falta otro formato: una version vieja solo pierde el nombre del estilo.
    expect(versionNecesaria(q)).toBe(3)
    const db = await abrirAlmacen()
    await guardarProyecto(db, q, 1000)
    expect((await leerProyecto(db, q.id))?.impreso?.propio).toEqual(mio)
    db.close()
    let n = 0
    const zip = zipDeCopia(exportar({ ...q, laminas: [] }, new Map(), new Map()), { ...q, laminas: [] }, new Map(), FECHA)
    const r = leerCopia(archivosDeZip(zip) as Map<string, Uint8Array>, (x) => `${x}-${++n}`)
    if (!r.ok) throw new Error(r.error)
    const c = r.copia.proyecto.impreso as ConfigImpreso
    expect(c.propio).toEqual(mio)
    expect(baseDe(c).cuerpo).toBe(11)
    // Y en su pantalla sale para elegirlo, aunque en este navegador no este guardado.
    expect(estilosDelLibro([], c.propio)).toEqual([mio])
    expect(estilosDelLibro([mio], c.propio)).toEqual([mio])
  })

  it('un libro que dice un estilo que no se encuentra parte del Clásico, y no pierde sus ajustes', () => {
    const c = normalizarConfig({ estilo: 'perdido', cuerpo: 13 })
    expect([c.estilo, c.cuerpo, c.propio]).toEqual(['clasico', 13, undefined])
    // Uno que se hace pasar por el de Pubteca no lo tapa.
    expect(normalizarConfig({ estilo: 'clasico', propio: { ...mio, id: 'clasico' } }).propio).toBeUndefined()
  })

  it('la lista va y vuelve; lo que no se entienda se queda fuera sin tirar lo demas', () => {
    expect(leerEstilos(textoDeEstilos([mio]))).toEqual([mio])
    expect(leerEstilos(JSON.stringify([{ nombre: 'sin id' }, null, mio, { ...mio, nombre: 'repetido' }, { ...mio, id: 'e-2', nombre: ' ' }]))).toEqual([mio])
    expect(leerEstilos(JSON.stringify([{ ...mio, valores: { cuerpo: 900 } }]))[0]?.valores).toMatchObject({ cuerpo: 16, fuente: 'source-serif-4' })
    for (const roto of [null, '', 'no es json', '{"a":1}']) expect(leerEstilos(roto)).toEqual([])
  })

  it('guardar encima lo cambia sin moverlo; borrar quita ese; dos no se llaman igual', () => {
    const otro = estiloNuevo('e-2', 'Poesía', ESTILOS_DE_LIBRO.moderno)
    const lista = [mio, otro]
    const cambiado = { ...mio, valores: ESTILOS_DE_LIBRO.grande }
    expect(conEstilo(lista, cambiado)).toEqual([cambiado, otro])
    expect(conEstilo([mio], otro)).toEqual(lista)
    expect(sinEstilo(lista, 'e-1')).toEqual([otro])
    expect(nombreRepetido(lista, ' poesía ')).toBe(true)
    expect(nombreRepetido(lista, 'Cuentos')).toBe(false)
  })
})

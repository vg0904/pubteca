import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { desdeDialecto, reducirImportacion, type Importacion } from '../src/app/importacion'
import { inspeccionarImagen } from '../src/core/imagen-inspeccion'
import { abrirListas, borrarLista, DIAS_LISTA, guardarLista, leerLista, limpiarListas, type Listas } from '../src/app/lista-guardada'

/** La lista de una importacion a medias, para que recargar no se lleve los cortes hechos a mano. */

const DIA = 24 * 60 * 60 * 1000
let db: Listas
beforeEach(async () => {
  indexedDB = new IDBFactory()
  db = await abrirListas()
})
afterEach(() => db.close())

function manuscrito(): Importacion {
  let n = 0
  const bytes = new Uint8Array([1, 2, 3])
  return desdeDialecto(
    [{ nombre: 'faro.md', texto: '# Capítulo 1\n\nLlegó de noche.\n\n# Capítulo 2\n\nNadie abrió.' }],
    [{ id: 'img', nombreOriginal: 'mapa.png', bytes, info: inspeccionarImagen(bytes) }],
    (x) => `${x}-${++n}`,
  )
}
const quitar = (imp: Importacion): Importacion => reducirImportacion(imp, { tipo: 'marcar', indice: imp.cortes[0]?.indice ?? 0, marcado: false })
const cuantas = async (): Promise<number[]> => Promise.all([db.count('documentos'), db.count('correcciones')])

describe('la lista guardada', () => {
  it('vuelve tal como se dejo, con sus imagenes y el libro desde el que se empezo', async () => {
    const imp = manuscrito()
    const corregida = quitar(imp)
    const de = { libro: 'faro', seccion: 'extras', parte: 'x1' } as const
    await guardarLista(db, 'l', imp, de, 0)
    await guardarLista(db, 'l', corregida, de, 1)
    expect(await leerLista(db, 'l')).toEqual({ importacion: corregida, de })
    expect(corregida.corregida).toBe(true)
  })

  it('dos a la vez no se pisan', async () => {
    const imp = manuscrito()
    await Promise.all([guardarLista(db, 'a', imp, null, 0), guardarLista(db, 'b', quitar(imp), null, 0)])
    expect((await leerLista(db, 'a'))?.importacion.corregida).toBe(false)
    expect((await leerLista(db, 'b'))?.importacion.corregida).toBe(true)
  })

  it('al borrarla no queda nada del manuscrito', async () => {
    await guardarLista(db, 'l', manuscrito(), null, 0)
    await borrarLista(db, 'l')
    expect(await leerLista(db, 'l')).toBeNull()
    expect(await cuantas()).toEqual([0, 0])
  })

  it('la que nadie toca se borra a los dias, entera; la de ayer no', async () => {
    await guardarLista(db, 'vieja', manuscrito(), null, 0)
    await guardarLista(db, 'ayer', manuscrito(), null, (DIAS_LISTA - 1) * DIA)
    expect(await limpiarListas(db, DIAS_LISTA * DIA)).toBe(1)
    expect(await leerLista(db, 'ayer')).not.toBeNull()
    expect(await cuantas()).toEqual([1, 1])
  })

  it('si otra pestaña la limpio, la siguiente correccion la vuelve a guardar entera', async () => {
    const imp = manuscrito()
    await guardarLista(db, 'l', imp, null, 0)
    await limpiarListas(db, DIAS_LISTA * DIA)
    await guardarLista(db, 'l', quitar(imp), null, DIAS_LISTA * DIA)
    expect((await leerLista(db, 'l'))?.importacion).toEqual(quitar(imp))
  })

  it('la de otra version de la app no se intenta leer, y se limpia', async () => {
    await guardarLista(db, 'l', manuscrito(), null, 0)
    const guardada = await db.get('correcciones', 'l')
    if (guardada) await db.put('correcciones', { ...guardada, formato: 0 })
    expect(await leerLista(db, 'l')).toBeNull()
    await limpiarListas(db, 1)
    expect(await cuantas()).toEqual([0, 0])
  })

  it('SI ESTO FALLA, sube FORMATO_LISTA: una lista guardada antes no tiene la forma de ahora', () => {
    const imp = manuscrito()
    expect(Object.keys(imp).sort()).toEqual([
      'abiertos', 'bloques', 'corregida', 'cortes', 'datos', 'descartado', 'dudasAbiertas', 'faltan',
      'huerfanos', 'imagenes', 'indiceAbierto', 'nombre', 'origen', 'sobrantes', 'viendo',
    ])
    expect(Object.keys(imp.cortes[0] ?? {}).sort()).toEqual(['etiqueta', 'finCabecera', 'indice', 'inicioAperturas', 'marcado', 'motivo', 'titulo'])
  })
})

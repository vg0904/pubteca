// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirAlmacen, guardarProyecto, listarProyectos } from '../src/app/almacen'
import { zipDeCopia } from '../src/app/copia'
import { exportar } from '../src/app/exportar'
import { DATOS_POR_DEFECTO, type Proyecto } from '../src/app/modelo'
import App from '../src/app/ui/App'
import { CLAVE_GUARDADA } from '../src/i18n'

/** La pantalla de inicio dentro de la app entera: lo que ve quien llega, segun tenga libros o no. */

let raiz: Root | null = null
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  // jsdom no maqueta: ni mide la barra ni se desplaza hasta un bloque.
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('scrollTo', () => undefined)
  Element.prototype.scrollIntoView = () => undefined
  localStorage.setItem(CLAVE_GUARDADA, 'es')
  history.replaceState(null, '', '/')
})
afterEach(() => {
  raiz?.unmount()
  raiz = null
  vi.unstubAllGlobals()
})

function abrirApp(): void {
  const caja = document.createElement('div')
  document.body.replaceChildren(caja)
  raiz = createRoot(caja)
  raiz.render(createElement(App))
}

const espera = { timeout: 5000, interval: 20 }
const buscar = <T extends Element>(selector: string): Promise<T> =>
  vi.waitFor(() => {
    const el = document.querySelector<T>(selector)
    if (!el) throw new Error(`no esta ${selector}`)
    return el
  }, espera)
const pulsar = async (selector: string): Promise<void> => (await buscar<HTMLButtonElement>(`${selector}:not(:disabled)`)).click()

const novela = (id: string, titulo: string): Proyecto => ({
  id,
  version: 1,
  datos: { ...DATOS_POR_DEFECTO, titulo, autor: 'Marina Sol' },
  capitulos: [
    {
      id: `${id}-c`,
      etiqueta: 'Capítulo 1',
      titulo: [{ texto: 'La lámpara', marcas: [] }],
      aperturas: [],
      bloques: [{ id: `${id}-b`, tipo: 'parrafo', tramos: [{ texto: 'Llegó de noche.', marcas: [] }] }],
    },
  ],
  extras: [],
  laminas: [],
  portada: {},
})

async function guardar(...libros: readonly (readonly [Proyecto, number])[]): Promise<void> {
  const db = await abrirAlmacen()
  for (const [p, cuando] of libros) await guardarProyecto(db, p, cuando)
  db.close()
}

describe('quien entra por primera vez', () => {
  it('ve los tres formatos y como empezar', async () => {
    abrirApp()
    const inicio = await buscar('.inicio:not(.cargando)')
    expect([...inicio.querySelectorAll('.inicio-sale h2')].map((h) => h.textContent)).toEqual([
      'Libro electrónico',
      'Libro impreso',
      'Libro para la web',
    ])
    expect([...inicio.querySelectorAll('.inicio-empezar button')].map((b) => b.textContent)).toEqual([
      'Elegir archivos…',
      'Pegar texto…',
      'Empezar a escribir',
      'Abrir copia (.zip)',
    ])
    expect(inicio.querySelector('.tus-libros')).toBeNull()
  })

  it('sabe, antes de elegir el archivo, que el texto se trae ya corregido', async () => {
    abrirApp()
    const aviso = await buscar('.inicio:not(.cargando) .inicio-corregido')
    expect(aviso.textContent).toBe('Trae tu texto ya editado y corregido. Pubteca lo convierte en libro, pero no corrige lo escrito.')
    expect(aviso.compareDocumentPosition(await buscar('.inicio-acciones')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('si aqui no se puede guardar, se dice, y la pantalla no se queda esperando la lista', async () => {
    vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      throw new Error('ventana privada')
    })
    abrirApp()
    await buscar('.inicio:not(.cargando) .alerta.nivel-error')
    await buscar('.inicio-sale')
  })
})

describe('quien ya tiene libros', () => {
  it('los ve antes que nada, y sin la presentacion', async () => {
    await guardar([novela('a', 'Cartas desde el invernadero'), 1000], [novela('b', 'El faro de Punta Lobos'), 2000])
    abrirApp()
    const lista = await buscar('.tus-libros')
    expect([...lista.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['El faro de Punta Lobos', 'Cartas desde el invernadero'])
    expect(document.querySelector('.inicio-sale')).toBeNull()
    const empezar = await buscar('.inicio-empezar')
    // El aviso es para cada libro que se empieza, no solo para el primero.
    expect(empezar.querySelector('.inicio-corregido')).not.toBeNull()
    expect(lista.compareDocumentPosition(empezar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Cada boton dice de que libro es: los de todas las filas se llaman igual.
    for (const b of lista.querySelectorAll('button')) {
      const datos = document.getElementById(b.getAttribute('aria-describedby') ?? '')
      expect(datos?.textContent).toBe(b.closest('li')?.firstElementChild?.textContent)
    }
  })

  it('al volver de crear el primero no pasa por la presentacion', async () => {
    abrirApp()
    await buscar('.inicio:not(.cargando)')
    await pulsar('.tarjeta-accion.nuevo button')
    await buscar('.barra')
    const vista: string[] = []
    const mirar = new MutationObserver(() => {
      if (document.querySelector('.inicio:not(.cargando) .inicio-sale')) vista.push('presentacion')
    })
    mirar.observe(document.body, { subtree: true, childList: true, attributes: true })
    await pulsar('.barra .marca')
    await buscar('.tus-libros')
    mirar.disconnect()
    expect(vista).toEqual([])
  })
})

describe('abrir una copia de un libro que ya esta', () => {
  it('soltada en cualquier parte, quedan dos y se sabe cual es la copia', async () => {
    const p = novela('a', 'El faro de Punta Lobos')
    await guardar([p, Date.now() - 60_000])
    abrirApp()
    await buscar('.tus-libros')

    const zip = zipDeCopia(exportar(p, new Map(), new Map()), p, new Map(), new Date('2024-10-22T10:00:00Z'))
    const soltar = new Event('drop', { bubbles: true, cancelable: true })
    const archivo = new File([zip as Uint8Array<ArrayBuffer>], 'faro.zip', { type: 'application/zip' })
    Object.assign(soltar, { dataTransfer: { types: ['Files'], files: [archivo] } })
    document.body.dispatchEvent(soltar)

    await pulsar('.confirmar-copia .boton-principal')
    await buscar('.barra')
    await vi.waitFor(async () => {
      const db = await abrirAlmacen()
      const n = (await listarProyectos(db)).length
      db.close()
      expect(n).toBe(2)
    }, espera)
    await pulsar('.barra .marca')

    // La copia se guardo la ultima, asi que va la primera: sin decir de donde
    // viene, pareceria la buena.
    const filas = await vi.waitFor(() => {
      const r = [...document.querySelectorAll('.tus-libros li')]
      expect(r).toHaveLength(2)
      return r
    }, espera)
    expect(filas.map((f) => f.querySelector('h3')?.textContent)).toEqual(['El faro de Punta Lobos', 'El faro de Punta Lobos'])
    expect(filas.map((f) => f.querySelector('.de-copia')?.textContent)).toEqual(['Abierto desde la copia del 22 de octubre de 2024', undefined])
  }, 20_000)
})

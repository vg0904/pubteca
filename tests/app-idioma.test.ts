// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirAlmacen, leerProyecto, listarProyectos } from '../src/app/almacen'
import App from '../src/app/ui/App'
import { CLAVE_GUARDADA } from '../src/i18n'

/**
 * La app entera, montada: el fallo que protege no estaba en el Guardador, que
 * tiene sus tests, sino en CUANDO lo creaba el componente.
 */

let raiz: Root
beforeEach(() => {
  // jsdom no maqueta: ni mide la barra ni se desplaza hasta un bloque.
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('scrollTo', () => undefined)
  Element.prototype.scrollIntoView = () => undefined
  localStorage.setItem(CLAVE_GUARDADA, 'es')
  history.replaceState(null, '', '/')
  const caja = document.createElement('div')
  document.body.replaceChildren(caja)
  raiz = createRoot(caja)
  raiz.render(createElement(App))
})
afterEach(() => {
  raiz.unmount()
  vi.unstubAllGlobals()
})

const espera = { timeout: 5000, interval: 20 }
const buscar = <T extends Element>(selector: string): Promise<T> =>
  vi.waitFor(() => {
    const el = document.querySelector<T>(selector)
    if (!el) throw new Error(`no esta ${selector}`)
    return el
  }, espera)

const capitulosGuardados = async (): Promise<number> => {
  const db = await abrirAlmacen()
  try {
    const [libro] = await listarProyectos(db)
    return libro ? ((await leerProyecto(db, libro.id))?.capitulos.length ?? 0) : 0
  } finally {
    db.close()
  }
}

describe('cambiar el idioma con un libro abierto', () => {
  it('EL FALLO: lo que se hace despues se sigue guardando', async () => {
    // Antes, cambiar de idioma creaba otro Guardador, que no sabia que habia
    // guardado: el primer cambio daba «abierto en otra pestaña» y nada de lo
    // que se escribia desde entonces llegaba al almacen.
    ;(await buscar<HTMLButtonElement>('.tarjeta-accion.nuevo button:not(:disabled)')).click()
    await vi.waitFor(async () => expect(await capitulosGuardados()).toBe(1), espera)

    const idioma = await buscar<HTMLSelectElement>('.barra select')
    idioma.value = 'en'
    idioma.dispatchEvent(new Event('change', { bubbles: true }))
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('en'), espera)
    // El almacen se abre sin esperar a nadie: se le da tiempo a que lo hiciera otra vez.
    await new Promise((r) => setTimeout(r, 100))

    ;(await buscar<HTMLButtonElement>('.lateral-acciones button')).click()
    await vi.waitFor(async () => expect(await capitulosGuardados()).toBe(2), espera)
    expect(document.querySelector('.conflicto')).toBeNull()
  }, 20_000)
})

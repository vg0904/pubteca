// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { createElement, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { abrirAlmacen, borrarProyecto, guardarProyecto, leerProyecto } from '../src/app/almacen'
import { abrirListas } from '../src/app/lista-guardada'
import { DATOS_POR_DEFECTO, type Capitulo, type Proyecto } from '../src/app/modelo'
import { Repositorio } from '../src/app/repositorio'
import App from '../src/app/ui/App'
import { CLAVE_GUARDADA } from '../src/i18n'
import { ui as es } from '../src/i18n/es'

/** «Atras», «Adelante» y recargar en la app entera, con el historial de verdad (el de jsdom). */

// Mas que lo que espera cada paso: asi, al fallar, se dice cual.
vi.setConfig({ testTimeout: 20_000 })

let raiz: Root | null = null
const preguntas: string[] = []
let respuesta = true
beforeEach(() => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  // jsdom no maqueta: ni mide la barra ni se desplaza hasta un bloque.
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} })
  vi.stubGlobal('scrollTo', () => undefined)
  Element.prototype.scrollIntoView = () => undefined
  localStorage.setItem(CLAVE_GUARDADA, 'es')
  preguntas.length = 0
  respuesta = true
  vi.stubGlobal('confirm', (texto: string) => {
    preguntas.push(texto)
    return respuesta
  })
  history.replaceState(null, '', '/pubteca/')
})
afterEach(() => {
  raiz?.unmount()
  raiz = null
  vi.unstubAllGlobals()
})

/** Con StrictMode, como en main.tsx: React lo hace todo dos veces, y abrir solo un libro no puede. */
function abrirApp(): void {
  const caja = document.createElement('div')
  document.body.replaceChildren(caja)
  raiz = createRoot(caja)
  raiz.render(createElement(StrictMode, null, createElement(App)))
}
/** Lo que hace el navegador: la pagina se va, y vuelve con la misma direccion y su historial. */
async function recargar(): Promise<void> {
  window.dispatchEvent(new Event('pagehide'))
  await new Promise((r) => setTimeout(r, 50))
  raiz?.unmount()
  abrirApp()
}

const espera = { timeout: 5000, interval: 10 }
const buscar = <T extends Element>(selector: string): Promise<T> =>
  vi.waitFor(() => {
    const el = document.querySelector<T>(selector)
    if (!el) throw new Error(`no esta ${selector}`)
    return el
  }, espera)
const pulsar = async (selector: string): Promise<void> => (await buscar<HTMLButtonElement>(`${selector}:not(:disabled)`)).click()
const conTexto = async (selector: string, texto: string): Promise<void> =>
  (await vi.waitFor(() => {
    const el = [...document.querySelectorAll<HTMLElement>(selector)].find((x) => x.textContent?.includes(texto))
    if (!el) throw new Error(`no esta «${texto}» en ${selector}`)
    return el
  }, espera)).click()

/** Lo que se ve: el nombre de la pantalla, y en un capitulo, cual. */
const pantalla = (): string => {
  if (document.querySelector('.volviendo')) return 'abriendo'
  if (document.querySelector('.inicio')) return 'inicio'
  if (document.querySelector('.importar')) return 'lista'
  const activa = document.querySelector('#indice [aria-current="page"]')
  return activa?.textContent ?? '?'
}
const seVe = (que: string): Promise<void> => vi.waitFor(() => expect(pantalla()).toContain(que), espera)
/** Para lo que NO tiene que pasar: el historial de jsdom responde en unos milisegundos. */
const unRato = (): Promise<void> => new Promise((r) => setTimeout(r, 120))
const atras = (): void => history.back()
const adelante = (): void => history.forward()

const capitulo = (id: string, etiqueta: string): Capitulo => ({
  id,
  etiqueta,
  titulo: [],
  aperturas: [],
  bloques: [{ id: `${id}-b`, tipo: 'parrafo', tramos: [{ texto: 'Llegó de noche.', marcas: [] }] }],
})
const novela = (id: string, titulo: string): Proyecto => ({
  id,
  version: 1,
  datos: { ...DATOS_POR_DEFECTO, titulo, autor: 'Marina Sol' },
  capitulos: [capitulo(`${id}-1`, 'Capítulo 1'), capitulo(`${id}-2`, 'Capítulo 2'), capitulo(`${id}-3`, 'Capítulo 3')],
  extras: [],
  laminas: [],
  portada: {},
})
async function enElAlmacen<T>(f: (db: Awaited<ReturnType<typeof abrirAlmacen>>) => Promise<T>): Promise<T> {
  const db = await abrirAlmacen()
  try {
    return await f(db)
  } finally {
    db.close()
  }
}
const FARO = novela('faro', 'El faro de Punta Lobos')
const guardarFaro = (): Promise<unknown> => enElAlmacen((db) => guardarProyecto(db, FARO, 1000))

async function abrirElFaro(): Promise<void> {
  await guardarFaro()
  abrirApp()
  await conTexto('.tus-libros button', es.inicio.continuar)
  await seVe('Capítulo 1')
}
const irAlCapitulo = async (n: number): Promise<void> => {
  await conTexto('.capitulo-nombre', `Capítulo ${n}`)
  await seVe(`Capítulo ${n}`)
}
const irA = async (seccion: string): Promise<void> => {
  await conTexto('.secciones button', seccion)
  await seVe(seccion)
}

const MANUSCRITO = ['Capítulo 1', 'Llegó de noche.', 'Capítulo 2', 'Nadie abrió la puerta.', 'Capítulo 3', 'El farol seguía encendido.'].join('\n\n')
async function escribirEn(selector: string, texto: string): Promise<void> {
  const campo = await buscar<HTMLTextAreaElement | HTMLInputElement>(selector)
  const proto = campo instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')?.set?.call(campo, texto)
  campo.dispatchEvent(new Event('input', { bubbles: true }))
}
async function pegarManuscrito(): Promise<void> {
  await conTexto('.inicio button', es.importar.pegar)
  await escribirEn('.pegar textarea', MANUSCRITO)
  await pulsar('.pegar .boton-principal')
  await seVe('lista')
}
const cuantosCapitulos = (): number => document.querySelectorAll('.lista-importados > li').length
/** Quita el corte del ultimo capitulo: la correccion hecha a mano que no se puede perder. */
async function corregir(): Promise<void> {
  const antes = cuantosCapitulos()
  const botones = [...document.querySelectorAll<HTMLButtonElement>('.lista-importados button')].filter((b) => b.textContent === es.importar.noCortar)
  botones[botones.length - 1]?.click()
  await vi.waitFor(() => expect(cuantosCapitulos()).toBe(antes - 1), espera)
}
const listasGuardadas = async (): Promise<number> => {
  const db = await abrirListas()
  try {
    return (await db.count('documentos')) + (await db.count('correcciones'))
  } finally {
    db.close()
  }
}

describe('dentro de un libro', () => {
  it('«Atras» recorre las pantallas, vuelve al inicio, y «Adelante» hace el camino contrario', async () => {
    await abrirElFaro()
    await irAlCapitulo(2)
    await irA(es.secciones.datos)
    atras()
    await seVe('Capítulo 2')
    atras()
    await seVe('Capítulo 1')
    atras()
    await seVe('inicio')
    adelante()
    await seVe('Capítulo 1')
    adelante()
    await seVe('Capítulo 2')
    adelante()
    await seVe(es.secciones.datos)
    expect(preguntas).toEqual([])
  })

  it('pulsar «Atras» nada mas aparecer el libro vuelve al inicio: la direccion cambia a la vez que la pantalla', async () => {
    await guardarFaro()
    abrirApp()
    // Se ve unos milisegundos: mirar cada poco, como hace `seVe`, no siempre lo pilla.
    const aparecio = new Promise<string>((r) => {
      const ojo = new MutationObserver(() => {
        if (!document.querySelector('.barra')) return
        ojo.disconnect()
        r(location.hash)
        atras()
      })
      ojo.observe(document.body, { subtree: true, childList: true })
    })
    await conTexto('.tus-libros button', es.inicio.continuar)
    expect(await aparecio).toBe('#libro/faro/capitulos/faro-1')
    await seVe('inicio')
    adelante()
    await seVe('Capítulo 1')
  })

  it('recargar deja en el mismo libro y la misma pantalla, sin pasar por el inicio', async () => {
    await abrirElFaro()
    await irAlCapitulo(3)
    const vistas: string[] = []
    const mirar = new MutationObserver(() => vistas.push(pantalla()))
    mirar.observe(document.body, { subtree: true, childList: true })
    await recargar()
    await seVe('Capítulo 3')
    mirar.disconnect()
    expect(vistas).not.toContain('inicio')
    // Y el camino de antes sigue ahi.
    atras()
    await seVe('Capítulo 1')
    atras()
    await seVe('inicio')
  })

  it('con la direccion de un libro en una pestaña nueva, «Atras» lleva al inicio de Pubteca', async () => {
    await guardarFaro()
    history.replaceState(null, '', '/pubteca/#libro/faro/cubierta')
    abrirApp()
    await seVe(es.secciones.cubierta)
    atras()
    await seVe('inicio')
    expect(location.pathname + location.hash).toBe('/pubteca/')
  })

  it('un capitulo borrado se salta', async () => {
    await abrirElFaro()
    await irAlCapitulo(2)
    await irAlCapitulo(3)
    await irA(es.secciones.datos)
    // Se borra el 3 desde su menu, que es por donde se paso.
    const menus = document.querySelectorAll<HTMLButtonElement>('.capitulos .menu-boton')
    menus[2]?.click()
    await conTexto('.capitulos .menu [role^="menuitem"], .capitulos .menu li button', es.capitulos.borrar)
    await vi.waitFor(() => expect(document.querySelectorAll('.capitulo-nombre')).toHaveLength(2), espera)
    atras()
    await seVe('Capítulo 2')
  })

  it('lo ultimo que se escribio esta al volver, sin avisar de otra pestaña', async () => {
    await abrirElFaro()
    await irA(es.secciones.datos)
    await escribirEn('.principal input[type="text"]', 'Otro título')
    // Sin esperar al autoguardado: salir y volver.
    atras()
    await seVe('Capítulo 1')
    atras()
    await seVe('inicio')
    adelante()
    await seVe('Capítulo 1')
    expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe('Otro título')
    await pulsar('.lateral-acciones button')
    await vi.waitFor(async () => expect((await enElAlmacen((db) => leerProyecto(db, 'faro')))?.capitulos).toHaveLength(4), espera)
    expect(document.querySelector('.conflicto')).toBeNull()
  })

  it('al recargar tambien se sigue guardando, aunque despues se cambie de idioma', async () => {
    await abrirElFaro()
    await recargar()
    await seVe('Capítulo 1')
    const idioma = await buscar<HTMLSelectElement>('.barra select')
    idioma.value = 'en'
    idioma.dispatchEvent(new Event('change', { bubbles: true }))
    await vi.waitFor(() => expect(document.documentElement.lang).toBe('en'), espera)
    await pulsar('.lateral-acciones button')
    await vi.waitFor(async () => expect((await enElAlmacen((db) => leerProyecto(db, 'faro')))?.capitulos).toHaveLength(4), espera)
    expect(document.querySelector('.conflicto')).toBeNull()
  })

  it('con un menu abierto, lo cierra y no cambia de pantalla', async () => {
    await abrirElFaro()
    await irAlCapitulo(2)
    document.querySelector<HTMLButtonElement>('.capitulos .menu-boton')?.click()
    await buscar('.capitulos .menu ul')
    atras()
    await vi.waitFor(() => expect(document.querySelector('.capitulos .menu ul')).toBeNull(), espera)
    await unRato()
    expect(pantalla()).toContain('Capítulo 2')
    expect(location.hash).toBe('#libro/faro/capitulos/faro-2')
    atras()
    await seVe('Capítulo 1')
  })

  it('lo escrito justo antes de saltar a otro libro sigue ahi al volver', async () => {
    await guardarFaro()
    await enElAlmacen((db) => guardarProyecto(db, novela('niebla', 'La casa de la niebla'), 500))
    history.replaceState(null, '', '/pubteca/#libro/niebla/datos')
    abrirApp()
    await seVe(es.secciones.datos)
    await pulsar('.barra .marca')
    await conTexto('.tus-libros button', es.inicio.continuar)
    await irA(es.secciones.datos)
    await escribirEn('.principal input[type="text"]', 'Otro título')
    history.go(-3)
    const titulo = (t: string): Promise<void> => vi.waitFor(() => expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe(t), espera)
    await titulo('La casa de la niebla')
    history.go(3)
    await titulo('Otro título')
  })

  it('un salto largo, de un libro a otro sin pisar el inicio, abre el que toca', async () => {
    await guardarFaro()
    await enElAlmacen((db) => guardarProyecto(db, novela('niebla', 'La casa de la niebla'), 500))
    abrirApp()
    await conTexto('.tus-libros button', es.inicio.continuar)
    await irAlCapitulo(2)
    // Los plegados de un libro no son los del otro.
    await pulsar('.capitulos-plegar')
    await pulsar('.barra .marca')
    await seVe('inicio')
    document.querySelectorAll<HTMLButtonElement>('.tus-libros li button:first-of-type')[1]?.click()
    await vi.waitFor(() => expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe('La casa de la niebla'), espera)
    await pulsar('.capitulos-plegar')
    history.go(-2)
    await vi.waitFor(() => expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe('El faro de Punta Lobos'), espera)
    await seVe('Capítulo 2')
    expect(location.hash).toBe('#libro/faro/capitulos/faro-2')
  })

  it('«Atras» no deshace, y «Deshacer» no gasta el camino', async () => {
    await abrirElFaro()
    await irA(es.secciones.datos)
    await escribirEn('.principal input[type="text"]', 'Otro título')
    await irA(es.secciones.extras)
    atras()
    await seVe(es.secciones.datos)
    expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe('Otro título')
    adelante()
    await seVe(es.secciones.extras)
    await pulsar(`.deshacer-rehacer button[aria-label="${es.barra.deshacer}"]`)
    await seVe(es.secciones.datos)
    expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe('El faro de Punta Lobos')
    atras()
    await seVe(es.secciones.extras)
  })
})

describe('un libro que no esta en este navegador', () => {
  it('al recargar se dice en el inicio, y no se queda en la direccion', async () => {
    await abrirElFaro()
    await enElAlmacen((db) => borrarProyecto(db, 'faro'))
    await recargar()
    await seVe('inicio')
    expect(document.querySelector('.inicio [role="alert"]')?.textContent).toBe(es.inicio.falta.libro)
    expect(location.hash).toBe('')
  })

  it('al volver a uno borrado, tambien, y el mensaje se va al entrar en otro', async () => {
    await guardarFaro()
    await enElAlmacen((db) => guardarProyecto(db, novela('niebla', 'La casa de la niebla'), 500))
    abrirApp()
    await conTexto('.tus-libros button', es.inicio.continuar)
    await seVe('Capítulo 1')
    await pulsar('.barra .marca')
    await seVe('inicio')
    await conTexto('.tus-libros .peligro', es.inicio.borrar)
    await vi.waitFor(() => expect(document.querySelectorAll('.tus-libros li')).toHaveLength(1), espera)
    atras()
    await vi.waitFor(() => expect(document.querySelector('.inicio [role="alert"]')?.textContent).toBe(es.inicio.falta.libro), espera)
    expect(location.hash).toBe('')
    await pulsar('.tarjeta-accion.nuevo button')
    await seVe('Capítulo 1')
    await pulsar('.barra .marca')
    await seVe('inicio')
    expect(document.querySelector('.inicio [role="alert"]')).toBeNull()
  })

  it('EL FALLO: al pulsar «Continuar» en uno que se borro desde otra pestaña, se dice', async () => {
    await guardarFaro()
    abrirApp()
    await buscar('.tus-libros')
    await enElAlmacen((db) => borrarProyecto(db, 'faro'))
    await conTexto('.tus-libros button', es.inicio.continuar)
    await vi.waitFor(() => expect(document.querySelector('.inicio [role="alert"]')?.textContent).toBe(es.inicio.falta.libro), espera)
    await vi.waitFor(() => expect(document.querySelector('.tus-libros')).toBeNull(), espera)
  })
})

describe('la lista de una importacion a medias', () => {
  it('EL FALLO: recargar no se lleva los cortes hechos a mano, y se importa lo corregido', async () => {
    abrirApp()
    await buscar('.inicio:not(.cargando)')
    await pegarManuscrito()
    await corregir()
    await recargar()
    await seVe('lista')
    expect(cuantosCapitulos()).toBe(2)
    await pulsar('.importar-acciones .boton-principal')
    await seVe('Capítulo 1')
    expect(document.querySelectorAll('.capitulo-nombre')).toHaveLength(2)
    // Lleva el manuscrito entero: al importar sobra.
    await vi.waitFor(async () => expect(await listasGuardadas()).toBe(0), espera)
    // Y «Atras» no vuelve a ella.
    atras()
    await seVe('inicio')
    adelante()
    await seVe('Capítulo 1')
  })

  it('importar nada mas aparecer la lista no la deja guardada sin dueño', async () => {
    abrirApp()
    await buscar('.inicio:not(.cargando)')
    await pegarManuscrito()
    await recargar()
    // En cuanto se pinta, antes de que a React le de tiempo a volver a guardarla.
    const pronto = new MutationObserver(() => {
      const boton = document.querySelector<HTMLButtonElement>('.importar-acciones .boton-principal')
      if (!boton) return
      pronto.disconnect()
      boton.click()
    })
    pronto.observe(document.body, { subtree: true, childList: true })
    await seVe('Capítulo 1')
    await unRato()
    expect(await listasGuardadas()).toBe(0)
  })

  it('sin nada corregido, ni «Atras» ni «Descartar» preguntan, y «Adelante» vuelve a la lista', async () => {
    abrirApp()
    await buscar('.inicio:not(.cargando)')
    await pegarManuscrito()
    atras()
    await seVe('inicio')
    adelante()
    await seVe('lista')
    await conTexto('.importar-acciones button', es.importar.descartar)
    await seVe('inicio')
    expect(preguntas).toEqual([])
    await vi.waitFor(async () => expect(await listasGuardadas()).toBe(0), espera)
  })

  it('con algo corregido preguntan los dos; si se dice que no, todo sigue igual', async () => {
    abrirApp()
    await buscar('.inicio:not(.cargando)')
    await pegarManuscrito()
    await corregir()
    const direccion = location.hash
    respuesta = false
    await conTexto('.importar-acciones button', es.importar.descartar)
    atras()
    await vi.waitFor(() => expect(preguntas).toEqual([es.importar.confirmarDescartar, es.importar.confirmarDescartar]), espera)
    await vi.waitFor(() => expect(location.hash).toBe(direccion), espera)
    await unRato()
    expect([pantalla(), cuantosCapitulos(), preguntas.length]).toEqual(['lista', 2, 2])
    respuesta = true
    atras()
    await seVe('inicio')
    await vi.waitFor(async () => expect(await listasGuardadas()).toBe(0), espera)
  })

  it('empezada desde dentro de un libro, «Atras» y «Descartar» vuelven a el, a la misma pantalla, tambien tras recargar', async () => {
    const elegir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      Object.defineProperty(this, 'files', { value: [new File([MANUSCRITO], 'mas.txt', { type: 'text/plain' })] })
      this.dispatchEvent(new Event('change'))
    })
    try {
      await abrirElFaro()
      await irAlCapitulo(2)
      await conTexto('.lateral-acciones button', es.capitulos.importarMas)
      await seVe('lista')
      atras()
      await seVe('Capítulo 2')
      adelante()
      await seVe('lista')
      await recargar()
      await seVe('lista')
      await conTexto('.importar-acciones button', es.importar.descartar)
      await seVe('Capítulo 2')
      expect(document.querySelectorAll('.capitulo-nombre')).toHaveLength(3)
    } finally {
      elegir.mockRestore()
    }
  })

  it('si el autor se va mientras se lee el documento, la lista no aparece donde no toca', async () => {
    const elegir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      const archivo = new File([MANUSCRITO], 'mas.txt', { type: 'text/plain' })
      // Un documento largo: tarda en leerse.
      archivo.text = () => new Promise((r) => setTimeout(() => r(MANUSCRITO), 150))
      Object.defineProperty(this, 'files', { value: [archivo] })
      this.dispatchEvent(new Event('change'))
    })
    try {
      await abrirElFaro()
      await conTexto('.lateral-acciones button', es.capitulos.importarMas)
      atras()
      await seVe('inicio')
      await new Promise((r) => setTimeout(r, 300))
      expect(pantalla()).toBe('inicio')
    } finally {
      elegir.mockRestore()
    }
  })

  it('salir de golpe mientras se importa en un libro no lo deja solo con lo importado', async () => {
    const lento = vi.spyOn(Repositorio.prototype, 'anadir').mockImplementation(async (id, nombreOriginal) => {
      await new Promise((r) => setTimeout(r, 200))
      return { id, nombreOriginal, tipo: 'png', bytes: 1, ancho: 8, alto: 8 }
    })
    const elegir = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function (this: HTMLInputElement) {
      const png = new File([readFileSync('tests/fixtures/libro-prueba/ilustraciones/cap01-01.png')], 'mapa.png', { type: 'image/png' })
      Object.defineProperty(this, 'files', { value: [new File(['# Capítulo 4\n\n[ilustración: mapa | El mapa]\n\nLlegó.'], 'uno.md'), png] })
      this.dispatchEvent(new Event('change'))
    })
    try {
      await abrirElFaro()
      await conTexto('.lateral-acciones button', es.capitulos.importarMas)
      await seVe('lista')
      await pulsar('.importar-acciones .boton-principal')
      await buscar('.importar-acciones .boton-principal:disabled')
      history.go(-2)
      await seVe('Capítulo 4')
      expect(lento).toHaveBeenCalled()
      await vi.waitFor(async () => {
        const libro = await enElAlmacen((db) => leerProyecto(db, 'faro'))
        expect(libro?.capitulos.map((c) => c.id)).toEqual(['faro-1', 'faro-2', 'faro-3', expect.stringMatching(/^cap-/u)])
      }, espera)
    } finally {
      elegir.mockRestore()
      lento.mockRestore()
    }
  })

  it('si al recargar ya no esta, se dice en el inicio', async () => {
    history.replaceState(null, '', '/pubteca/#importar/lista-perdida')
    abrirApp()
    await vi.waitFor(() => expect(document.querySelector('.inicio [role="alert"]')?.textContent).toBe(es.inicio.falta.lista), espera)
    expect(location.hash).toBe('')
  })
})

describe('un libro que no se guarda', () => {
  const salir = (): boolean => {
    const e = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(e)
    return !e.defaultPrevented
  }

  it('cambiado en otra pestaña: salir pregunta, y si se dice que no, sigue ahi', async () => {
    await abrirElFaro()
    await enElAlmacen((db) => guardarProyecto(db, FARO, 5000))
    await pulsar('.lateral-acciones button')
    await buscar('.conflicto')
    respuesta = false
    atras()
    await seVe('Capítulo 1')
    atras()
    await vi.waitFor(() => expect(preguntas).toEqual([es.barra.salirSinGuardar]), espera)
    await pulsar('.barra .marca')
    expect(preguntas).toHaveLength(2)
    expect(document.querySelectorAll('.capitulo-nombre')).toHaveLength(4)
    expect(salir()).toBe(false)
    respuesta = true
    await pulsar('.barra .marca')
    await seVe('inicio')
    expect(salir()).toBe(true)
  })

  it('«Recargar» deja en la misma pantalla; si se borro en la otra pestaña, se dice y no se cierra', async () => {
    await abrirElFaro()
    await irA(es.secciones.datos)
    await enElAlmacen((db) => guardarProyecto(db, { ...FARO, datos: { ...FARO.datos, titulo: 'El de la otra' } }, 5000))
    await escribirEn('.principal input[type="text"]', 'El de aquí')
    await pulsar('.conflicto button')
    const titulo = (t: string): Promise<void> => vi.waitFor(() => expect(document.querySelector('.barra-titulo-texto')?.textContent).toBe(t), espera)
    await titulo('El de la otra')
    expect(pantalla()).toBe(es.secciones.datos)
    await enElAlmacen((db) => borrarProyecto(db, 'faro'))
    await escribirEn('.principal input[type="text"]', 'El de aquí')
    await pulsar('.conflicto button')
    await vi.waitFor(() => expect(document.querySelector('.avisos')?.textContent).toContain(es.inicio.falta.libro), espera)
    await titulo('El de aquí')
  })

  it('uno que se guarda no pregunta nunca', async () => {
    await abrirElFaro()
    await pulsar('.lateral-acciones button')
    expect(salir()).toBe(true)
    await pulsar('.barra .marca')
    await seVe('inicio')
    expect(preguntas).toEqual([])
  })
})

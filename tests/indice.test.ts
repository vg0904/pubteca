// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ESTADO_INICIAL, reducir, type Estado } from '../src/app/estado'
import type { Capitulo, Proyecto } from '../src/app/modelo'
import { MENU } from '../src/app/navegacion'
import { Barra } from '../src/app/ui/Barra'
import { TextosCtx } from '../src/app/ui/contexto'
import { Indice } from '../src/app/ui/Indice'
import { ui as en } from '../src/i18n/en'
import { ui as es } from '../src/i18n/es'

/**
 * El indice y la barra, pintados sin navegador. Cuanto miden solo se ve en la
 * app; aqui se vigila lo que hace posible que quepan: que las pantallas no
 * vuelvan a colgar de la lista de capitulos, y que el titulo sea un boton.
 */

function libro(n: number, titulo = ''): Estado {
  const e = reducir(ESTADO_INICIAL, { tipo: 'nuevoProyecto', id: 'p', capitulo: 'c0', bloque: 'b' })
  const p = e.proyecto as Proyecto
  const base = p.capitulos[0] as Capitulo
  const capitulos = Array.from({ length: n }, (_, i) => ({ ...base, id: `c${i}`, etiqueta: `Capítulo ${i + 1}` }))
  return reducir(e, { tipo: 'abrir', proyecto: { ...p, datos: { ...p.datos, titulo }, capitulos }, imagenes: [] })
}

function pintar(x: ReactElement, ui = es): Document {
  return new DOMParser().parseFromString(renderToStaticMarkup(createElement(TextosCtx.Provider, { value: ui }, x)), 'text/html')
}

const nada = (): void => undefined
const indice = (e: Estado, ui = es): Document => pintar(createElement(Indice, { estado: e, abierto: false, alImportar: nada, alCerrar: nada }), ui)
const barra = (e: Estado, mas: Partial<Parameters<typeof Barra>[0]> = {}): Document =>
  pintar(
    createElement(Barra, {
      proyecto: e.proyecto as Proyecto,
      guardado: 'guardado',
      deshacer: false,
      rehacer: false,
      alSalir: nada,
      alGuardarCopia: nada,
      copia: null,
      indiceAbierto: false,
      alAlternarIndice: nada,
      botonIndice: { current: null },
      ...mas,
    }),
  )

describe('el indice', () => {
  it('los capitulos van en su lista, y ninguna pantalla dentro de ella', () => {
    for (const [ui, n] of [[es, 1], [es, 22], [en, 22]] as const) {
      const d = indice(libro(n), ui)
      const lista = d.querySelector('#lista-capitulos') as Element
      expect(lista.querySelectorAll('li.activo, li[draggable]')).toHaveLength(n)
      const botones = [...d.querySelectorAll('.secciones button')]
      expect(botones.map((b) => b.textContent)).toEqual(MENU.flatMap((g) => g.secciones).filter((s) => s !== 'capitulos').map((s) => ui.secciones[s]))
      for (const b of botones) {
        expect(lista.contains(b)).toBe(false)
        expect(b.closest('.capitulos')).toBeNull()
      }
    }
  })

  it('dice donde se esta, y solo en un sitio', () => {
    const marcados = (e: Estado): (string | null)[] => [...indice(e).querySelectorAll('[aria-current="page"]')].map((x) => x.textContent)
    expect(marcados(libro(3))).toEqual(['Capítulo 1'])
    expect(marcados(reducir(libro(3), { tipo: 'irA', seccion: 'cubierta' }))).toEqual([es.secciones.cubierta])
    expect(marcados(reducir(libro(3), { tipo: 'irADato', campo: 'titulo' }))).toEqual([es.secciones.datos])
  })

  it('lo que cada boton gobierna existe: el lector de pantalla lo anuncia', () => {
    const d = indice(libro(3))
    const plegar = d.querySelector('.capitulos-plegar') as Element
    expect(plegar.getAttribute('aria-expanded')).toBe('true')
    expect(d.getElementById(plegar.getAttribute('aria-controls') as string)).not.toBeNull()
    expect(d.getElementById(barra(libro(3)).querySelector('.boton-indice')?.getAttribute('aria-controls') as string)).not.toBeNull()
  })
})

describe('la barra', () => {
  it('el titulo es un boton, y sin titulo lo pide', () => {
    const con = barra(libro(1, 'La sal en las lámparas')).querySelector('button.barra-titulo')
    expect(con?.textContent).toBe(`La sal en las lámparas. ${es.barra.cambiarDatos}`)
    const sin = barra(libro(1, '  ')).querySelector('button.barra-titulo')
    expect(sin?.textContent).toBe(es.barra.ponTitulo)
  })

  it('una copia que falta se dice tambien en el menu «⋯», que en el telefono es lo unico que se ve', () => {
    const nombre = (e: Estado): string | null | undefined => barra(e).querySelector('.barra-mas .menu-boton')?.getAttribute('aria-label')
    expect(nombre(libro(1))).toBe(`${es.barra.mas}. ${es.barra.copiaNunca}`)
    expect(nombre(reducir(libro(1), { tipo: 'copiaGuardada', libro: libro(1).proyecto?.id ?? '', cuando: Date.now() }))).toBe(es.barra.mas)
  })

  it('que no se guarda se dice en los dos tamaños', () => {
    const d = barra(libro(1), { guardado: 'error' })
    expect(d.querySelector('.estado-guardado .largo')?.textContent).toBe(es.barra.errorGuardar)
    expect(d.querySelector('.estado-guardado .corto')?.textContent).toBe(es.barra.corto.error)
  })
})

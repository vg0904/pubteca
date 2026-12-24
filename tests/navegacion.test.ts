import { describe, expect, it } from 'vitest'
import { ESTADO_INICIAL, OBJETIVO_ISBN, VENTANA_DESHACER, reducir, type Accion, type Estado } from '../src/app/estado'
import { TEMA_DE_AVISO } from '../src/app/impreso/temas'
import type { Capitulo, Proyecto } from '../src/app/modelo'
import { accionDeIr, IR_DESDE_CUBIERTA, IR_DESDE_EPUB, IR_DESDE_IMPRESO, MENU, seccionDe, type Destino } from '../src/app/navegacion'
import { revisar } from '../src/app/revision'
import { ui as en } from '../src/i18n/en'
import { ui as es } from '../src/i18n/es'

/**
 * A DONDE SE PUEDE IR. Con veintidos capitulos, las demas pantallas empezaban
 * fuera de la ventana y nada lo decia; y los avisos mandaban al titulo del libro
 * «en Descargar EPUB» sin llevar alli. El sitio donde cae cada cosa se ve en la
 * app; lo que se puede probar aqui es que no falte ninguna puerta.
 */

const con = (...acciones: Accion[]): Estado => acciones.reduce(reducir, ESTADO_INICIAL)
const libro = (): Estado => con({ tipo: 'nuevoProyecto', id: 'p', capitulo: 'c1', bloque: 'b1' })
const proyecto = (e: Estado): Proyecto => e.proyecto as Proyecto
const dato = (campo: 'titulo' | 'autor' | 'descripcion', valor: string, ahora = 0): Accion => ({ tipo: 'dato', campo, valor, ahora })

describe('el menu', () => {
  it('lleva a todas las pantallas del libro, y a cada una por un solo sitio', () => {
    const enElMenu = MENU.flatMap((g) => g.secciones)
    // Los textos los exige el compilador para cada `Seccion`: son la lista completa.
    expect([...enElMenu].sort()).toEqual(Object.keys(es.secciones).sort())
  })

  it('empieza por los capitulos: es a lo que se viene cada dia', () => {
    expect(MENU[0]?.secciones[0]).toBe('capitulos')
  })

  it('cada grupo tiene su nombre en los dos idiomas', () => {
    for (const { grupo } of MENU) {
      expect(es.indice.grupos[grupo]).toBeTruthy()
      expect(en.indice.grupos[grupo]).toBeTruthy()
    }
  })
})

describe('los datos del libro, a un clic', () => {
  it('desde cualquier pantalla se llega al campo, con el cursor dentro', () => {
    for (const seccion of MENU.flatMap((g) => g.secciones)) {
      const e = reducir(reducir(libro(), { tipo: 'irA', seccion }), { tipo: 'irADato', campo: 'autor' })
      expect(e.seccion).toBe('datos')
      expect(e.foco).toMatchObject({ objetivo: 'dato:autor', posicion: 'fin' })
    }
  })

  it('pedirlo dos veces mueve el cursor las dos', () => {
    const una = reducir(libro(), { tipo: 'irADato', campo: 'titulo' })
    const dos = reducir(una, { tipo: 'irADato', campo: 'titulo' })
    expect(dos.foco?.seq).toBeGreaterThan(una.foco?.seq ?? 0)
  })

  it('sin libro abierto no hay a donde ir', () => {
    expect(reducir(ESTADO_INICIAL, { tipo: 'irADato', campo: 'titulo' })).toBe(ESTADO_INICIAL)
  })

  it('«Deshacer» vuelve al campo que cambio, aunque ya se este en otra pantalla', () => {
    const escrito = [
      { tipo: 'irADato', campo: 'autor' } as const,
      dato('autor', 'Marina'),
      dato('autor', 'Marina Olvido', VENTANA_DESHACER * 2),
      { tipo: 'irA', seccion: 'cubierta' } as const,
    ].reduce(reducir, libro())
    const e = reducir(escrito, { tipo: 'deshacer' })
    expect(proyecto(e).datos.autor).toBe('Marina')
    expect(e.seccion).toBe('datos')
    expect(e.foco).toMatchObject({ objetivo: 'dato:autor', posicion: 'Marina'.length })
  })

  it('lo que no es texto (una casilla de «Portada y láminas») no pide el cursor', () => {
    const e = [{ tipo: 'dato', campo: 'incluirContraportada', valor: !proyecto(libro()).datos.incluirContraportada, ahora: 0 } as const, { tipo: 'deshacer' } as const].reduce(reducir, libro())
    expect(e.foco).toBeNull()
  })
})

describe('«Ir»', () => {
  const conTodo = (): Estado => {
    const p = proyecto(libro())
    const segundo: Capitulo = { ...(p.capitulos[0] as Capitulo), id: 'c2' }
    const extra = { id: 'x1', donde: 'inicio', tipo: 'conTitulo', titulo: [], bloques: [], nombreArchivo: 'nota' } as const
    return con({ tipo: 'abrir', proyecto: { ...p, capitulos: [...p.capitulos, segundo], extras: [extra] }, imagenes: [] })
  }

  it('llega a la pantalla que dice', () => {
    const destinos: Destino[] = [
      { capitulo: 'c2' },
      { extra: 'x1' },
      { dato: 'descripcion' },
      ...Object.values(IR_DESDE_IMPRESO),
      ...Object.values(IR_DESDE_CUBIERTA),
      ...Object.values(IR_DESDE_EPUB),
    ]
    for (const d of destinos) expect(reducir(conTodo(), accionDeIr(d)).seccion).toBe(seccionDe(d))
    expect(reducir(conTodo(), accionDeIr({ capitulo: 'c2' })).capituloActivo).toBe('c2')
    expect(reducir(conTodo(), accionDeIr({ extra: 'x1' })).extraActivo).toBe('x1')
  })

  it('lo del ISBN del impreso lleva a su campo, con el cursor dentro, este donde este el autor', () => {
    for (const d of [IR_DESDE_CUBIERTA.codigoSinIsbn, IR_DESDE_IMPRESO.isbnNoValido]) {
      const e = reducir(conTodo(), accionDeIr(d as Destino))
      expect(e.seccion).toBe('impreso')
      expect(e.foco?.objetivo).toBe(OBJETIVO_ISBN)
      // Pulsarlo otra vez lo vuelve a llevar.
      expect(reducir(e, accionDeIr(d as Destino)).foco?.seq).toBeGreaterThan(e.foco?.seq as number)
    }
  })

  it('un aviso de «Libro impreso» se arregla en un sitio solo: otra pantalla, o un tema de «Más opciones»', () => {
    for (const codigo of Object.keys(TEMA_DE_AVISO)) expect(IR_DESDE_IMPRESO, codigo).not.toHaveProperty(codigo)
    // Los que hablan de «Qué páginas lleva» abren ese tema, y no otro.
    const { avisos, mas } = es.impreso
    for (const [codigo, x] of Object.entries(avisos)) {
      const haz = typeof x === 'object' && 'haz' in x && typeof x.haz === 'string' ? x.haz : ''
      const tema = Object.entries(mas.temas).find(([, n]) => haz.includes(`«${n}»`))?.[0]
      if (tema) expect((TEMA_DE_AVISO as Record<string, string>)[codigo], codigo).toBe(tema)
    }
  })

  it('un libro sin titulo lleva al titulo, y uno sin texto a los capitulos', () => {
    const p = proyecto(libro())
    const ir = new Map(revisar(p, new Map()).map((x) => [x.clave, x.ir]))
    expect(ir.get('sinTitulo')).toEqual({ dato: 'titulo' })
    expect(ir.get('sinTexto')).toEqual({ seccion: 'capitulos' })
  })

  it('un aviso que nombra otra pantalla lleva a ella', () => {
    // Si el texto manda a un sitio y el boton a otro, o no hay boton, el autor lo
    // tiene que buscar: es como estaba «(se pone en «Descargar EPUB»)».
    const { secciones } = es
    const comprobar = (textos: Record<string, unknown>, destinos: Partial<Record<string, Destino>>, propia: string): void => {
      for (const [codigo, x] of Object.entries(textos)) {
        // Los del impreso dicen que pasa y que hacer: es lo segundo lo que manda a un sitio.
        const t = typeof x === 'object' && x !== null ? (x as { haz?: unknown }).haz : x
        if (typeof t !== 'string') continue
        const nombrada = Object.entries(secciones).find(([s, n]) => s !== propia && t.includes(`«${n}»`))?.[0]
        const d = destinos[codigo]
        if (nombrada) expect(d && seccionDe(d), codigo).toBe(nombrada)
      }
    }
    comprobar(es.impreso.avisos, IR_DESDE_IMPRESO, 'impreso')
    comprobar(es.cubierta.avisos, IR_DESDE_CUBIERTA, 'cubierta')
    comprobar(Object.fromEntries(Object.entries(es.grupos).map(([k, g]) => [k, g.consejo])), IR_DESDE_EPUB, 'descargar')
  })
})

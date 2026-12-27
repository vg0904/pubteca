import { describe, expect, it } from 'vitest'
import {
  alCambiarDePantalla,
  alLlegar,
  direccionDe,
  EN_EL_INICIO,
  escribirDireccion,
  leerDireccion,
  loQueSePierde,
  type Direccion,
} from '../src/app/direccion'
import { ESTADO_INICIAL, reducir, type Accion, type Estado, type Seccion } from '../src/app/estado'
import { desdeParrafos } from '../src/app/importacion'
import { MENU } from '../src/app/navegacion'

/** «Atras» y recargar: que pantalla dice cada direccion y a donde se va en cada caso. */

const tras = (e: Estado, ...acciones: Accion[]): Estado => acciones.reduce(reducir, e)
const capitulo = (id: string): Accion => ({ tipo: 'nuevoCapitulo', id, bloque: `${id}-b` })
/** Un libro con tres capitulos (c1, c2, c3) y una pagina extra (x1), en c1. */
const LIBRO = tras(
  ESTADO_INICIAL,
  { tipo: 'nuevoProyecto', id: 'faro', capitulo: 'c1', bloque: 'c1-b' },
  capitulo('c2'),
  capitulo('c3'),
  { tipo: 'nuevoExtra', id: 'x1', clase: 'conTitulo', donde: 'final', bloque: 'x1-b' },
  { tipo: 'abrirCapitulo', id: 'c1' },
)
const en = (seccion: Seccion, parte: string | null = null, libro = 'faro'): Direccion => ({ tipo: 'libro', libro, seccion, parte })
const lista = (libro: string | null = null, id = 'l1'): Direccion => ({ tipo: 'importar', lista: id, libro })
let n = 0
const importacion = desdeParrafos(
  ['Capítulo 1', 'Llegó de noche.', 'Capítulo 2', 'Nadie abrió.'].map((texto) => [{ texto, marcas: [] }]),
  'faro.docx',
  (x) => `${x}-${++n}`,
  false,
)
const importando = (e: Estado): Estado => tras(e, { tipo: 'empezarImportacion', lista: 'l1', importacion })
const corregir: Accion = { tipo: 'importacion', accion: { tipo: 'marcar', indice: 0, marcado: false } }
const NADIE: ReadonlySet<string> = new Set()

describe('la direccion', () => {
  const todas: Direccion[] = [
    EN_EL_INICIO,
    ...MENU.flatMap((g) => g.secciones).map((s) => en(s)),
    en('capitulos', 'c2'),
    en('extras', 'x1'),
    lista(),
    lista('faro'),
  ]

  it('se escribe y se vuelve a leer igual, en todas las pantallas del menu', () => {
    for (const d of todas) expect(leerDireccion(escribirDireccion(d))).toEqual(d)
    expect(new Set(todas.map(escribirDireccion)).size).toBe(todas.length)
  })

  it('va detras de «#»: GitHub Pages daria 404 al recargar cualquier otra cosa', () => {
    for (const d of todas.slice(1)) expect(escribirDireccion(d)).toMatch(/^#[a-z]+\//u)
    expect(escribirDireccion(EN_EL_INICIO)).toBe('')
  })

  it('no lleva nada que haya escrito el autor', () => {
    const e = tras(
      LIBRO,
      { tipo: 'dato', campo: 'titulo', valor: 'Secreto', ahora: 0 },
      { tipo: 'titulo', donde: { tipo: 'capitulo', id: 'c1' }, tramos: [{ texto: 'Secreto', marcas: [] }], ahora: 0 },
    )
    expect(escribirDireccion(direccionDe(e))).toBe('#libro/faro/capitulos/c1')
    expect(escribirDireccion(direccionDe(importando(e)))).toBe('#importar/l1/faro')
  })

  it('una cortada o que no se entiende no rompe nada', () => {
    for (const h of ['', '#', '#libro', '#libro/', '#otra/cosa', '#%E0%A4%A']) expect(leerDireccion(h)).toEqual(EN_EL_INICIO)
    expect(leerDireccion('#libro/faro')).toEqual(en('capitulos'))
    expect(leerDireccion('#libro/faro/una-que-ya-no-existe/x')).toEqual(en('capitulos', 'x'))
  })

  it('solo cuenta lo que se ve: en «Cubierta» da igual que capitulo se dejo abierto', () => {
    const cubierta = tras(LIBRO, { tipo: 'irA', seccion: 'cubierta' })
    expect(direccionDe(cubierta)).toEqual(en('cubierta'))
    expect(direccionDe(tras(LIBRO, { tipo: 'abrirCapitulo', id: 'c2' }, { tipo: 'irA', seccion: 'cubierta' }))).toEqual(direccionDe(cubierta))
  })
})

describe('ir a otra pantalla', () => {
  it('es una parada mas; escribir no', () => {
    const escrito = tras(LIBRO, { tipo: 'texto', donde: { tipo: 'capitulo', id: 'c1' }, bloque: 'c1-b', tramos: [{ texto: 'Hola', marcas: [] }], ahora: 0 })
    expect(alCambiarDePantalla(en('capitulos', 'c1'), escrito)).toBe('nada')
    expect(alCambiarDePantalla(en('capitulos', 'c1'), tras(LIBRO, { tipo: 'irA', seccion: 'datos' }))).toBe('parada')
    expect(alCambiarDePantalla(EN_EL_INICIO, LIBRO)).toBe('parada')
    expect(alCambiarDePantalla(en('datos'), ESTADO_INICIAL)).toBe('parada')
  })

  it('«Deshacer» que lleva a otra pantalla tambien: «Atras» vuelve a donde se pulso', () => {
    const e = tras(LIBRO, { tipo: 'dato', campo: 'autor', valor: 'Marina', ahora: 0 }, { tipo: 'irA', seccion: 'cubierta' }, { tipo: 'deshacer' })
    expect(direccionDe(e)).toEqual(en('capitulos', 'c1'))
    expect(alCambiarDePantalla(en('cubierta'), e)).toBe('parada')
    expect(alLlegar(en('cubierta'), direccionDe(e), e, NADIE)).toEqual({ que: 'mostrar', sitio: { seccion: 'cubierta', parte: null } })
  })

  it('el capitulo borrado y la lista ya importada no se quedan detras', () => {
    const sin = tras(LIBRO, { tipo: 'borrarCapitulo', id: 'c1' })
    expect(alCambiarDePantalla(en('capitulos', 'c1'), sin)).toBe('enSuSitio')
    expect(alCambiarDePantalla(lista(), LIBRO)).toBe('enSuSitio')
    expect(alCambiarDePantalla(lista(), ESTADO_INICIAL)).toBe('enSuSitio')
  })
})

describe('«Atras» y «Adelante»', () => {
  it('dentro del libro enseñan la otra pantalla, y desde la primera, el inicio', () => {
    expect(alLlegar(en('capitulos', 'c2'), en('capitulos', 'c1'), LIBRO, NADIE)).toEqual({ que: 'mostrar', sitio: { seccion: 'capitulos', parte: 'c2' } })
    expect(alLlegar(EN_EL_INICIO, en('capitulos', 'c1'), LIBRO, NADIE)).toEqual({ que: 'inicio' })
  })

  it('a otro libro, o al que se cerro, lo abren en su pantalla', () => {
    const abrir = { que: 'abrir', libro: 'niebla', sitio: { seccion: 'extras', parte: 'y' } }
    expect(alLlegar(en('extras', 'y', 'niebla'), EN_EL_INICIO, ESTADO_INICIAL, NADIE)).toEqual(abrir)
    expect(alLlegar(en('extras', 'y', 'niebla'), en('datos'), LIBRO, NADIE)).toEqual(abrir)
  })

  it('se saltan un capitulo o una pagina extra que ya no esta', () => {
    const sin = tras(LIBRO, { tipo: 'borrarCapitulo', id: 'c2' }, { tipo: 'borrarExtra', id: 'x1' })
    expect(alLlegar(en('capitulos', 'c2'), en('datos'), sin, NADIE)).toEqual({ que: 'saltar' })
    expect(alLlegar(en('extras', 'x1'), en('datos'), sin, NADIE)).toEqual({ que: 'saltar' })
  })

  it('se saltan lo que se ve igual que lo de antes: parecerian no hacer nada', () => {
    expect(alLlegar(en('capitulos', 'c1'), en('capitulos', 'c1'), LIBRO, NADIE)).toEqual({ que: 'saltar' })
  })

  it('volver a lo que ya se ve, mientras se abria otro libro, no se salta', () => {
    // La direccion ya era la de «niebla», pero en pantalla seguia «faro».
    expect(alLlegar(en('capitulos', 'c1'), en('datos', null, 'niebla'), LIBRO, NADIE)).toEqual({ que: 'nada' })
    expect(alLlegar(EN_EL_INICIO, en('datos'), ESTADO_INICIAL, NADIE)).toEqual({ que: 'nada' })
  })

  it('un libro que ya se busco y no esta no se vuelve a buscar', () => {
    expect(alLlegar(en('datos'), EN_EL_INICIO, ESTADO_INICIAL, new Set(['faro']))).toEqual({ que: 'saltar' })
    expect(alLlegar(lista(), EN_EL_INICIO, ESTADO_INICIAL, new Set(['l1']))).toEqual({ que: 'saltar' })
  })

  it('desde la lista de importar vuelven al mismo libro, a la misma pantalla', () => {
    const antes = tras(LIBRO, { tipo: 'irA', seccion: 'datos' })
    const llegada = alLlegar(en('datos'), lista('faro'), importando(antes), NADIE)
    expect(llegada).toEqual({ que: 'mostrar', sitio: { seccion: 'datos', parte: null } })
    const e = tras(importando(antes), { tipo: 'mostrar', sitio: { seccion: 'datos', parte: null } })
    expect(e).toMatchObject({ pantalla: 'libro', importacion: null, lista: null, seccion: 'datos' })
  })
})

describe('abrir un libro en su pantalla', () => {
  const abrir = (seccion: Seccion, parte: string | null): Estado =>
    tras(ESTADO_INICIAL, { tipo: 'abrir', proyecto: LIBRO.proyecto as NonNullable<Estado['proyecto']>, imagenes: [], sitio: { seccion, parte } })

  it('cada una', () => {
    expect(direccionDe(abrir('capitulos', 'c3'))).toEqual(en('capitulos', 'c3'))
    expect(direccionDe(abrir('extras', 'x1'))).toEqual(en('extras', 'x1'))
    expect(direccionDe(abrir('impreso', null))).toEqual(en('impreso'))
  })

  it('si su capitulo ya no esta, el primero; nunca una pantalla vacia', () => {
    expect(direccionDe(abrir('capitulos', 'otro'))).toEqual(en('capitulos', 'c1'))
    expect(direccionDe(abrir('extras', 'otro'))).toEqual(en('extras'))
  })
})

describe('preguntar antes de salir', () => {
  const corregida = tras(importando(ESTADO_INICIAL), corregir)

  it('de la lista, solo si el autor ya corrigio algo', () => {
    expect(loQueSePierde(importando(ESTADO_INICIAL), EN_EL_INICIO, true)).toBeNull()
    expect(loQueSePierde(corregida, EN_EL_INICIO, true)).toBe('lista')
    expect(loQueSePierde(corregida, null, true)).toBe('lista')
  })

  it('desplegar un capitulo para mirarlo no es corregir', () => {
    const mirada = tras(
      importando(ESTADO_INICIAL),
      { tipo: 'importacion', accion: { tipo: 'abrir', seccion: 0, abierta: true } },
      { tipo: 'importacion', accion: { tipo: 'abrirDudas', seccion: 0, abierta: true } },
      { tipo: 'importacion', accion: { tipo: 'abrirIndice', abierto: true } },
    )
    expect(loQueSePierde(mirada, EN_EL_INICIO, true)).toBeNull()
  })

  it('de un libro que no se guarda, si se sale de el; por dentro, no', () => {
    expect(loQueSePierde(LIBRO, EN_EL_INICIO, false)).toBe('libro')
    expect(loQueSePierde(LIBRO, en('datos', null, 'niebla'), false)).toBe('libro')
    expect(loQueSePierde(LIBRO, null, false)).toBe('libro')
    expect(loQueSePierde(LIBRO, en('datos'), false)).toBeNull()
    expect(loQueSePierde(LIBRO, EN_EL_INICIO, true)).toBeNull()
  })

  it('un libro recien creado y en blanco no es trabajo perdido', () => {
    const nuevo = tras(ESTADO_INICIAL, { tipo: 'nuevoProyecto', id: 'p', capitulo: 'c', bloque: 'b' })
    expect(loQueSePierde(nuevo, EN_EL_INICIO, false)).toBeNull()
  })
})

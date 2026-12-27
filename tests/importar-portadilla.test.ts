import { describe, expect, it } from 'vitest'
import { ESTADO_INICIAL, reducir, type Accion, type Estado } from '../src/app/estado'
import { datosPropuestos, desdeParrafos, reducirImportacion, resultadoImportacion, type AccionImportacion, type Importacion } from '../src/app/importacion'
import { pareceNombre, proponerDatos } from '../src/app/importar/portadilla'
import { textoDeTramos, type Proyecto } from '../src/app/modelo'

/**
 * EL TITULO Y EL AUTOR DEL MANUSCRITO. Se adivinan, asi que hay dos fallos
 * posibles y uno es peor: no proponer nada se arregla escribiendo el titulo, y
 * proponer una frase cualquiera hace desconfiar de la importacion entera. Los
 * casos de «no propone» son los que importan.
 *
 * Todos los libros de aqui son inventados, salvo los titulos sueltos de clasicos.
 */

const proponer = (...textos: string[]): string | null => {
  const d = proponerDatos(textos.map((texto, indice) => ({ indice, texto })))
  return d && `${d.titulo} / ${d.autor}`
}

describe('lo que se propone', () => {
  it.each([
    [['La sal en las lámparas', 'Marina Olvido'], 'La sal en las lámparas / Marina Olvido'],
    [['LA SAL EN LAS LÁMPARAS', 'MARINA OLVIDO'], 'LA SAL EN LAS LÁMPARAS / MARINA OLVIDO'],
    // El nombre encima, como en muchas cubiertas.
    [['Marina Olvido', 'La sal en las lámparas'], 'La sal en las lámparas / Marina Olvido'],
    // Dos que parecen un nombre: manda el orden mas comun.
    [['Ana Karenina', 'León Tolstói'], 'Ana Karenina / León Tolstói'],
    [['La sal en las lámparas', 'Una novela', 'Marina Olvido'], 'La sal en las lámparas / Marina Olvido'],
    [['La sal en las lámparas', 'por Marina Olvido'], 'La sal en las lámparas / Marina Olvido'],
    [['La sal en las lámparas', 'Autora: Marina de la Cruz Olvido'], 'La sal en las lámparas / Marina de la Cruz Olvido'],
    [['Salt in the Lamps', 'A novel', 'by J. R. Olvido'], 'Salt in the Lamps / J. R. Olvido'],
    [['A sangre fría', 'Marina Olvido'], 'A sangre fría / Marina Olvido'],
    [['¿Quién encendió el faro?', 'Marina Olvido', 'Para quien se quedó en el muelle.', 'Índice'], '¿Quién encendió el faro? / Marina Olvido'],
    // Sin autor, solo si no hay nada mas.
    [['La sal en las lámparas'], 'La sal en las lámparas / '],
    [['La sal en las lámparas', 'Para mi madre'], 'La sal en las lámparas / '],
    [['  La sal\ten las  lámparas ', 'Índice'], 'La sal en las lámparas / '],
    // «Índice General» parece un nombre: dos palabras con mayuscula.
    [['La sal en las lámparas', 'Índice General'], 'La sal en las lámparas / '],
  ])('%j', (textos, esperado) => {
    expect(proponer(...textos)).toBe(esperado)
  })
})

describe('lo que no se propone: ante la duda, nada', () => {
  it.each([
    [[]],
    [['Para mi madre']],
    [['A Julia']],
    [['Para Ana y Julia']],
    [['Índice', 'La sal en las lámparas', 'Marina Olvido']],
    [['© 2026 Marina Olvido', 'Todos los derechos reservados']],
    [['Nota de la autora', 'Marina Olvido']],
    [['Agradecimientos', 'A todos los que esperaron.']],
    [['Lo que me contaron en el puerto', 'Nadie recordaba ya quién había encendido la primera lámpara.']],
    [['Nadie recordaba ya quién había encendido la primera lámpara.', 'Marina Olvido']],
    [['—¿Vas a contestarle?', 'Marina Olvido']],
    [['Capítulo 1', 'Marina Olvido']],
  ])('%j', (textos) => {
    expect(proponer(...textos)).toBeNull()
  })

  it('un titulo no se toma por un nombre', () => {
    for (const s of ['El Faro Rojo', 'Una Novela Corta', 'Marea baja', 'Niebla', 'The Red Lighthouse', 'Marina Olvido 2026']) expect(pareceNombre(s), s).toBe(false)
    for (const s of ['Marina Olvido', 'Ana María de la Cruz', "Flannery O'Connor", 'J. R. R. Tolkien']) expect(pareceNombre(s), s).toBe(true)
  })
})

// ---------------------------------------------------------------------------

let n = 0
const id = (p: string): string => `${p}${++n}`
const CAPITULOS = ['Capítulo 1: La sal', 'Nadie recordaba ya nada.', 'Capítulo 2: El faro', 'El agua subía despacio.']
const manuscrito = (...antes: string[]): Importacion => desdeParrafos([...antes, ...CAPITULOS].map((texto) => [{ texto, marcas: [] }]), 'libro.docx', id, false)
const aplicar = (imp: Importacion, ...a: AccionImportacion[]): Importacion => a.reduce(reducirImportacion, imp)
const dedicatoria = (imp: Importacion): string[] =>
  resultadoImportacion(imp, id).extras.flatMap((x) => x.bloques.map((b) => (b.tipo === 'parrafo' ? textoDeTramos(b.tramos) : b.tipo)))

describe('en la importacion', () => {
  it('se proponen marcados, y lo que el autor corrige es lo que entra', () => {
    const imp = manuscrito('La sal en las lámparas', 'Marina Olvido')
    expect(datosPropuestos(imp)).toMatchObject({ titulo: 'La sal en las lámparas', autor: 'Marina Olvido', usar: true })
    const corregido = aplicar(imp, { tipo: 'datos', cambios: { titulo: ' La sal ' } })
    expect(resultadoImportacion(corregido, id).datos).toEqual({ titulo: 'La sal', autor: 'Marina Olvido' })
  })

  it('sin la casilla no entra nada', () => {
    const imp = aplicar(manuscrito('La sal en las lámparas', 'Marina Olvido'), { tipo: 'datos', cambios: { usar: false } })
    expect(resultadoImportacion(imp, id).datos).toBeNull()
  })

  it('el titulo y el autor no acaban en la dedicatoria', () => {
    const imp = manuscrito('La sal en las lámparas', 'Marina Olvido', 'Para quien se quedó en el muelle.')
    expect(imp.huerfanos).toBe('dedicatoria')
    expect(dedicatoria(imp)).toEqual(['Para quien se quedó en el muelle.'])
    // Si dice que no lo son, vuelven a ser lineas como las demas.
    expect(dedicatoria(aplicar(imp, { tipo: 'datos', cambios: { usar: false } }))).toHaveLength(3)
    // Y si no hay nada mas, no hay dedicatoria que proponer.
    expect(manuscrito('La sal en las lámparas', 'Marina Olvido').huerfanos).toBe('fuera')
  })

  it('lo que va entre el titulo y el autor tampoco es la dedicatoria', () => {
    const imp = manuscrito('La sal en las lámparas', 'Una novela', 'Marina Olvido', 'Para quien se quedó en el muelle.')
    expect(dedicatoria(imp)).toEqual(['Para quien se quedó en el muelle.'])
    expect(manuscrito('Salt in the Lamps', 'A novel', 'by Marina Olvido').huerfanos).toBe('fuera')
  })

  it('una linea que el autor convierte en capitulo ya no es el titulo del libro', () => {
    const imp = aplicar(manuscrito('La sal en las lámparas', 'Marina Olvido'), { tipo: 'cortarAqui', indice: 0 })
    expect(datosPropuestos(imp)).toBeNull()
    expect(resultadoImportacion(imp, id).datos).toBeNull()
    // Deshacer el corte devuelve la pregunta.
    expect(datosPropuestos(aplicar(imp, { tipo: 'marcar', indice: 0, marcado: false }))).not.toBeNull()
  })

  it('el indice escrito a mano no se cuela en los datos', () => {
    const imp = desdeParrafos(
      ['Capítulo 1: La sal', 'Capítulo 2: El faro', ...CAPITULOS].map((texto) => [{ texto, marcas: [] }]),
      'libro.docx',
      id,
      false,
    )
    expect(imp.cortes.some((c) => c.esIndice)).toBe(true)
    expect(imp.datos).toBeNull()
  })
})

describe('al confirmar', () => {
  const importar = (e: Estado, imp: Importacion): Estado => {
    const con = reducir(e, { tipo: 'empezarImportacion', lista: 'l', importacion: imp })
    const r = resultadoImportacion(con.importacion as Importacion, id)
    return reducir(con, { tipo: 'incorporar', idProyecto: 'p', idioma: 'es', capitulos: r.capitulos, extras: r.extras, imagenes: [], ...(r.datos ? { datos: r.datos } : {}) })
  }
  const datos = (e: Estado): string => `${(e.proyecto as Proyecto).datos.titulo} / ${(e.proyecto as Proyecto).datos.autor}`
  const portadilla = (): Importacion => manuscrito('La sal en las lámparas', 'Marina Olvido')
  const nuevo = (...a: Accion[]): Estado => [{ tipo: 'nuevoProyecto', id: 'p', capitulo: 'c', bloque: 'b' } as const, ...a].reduce(reducir, ESTADO_INICIAL)

  it('el libro nace con su titulo y su autor', () => {
    expect(datos(importar(ESTADO_INICIAL, portadilla()))).toBe('La sal en las lámparas / Marina Olvido')
  })

  it('en un libro sin datos entran, y «Deshacer» quita todo a la vez', () => {
    const e = importar(nuevo(), portadilla())
    expect(datos(e)).toBe('La sal en las lámparas / Marina Olvido')
    expect(datos(reducir(e, { tipo: 'deshacer' }))).toBe(' / ')
  })

  it('en un libro que ya los tiene, ni se pregunta ni se tocan', () => {
    const conAutor = nuevo({ tipo: 'dato', campo: 'autor', valor: 'Otra Autora', ahora: 0 })
    expect(reducir(conAutor, { tipo: 'empezarImportacion', lista: 'l', importacion: portadilla() }).importacion?.datos).toBeNull()
    expect(datos(importar(conAutor, portadilla()))).toBe(' / Otra Autora')
  })
})

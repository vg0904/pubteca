import { describe, expect, it } from 'vitest'
import type { ResumenProyecto } from '../src/app/almacen'
import { avisarDeCopia } from '../src/app/inicio'
import { textos } from '../src/i18n'

const libro = (id: string, titulo: string, deCopia?: number | null): ResumenProyecto => ({
  id,
  titulo,
  modificado: 0,
  capitulos: 1,
  ...(deCopia !== undefined ? { deCopia } : {}),
})

describe('decir que un libro se abrio desde una copia', () => {
  it('cuando hay otro que se llama igual, y solo en la copia', () => {
    const original = libro('a', 'El faro')
    const copia = libro('b', 'El faro ', 1000)
    const todos = [copia, original, libro('c', 'Cartas')]
    expect(avisarDeCopia(copia, todos)).toBe(true)
    expect(avisarDeCopia(original, todos)).toBe(false)
  })

  it('si no se confunde con ninguno, no se dice', () => {
    const copia = libro('b', 'El faro', 1000)
    expect(avisarDeCopia(copia, [copia])).toBe(false)
    expect(avisarDeCopia(copia, [copia, libro('c', 'Cartas')])).toBe(false)
  })

  it('aunque la copia no diga cuando se hizo, o los dos esten sin titulo', () => {
    const copia = libro('b', '', null)
    expect(avisarDeCopia(copia, [copia, libro('a', '')])).toBe(true)
  })
})

// Los tests corren en UTC: ver vite.config.ts.
describe('cuando se modifico cada libro', () => {
  const ahora = Date.UTC(2026, 11, 23, 20, 0)
  const es = (...f: [number, number, number, number, number]): string => textos('es').formato.diaYHora(Date.UTC(...f), ahora)
  const en = (...f: [number, number, number, number, number]): string =>
    // Entre la hora y «PM» hay un espacio fino, o no, segun la version de ICU.
    textos('en').formato.diaYHora(Date.UTC(...f), ahora).replace(/\s/gu, ' ')

  it('hoy y ayer, con la hora: es lo que separa a dos libros iguales', () => {
    expect(es(2026, 11, 23, 10, 24)).toBe('hoy, 10:24')
    expect(es(2026, 11, 23, 9, 5)).toBe('hoy, 9:05')
    expect(es(2026, 11, 22, 19, 40)).toBe('ayer, 19:40')
    expect(en(2026, 11, 22, 19, 40)).toBe('yesterday, 7:40 PM')
  })

  it('antes, la fecha; y el año solo si es otro', () => {
    expect(es(2026, 11, 17, 18, 5)).toBe('el 17 de diciembre, 18:05')
    expect(es(2025, 11, 17, 18, 5)).toBe('el 17 de diciembre de 2025, 18:05')
    expect(en(2026, 11, 17, 18, 5)).toBe('December 17, 6:05 PM')
    expect(en(2025, 11, 17, 18, 5)).toBe('December 17, 2025, 6:05 PM')
  })
})

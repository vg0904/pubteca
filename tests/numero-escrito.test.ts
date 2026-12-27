import { describe, expect, it } from 'vitest'
import { numeroEscrito, textoAlCambiar, type Limites } from '../src/app/numero-escrito'

const LOMO: Limites = { min: 0, max: 120, vacio: 0 }
const MARGEN: Limites = { min: 5, max: 60 }

/** Teclear, como lo hace el campo: cada texto se lee, y si el valor cambia, el texto lo sigue. */
function teclear(textos: readonly string[], valor: number, l: Limites): { texto: string; valor: number } {
  let texto = String(valor)
  for (const t of textos) {
    texto = t
    const v = numeroEscrito(t, l)
    if (v !== null && v !== valor) {
      valor = v
      texto = textoAlCambiar(texto, valor, l)
    }
  }
  return { texto, valor }
}

describe('escribir en un campo de numero', () => {
  it('borrar deja el campo vacio, y lo que se escribe despues no se pega a lo de antes', () => {
    // Antes: borrar el 0 lo reponia, y salia «012.5».
    expect(teclear([''], 0, LOMO)).toEqual({ texto: '', valor: 0 })
    expect(teclear(['', '1', '12', '12.', '12.5'], 0, LOMO)).toEqual({ texto: '12.5', valor: 12.5 })
    // Borrar uno que ya tenia valor lo deja en 0 (el de Amazon), sin escribir el 0.
    expect(teclear([''], 14, LOMO)).toEqual({ texto: '', valor: 0 })
  })

  it('un decimal a medias no se pierde, ni con coma ni en Safari, que mientras tanto dice que esta vacio', () => {
    expect(teclear(['1', '12', '', '12,5'], 0, LOMO)).toEqual({ texto: '12,5', valor: 12.5 })
    expect(teclear(['10', '10.0', '10.05'], 9, LOMO)).toEqual({ texto: '10.05', valor: 10.05 })
  })

  it('lo que se sale o no es un numero no se manda; vacio solo vale donde quiere decir algo', () => {
    expect(numeroEscrito('121', LOMO)).toBeNull()
    expect(numeroEscrito('4.9', MARGEN)).toBeNull()
    expect(numeroEscrito('doce', LOMO)).toBeNull()
    expect(numeroEscrito('Infinity', { min: 0, max: Infinity })).toBeNull()
    expect(numeroEscrito('  ', MARGEN)).toBeNull()
    expect(numeroEscrito('  ', LOMO)).toBe(0)
    expect([numeroEscrito('5', MARGEN), numeroEscrito('60', MARGEN)]).toEqual([5, 60])
  })

  it('si el valor cambia desde fuera (deshacer, arrastrar), el campo lo sigue', () => {
    expect(textoAlCambiar('12.5', 9.8, LOMO)).toBe('9.8')
    expect(textoAlCambiar('', 9.8, LOMO)).toBe('9.8')
    expect(textoAlCambiar('', 12, MARGEN)).toBe('12')
  })
})

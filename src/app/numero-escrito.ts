/**
 * Lo que el autor va escribiendo en un campo de numero.
 *
 * Mientras escribe, el campo pasa por estados que no son lo que quiere decir:
 * vacio despues de borrar, o «12,» a mitad de un decimal (y ahi Safari dice que
 * esta vacio). Si en cada uno se le repone el valor guardado, lo que escribe
 * despues se pega a el: borrar un 0 y escribir 12.5 dejaba «012.5».
 */
export interface Limites {
  readonly min: number
  readonly max: number
  /** Lo que quiere decir dejarlo vacio, si quiere decir algo. */
  readonly vacio?: number
}

/** El numero que dice el texto, o null si aun no dice ninguno que valga. */
export function numeroEscrito(texto: string, { min, max, vacio }: Limites): number | null {
  const t = texto.trim().replace(',', '.')
  if (t === '') return vacio ?? null
  const v = Number(t)
  return Number.isFinite(v) && v >= min && v <= max ? v : null
}

/** El texto del campo cuando su valor cambia: el que hay si ya lo dice, o el valor nuevo (deshacer, arrastrar, otro estilo). */
export const textoAlCambiar = (texto: string, valor: number, limites: Limites): string => (numeroEscrito(texto, limites) === valor ? texto : String(valor))

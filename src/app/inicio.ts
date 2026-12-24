/** Lo que decide la pantalla de inicio, sin React. */
import type { ResumenProyecto } from './almacen'

/**
 * Si hay que decir que este libro se abrio desde una copia: solo cuando otro de
 * la lista se llama igual. Quien abre su copia en un ordenador nuevo no tiene
 * con que confundirla, y la etiqueta se quedaria ahi para siempre.
 */
export function avisarDeCopia(p: ResumenProyecto, todos: readonly ResumenProyecto[]): boolean {
  return p.deCopia !== undefined && todos.some((q) => q.id !== p.id && q.titulo.trim() === p.titulo.trim())
}

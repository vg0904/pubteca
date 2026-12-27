/**
 * «Más opciones» de «Cubierta»: en que temas se reparte, que ha cambiado el autor
 * en cada uno y como se vuelve atras. El estilo, mover las piezas y el ancho del
 * lomo de una plantilla no estan: van a la vista, con el dibujo.
 */
import { colorDe, CONFIG_CUBIERTA_POR_DEFECTO, type ConfigCubierta } from '../../core/impreso/cubierta-config'
import type { AvisoCubierta } from '../../core/impreso/cubierta'
import type { Destino } from '../../core/impreso/formatos'

export const TEMAS_CUBIERTA = ['texto', 'dibujo', 'colores', 'lomo', 'codigo', 'pdf'] as const
export type TemaCubierta = (typeof TEMAS_CUBIERTA)[number]

const movido = (e: { readonly x: number; readonly y: number }): boolean => Math.abs(e.x - 0.5) > 1e-9 || Math.abs(e.y - 0.5) > 1e-9

/** `tituloDelEstilo`: si el estilo que se ve pone el titulo. Decir lo mismo que el no es cambiar nada. */
export function temasCambiadosCubierta(c: ConfigCubierta, destino: Destino, tituloDelEstilo: boolean): TemaCubierta[] {
  const cambiado: Record<TemaCubierta, boolean> = {
    texto: (c.titulo !== null && c.titulo !== tituloDelEstilo) || !c.autor || !c.sinopsis,
    dibujo: movido(c.encuadre) || movido(c.encuadreContra),
    colores: c.fondo !== '' || Object.values(c.tintas).some((t) => t !== undefined && t !== 'auto'),
    lomo: c.lomo !== CONFIG_CUBIERTA_POR_DEFECTO.lomo,
    codigo: c.codigo !== CONFIG_CUBIERTA_POR_DEFECTO.codigo,
    pdf: colorDe(c, destino) !== colorDe({ color: null }, destino),
  }
  return TEMAS_CUBIERTA.filter((t) => cambiado[t])
}

/** Los cambios que dejan un tema como sale solo. */
export function volverATemaCubierta(t: TemaCubierta): Partial<ConfigCubierta> {
  const d = CONFIG_CUBIERTA_POR_DEFECTO
  switch (t) {
    case 'texto':
      return { titulo: null, autor: true, sinopsis: true }
    case 'dibujo':
      return { encuadre: d.encuadre, encuadreContra: d.encuadreContra }
    case 'colores':
      // Las tintas se SUMAN a las que hay (ver el reductor): hay que decirlas todas.
      return { fondo: '', tintas: { titulo: 'auto', autor: 'auto', sello: 'auto', sinopsis: 'auto', lomo: 'auto' } }
    case 'lomo':
      return { lomo: d.lomo }
    case 'codigo':
      return { codigo: d.codigo }
    case 'pdf':
      return { color: null }
  }
}

/** Los avisos que se arreglan en un tema: su «Ir» lo abre. */
export const TEMA_DE_AVISO_CUBIERTA: Partial<Record<AvisoCubierta['codigo'], TemaCubierta>> = {
  contrasteBajo: 'colores',
  codigoKdp: 'codigo',
}

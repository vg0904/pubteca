/**
 * «Más opciones» de «Libro impreso»: en que temas se reparte lo que casi nadie
 * toca, que ha cambiado el autor en cada uno y como se vuelve atras.
 *
 * «Cambiado» es distinto de lo que dice el ESTILO elegido, no de un valor fijo:
 * quien elige «Elegante» no ha cambiado la letra, ha elegido un estilo.
 */
import { ordenDeExtras, type ConfigImpreso } from '../../core/impreso/config'
import { baseDe, igualEn, type CampoDeEstilo } from '../../core/impreso/estilos'
import type { Proyecto } from '../modelo'
import type { CodigoImpreso } from './avisos'
import { configDe, extrasDelImpreso } from './preparar'

export const TEMAS_IMPRESO = ['letra', 'margenes', 'capitulos', 'numeros', 'paginas'] as const
export type TemaImpreso = (typeof TEMAS_IMPRESO)[number]

/** Cada campo de un estilo, en un solo tema: el que no este en ninguno se queda sin sitio en la pantalla. */
export const CAMPOS_DE_TEMA: Readonly<Record<TemaImpreso, readonly CampoDeEstilo[]>> = {
  letra: ['fuente', 'cuerpo', 'interlineado', 'sangria', 'alineacion'],
  margenes: ['margenes'],
  capitulos: ['capituloEnImpar', 'caida', 'escena'],
  numeros: ['cabecera', 'folio', 'preliminares'],
  paginas: ['anteportada', 'indice', 'colofon'],
}

/** Las paginas extra, como las tiene el EPUB: todas, cada una en su sitio. */
function extrasDeSalida(p: Proyecto): ReturnType<typeof ordenDeExtras> {
  return ordenDeExtras({ ...configDe(p), extras: [] }, p.extras.map((x) => ({ id: x.id, donde: x.donde })))
}

export function temasCambiados(p: Proyecto): TemaImpreso[] {
  const c = configDe(p)
  const base = baseDe(c)
  return TEMAS_IMPRESO.filter((t) => {
    if (CAMPOS_DE_TEMA[t].some((k) => !igualEn(c, base, k))) return true
    // Lo de «qué páginas lleva» que es del libro y no de un estilo.
    return t === 'paginas' && ((p.laminas.length > 0 && c.laminas !== 'grises') || JSON.stringify(extrasDelImpreso(p)) !== JSON.stringify(extrasDeSalida(p)))
  })
}

/** Los cambios que devuelven un tema a lo que dice el estilo. */
export function volverATema(p: Proyecto, t: TemaImpreso): Partial<ConfigImpreso> {
  const base = baseDe(configDe(p))
  return {
    ...Object.fromEntries(CAMPOS_DE_TEMA[t].map((k) => [k, base[k]])),
    ...(t === 'paginas' ? { laminas: 'grises' as const, extras: extrasDeSalida(p) } : {}),
  }
}

/** Los avisos que se arreglan en un tema: escondido este, su «Ir» lo abre. */
export const TEMA_DE_AVISO: Partial<Record<CodigoImpreso, TemaImpreso>> = {
  faltanGlifos: 'letra',
  adornoSinGlifo: 'letra',
  sinParticion: 'letra',
  medidaFuera: 'letra',
  lineaDesbordada: 'letra',
  margenSubido: 'margenes',
  laminasOmitidas: 'paginas',
}

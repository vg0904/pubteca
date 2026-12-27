/**
 * El historial del navegador. Aqui solo se habla con el; a donde va cada cosa lo
 * decide `direccion.ts`.
 *
 * Cada parada lleva su posicion. El navegador avisa de que se ha movido, pero no
 * de cuanto ni hacia donde, y hace falta para saltarse una pantalla que ya no
 * existe y para volver al sitio cuando el autor dice que no sale.
 */
import { EN_EL_INICIO, escribirDireccion, leerDireccion, type Direccion } from '../direccion'

function posicionDe(estado: unknown): number | null {
  const pos = (estado as { readonly pubteca?: unknown } | null)?.pubteca
  return typeof pos === 'number' ? pos : null
}

/** El navegador ya se ha movido; falta decidir si se queda ahi. */
export interface Movimiento {
  readonly destino: Direccion
  /** La parada de la que viene. */
  readonly antes: Direccion
  /** Hacia donde: -1 «Atras», 1 «Adelante». */
  readonly sentido: number
  aceptar(): void
  /** De vuelta a la parada de antes. */
  rechazar(): void
}

export class Historial {
  private pos = 0
  private parada: Direccion = EN_EL_INICIO

  /** La direccion de la parada en la que esta el navegador, se vea ya o no. */
  get aqui(): Direccion {
    return this.parada
  }

  /** Al abrir la app o recargar. Vale llamarlo dos veces. */
  arrancar(): void {
    // Cada pantalla empieza por arriba (ver ui/Libro.tsx), y el navegador
    // colocaria la nueva a la altura de la vieja antes de que se pinte.
    history.scrollRestoration = 'manual'
    const d = leerDireccion(location.hash)
    const pos = posicionDe(history.state)
    if (pos !== null) {
      this.pos = pos
      this.parada = d
      return
    }
    // Se llego con la direccion de un libro (una pestaña recuperada, un
    // marcador): el inicio se pone debajo, para que «Atras» lleve a el.
    this.ocupar(EN_EL_INICIO)
    if (d.tipo !== 'inicio') this.anadir(d)
  }

  /** Una parada mas. */
  anadir(d: Direccion): void {
    this.escribir('pushState', this.pos + 1, d)
  }

  /** En el sitio de la que habia. */
  ocupar(d: Direccion): void {
    this.escribir('replaceState', this.pos, d)
  }

  seguir(sentido: number): void {
    history.go(sentido)
  }

  /** Para `popstate`. null si se vuelve a la parada de la que no se llego a salir. */
  movimiento(): Movimiento | null {
    const destino = leerDireccion(location.hash)
    let pos = posicionDe(history.state)
    if (pos === null) {
      // La direccion la escribio el autor a mano: es una parada nueva.
      pos = this.pos + 1
      history.replaceState({ pubteca: pos }, '')
    }
    const pasos = pos - this.pos
    if (pasos === 0) return null
    return {
      destino,
      antes: this.parada,
      sentido: Math.sign(pasos),
      aceptar: () => {
        this.pos += pasos
        this.parada = destino
      },
      rechazar: () => history.go(-pasos),
    }
  }

  private escribir(como: 'pushState' | 'replaceState', pos: number, d: Direccion): void {
    try {
      history[como]({ pubteca: pos }, '', `${location.pathname}${location.search}${escribirDireccion(d)}`)
    } catch {
      // Safari no admite mas de cien cambios seguidos en unos segundos. Se queda
      // en la parada de antes, y la siguiente pantalla lo vuelve a intentar.
      return
    }
    this.pos = pos
    this.parada = d
  }
}

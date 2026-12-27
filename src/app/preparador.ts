/**
 * Preparar un archivo por adelantado y conservarlo mientras el libro no cambie.
 *
 * Safari descarta una descarga que llega tarde tras el clic, asi que el archivo
 * tiene que estar hecho ANTES de pulsar. Antes eso eran dos clics (preparar y
 * descargar), y lo preparado vivia dentro de la pantalla: al ir a otra y volver
 * se habia perdido. Aqui vive fuera de React, y con sus tests.
 *
 * Tres cosas que tiene que cumplir:
 *
 *   1. Nunca dar un archivo de OTRO libro. Cada uno va con su huella (las partes
 *      del libro de las que sale), y quien lo lee dice la suya.
 *   2. Un trabajo cada vez. Dos EPUB ilustrados a la vez son cientos de MB, y en
 *      un iPad eso cierra la pestaña. De lo que se pide mientras tanto solo
 *      espera lo ultimo: lo de en medio ya no le sirve a nadie.
 *   3. Soltar la memoria en cuanto el libro cambia, no al volver a preparar.
 */

/** Las partes del libro de las que sale el archivo. Se comparan por identidad: el modelo es inmutable. */
export type Huella = readonly unknown[]

export const mismaHuella = (a: Huella, b: Huella): boolean => a.length === b.length && a.every((x, i) => x === b[i])

export type Preparado<T> =
  | { readonly fase: 'nada' }
  | { readonly fase: 'preparando' }
  | { readonly fase: 'listo'; readonly valor: T }
  | { readonly fase: 'fallo'; readonly error: string }

const NADA = { fase: 'nada' } as const
const PREPARANDO = { fase: 'preparando' } as const

interface Trabajo<T> {
  readonly huella: Huella
  readonly hacer: () => Promise<T>
}

export class Preparador<T> {
  /** Lo que hay, y de que libro es. Se cambia entero: React lo compara por identidad. */
  private foto: { readonly huella: Huella; readonly estado: Preparado<T> } | null = null
  private enMarcha: Huella | null = null
  private espera: Trabajo<T> | null = null
  private readonly oyentes = new Set<() => void>()
  private readonly alSoltar: (valor: T) => void

  /** `alSoltar` recibe lo que se deja de conservar: por ejemplo, para revocar su URL. */
  constructor(alSoltar: (valor: T) => void = () => undefined) {
    this.alSoltar = alSoltar
  }

  readonly suscribir = (f: () => void): (() => void) => {
    this.oyentes.add(f)
    return () => this.oyentes.delete(f)
  }

  /** La foto de ahora, para `useSyncExternalStore`. Lo que hay se lee con `de()`. */
  readonly leer = (): unknown => this.foto

  /** Lo que hay de ESTE libro. Lo de otro no se enseña nunca, aunque aun no se haya soltado. */
  de(huella: Huella): Preparado<T> {
    return this.foto && mismaHuella(this.foto.huella, huella) ? this.foto.estado : NADA
  }

  /** Lo pide para este libro. Si ya esta, o ya se esta haciendo, no hace nada. Tras un fallo, lo reintenta. */
  pedir(huella: Huella, hacer: () => Promise<T>): void {
    const { fase } = this.de(huella)
    if (fase === 'listo' || fase === 'preparando') return
    if (this.enMarcha === null) {
      void this.correr({ huella, hacer })
      return
    }
    // Hay otro trabajo en marcha. Si es de este mismo libro (se deshizo el
    // cambio), vale su resultado; si no, este espera su turno.
    this.espera = mismaHuella(this.enMarcha, huella) ? null : { huella, hacer }
    this.poner(huella, PREPARANDO)
  }

  /** El libro es ahora este: lo que se guardaba de otro se suelta ya. */
  conservar(huella: Huella): void {
    if (this.foto && !mismaHuella(this.foto.huella, huella)) this.soltar()
  }

  /** Suelta lo que haya. Un trabajo en marcha termina, pero su resultado se tira. */
  soltar(): void {
    this.espera = null
    if (this.foto) this.cambiar(null)
  }

  private poner(huella: Huella, estado: Preparado<T>): void {
    this.cambiar({ huella, estado })
  }

  private cambiar(foto: { readonly huella: Huella; readonly estado: Preparado<T> } | null): void {
    const antes = this.foto?.estado
    this.foto = foto
    if (antes?.fase === 'listo') this.alSoltar(antes.valor)
    for (const f of this.oyentes) f()
  }

  private async correr({ huella, hacer }: Trabajo<T>): Promise<void> {
    this.enMarcha = huella
    this.poner(huella, PREPARANDO)
    let estado: Preparado<T>
    try {
      estado = { fase: 'listo', valor: await hacer() }
    } catch (e) {
      estado = { fase: 'fallo', error: e instanceof Error ? e.message : String(e) }
    }
    this.enMarcha = null
    // Solo si alguien lo sigue esperando: si el libro cambio, ya no hay foto suya.
    if (this.de(huella).fase === 'preparando') this.poner(huella, estado)
    else if (estado.fase === 'listo') this.alSoltar(estado.valor)
    const siguiente = this.espera
    this.espera = null
    if (siguiente) await this.correr(siguiente)
  }
}

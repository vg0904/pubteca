/**
 * Hablar con un hilo (Worker) sin confundir las respuestas.
 *
 * El hilo se reutiliza, y puede haber DOS pedidos a la vez: el autor prepara el
 * libro, cambia de pantalla, corrige algo y vuelve a preparar antes de que
 * acabe el primero. Sin un numero en cada pedido, los dos esperaban la primera
 * respuesta que llegase, y el segundo se quedaba con el libro de ANTES de la
 * correccion y lo daba por bueno.
 */

/** Lo que va hacia el hilo. */
export interface Sobre<P> {
  readonly numero: number
  readonly pedido: P
}

/** Lo que vuelve. */
export type Respuesta<R> = { readonly numero: number } & ({ readonly ok: true; readonly respuesta: R } | { readonly ok: false; readonly error: string })

/** El hilo se rompio (o el navegador no lo pudo cargar): no es que el pedido estuviera mal. */
export class HiloRoto extends Error {}

/** Lo que hace falta de un Worker. Asi los tests ponen el suyo. */
export type Hilo = Pick<Worker, 'postMessage' | 'addEventListener' | 'removeEventListener'>

let ultimo = 0

/** Manda un pedido y espera SU respuesta. Falla con `HiloRoto` si el hilo no se puede usar. */
export function pedirAlHilo<P, R>(hilo: Hilo, pedido: P): Promise<R> {
  const numero = ++ultimo
  return new Promise((resolver, rechazar) => {
    const limpiar = (): void => {
      hilo.removeEventListener('message', alResponder)
      hilo.removeEventListener('error', alFallar)
    }
    const alResponder = (e: MessageEvent<Respuesta<R>>): void => {
      if (e.data.numero !== numero) return
      limpiar()
      if (e.data.ok) resolver(e.data.respuesta)
      else rechazar(new Error(e.data.error))
    }
    const alFallar = (e: ErrorEvent): void => {
      limpiar()
      e.preventDefault()
      rechazar(new HiloRoto())
    }
    hilo.addEventListener('message', alResponder)
    hilo.addEventListener('error', alFallar)
    hilo.postMessage({ numero, pedido } satisfies Sobre<P>)
  })
}

/** Lo que hace falta del ambito global de un worker, sin cargar la lib de tipos WebWorker. */
interface AmbitoDeHilo<P> {
  onmessage: ((e: { data: Sobre<P> }) => void) | null
  postMessage(mensaje: unknown, transferir?: Transferable[]): void
}

/**
 * El otro lado: atiende los pedidos de uno en uno y contesta cada uno con su
 * numero. `transferibles` dice que memoria se va con la respuesta en vez de
 * copiarse: con un libro ilustrado son cientos de MB.
 */
export function atender<P, R>(ambito: unknown, correr: (pedido: P) => R, transferibles: (respuesta: R) => ArrayBuffer[]): void {
  const hilo = ambito as AmbitoDeHilo<P>
  hilo.onmessage = (e) => {
    const { numero, pedido } = e.data
    try {
      const respuesta = correr(pedido)
      hilo.postMessage({ numero, ok: true, respuesta } satisfies Respuesta<R>, transferibles(respuesta))
    } catch (error) {
      hilo.postMessage({ numero, ok: false, error: error instanceof Error ? error.message : String(error) } satisfies Respuesta<R>)
    }
  }
}

/** La memoria entera de unos bytes, si es solo suya: un trozo de otra no se puede transferir. */
export function memoriaPropia(b: Uint8Array): ArrayBuffer[] {
  return b.buffer instanceof ArrayBuffer && b.byteOffset === 0 && b.byteLength === b.buffer.byteLength ? [b.buffer] : []
}

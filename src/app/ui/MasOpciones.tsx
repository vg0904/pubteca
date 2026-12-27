/**
 * «Más opciones»: una sola tapa y, dentro, un renglon por tema con lo que tiene
 * puesto. Cerrada dice que ha cambiado el autor; abierta enseña un tema cada vez,
 * para no volver a poner treinta campos seguidos.
 *
 * Lo abierto lo lleva la pantalla y no este componente: el «Ir» de un aviso tiene
 * que poder abrir la tapa Y el tema donde se arregla.
 */
import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useTextos } from './contexto'
import type { MasAbierto, Tema } from './mas'

export function MasOpciones<T extends string>({
  detalle,
  estado,
  sinCambios,
  temas,
  abierto,
  alCambiar,
  volver,
  children,
}: {
  detalle: string
  /** «Has cambiado 2: …», o null si no ha cambiado nada. */
  estado: string | null
  sinCambios: string
  temas: readonly Tema<T>[]
  abierto: MasAbierto<T>
  alCambiar: (a: MasAbierto<T>) => void
  /** El texto de volver atras en un tema. */
  volver: string
  /** Lo que va debajo de los temas. */
  children?: ReactNode
}) {
  const ui = useTextos()
  const t = ui.impreso.mas
  const id = useId()
  const pedido = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (abierto.pedido === 0) return
    pedido.current?.focus({ preventScroll: true })
    pedido.current?.scrollIntoView({ block: 'start' })
  }, [abierto.pedido])
  return (
    <section className="caja-plegable mas-opciones" aria-labelledby={`${id}-t`}>
      <div className="caja-plegable-cabecera">
        <div>
          <h2 id={`${id}-t`}>{t.titulo}</h2>
          {!abierto.abierto && <p className="ayuda">{detalle}</p>}
          <p className={estado ? 'mas-cambios' : 'ayuda'}>{estado ?? sinCambios}</p>
        </div>
        <button
          type="button"
          className="boton-secundario"
          aria-expanded={abierto.abierto}
          aria-controls={`${id}-c`}
          aria-label={abierto.abierto ? t.nombreCerrar : t.nombreAbrir}
          onClick={() => alCambiar({ ...abierto, abierto: !abierto.abierto, pedido: 0 })}
        >
          {abierto.abierto ? t.cerrar : t.abrir}
        </button>
      </div>
      <div id={`${id}-c`} hidden={!abierto.abierto}>
        {abierto.abierto && (
          <>
            {temas.map((x) => {
              const este = abierto.tema === x.id
              return (
                <div key={x.id} className="tema">
                  <h3>
                    <button
                      ref={este ? pedido : null}
                      type="button"
                      className="tema-cabecera"
                      aria-expanded={este}
                      aria-controls={`${id}-${x.id}`}
                      onClick={() => alCambiar({ abierto: true, tema: este ? null : x.id, pedido: 0 })}
                    >
                      <span className="tema-texto">
                        <span className="tema-titulo">{x.titulo}</span> <span className="ayuda">{x.valor}</span>
                      </span>
                      {x.cambiado && <span className="cambiado">{t.cambiado}</span>}
                      <svg className="flecha-tema" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
                        <path d="M7 4l6 6-6 6" />
                      </svg>
                    </button>
                  </h3>
                  <div id={`${id}-${x.id}`} className="tema-cuerpo" hidden={!este}>
                    {este && (
                      <>
                        {x.cuerpo()}
                        {x.cambiado && (
                          <p>
                            <button type="button" className="enlace" onClick={x.alVolver}>
                              {volver}
                            </button>
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )
            })}
            {children}
          </>
        )}
      </div>
    </section>
  )
}

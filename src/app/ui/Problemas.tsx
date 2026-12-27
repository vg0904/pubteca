import { accionDeIr, seccionDe, type Destino } from '../navegacion'
import type { Problema } from '../revision'
import { useDespacho, useTextos } from './contexto'

/** Un renglon de la revision, con icono Y palabra: nunca solo color. */
export function Nivel({ nivel }: { nivel: 'bloquea' | 'error' | 'aviso' | 'nota' }) {
  const ui = useTextos()
  return (
    <span className={`nivel nivel-${nivel}`}>
      <span aria-hidden="true">{ui.niveles[nivel].icono}</span> {ui.niveles[nivel].palabra}
    </span>
  )
}

/**
 * «Ir»: lleva a donde se arregla. Dicho solo asi, tres seguidos suenan igual en
 * un lector de pantalla, y por eso su nombre completo dice a que sitio.
 */
export function BotonIr({ ir, sitio }: { ir: Destino; sitio?: string }) {
  const ui = useTextos()
  const despachar = useDespacho()
  return (
    <button
      type="button"
      className="boton-secundario boton-ir"
      aria-label={ui.ir.a(sitio ?? ui.secciones[seccionDe(ir)])}
      onClick={() => despachar(accionDeIr(ir))}
    >
      {ui.ir.boton}
    </button>
  )
}

/** El «Ir» de un aviso, si se arregla en otra pantalla. */
export function IrDesde<C extends string>({ codigo, destinos }: { codigo: C; destinos: Partial<Record<C, Destino>> }) {
  const ir = destinos[codigo]
  return ir ? <BotonIr ir={ir} /> : null
}

/** Lo que revisa la app antes de llamar al motor (`revision.ts`). */
export function Problemas({ problemas }: { problemas: readonly Problema[] }) {
  const ui = useTextos()
  return (
    <ul className="revision">
      {problemas.map((x, i) => {
        // De un capitulo o una pagina se dice cual; de un dato del libro, no hay mas que uno.
        const cual = x.ir !== undefined && x.clave !== 'sinTexto' && !('dato' in x.ir)
        return (
          <li key={i} className={`nivel-${x.nivel}`}>
            <Nivel nivel={x.nivel} />
            <span className="revision-texto">
              {ui.problemas[x.clave]} {cual && <em>{x.que}</em>}
            </span>
            {x.ir && <BotonIr ir={x.ir} {...(cual ? { sitio: x.que } : {})} />}
          </li>
        )
      })}
    </ul>
  )
}

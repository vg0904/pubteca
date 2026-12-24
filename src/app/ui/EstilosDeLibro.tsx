/** Elegir un estilo de libro, y guardar los ajustes de uno como estilo propio. */
import { useId, useState } from 'react'
import { CAIDAS, interlineaDe, LARGO_NOMBRE_ESTILO, type ConfigImpreso } from '../../core/impreso/config'
import { baseDe, CAMPOS_DE_ESTILO, ESTILOS_DE_LIBRO, IDS_ESTILOS, igualEn, ponerEstilo, type EstiloPropio, type Maquetacion } from '../../core/impreso/estilos'
import { PT_POR_MM } from '../../core/impreso/formatos'
import { conEstilo, estiloNuevo, estilosDelLibro, nombreDeEstilo, nombreRepetido, sinEstilo } from '../estilos'
import { crearId } from '../ids'
import { useAvisar, useTextos } from './contexto'
import { cambiarEstilos, useEstilos } from './estilos'

/**
 * La primera pagina de un capitulo en pequeño, a la escala de verdad de ese
 * estilo: margenes, altura del titulo, lineas y numero. Es un esquema y no la
 * pagina compuesta porque enseñar las cinco obligaria a bajar cinco letras.
 */
function MiniPagina({ m, corte }: { m: Maquetacion; corte: { readonly ancho: number; readonly alto: number } }) {
  const mm = (v: number): number => v * PT_POR_MM
  const { ancho, alto } = corte
  const [izq, der] = [mm(m.margenes.interior), ancho - mm(m.margenes.exterior)]
  const pie = alto - mm(m.margenes.inferior)
  const paso = interlineaDe(m)
  const titulo = alto * CAIDAS[m.caida]
  const renglones: number[] = []
  for (let y = titulo + 4.5 * paso; y <= pie + 0.5; y += paso) renglones.push(y)
  // Por debajo de lo que una pantalla puede enseñar, las lineas se juntan: una de cada dos.
  const cada = renglones.length > 26 ? 2 : 1
  const grueso = m.cuerpo * 0.42 * cada
  return (
    <svg className="mini-pagina" viewBox={`0 0 ${ancho} ${alto}`} aria-hidden="true">
      <rect width={ancho} height={alto} className="mini-papel" />
      <rect x={(izq + der) / 2 - (der - izq) * 0.3} y={titulo - m.cuerpo} width={(der - izq) * 0.6} height={m.cuerpo * 1.4} className="mini-titulo" />
      {renglones
        .filter((_, i) => i % cada === 0)
        .map((y, i) => (
          <rect key={y} x={i === 0 ? izq : izq + ((i % 5 === 0 ? m.sangria : 0) * m.cuerpo)} y={y - grueso} width={(der - izq) * (i % 5 === 4 ? 0.62 : 1) - (i % 5 === 0 && i > 0 ? m.sangria * m.cuerpo : 0)} height={grueso} className="mini-renglon" />
        ))}
      {m.folio === 'abajo' && <rect x={ancho / 2 - 9} y={pie + 2 * paso} width={18} height={grueso} className="mini-renglon" />}
    </svg>
  )
}

export function ElegirEstilo({ c, corte, cambiar }: { c: ConfigImpreso; corte: { readonly ancho: number; readonly alto: number }; cambiar: (x: Partial<ConfigImpreso>) => void }) {
  const ui = useTextos()
  const t = ui.impreso.estilos
  const nombre = useId()
  const propios = estilosDelLibro(useEstilos(), c.propio)
  const opciones = [
    ...IDS_ESTILOS.map((id) => ({ id: id as string, nombre: t.nombres[id], m: ESTILOS_DE_LIBRO[id], poner: () => ponerEstilo(id) })),
    ...propios.map((e) => ({ id: e.id, nombre: e.nombre, m: e.valores, poner: () => ponerEstilo(e) })),
  ]
  return (
    <fieldset className="elegir elegir-estilo" aria-describedby={`${nombre}-a`}>
      <legend>{t.titulo}</legend>
      <div className="estilos-de-libro">
        {opciones.map((o) => (
          <label key={o.id}>
            <input type="radio" name={nombre} checked={c.estilo === o.id} onChange={() => cambiar(o.poner())} />
            <span>
              <MiniPagina m={o.m} corte={corte} />
              {o.nombre}
            </span>
          </label>
        ))}
      </div>
      <p className="ayuda" id={`${nombre}-a`}>
        {c.propio && c.propio.id === c.estilo ? t.tuyo : t.descripciones[IDS_ESTILOS.find((id) => id === c.estilo) ?? 'clasico']}
      </p>
    </fieldset>
  )
}

/** Debajo de los temas: guardar lo ajustado con un nombre, ponerlo al dia o borrarlo. */
export function GuardarEstilo({ c, cambiar }: { c: ConfigImpreso; cambiar: (x: Partial<ConfigImpreso>) => void }) {
  const ui = useTextos()
  const t = ui.impreso.estilos
  const avisar = useAvisar()
  const guardados = useEstilos()
  const [haciendo, setHaciendo] = useState<'nada' | 'nombrar' | 'borrar'>('nada')
  const [nombre, setNombre] = useState('')
  const id = useId()
  const propio = c.propio && c.propio.id === c.estilo ? c.propio : null
  const tocado = CAMPOS_DE_ESTILO.some((k) => !igualEn(c, baseDe(c), k))
  const repetido = nombreRepetido(guardados, nombre)

  const guardar = (e: EstiloPropio): void => {
    if (!cambiarEstilos((l) => conEstilo(l, e))) {
      avisar(t.sinSitio, { tipo: 'error' })
      return
    }
    cambiar(ponerEstilo(e))
    setHaciendo('nada')
    setNombre('')
    avisar(t.guardado(e.nombre))
  }

  return (
    <div className="guardar-estilo">
      {haciendo === 'nombrar' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (nombreDeEstilo(nombre) && !repetido) guardar(estiloNuevo(crearId('estilo'), nombre, c))
          }}
        >
          <label className="campo" htmlFor={id}>
            <span>{t.nombre}</span>
          </label>
          <input id={id} type="text" autoFocus autoComplete="off" maxLength={LARGO_NOMBRE_ESTILO} value={nombre} aria-invalid={repetido} aria-describedby={repetido ? `${id}-r` : undefined} onChange={(e) => setNombre(e.target.value)} />
          {repetido && (
            <p className="alerta nivel-aviso compacta" id={`${id}-r`}>
              {t.repetido}
            </p>
          )}
          <div className="fila-botones">
            <button type="submit" className="boton-principal" disabled={!nombreDeEstilo(nombre) || repetido}>
              {t.aceptar}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setHaciendo('nada')}>
              {t.cancelar}
            </button>
          </div>
        </form>
      ) : haciendo === 'borrar' && propio ? (
        <div role="alertdialog" aria-labelledby={`${id}-b`}>
          <p id={`${id}-b`}>{t.confirmarBorrar(propio.nombre)}</p>
          <div className="fila-botones">
            <button
              type="button"
              className="boton-secundario peligro"
              autoFocus
              onClick={() => {
                cambiarEstilos((l) => sinEstilo(l, propio.id))
                setHaciendo('nada')
                avisar(t.borrado(propio.nombre))
              }}
            >
              {t.siBorrar}
            </button>
            <button type="button" className="boton-secundario" onClick={() => setHaciendo('nada')}>
              {t.cancelar}
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="fila-botones">
            {propio && tocado && (
              <button type="button" className="boton-secundario" onClick={() => guardar(estiloNuevo(propio.id, propio.nombre, c))}>
                {t.actualizar(propio.nombre)}
              </button>
            )}
            <button type="button" className="boton-secundario" onClick={() => setHaciendo('nombrar')}>
              {t.guardar}
            </button>
            {propio && guardados.some((e) => e.id === propio.id) && (
              <button type="button" className="enlace peligro" onClick={() => setHaciendo('borrar')}>
                {t.borrar(propio.nombre)}
              </button>
            )}
          </div>
          <p className="ayuda">{t.guardarAyuda}</p>
        </>
      )}
    </div>
  )
}

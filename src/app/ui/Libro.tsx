import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { capituloActual, extraActual, puedeDeshacer, puedeRehacer, type Estado } from '../estado'
import type { ArchivosCubierta } from '../cubierta/archivos'
import { huellaDeCubierta, huellaDeEpubs, huellaDeInterior, huellaDePortada } from '../descarga'
import type { Generado, PortadaParaKindle } from '../generar'
import { crearId } from '../ids'
import type { PdfInterior } from '../impreso/interior'
import type { Proyecto } from '../modelo'
import { Preparador } from '../preparador'
import { nombreDeCapitulo } from '../revision'
import { Barra, type EstadoGuardado } from './Barra'
import { useDespacho, useTextos } from './contexto'
import { useCuadro } from './cuadros'
import { useFocoAlEntrar, useFocoAlCambiar } from './enfocar'
import { EditorCapitulo } from './EditorCapitulo'
import { Indice } from './Indice'
import { PantallaDatos } from './Datos'
import { PantallaDescargar } from './Descargar'
import { PantallaExtras } from './Extras'
import { PantallaPortada } from './Portada'
import { useAnio } from './preparado'

export type { EstadoGuardado }

/**
 * El libro impreso, cargado solo al entrar: trae el compositor, los patrones
 * de particion y el escritor de PDF, y quien no imprime no los descarga.
 */
const PantallaImpreso = lazy(() => import('./Impreso'))
/** La cubierta, igual: sus letras y su compositor solo los descarga quien entra. */
const PantallaCubierta = lazy(() => import('./Cubierta'))
/** El libro para la web: el lector y su LEEME solo los descarga quien entra. */
const PantallaWeb = lazy(() => import('./Web'))

export function PantallaLibro({
  estado,
  guardado,
  alSalir,
  alGuardarCopia,
  copia,
  alImportar,
}: {
  estado: Estado
  guardado: EstadoGuardado
  alSalir: () => void
  alGuardarCopia: () => void
  copia: 'lista' | 'preparando' | null
  alImportar: () => void
}) {
  const ui = useTextos()
  const despachar = useDespacho()
  const p = estado.proyecto as Proyecto
  const capitulo = capituloActual(estado)
  const extra = extraActual(estado)
  const separador = p.datos.separadorDeEscena || '* * *'
  const contenido = useFocoAlEntrar<HTMLElement>()

  // Los archivos que se descargan. Viven aqui y no en su pantalla para que sigan
  // listos al ir a otra y volver. En cuanto el libro cambia se sueltan,
  // este donde este el autor: pueden ser cientos de MB. Al salir del libro, igual.
  const [epubs] = useState(() => new Preparador<Generado>())
  const [portada] = useState(() => new Preparador<PortadaParaKindle>((x) => URL.revokeObjectURL(x.url)))
  const [interior] = useState(() => new Preparador<PdfInterior>())
  const [cubierta] = useState(() => new Preparador<ArchivosCubierta>((x) => URL.revokeObjectURL(x.url)))
  const anio = useAnio()
  useEffect(() => {
    epubs.conservar(huellaDeEpubs(p, anio))
    portada.conservar(huellaDePortada(p))
    interior.conservar(huellaDeInterior(p, anio))
    cubierta.conservar(huellaDeCubierta(p, anio))
  }, [p, anio, epubs, portada, interior, cubierta])
  useEffect(
    () => () => {
      for (const x of [epubs, portada, interior, cubierta]) x.soltar()
    },
    [epubs, portada, interior, cubierta],
  )

  // Al cambiar de capitulo o de seccion se empieza por arriba, como al pasar
  // de pagina; si no, se hereda el desplazamiento del anterior. Salvo que se
  // venga a un sitio concreto (un «Ir», un «Deshacer»): ese se queda a la vista.
  useEffect(() => {
    window.scrollTo({ top: 0 })
    const el = document.activeElement
    if (el && el !== contenido.current && contenido.current?.contains(el)) el.scrollIntoView({ block: 'nearest' })
  }, [estado.seccion, estado.capituloActivo, estado.extraActivo, contenido])

  // En pantallas estrechas el indice tapa el libro, y se abre con el boton de la
  // barra. Se abre «en» un sitio, y al ir a otro se cierra solo (no hace falta
  // un efecto que lo cierre).
  const aqui = `${estado.seccion}|${estado.capituloActivo}|${estado.extraActivo}`
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null)
  const indiceAbierto = abiertoEn === aqui
  const botonIndice = useRef<HTMLButtonElement>(null)
  // Lo que se pulso en el indice ya no se ve: el foco va a lo que abrio.
  useFocoAlCambiar(contenido, aqui)
  const cerrarIndice = (): void => {
    setAbiertoEn(null)
    botonIndice.current?.focus()
  }
  useCuadro(cerrarIndice, indiceAbierto)

  return (
    // Escape cierra el indice este donde este el foco: tambien en la barra, que
    // va antes que el y por donde se pasa para llegar. Un menu abierto lo para.
    <div className="libro" onKeyDown={(e) => e.key === 'Escape' && indiceAbierto && cerrarIndice()}>
      {/* Solo se ve con el foco. */}
      <button type="button" className="saltar" onClick={() => contenido.current?.focus()}>
        {ui.saltar.contenido}
      </button>
      <Barra
        proyecto={p}
        guardado={guardado}
        deshacer={puedeDeshacer(estado)}
        rehacer={puedeRehacer(estado)}
        alSalir={alSalir}
        alGuardarCopia={alGuardarCopia}
        copia={copia}
        indiceAbierto={indiceAbierto}
        alAlternarIndice={() => setAbiertoEn(indiceAbierto ? null : aqui)}
        botonIndice={botonIndice}
      />
      <div className="libro-cuerpo">
        <Indice estado={estado} abierto={indiceAbierto} alImportar={alImportar} alCerrar={cerrarIndice} />
        {/* Con el indice abierto encima, el tabulador saldria a un texto que no se ve. */}
        <main className="principal" ref={contenido} tabIndex={-1} onFocus={() => indiceAbierto && setAbiertoEn(null)}>
          {estado.seccion === 'capitulos' &&
            (capitulo ? (
              <EditorCapitulo
                key={capitulo.id}
                capitulo={capitulo}
                nombre={nombreDeCapitulo(capitulo, p.capitulos.indexOf(capitulo), ui.nombres)}
                idiomaLibro={p.datos.idioma}
                foco={estado.foco}
                separador={separador}
                bloqueActivo={estado.bloqueActivo}
              />
            ) : (
              <div className="vacio">
                <p>{ui.capitulos.vacio}</p>
                <button
                  type="button"
                  className="boton-principal"
                  onClick={() => despachar({ tipo: 'nuevoCapitulo', id: crearId('cap'), bloque: crearId('b') })}
                >
                  + {ui.capitulos.nuevo}
                </button>
              </div>
            ))}
          {estado.seccion === 'portada' && <PantallaPortada proyecto={p} />}
          {estado.seccion === 'extras' && (
            <PantallaExtras proyecto={p} extra={extra} foco={estado.foco} separador={separador} bloqueActivo={estado.bloqueActivo} />
          )}
          {estado.seccion === 'datos' && <PantallaDatos estado={estado} />}
          {estado.seccion === 'descargar' && <PantallaDescargar estado={estado} epubs={epubs} portada={portada} />}
          {estado.seccion === 'web' && (
            <Suspense fallback={<p className="ayuda">{ui.web.cargando}</p>}>
              <PantallaWeb estado={estado} />
            </Suspense>
          )}
          {estado.seccion === 'impreso' && (
            <Suspense fallback={<p className="ayuda">{ui.impreso.componiendo}</p>}>
              <PantallaImpreso estado={estado} interior={interior} />
            </Suspense>
          )}
          {estado.seccion === 'cubierta' && (
            <Suspense fallback={<p className="ayuda">{ui.cubierta.componiendo}</p>}>
              <PantallaCubierta estado={estado} archivos={cubierta} portada={portada} />
            </Suspense>
          )}
        </main>
      </div>
    </div>
  )
}

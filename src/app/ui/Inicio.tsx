import { useEffect, useRef, useState } from 'react'
import type { Copia } from '../abrir-copia'
import type { ResumenProyecto } from '../almacen'
import { fecha } from '../formato'
import { avisarDeCopia } from '../inicio'
import { ConfirmarCopia } from './AbrirCopia'
import { esArrastreDeArchivos } from './archivos'
import { useLengua, useTextos } from './contexto'
import { useCuadro } from './cuadros'
import { useDevolverFoco, useFocoAlEntrar } from './enfocar'
import { IconoEpub, IconoImpreso, IconoWeb } from './Iconos'
import { SelectorIdioma } from './SelectorIdioma'

export const ACEPTA_MANUSCRITO = '.docx,.md,.markdown,.txt,image/png,image/jpeg,.zip'

/** El cuadro para pegar texto: el HTML del portapapeles trae la cursiva. */
export function PegarTexto({ alUsar, alCancelar }: { alUsar: (texto: string, html: string) => void; alCancelar: () => void }) {
  const ui = useTextos()
  const [texto, setTexto] = useState('')
  const html = useRef<{ texto: string; html: string } | null>(null)
  useDevolverFoco()
  // Con texto dentro no: Escape no puede tirar un manuscrito pegado.
  const escape = (): void => {
    if (texto.trim() === '') alCancelar()
  }
  useCuadro(escape)
  return (
    <div
      className="pegar"
      role="dialog"
      aria-label={ui.importar.pegar}
      onKeyDown={(e) => {
        if (e.key === 'Escape') escape()
      }}
    >
      <p className="ayuda">{ui.importar.pegarAyuda}</p>
      <textarea
        autoFocus
        rows={10}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onPaste={(e) => {
          const h = e.clipboardData.getData('text/html')
          const t = e.clipboardData.getData('text/plain')
          if (h) html.current = { texto: t, html: h }
        }}
      />
      <div className="botones">
        <button
          type="button"
          className="boton-principal"
          disabled={texto.trim() === ''}
          onClick={() => {
            // El HTML solo vale si el autor no toco el texto despues de pegarlo.
            const h = html.current && html.current.texto.trim() === texto.trim() ? html.current.html : ''
            alUsar(texto, h)
          }}
        >
          {ui.importar.pegarListo}
        </button>
        <button type="button" className="boton-secundario" onClick={alCancelar}>
          {ui.importar.cancelar}
        </button>
      </div>
    </div>
  )
}

export function PantallaInicio({
  proyectos,
  sinAlmacen,
  falta,
  ocupado,
  alNuevo,
  alImportar,
  alSoltar,
  alPegar,
  alAbrir,
  alBorrar,
  alAbrirCopia,
  copia,
  alConfirmarCopia,
  alCancelarCopia,
}: {
  /** null mientras no se sepa si hay alguno. */
  proyectos: readonly ResumenProyecto[] | null
  sinAlmacen: string | null
  /** Lo que decia la direccion y no esta en este navegador. */
  falta: 'libro' | 'lista' | null
  ocupado: string | null
  alNuevo: () => void
  alImportar: () => void
  alSoltar: (archivos: File[]) => void
  alPegar: (texto: string, html: string) => void
  alAbrir: (id: string) => void
  alBorrar: (p: ResumenProyecto) => void
  alAbrirCopia: () => void
  /** La copia leida que espera confirmacion. */
  copia: Copia | null
  alConfirmarCopia: () => void
  alCancelarCopia: () => void
}) {
  const ui = useTextos()
  const { idioma } = useLengua()
  const [encima, setEncima] = useState(false)
  const [pegando, setPegando] = useState(false)
  // La hora de cuando se abrio la pantalla basta para «hoy» y «ayer».
  const [ahora] = useState(() => Date.now())
  const pantalla = useFocoAlEntrar<HTMLElement>(true)
  // A mano y no con useDevolverFoco: mientras se lee la copia, este boton esta
  // desactivado, y un boton desactivado ya ha perdido el foco.
  const abrirCopia = useRef<HTMLButtonElement>(null)
  const cancelarCopia = (): void => {
    alCancelarCopia()
    abrirCopia.current?.focus()
  }

  // El manuscrito se puede soltar en CUALQUIER parte: la tarjeta es un blanco
  // pequeño, y fallarlo por un dedo sacaba al autor de la app.
  const recoger = useRef(alSoltar)
  useEffect(() => {
    recoger.current = alSoltar
  })
  const libre = ocupado === null
  useEffect(() => {
    const encimaDe = (e: DragEvent): void => {
      if (!libre || !esArrastreDeArchivos(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
      setEncima(true)
    }
    // `relatedTarget` es null solo al salir de la ventana, no al pasar de un
    // elemento a otro.
    const fuera = (e: DragEvent): void => {
      if (e.relatedTarget === null) setEncima(false)
    }
    const soltar = (e: DragEvent): void => {
      setEncima(false)
      if (!libre || !esArrastreDeArchivos(e)) return
      e.preventDefault()
      recoger.current(Array.from(e.dataTransfer?.files ?? []))
    }
    window.addEventListener('dragover', encimaDe)
    window.addEventListener('dragleave', fuera)
    window.addEventListener('drop', soltar)
    return () => {
      window.removeEventListener('dragover', encimaDe)
      window.removeEventListener('dragleave', fuera)
      window.removeEventListener('drop', soltar)
    }
  }, [libre])

  const libros = proyectos ?? []
  const conLibros = libros.length > 0
  // Aun no se sabe que inicio toca: el CSS espera un momento antes de enseñarlo.
  const cargando = proyectos === null && sinAlmacen === null

  return (
    <main className={`inicio${conLibros ? ' con-libros' : ''}${cargando ? ' cargando' : ''}`} ref={pantalla} tabIndex={-1}>
      <header>
        <div className="inicio-marca">
          <h1>
            <img className="logo-app" src={`${import.meta.env.BASE_URL}icono-192.png`} alt="" width={56} height={56} />
            {ui.nombre}
          </h1>
          <SelectorIdioma />
        </div>
        {!conLibros && (
          <>
            <p className="lema">{ui.lema}</p>
            <p>{ui.descripcion}</p>
            <ul className="inicio-sale">
              <li>
                <IconoEpub />
                <div>
                  <h2>{ui.inicio.sale.epub}</h2>
                  <p className="ayuda">{ui.inicio.sale.epubDetalle}</p>
                </div>
              </li>
              <li>
                <IconoImpreso />
                <div>
                  <h2>{ui.secciones.impreso}</h2>
                  <p className="ayuda">{ui.inicio.sale.impresoDetalle}</p>
                </div>
              </li>
              <li>
                <IconoWeb />
                <div>
                  <h2>{ui.secciones.web}</h2>
                  <p className="ayuda">{ui.inicio.sale.webDetalle}</p>
                </div>
              </li>
            </ul>
          </>
        )}
      </header>

      {sinAlmacen && <p className="alerta nivel-error">{sinAlmacen}</p>}
      {falta && (
        <p className="alerta nivel-aviso" role="alert">
          {ui.inicio.falta[falta]}
        </p>
      )}

      <div className="inicio-cuerpo">
        {conLibros && (
          <section className="tus-libros">
            <h2>{ui.inicio.tusLibros}</h2>
            <ul>
              {libros.map((p, i) => {
                // Los botones de todas las filas se llaman igual: esto dice de cual son.
                const datos = `libro-${p.id}`
                return (
                  <li key={p.id}>
                    <div id={datos}>
                      <h3>{p.titulo || ui.inicio.sinTitulo}</h3>
                      <p className="ayuda">
                        {ui.inicio.capitulos(p.capitulos)} · {ui.inicio.modificado(ui.formato.diaYHora(p.modificado, ahora))}
                      </p>
                      {avisarDeCopia(p, libros) && (
                        <p className="de-copia">{ui.inicio.deCopia(p.deCopia ? fecha(p.deCopia, ahora, idioma) : null)}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className={i === 0 ? 'boton-principal' : 'boton-secundario'}
                      aria-describedby={datos}
                      onClick={() => alAbrir(p.id)}
                      disabled={ocupado !== null}
                    >
                      {ui.inicio.continuar}
                    </button>
                    <button type="button" className="boton-secundario peligro" aria-describedby={datos} onClick={() => alBorrar(p)}>
                      {ui.inicio.borrar}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section className="inicio-empezar">
          <h2 className={conLibros ? undefined : 'sr'}>{conLibros ? ui.inicio.empezarOtro : ui.inicio.empezar}</h2>
          <p className="inicio-corregido">
            <strong>{ui.inicio.yaCorregido}</strong> {ui.inicio.yaCorregidoDetalle}
          </p>
          <div className="inicio-acciones">
            <div className={`tarjeta-accion${encima ? ' encima' : ''}`}>
              <h3>{ui.inicio.importar}</h3>
              <p>{ui.inicio.importarDetalle}</p>
              <div className="botones">
                <button
                  type="button"
                  className={conLibros ? 'boton-secundario' : 'boton-principal'}
                  onClick={alImportar}
                  disabled={ocupado !== null}
                >
                  {ocupado ?? ui.importar.elegir}
                </button>
                <button type="button" className="boton-secundario" onClick={() => setPegando(true)} disabled={ocupado !== null}>
                  {ui.importar.pegar}
                </button>
              </div>
              <p className="ayuda">{ui.importar.soltar}</p>
            </div>
            <div className="tarjeta-accion nuevo">
              <h3>{ui.inicio.nuevo}</h3>
              <p>{ui.inicio.nuevoDetalle}</p>
              <div className="botones">
                <button type="button" className="boton-secundario" onClick={alNuevo} disabled={ocupado !== null}>
                  {ui.inicio.nuevoBoton}
                </button>
              </div>
            </div>
          </div>
          <div className="abrir-copia">
            <button ref={abrirCopia} type="button" className="boton-secundario" onClick={alAbrirCopia} disabled={ocupado !== null}>
              {ui.copia.abrir}
            </button>
            <p className="ayuda">{ui.copia.abrirDetalle}</p>
          </div>
        </section>

        {copia && <ConfirmarCopia copia={copia} ocupado={ocupado !== null} alAbrir={alConfirmarCopia} alCancelar={cancelarCopia} />}

        {pegando && (
          <PegarTexto
            alUsar={(t, h) => {
              setPegando(false)
              alPegar(t, h)
            }}
            alCancelar={() => setPegando(false)}
          />
        )}

        <div className="inicio-notas">
          <p>{ui.privacidad}</p>
          <p className="ayuda">{ui.inicio.honestidad}</p>
        </div>
      </div>
    </main>
  )
}

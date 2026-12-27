import { useEffect, useId, useMemo, useState } from 'react'
import {
  ANTES,
  capitulosVacios,
  datosPropuestos,
  seccionDe,
  vistaImportacion,
  type AccionImportacion,
  type Corte,
  type DatosPropuestos,
  type ImagenImportada,
  type Importacion,
} from '../importacion'
import { cuantasEntradas, lineasDelIndice } from '../importar/indice'
import {
  asomo,
  buscarLineas,
  cambioDeTitulo,
  recorte,
  seccionesDe,
  textoDeLinea,
  type Duda,
  type Linea,
  type Pista,
  type Seccion,
} from '../importar/lista'
import type { Bloque } from '../modelo'
import { useDespacho, useTextos } from './contexto'
import { useFocoAlEntrar, useFocoTras } from './enfocar'
import { Tramos, VistaCapitulo } from './VistaCapitulo'

/** URL de las imagenes de la importacion, para la vista previa. Se sueltan al salir. */
function useUrls(imagenes: readonly ImagenImportada[]): (id: string) => string | undefined {
  const urls = useMemo(() => {
    const m = new Map<string, string>()
    for (const i of imagenes) {
      if (i.info.tipo === null) continue
      const tipo = i.info.tipo === 'png' ? 'image/png' : 'image/jpeg'
      m.set(i.id, URL.createObjectURL(new Blob([i.bytes as Uint8Array<ArrayBuffer>], { type: tipo })))
    }
    return m
  }, [imagenes])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])
  return (id) => urls.get(id)
}

const nombreDeCorte = (c: Corte): string => [c.etiqueta, c.titulo].filter(Boolean).join(': ') || c.titulo

/** Una linea del documento, resumida. */
function Extracto({ b, id, url }: { b: Bloque; id: string; url: (id: string) => string | undefined }) {
  const ui = useTextos()
  switch (b.tipo) {
    case 'parrafo':
    case 'subtitulo':
      return (
        <p id={id} className={`extracto${b.tipo === 'subtitulo' ? ' subtitulo' : ''}`}>
          <Tramos tramos={b.tramos} />
        </p>
      )
    case 'escena':
      return <p className="extracto escena">* * *</p>
    case 'versos':
      return (
        <p className="extracto versos">
          {ui.importar.versos}: {b.estrofas.flat().map((v) => v.texto).join(' / ')}
        </p>
      )
    case 'video':
    case 'audio':
      return (
        <p className="extracto medio">
          {b.tipo === 'video' ? ui.importar.video : ui.importar.audio}
          {b.alt ? `: ${b.alt}` : ''}
        </p>
      )
    case 'ilustracion': {
      const u = url(b.imagenId)
      return (
        <p className="extracto ilustracion">
          {u && <img src={u} alt="" />}
          {ui.importar.ilustracion}
          {b.alt ? `: ${b.alt}` : ''}
        </p>
      )
    }
  }
}

/** Lo que se puede hacer desde cualquier fila de la lista. */
interface Manos {
  readonly imp: Importacion
  readonly url: (id: string) => string | undefined
  readonly enviar: (accion: AccionImportacion) => void
  /** Corta en una linea y lleva el foco al capitulo que nace. */
  readonly cortar: (indice: number) => void
  readonly quitar: (indice: number) => void
  /** Abre el texto donde esta esa linea y la deja a la vista. */
  readonly ver: (indice: number) => void
}

/** Un boton que abre y cierra lo que tiene debajo. */
function Plegable({
  id,
  abierto,
  controla,
  alCambiar,
  children,
}: {
  id: string
  abierto: boolean
  controla: string
  alCambiar: (abierto: boolean) => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      id={id}
      className="plegable"
      aria-expanded={abierto}
      aria-controls={abierto ? controla : undefined}
      onClick={() => alCambiar(!abierto)}
    >
      <span className="flecha" aria-hidden="true" />
      {children}
    </button>
  )
}

/** Una linea del texto, con su «Cortar aqui». `dudosa`: si se dice por que podria empezar un capitulo. */
function FilaDeLinea({ linea, manos, dudosa }: { linea: Linea; manos: Manos; dudosa: boolean }) {
  const ui = useTextos()
  const b = manos.imp.bloques[linea.indice]
  if (!b) return null
  const texto = `linea-${linea.indice}`
  const duda = dudosa ? linea.duda : null
  return (
    <div className={`fila${linea.cabecera ? ' es-titulo' : ''}${duda ? ' es-duda' : ''}`}>
      {duda && (
        <p className="fila-duda">
          {ui.importar.empiezaAqui} {ui.importar.motivos[duda]}.
        </p>
      )}
      <div className="fila-linea">
        {linea.cortable ? (
          <button
            type="button"
            id={`cortar-${linea.indice}`}
            className="cortar"
            aria-describedby={texto}
            onClick={() => manos.cortar(linea.indice)}
          >
            <span aria-hidden="true">✂ </span>
            {ui.importar.cortarAqui}
          </button>
        ) : (
          <span className="cortar-hueco" />
        )}
        <Extracto b={b} id={texto} url={manos.url} />
      </div>
    </div>
  )
}

/** Una linea que podria empezar un capitulo, dicha en la lista sin abrir el texto. */
function FilaDeDuda({ duda, manos, enGrupo = false }: { duda: Duda; manos: Manos; enGrupo?: boolean }) {
  const ui = useTextos()
  const { indice } = duda
  const id = `duda-texto-${indice}`
  return (
    <div className="pista">
      <p id={id} className="pista-texto">
        {!enGrupo && `${ui.importar.empiezaAqui} `}
        {ui.importar.motivos[duda.motivo]}:{' '}
        <span className="cita">{ui.importar.cita(recorte(textoDeLinea(manos.imp.bloques[indice])))}</span>
      </p>
      <div className="pista-botones">
        <button type="button" className="boton-secundario" aria-describedby={id} onClick={() => manos.ver(indice)}>
          {ui.importar.verCapitulo}
        </button>
        <button
          type="button"
          id={`duda-${indice}`}
          className="boton-secundario"
          aria-describedby={id}
          onClick={() => manos.cortar(indice)}
        >
          <span aria-hidden="true">✂ </span>
          {ui.importar.cortarAqui}
        </button>
      </div>
    </div>
  )
}

/** Varias lineas juntas en una: el indice escrito a mano, o las dudas de un mismo capitulo. */
function Grupo({
  clase,
  id,
  texto,
  abierto,
  alCambiar,
  children,
}: {
  clase: string
  id: string
  texto: string
  abierto: boolean
  alCambiar: (abierto: boolean) => void
  children: React.ReactNode
}) {
  return (
    <div className={`pista grupo ${clase}`}>
      <Plegable id={id} abierto={abierto} controla={`${id}-lineas`} alCambiar={alCambiar}>
        <span className="pista-texto">{texto}</span>
      </Plegable>
      {abierto && <div id={`${id}-lineas`}>{children}</div>}
    </div>
  )
}

function FilaDePista({ pista, seccion, manos }: { pista: Pista; seccion: number; manos: Manos }) {
  const ui = useTextos()
  switch (pista.tipo) {
    case 'duda':
      return <FilaDeDuda duda={pista} manos={manos} />
    case 'dudas':
      return (
        <Grupo
          clase="grupo-dudas"
          id={`dudas-${seccion}`}
          texto={ui.importar.dudas(
            pista.dudas.length,
            recorte(textoDeLinea(manos.imp.bloques[pista.dudas[0]?.indice ?? 0]), 40),
          )}
          abierto={manos.imp.dudasAbiertas.includes(seccion)}
          alCambiar={(abierta) => manos.enviar({ tipo: 'abrirDudas', seccion, abierta })}
        >
          {pista.dudas.map((d) => (
            <FilaDeDuda key={d.indice} duda={d} manos={manos} enGrupo />
          ))}
        </Grupo>
      )
    case 'indice':
      return (
        <Grupo
          clase="grupo-indice"
          id={`indice-${pista.lineas[0]?.indice}`}
          texto={ui.importar.indiceAMano(pista.cuantas)}
          abierto={manos.imp.indiceAbierto}
          alCambiar={(abierto) => manos.enviar({ tipo: 'abrirIndice', abierto })}
        >
          {pista.lineas.map((l) => (
            <FilaDeLinea key={l.indice} linea={l} manos={manos} dudosa={false} />
          ))}
        </Grupo>
      )
  }
}

const Pistas = ({ s, manos }: { s: Seccion; manos: Manos }) =>
  s.pistas.map((p) => (
    <FilaDePista
      key={p.tipo === 'dudas' ? 'dudas' : p.tipo === 'duda' ? p.indice : `indice-${p.lineas[0]?.indice}`}
      pista={p}
      seccion={s.clave}
      manos={manos}
    />
  ))

/** El texto de una seccion abierta, linea a linea. */
function TextoDeSeccion({ s, manos }: { s: Seccion; manos: Manos }) {
  const ui = useTextos()
  const cambio = s.corte && cambioDeTitulo(manos.imp, s.corte)
  return (
    <div className="texto-seccion" id={`texto-${s.clave}`}>
      {cambio && (
        <p className="corte-linea">
          {cambio === 'esTexto' && `${ui.importar.lineaSiguiente}. `}
          <button
            key="cambio"
            type="button"
            className="enlace"
            onClick={() => manos.enviar({ tipo: 'lineaSiguiente', indice: s.clave, usar: cambio === 'usarSiguiente' })}
          >
            {cambio === 'esTexto' ? ui.importar.esTexto : ui.importar.usarLineaSiguiente}
          </button>
        </p>
      )}
      {s.piezas.map((p) =>
        p.tipo === 'linea' ? (
          <FilaDeLinea key={p.indice} linea={p} manos={manos} dudosa />
        ) : (
          <FilaDePista key={p.lineas[0]?.indice} pista={p} seccion={s.clave} manos={manos} />
        ),
      )}
    </div>
  )
}

function FilaDeCapitulo({ s, corte, manos }: { s: Seccion; corte: Corte; manos: Manos }) {
  const ui = useTextos()
  const nombre = nombreDeCorte(corte)
  return (
    <li className={`cap-importado${s.abierta ? ' abierto' : ''}`}>
      <div className="corte-cabeza">
        <Plegable
          id={`seccion-${s.clave}`}
          abierto={s.abierta}
          controla={`texto-${s.clave}`}
          alCambiar={(abierta) => manos.enviar({ tipo: 'abrir', seccion: s.clave, abierta })}
        >
          <span className="corte-num">{s.numero}</span>
          <span className="corte-texto">
            <span className="corte-nombre">{nombre}</span>{' '}
            <span className="corte-motivo">
              {ui.importar.motivos[corte.motivo]} ·{' '}
              {s.vacia ? <strong className="sin-texto">{ui.importar.sinTexto}</strong> : ui.importar.parrafosDe(s.parrafos)}
            </span>
          </span>
        </Plegable>
        <button
          type="button"
          className="boton-secundario no-cortar"
          aria-describedby={`seccion-${s.clave}`}
          onClick={() => manos.quitar(s.clave)}
        >
          {ui.importar.noCortar}
        </button>
      </div>
      <Pistas s={s} manos={manos} />
      {s.abierta && <TextoDeSeccion s={s} manos={manos} />}
    </li>
  )
}

/**
 * El titulo y el autor que traia el manuscrito, para que el autor los confirme.
 * Van lo primero y ya escritos: importar con la casilla marcada es decir que si.
 */
function DatosDelManuscrito({ datos, enviar }: { datos: DatosPropuestos; enviar: Manos['enviar'] }) {
  const ui = useTextos()
  const t = ui.importar.datos
  // Lo que se encontro, no lo que queda escrito: borrar el autor no cambia la pregunta.
  const conAutor = datos.lineas.length > 1
  return (
    <fieldset className="datos-manuscrito">
      <legend>{conAutor ? t.pregunta : t.soloTitulo}</legend>
      <p className="ayuda">{t.ayuda}</p>
      <div className="rejilla-campos">
        {(['titulo', 'autor'] as const).map((campo) => (
          <label className="campo" key={campo}>
            <span>{ui.datos.campos[campo]}</span>
            <input
              type="text"
              autoComplete="off"
              value={datos[campo]}
              disabled={!datos.usar}
              onChange={(e) => enviar({ tipo: 'datos', cambios: { [campo]: e.target.value } })}
            />
          </label>
        ))}
      </div>
      <label className="casilla">
        <input type="checkbox" checked={datos.usar} onChange={(e) => enviar({ tipo: 'datos', cambios: { usar: e.target.checked } })} />
        {t.usar}
      </label>
    </fieldset>
  )
}

/** Lo que hay antes del primer capitulo, y que hacer con ello. */
function FilaDeAntes({
  s,
  hayCapitulos,
  hayImagenes,
  tieneDedicatoria,
  manos,
}: {
  s: Seccion
  hayCapitulos: boolean
  hayImagenes: boolean
  tieneDedicatoria: boolean
  manos: Manos
}) {
  const ui = useTextos()
  const { imp, enviar } = manos
  return (
    <div className="antes">
      <Plegable
        id={`seccion-${ANTES}`}
        abierto={s.abierta}
        controla={`texto-${ANTES}`}
        alCambiar={(abierta) => enviar({ tipo: 'abrir', seccion: ANTES, abierta })}
      >
        <span className="corte-texto">
          <span className="antes-nombre">{ui.importar.antes}</span>{' '}
          <span className="corte-motivo">{asomo(imp, s)}</span>
        </span>
      </Plegable>
      {hayCapitulos && (
        <fieldset className="huerfanos" aria-label={ui.importar.antes}>
          <label>
            <input
              type="radio"
              name="huerfanos"
              checked={imp.huerfanos === 'dedicatoria'}
              disabled={tieneDedicatoria}
              onChange={() => enviar({ tipo: 'huerfanos', destino: 'dedicatoria' })}
            />
            {ui.importar.huerfanos.dedicatoria}
            {tieneDedicatoria && ` (${ui.importar.huerfanos.yaHay})`}
          </label>
          <label>
            <input
              type="radio"
              name="huerfanos"
              checked={imp.huerfanos === 'fuera'}
              onChange={() => enviar({ tipo: 'huerfanos', destino: 'fuera' })}
            />
            {ui.importar.huerfanos.fuera}
          </label>
          <p className="ayuda">{ui.importar.huerfanos.primerCapitulo}</p>
          {hayImagenes && imp.huerfanos === 'dedicatoria' && <p className="ayuda">{ui.importar.huerfanos.imagenes}</p>}
        </fieldset>
      )}
      <Pistas s={s} manos={manos} />
      {s.abierta && <TextoDeSeccion s={s} manos={manos} />}
    </div>
  )
}

/**
 * Para el capitulo que la app no detecto y que no dejo ninguna pista. El boton
 * de cada linea no desaparece al pulsarlo, cambia: el foco se queda donde esta
 * y equivocarse se arregla en el mismo sitio.
 */
function BuscarCapitulo({ secciones, manos }: { secciones: readonly Seccion[]; manos: Manos }) {
  const ui = useTextos()
  const id = useId()
  const [consulta, setConsulta] = useState('')
  const { lineas, total } = useMemo(() => buscarLineas(manos.imp, consulta), [manos.imp, consulta])
  const t = ui.importar.buscar
  const donde = (clave: number): string => {
    const corte = secciones.find((s) => s.clave === clave)?.corte
    return corte ? t.dentroDe(nombreDeCorte(corte)) : ui.importar.antes
  }
  return (
    <div className="buscar-capitulo" role="search">
      <label htmlFor={id}>{t.falta}</label>
      <input
        id={id}
        type="text"
        autoComplete="off"
        placeholder={t.escribe}
        value={consulta}
        onChange={(e) => setConsulta(e.target.value)}
      />
      <p className="corte-motivo" role="status">
        {consulta.trim() === ''
          ? ''
          : total === 0
            ? t.ninguna(consulta.trim())
            : total > lineas.length
              ? t.primeras(lineas.length, total)
              : t.encontradas(total)}
      </p>
      {lineas.map((l) => {
        const texto = `buscada-${l.indice}`
        const numero = secciones.find((s) => s.clave === l.seccion)?.numero ?? 0
        return (
          <div className="pista" key={l.indice}>
            <p id={texto} className="pista-texto">
              <span className="cita">{ui.importar.cita(recorte(textoDeLinea(manos.imp.bloques[l.indice]), 110))}</span>{' '}
              <span className="corte-motivo">{l.estado === 'libre' ? donde(l.seccion) : t.yaEs(numero)}</span>
            </p>
            <div className="pista-botones">
              <button type="button" className="boton-secundario" aria-describedby={texto} onClick={() => manos.ver(l.indice)}>
                {ui.importar.verCapitulo}
              </button>
              {l.estado !== 'titulo' && (
                <button
                  type="button"
                  className="boton-secundario"
                  aria-describedby={texto}
                  onClick={() =>
                    manos.enviar(
                      l.estado === 'corte'
                        ? { tipo: 'marcar', indice: l.indice, marcado: false }
                        : { tipo: 'cortarAqui', indice: l.indice },
                    )
                  }
                >
                  {l.estado === 'corte' ? (
                    ui.importar.noCortar
                  ) : (
                    <>
                      <span aria-hidden="true">✂ </span>
                      {ui.importar.cortarAqui}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function PantallaImportar({
  imp,
  tieneDedicatoria,
  ocupado,
  alConfirmar,
  alDescartar,
}: {
  imp: Importacion
  tieneDedicatoria: boolean
  ocupado: boolean
  alConfirmar: () => void
  alDescartar: () => void
}) {
  const ui = useTextos()
  const despachar = useDespacho()
  const vista = useMemo(() => vistaImportacion(imp), [imp])
  const vacios = useMemo(() => capitulosVacios(imp), [imp])
  const url = useUrls(imp.imagenes)
  const titulo = useFocoAlEntrar<HTMLHeadingElement>()
  const enfocar = useFocoTras()
  const secciones = useMemo(() => seccionesDe(imp, vista), [imp, vista])

  const viendo = Math.min(imp.viendo, Math.max(0, vista.capitulos.length - 1))
  const capitulo = vista.capitulos[viendo]
  const r = vista.resumen
  const descartados = imp.descartado.reduce((n, d) => n + d.cuantos, 0)
  const lineasDeIndice = cuantasEntradas(lineasDelIndice(imp).values())
  const inservibles = imp.imagenes.filter((i) => i.info.tipo === null)
  const datos = datosPropuestos(imp)

  const enviar = (accion: AccionImportacion): void => despachar({ tipo: 'importacion', accion })
  const manos: Manos = {
    imp,
    url,
    enviar,
    cortar: (indice) => {
      enfocar([`seccion-${indice}`])
      enviar({ tipo: 'cortarAqui', indice })
    },
    quitar: (indice) => {
      // La linea sigue ahi: en el texto si esta abierto, entre las dudas si lo es,
      // o dentro del capitulo de arriba.
      enfocar([`cortar-${indice}`, `duda-${indice}`, `seccion-${seccionDe(imp, indice - 1)}`])
      enviar({ tipo: 'marcar', indice, marcado: false })
    },
    ver: (indice) => {
      enfocar([`cortar-${indice}`, `seccion-${seccionDe(imp, indice)}`], 'center')
      enviar({ tipo: 'abrir', seccion: seccionDe(imp, indice), abierta: true })
    },
  }

  const partes = [
    r.capitulos === 1 ? ui.importar.resumen.capitulo : ui.importar.resumen.capitulos(ui.formato.numero(r.capitulos)),
    ui.importar.resumen.parrafos(ui.formato.numero(r.parrafos)),
    r.enfasis > 0 && ui.importar.resumen.enfasis(ui.formato.numero(r.enfasis)),
    r.escenas > 0 && ui.importar.resumen.escenas(ui.formato.numero(r.escenas)),
    r.versos > 0 && ui.importar.resumen.versos(ui.formato.numero(r.versos)),
    r.ilustraciones > 0 && ui.importar.resumen.ilustraciones(ui.formato.numero(r.ilustraciones)),
    descartados > 0 && ui.importar.resumen.descartados(ui.formato.numero(descartados)),
  ].filter(Boolean)

  return (
    <div className="importar">
      <header className="importar-cabeza">
        <h1 ref={titulo} tabIndex={-1}>
          {ui.importar.revisa}
        </h1>
        <p className="ayuda">
          <strong>{imp.nombre}</strong> · {ui.importar.revisaAyuda}
        </p>
      </header>

      <div className="importar-cuerpo">
        <section className="documento" aria-label={imp.nombre}>
          {datos && <DatosDelManuscrito datos={datos} enviar={enviar} />}
          {secciones.map((s) =>
            s.corte ? null : (
              <FilaDeAntes
                key={s.clave}
                s={s}
                hayCapitulos={vista.capitulos.length > 0}
                hayImagenes={vista.huerfanos.some((b) => b.tipo === 'ilustracion')}
                tieneDedicatoria={tieneDedicatoria}
                manos={manos}
              />
            ),
          )}
          <BuscarCapitulo secciones={secciones} manos={manos} />
          {/* Safari le quita el papel de lista a una sin viñetas. */}
          <ol className="lista-importados" role="list">
            {secciones.map((s) => s.corte && <FilaDeCapitulo key={s.clave} s={s} corte={s.corte} manos={manos} />)}
          </ol>
        </section>

        <div className="columna">
          <aside className="asi-queda" aria-label={ui.importar.asiQueda}>
            <h2 id="asi-queda" tabIndex={-1}>
              {ui.importar.asiQueda}
            </h2>
            <p className="recuento">{partes.join(' · ')}</p>

            {lineasDeIndice > 0 && (
              <div className="alerta nivel-nota">
                <p>{ui.importar.indice(lineasDeIndice)}</p>
                <p className="ayuda">{ui.importar.indiceAyuda}</p>
              </div>
            )}

            {vacios.length > 0 && (
              <div className="alerta nivel-aviso">
                <p>{ui.importar.vacios(vacios.length)}</p>
                <button
                  type="button"
                  onClick={() => {
                    enfocar(['asi-queda'])
                    enviar({ tipo: 'quitarVacios' })
                  }}
                >
                  {ui.importar.quitarVacios}
                </button>
              </div>
            )}

            {imp.descartado.length > 0 && (
              <div className="alerta nivel-nota">
                <p>
                  <strong>{ui.importar.descartado}:</strong>
                </p>
                <ul>
                  {imp.descartado.map((d) => (
                    <li key={d.que}>
                      {ui.importar.descartadoQue[d.que] ?? d.que} ({ui.formato.numero(d.cuantos)}): {ui.importar.descartadoPorque[d.que] ?? ''}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {imp.faltan.length > 0 && (
              <div className="alerta nivel-aviso">
                <p>{ui.importar.faltan(imp.faltan.length)}</p>
                <p className="lista-nombres">{imp.faltan.join(', ')}</p>
                <p className="ayuda">{ui.importar.faltanAyuda}</p>
              </div>
            )}

            {imp.sobrantes.length > 0 && (
              <div className="alerta nivel-nota">
                <p>{ui.importar.sobrantes(imp.sobrantes.length)}</p>
                <p className="lista-nombres">{imp.sobrantes.join(', ')}</p>
                <p className="ayuda">{ui.importar.sobrantesAyuda}</p>
              </div>
            )}

            {inservibles.length > 0 && (
              <div className="alerta nivel-aviso">
                <p>{ui.importar.inservibles(inservibles.length)}</p>
                <p className="lista-nombres">{inservibles.map((i) => i.nombreOriginal).join(', ')}</p>
                <p className="ayuda">{ui.importar.inserviblesAyuda}</p>
              </div>
            )}

            {vista.capitulos.length === 0 && <p className="alerta nivel-aviso">{ui.importar.sinCortes}</p>}
          </aside>

          {capitulo && (
            <section className="vista-previa" aria-label={ui.importar.vistaPrevia}>
              <p className="rotulo">
                {ui.importar.vistaPrevia} · {viendo + 1}/{vista.capitulos.length}
              </p>
              <VistaCapitulo capitulo={capitulo} separador="* * *" url={url} />
            </section>
          )}
        </div>
      </div>

      <div className="importar-acciones">
        <button
          type="button"
          className="boton-principal"
          disabled={vista.capitulos.length === 0 || ocupado}
          onClick={alConfirmar}
        >
          {ocupado ? ui.importar.importando : ui.importar.confirmar(vista.capitulos.length)}
        </button>
        <button type="button" className="boton-secundario" disabled={ocupado} onClick={alDescartar}>
          {ui.importar.descartar}
        </button>
      </div>
    </div>
  )
}

/**
 * «Libro impreso»: lo que Pubteca no puede decidir por el autor (donde, tamaño,
 * papel, tinta, estilo e ISBN), el PDF para descargarlo, los avisos y las paginas
 * como saldran. Lo demas, en «Más opciones» (ver ImpresoTemas.tsx).
 *
 * Se carga con import() (ver Libro.tsx): el compositor, los patrones de
 * particion y las letras solo los descarga quien entra aqui.
 *
 * Cada cambio recompone el libro entero en su hilo (ver impreso/hilo.ts) y la
 * vista previa pinta las MISMAS operaciones que luego escribe el PDF. El PDF
 * sale de la ultima composicion, la que el autor esta viendo.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { papelDe, RANGOS, type ConfigImpreso } from '../../core/impreso/config'
import { LIMITE_TINTA } from '../../core/impreso/cubierta-config'
import { esEstiloDeLibro } from '../../core/impreso/estilos'
import { CORTES, DESTINOS, soloPapelBlanco } from '../../core/impreso/formatos'
import { medidasDeCorte } from '../../core/impreso/plan'
import type { AvisoImpreso, Fuentes } from '../../core/impreso/tipos'
import { nombreSeguro } from '../../core/texto'
import { descargar } from '../copia'
import { esperaDelInterior, huellaDeInterior } from '../descarga'
import { OBJETIVO_ISBN, type Estado, type Foco } from '../estado'
import { agruparAvisos, type GrupoImpreso } from '../impreso/avisos'
import { comoSeImprime } from '../impreso/color'
import { bytesDeFamilia, fuentesDeFamilia } from '../impreso/fuentes'
import { pixelesDelPdf, tamanosImpresos } from '../impreso/grises'
import { ColaDeComposicion, idDePedido } from '../impreso/hilo'
import { pdfDelInterior, type Compuesto, type PdfInterior } from '../impreso/interior'
import { cacheDeTrazos, type ParaPintar } from '../impreso/lienzo'
import type { PedidoComponer } from '../impreso/motor'
import { configDe, prepararImpreso } from '../impreso/preparar'
import { TEMA_DE_AVISO, type TemaImpreso } from '../impreso/temas'
import { motivoIsbn } from '../isbn'
import type { Proyecto } from '../modelo'
import { IR_DESDE_IMPRESO } from '../navegacion'
import type { Preparador } from '../preparador'
import { imagenesUsadas } from '../revision'
import { useVentana } from './ancho'
import { Archivo, ArchivoPreparado, DibujoHoja } from './Archivo'
import { Elegir, Milimetros } from './Campos'
import { useDespacho, useMedios, useTextos } from './contexto'
import { DatosDeImprenta } from './DatosDeImprenta'
import { ElegirEstilo, GuardarEstilo } from './EstilosDeLibro'
import { focoPendiente } from './foco'
import { IconoListo } from './Iconos'
import { useTemas } from './ImpresoTemas'
import { MAS_CERRADO, type MasAbierto } from './mas'
import { MasOpciones } from './MasOpciones'
import { PlanDePaginas } from './PlanDePaginas'
import { useAnio, usePreparado, usePrepararSolo } from './preparado'
import { BotonIr, Nivel } from './Problemas'
import { usePrueba } from './prueba'

type Ui = ReturnType<typeof useTextos>

/** Desde cuantos px de ventana caben las opciones y los resultados uno al lado del otro. */
const DOS_COLUMNAS = 1000

/** Lo que dice cada grupo de avisos: que pasa y que hacer. */
function textoDeGrupo(g: GrupoImpreso, ui: Ui, nombreImagen: (clave: string) => string): { que: string; haz: string } {
  const t = ui.impreso.avisos
  const f = ui.formato.decimal
  const casos = g.casos as readonly AvisoImpreso[]
  const lista = (xs: readonly string[]): string => [...new Set(xs)].join(', ')
  const primero = casos[0] as AvisoImpreso
  switch (primero.codigo) {
    case 'faltanGlifos':
      return { que: t.faltanGlifos.que(lista(casos.flatMap((a) => (a.codigo === 'faltanGlifos' ? [...a.caracteres] : [])))), haz: t.faltanGlifos.haz }
    case 'adornoSinGlifo':
      return { que: t.adornoSinGlifo.que(primero.adorno, primero.usado), haz: t.adornoSinGlifo.haz }
    case 'lineaDesbordada':
      return { que: t.lineaDesbordada.que(lista(casos.map((a) => (a.codigo === 'lineaDesbordada' ? String(a.pagina) : '')))), haz: t.lineaDesbordada.haz }
    case 'guionEnImpar':
      return { que: t.guionEnImpar.que(lista(casos.map((a) => (a.codigo === 'guionEnImpar' ? String(a.pagina) : '')))), haz: t.guionEnImpar.haz }
    case 'ilustracionPerdida':
      return { que: t.ilustracionPerdida.que(lista(casos.map((a) => (a.codigo === 'ilustracionPerdida' ? a.nombre : '')))), haz: t.ilustracionPerdida.haz }
    case 'sinParticion':
      return { que: t.sinParticion.que(ui.datos.idiomas[primero.idioma] ?? primero.idioma), haz: t.sinParticion.haz }
    case 'resolucionBaja':
      return { que: t.resolucionBaja.que(lista(casos.map((a) => (a.codigo === 'resolucionBaja' ? t.ppi(nombreImagen(a.nombre), a.ppi) : ''))), casos.length), haz: t.resolucionBaja.haz }
    case 'margenSubido':
      return {
        que: t.margenSubido.que(lista(casos.map((a) => (a.codigo === 'margenSubido' ? t.margen(ui.impreso.margenes[a.lado].toLocaleLowerCase(), f(a.elegido), f(a.usado), t.porque[a.porque]) : '')))),
        haz: t.margenSubido.haz,
      }
    case 'paginasFueraDeRango':
      return { que: t.paginasFueraDeRango.que(primero.paginas, primero.min, primero.max), haz: t.paginasFueraDeRango.haz }
    case 'tintaNoDisponible': {
      const clases = ui.impreso.formato.clases
      return { que: t.tintaNoDisponible.que(ui.impreso.destino[primero.destino], clases[primero.tinta]), haz: t.tintaNoDisponible.haz(clases[primero.tinta === 'estandar' ? 'premium' : 'estandar']) }
    }
    case 'colorSinImagenes':
      return t.colorSinImagenes
    case 'medidaFuera':
      return { que: t.medidaFuera.que(primero.caracteres), haz: t.medidaFuera.haz }
    case 'mediosFuera':
      return { que: t.mediosFuera.que(primero.medios), haz: t.mediosFuera.haz }
    case 'laminasOmitidas':
      return { que: t.laminasOmitidas.que(primero.laminas), haz: t.laminasOmitidas.haz }
    case 'isbnNoValido':
      return { que: t.isbnNoValido.que(primero.isbn), haz: t.isbnNoValido.haz(motivoIsbn(primero.isbn, ui.impreso.creditos.isbnMal) ?? '') }
    case 'sinIsbn':
      return t.sinIsbn
    case 'sinTitulo':
      return t.sinTitulo
    case 'sinAutor':
      return t.sinAutor
    case 'blancasSeguidas':
      return { que: t.blancasSeguidas.que(primero.cuantas, primero.desde), haz: t.blancasSeguidas.haz }
  }
}

export default function PantallaImpreso({ estado, interior }: { estado: Estado; interior: Preparador<PdfInterior> }) {
  const ui = useTextos()
  const t = ui.impreso
  const despachar = useDespacho()
  const { repo } = useMedios()
  const p = estado.proyecto as Proyecto
  const c = configDe(p)
  const cambiar = useCallback((cambios: Partial<ConfigImpreso>) => despachar({ tipo: 'impreso', cambios, ahora: Date.now() }), [despachar])
  const f = ui.formato.decimal

  // -- componer, en su hilo, cada vez que cambia algo ---------------------------
  const anio = useAnio()
  const preparado = useMemo(() => prepararImpreso(p, estado.imagenes, anio), [p, estado.imagenes, anio])
  const cola = useMemo(() => new ColaDeComposicion(), [])
  const [compuesto, setCompuesto] = useState<Compuesto | null>(null)
  const [error, setError] = useState<{ para: unknown; texto: string } | null>(null)
  useEffect(() => {
    let vivo = true
    const espera = setTimeout(() => {
      void (async () => {
        try {
          const caras = await bytesDeFamilia(preparado.config.fuente)
          const pedido: PedidoComponer = { tipo: 'componer', id: idDePedido(), contenido: preparado.contenido, config: preparado.config, imagenes: preparado.imagenes, fuente: { id: preparado.config.fuente, caras } }
          const r = await cola.componer(pedido)
          if (!vivo || !r) return
          if (r.tipo === 'componer') {
            setCompuesto({ pedido, impreso: r.impreso, idDeClave: preparado.idDeClave })
            setError(null)
          } else if (r.tipo === 'error') setError({ para: preparado, texto: t.error(r.error) })
        } catch {
          if (vivo) setError({ para: preparado, texto: t.sinFuentes })
        }
      })()
    }, 220)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [preparado, cola, t])
  const impreso = compuesto?.impreso ?? null
  const componiendo = compuesto === null || compuesto.pedido.contenido !== preparado.contenido || compuesto.pedido.config !== preparado.config

  // -- pintar: la letra para los contornos, y las imagenes del libro ------------
  const [fuentes, setFuentes] = useState<{ id: string; f: Fuentes } | null>(null)
  useEffect(() => {
    let vivo = true
    fuentesDeFamilia(c.fuente).then(
      (x) => vivo && setFuentes({ id: c.fuente, f: x }),
      () => undefined,
    )
    return () => {
      vivo = false
    }
  }, [c.fuente])
  // Por el id de la imagen, no por su clave: la clave va por posicion
  // (`cap01-02`), y al borrar o deshacer una ilustracion pasa a ser otra
  // imagen. Guardadas por clave, la vista previa seguia pintando la borrada.
  // A color, pasadas por la prueba de imprenta: lo que se ve es lo que da el
  // papel. En blanco y negro van tal cual, y el gris lo pone el CSS.
  const aColor = c.tinta !== 'negro'
  const limite = LIMITE_TINTA[c.destino]
  const prueba = usePrueba(aColor ? limite : null)
  const modo = !aColor ? 'tal cual' : prueba.rejilla ? `papel ${limite}` : prueba.fallo ? 'tal cual' : null
  const [vistas, setVistas] = useState<{ readonly modo: string | null; readonly mapa: ReadonlyMap<string, ImageBitmap> }>({ modo, mapa: new Map() })
  const bitmaps = vistas.mapa
  useEffect(() => {
    if (!compuesto || !repo || modo === null || typeof createImageBitmap !== 'function') return undefined
    let vivo = true
    const usadas = [...tamanosImpresos(compuesto.impreso.paginas).keys()].flatMap((k) => compuesto.idDeClave.get(k) ?? [])
    const hay: ReadonlyMap<string, ImageBitmap> = vistas.modo === modo ? vistas.mapa : new Map()
    const faltan = [...new Set(usadas)].filter((id) => !hay.has(id))
    if (faltan.length === 0) return undefined
    void (async () => {
      const nuevas = new Map(hay)
      for (const id of faltan) {
        const blob = repo.blob(id)
        if (!blob) continue
        try {
          const bmp = await createImageBitmap(blob)
          nuevas.set(id, prueba.rejilla ? await comoSeImprime(bmp, prueba.rejilla) : bmp)
        } catch {
          // Sin decodificar se pinta un recuadro gris: la vista previa no se rompe por una imagen.
        }
      }
      // Solo si entro alguna: un mapa nuevo sin nada nuevo relanzaria este efecto sin fin.
      if (vivo && nuevas.size > hay.size) setVistas({ modo, mapa: nuevas })
    })()
    return () => {
      vivo = false
    }
  }, [compuesto, repo, vistas, modo, prueba.rejilla])
  const pintar = useMemo<ParaPintar | null>(() => {
    // La letra que se pinta tiene que ser la de la composicion que se ve.
    if (!fuentes || !compuesto || fuentes.id !== compuesto.pedido.fuente.id) return null
    const { idDeClave } = compuesto
    return {
      fuentes: fuentes.f,
      trazo: cacheDeTrazos(fuentes.f),
      imagen: (k) => {
        const id = idDeClave.get(k)
        return (id && bitmaps.get(id)) || null
      },
    }
  }, [fuentes, compuesto, bitmaps])

  // -- el PDF -----------------------------------------------------------------------
  // Se escribe solo cuando el autor deja de tocar los mandos, y se conserva en
  // Libro.tsx. Siempre de la composicion que se ve, que ya es la de este libro.
  const huella = useMemo(() => huellaDeInterior(p, anio), [p, anio])
  const pdf = usePreparado(interior, huella)
  const alDia = compuesto !== null && !componiendo
  const prepararPdf = useCallback(() => {
    if (alDia && compuesto && repo) interior.pedir(huella, () => pdfDelInterior(compuesto, p, estado.imagenes, repo, Date.now()))
  }, [alDia, compuesto, estado.imagenes, huella, interior, p, repo])
  const espera = useMemo(() => (impreso && compuesto ? esperaDelInterior(pixelesDelPdf(impreso.paginas, compuesto.pedido.imagenes), compuesto.pedido.config.tinta) : null), [impreso, compuesto])
  const porPedir = alDia && pdf.fase === 'nada'
  usePrepararSolo(porPedir ? espera : null, prepararPdf)
  const pesado = porPedir && espera === null
  const nombreImagen = useCallback(
    (clave: string): string => {
      const id = preparado.idDeClave.get(clave)
      return (id && estado.imagenes.get(id)?.nombreOriginal) || clave
    },
    [preparado, estado.imagenes],
  )
  const nombrePdf = (): string => {
    const corte = c.corte === 'personalizado' ? `${f(c.personalizado.ancho)}x${f(c.personalizado.alto)}mm` : c.corte
    return `${nombreSeguro(p.datos.titulo) || 'libro'}-interior-${corte}.pdf`
  }

  const soloBlanco = soloPapelBlanco(c.destino, c.tinta)
  const grupos = useMemo(() => (impreso ? agruparAvisos(impreso.avisos) : []), [impreso])
  const porMirar = grupos.filter((g) => g.nivel === 'aviso').length
  const sinCapitulos = preparado.contenido.capitulos.length === 0
  const [mas, setMas] = useState<MasAbierto<TemaImpreso>>(MAS_CERRADO)
  const temas = useTemas({ p, c, cambiar, impreso, pintar })
  const cambiados = temas.filter((x) => x.cambiado)
  const nombreEstilo = c.propio && c.propio.id === c.estilo ? c.propio.nombre : t.estilos.nombres[esEstiloDeLibro(c.estilo) ? c.estilo : 'clasico']
  const dosColumnas = useVentana(DOS_COLUMNAS)

  const medidas = medidasDeCorte(c)
  const medidaDicha = ((): string => {
    if (c.corte === 'personalizado') return `${f(c.personalizado.ancho)} × ${f(c.personalizado.alto)} mm`
    const { ancho, alto } = CORTES.find((x) => x.id === c.corte) ?? { ancho: medidas.ancho / 72, alto: medidas.alto / 72 }
    return t.formato.corteNombre(`${f(ancho, 2)} × ${f(alto, 2)}`, `${f(ancho * 2.54, 1)} × ${f(alto * 2.54, 1)}`)
  })()

  /** El «Ir» de un aviso: a su pantalla, al capitulo de su imagen, o al tema de «Más opciones» donde se arregla. */
  const irDe = (g: GrupoImpreso): React.ReactNode => {
    const fuera = IR_DESDE_IMPRESO[g.codigo]
    if (fuera) return <BotonIr ir={fuera} {...('isbn' in fuera ? { sitio: t.creditos.isbn } : {})} />
    const primero = g.casos[0] as AvisoImpreso
    if (primero.codigo === 'resolucionBaja' || primero.codigo === 'ilustracionPerdida') {
      const id = preparado.idDeClave.get(primero.nombre)
      const uso = imagenesUsadas(p, ui.nombres).find((x) => x.id === id)
      return uso ? <BotonIr ir={uso.ir} sitio={uso.que} /> : null
    }
    const tema = TEMA_DE_AVISO[g.codigo]
    if (!tema) return null
    return (
      <button type="button" className="boton-secundario boton-ir" aria-label={ui.ir.a(t.mas.temas[tema])} onClick={() => setMas((x) => ({ abierto: true, tema, pedido: x.pedido + 1 }))}>
        {ui.ir.boton}
      </button>
    )
  }

  const esencial = (
    <section className="esencial" aria-label={t.titulo}>
      <Elegir leyenda={t.destino.titulo} valor={c.destino} opciones={DESTINOS.map((valor) => ({ valor, etiqueta: t.destino[valor] }))} alCambiar={(destino) => cambiar({ destino })} ayuda={t.destino.ayuda[c.destino]} />
      <label className="campo">
        <span>{t.formato.corte}</span>
        <select value={c.corte} onChange={(e) => cambiar({ corte: e.target.value })}>
          {CORTES.map((x) => (
            <option key={x.id} value={x.id}>
              {t.formato.corteNombre(`${f(x.ancho, 2)} × ${f(x.alto, 2)}`, `${f(x.ancho * 2.54, 1)} × ${f(x.alto * 2.54, 1)}`)}
            </option>
          ))}
          <option value="personalizado">{t.formato.personalizado}</option>
        </select>
        <small>{c.corte === 'personalizado' ? t.formato.personalizadoAyuda : t.formato.corteAyuda[c.corte === '6x9' ? 'usual' : c.corte === '5.5x8.5' ? 'manejable' : 'otro']}</small>
      </label>
      {c.corte === 'personalizado' && (
        <div className="rejilla-margenes">
          <Milimetros etiqueta={t.formato.ancho} valor={c.personalizado.ancho} min={RANGOS.ladoPersonalizado.min} max={RANGOS.ladoPersonalizado.max} alCambiar={(ancho) => cambiar({ personalizado: { ...c.personalizado, ancho } })} />
          <Milimetros etiqueta={t.formato.alto} valor={c.personalizado.alto} min={RANGOS.ladoPersonalizado.min} max={RANGOS.ladoPersonalizado.max} alCambiar={(alto) => cambiar({ personalizado: { ...c.personalizado, alto } })} />
        </div>
      )}
      <div className="papel-y-tinta">
        <Elegir
          leyenda={t.formato.papel}
          valor={papelDe(c)}
          opciones={(['crema', 'blanco'] as const).map((valor) => ({ valor, etiqueta: t.formato[valor], desactivada: soloBlanco && valor === 'crema' }))}
          alCambiar={(papel) => cambiar({ papel })}
        />
        <Elegir
          leyenda={t.formato.tinta}
          valor={aColor ? 'color' : 'negro'}
          opciones={(['negro', 'color'] as const).map((valor) => ({ valor, etiqueta: t.formato[valor] }))}
          alCambiar={(v) => cambiar({ tinta: v === 'color' ? 'estandar' : 'negro' })}
        />
        <p className="ayuda">{aColor ? `${t.formato.tintaAyuda} ${soloBlanco ? t.formato.soloBlanco : ''}` : t.formato.papelAyuda}</p>
      </div>
      {/* Una imprenta tiene sus propias clases: la suya la dice ella. */}
      {c.tinta !== 'negro' && c.destino !== 'imprenta' && (
        <Elegir leyenda={t.formato.clase} valor={c.tinta} opciones={(['estandar', 'premium'] as const).map((valor) => ({ valor, etiqueta: t.formato.clases[valor] }))} alCambiar={(tinta) => cambiar({ tinta })} ayuda={t.formato.clasesAyuda[c.tinta]} />
      )}
      <ElegirEstilo c={c} corte={medidas} cambiar={cambiar} />
      <Isbn valor={c.isbn} foco={estado.foco} alCambiar={(isbn) => cambiar({ isbn })} />
    </section>
  )

  const resultado = (
    <div className="papel-resultado">
      <div className="estado-descarga" role="status">
        {sinCapitulos ? (
          <p className="alerta nivel-nota">{t.sinCapitulos}</p>
        ) : error && error.para === preparado ? (
          <p className="alerta nivel-error">{error.texto}</p>
        ) : pesado ? (
          <div className="alerta nivel-nota">
            <p>
              <strong>{t.estado.pesado}</strong> {aColor ? t.estado.pesadoColor : t.estado.pesadoDetalle}
            </p>
            <button type="button" className="boton-principal" disabled={!repo} onClick={prepararPdf}>
              {t.estado.preparar}
            </button>
          </div>
        ) : pdf.fase === 'fallo' ? (
          <p className="alerta nivel-error">
            <span>
              <strong>{t.estado.fallo}</strong> {pdf.error}
            </span>
          </p>
        ) : pdf.fase === 'listo' ? (
          <p className="alerta listo">
            <IconoListo />
            <span>
              <strong>{t.estado.listo}</strong> {porMirar > 0 && t.estado.mirar(porMirar)}
            </span>
          </p>
        ) : (
          <p className="alerta">
            <span className="progreso" aria-hidden="true" />
            <span>
              <strong>{impreso === null ? t.componiendo : aColor && pdf.fase === 'preparando' ? t.estado.separando : t.estado.preparando}</strong>
            </span>
          </p>
        )}
        {prueba.fallo && <p className="alerta nivel-error">{ui.cubierta.estado.sinPerfil}</p>}
      </div>

      {!sinCapitulos && (
        <section className="tienda">
          <h2>{t.archivos.para[c.destino]}</h2>
          <p className="ayuda">{t.archivos.dos[c.destino === 'kdp' ? 'kdp' : 'otros']}</p>
          <ArchivoPreparado
            que={pdf}
            titulo={t.archivos.interior}
            detalle={(x) => `${t.paginas(x.paginas)} ${t.archivos.detalle[aColor ? 'color' : 'negro']} · ${ui.formato.tamano(x.blob.size)}`}
            esperando={pesado ? ui.descargar.tiendas.sinPreparar : ui.descargar.tiendas.preparando}
            fallo={() => t.estado.fallo}
            nombre={t.archivos.descargar}
            alBajar={(x) => descargar(x.blob, nombrePdf(), 'application/pdf')}
            alReintentar={prepararPdf}
          />
          {pdf.fase === 'listo' && pdf.valor.sinImagen.map((n) => <p key={n} className="alerta nivel-aviso compacta">{t.archivos.sinImagen(n)}</p>)}
          <Archivo dibujo={<DibujoHoja />} titulo={t.archivos.cubierta} detalle={t.archivos.cubiertaDetalle} accion={<BotonIr ir={{ seccion: 'cubierta' }} />} />
          {impreso && (
            <DatosDeImprenta
              datos={[
                [t.datos.formato, 'PDF/X-1a'],
                [t.datos.tamano, t.datos.sinSangrado(medidaDicha)],
                [t.datos.tinta, aColor ? t.datos.color : t.datos.negro],
                ...(aColor ? [[t.datos.tintaMaxima, `${f(limite * 100, 0)} %`] as const] : []),
                [t.datos.letras, t.datos.incrustadas],
                [t.datos.paginas, t.datos.paginasEn[papelDe(c)](impreso.paginas.length)],
              ]}
            />
          )}
        </section>
      )}

      {impreso && !sinCapitulos && (
        <section className="avisos-impreso">
          <h2>{t.avisos.titulo}</h2>
          {grupos.length === 0 ? (
            <p className="todo-bien">{t.avisos.todoBien}</p>
          ) : (
            <ul className="revision">
              {grupos.map((g) => {
                const { que, haz } = textoDeGrupo(g, ui, nombreImagen)
                return (
                  <li key={g.codigo} className={`nivel-${g.nivel}`}>
                    <Nivel nivel={g.nivel} />
                    <div className="revision-texto">
                      <p>
                        <strong>{que}</strong>
                      </p>
                      <p className="ayuda">{haz}</p>
                    </div>
                    {irDe(g)}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )

  const opciones = (
    <MasOpciones
      detalle={t.mas.detalle}
      estado={cambiados.length > 0 ? t.mas.cambios(cambiados.length, ui.formato.lista(cambiados.map((x) => t.mas.enFrase[x.id]))) : null}
      sinCambios={t.mas.sinCambios(nombreEstilo)}
      temas={temas}
      abierto={mas}
      alCambiar={setMas}
      volver={t.mas.volver}
    >
      <GuardarEstilo c={c} cambiar={cambiar} />
    </MasOpciones>
  )
  const paginas = impreso && !sinCapitulos && <PlanDePaginas impreso={impreso} pintar={pintar} />

  return (
    <div className={`pantalla pantalla-papel pantalla-impreso${aColor ? ' a-color' : ''}`}>
      <h1>{t.titulo}</h1>
      <p className="ayuda entrada">{t.intro}</p>
      {dosColumnas ? (
        <div className="papel-columnas">
          <div>
            {esencial}
            {opciones}
          </div>
          <div>
            {resultado}
            {paginas}
          </div>
        </div>
      ) : (
        <>
          {esencial}
          {resultado}
          {opciones}
          {paginas}
        </>
      )}
    </div>
  )
}

/** El ISBN del impreso, con su digito de control comprobado al escribirlo. */
function Isbn({ valor, foco, alCambiar }: { valor: string; foco: Foco | null; alCambiar: (v: string) => void }) {
  const ui = useTextos()
  const t = ui.impreso.creditos
  const motivo = motivoIsbn(valor, t.isbnMal)
  const malo = motivo !== null
  const ref = useRef<HTMLInputElement>(null)
  // El «Ir» de «Cubierta» trae hasta aqui: es donde se pone el codigo de barras.
  useEffect(() => {
    if (!foco || foco.objetivo !== OBJETIVO_ISBN || !focoPendiente(foco)) return
    ref.current?.focus()
    ref.current?.scrollIntoView({ block: 'center' })
  }, [foco])
  return (
    <label className={`campo${malo ? ' falta' : ''}`}>
      <span>{t.isbn}</span>
      <input ref={ref} type="text" inputMode="numeric" autoComplete="off" placeholder={t.isbnPista} value={valor} onChange={(e) => alCambiar(e.target.value)} aria-invalid={malo} />
      <small>{motivo ?? t.isbnAyuda}</small>
    </label>
  )
}

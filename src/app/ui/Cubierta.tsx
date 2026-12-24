/**
 * «Cubierta»: los seis estilos, la cubierta entera con sus piezas para mover, y
 * los archivos. Lo demas (que texto lleva, encuadre, colores, lomo, codigo y color
 * del PDF), en «Más opciones».
 *
 * Se carga con import() (ver Libro.tsx). El lomo sale del interior compuesto:
 * al entrar se compone el libro en su hilo, como en «Libro impreso», y con su
 * numero de paginas se mide el lomo. La cubierta en si se compone aqui mismo:
 * son unos milisegundos.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { papelDe } from '../../core/impreso/config'
import { componerCubierta, ESTILOS_ORDEN, type AvisoCubierta, type DatosCubierta, type FuentesCubierta, type RolCubierta } from '../../core/impreso/cubierta'
import { colorDe, ESCALAS, estiloDe, LIMITE_TINTA, type Ajuste, type ColorCubierta, type ConfigCubierta, type PiezaContra, type Punto, type QuePieza, type Tono } from '../../core/impreso/cubierta-config'
import { CORTES, type Destino } from '../../core/impreso/formatos'
import { conPpi } from '../../core/png'
import { nombreSeguro } from '../../core/texto'
import { descargar } from '../copia'
import { archivosDeCubierta, blobDe, lienzoDe, type ArchivosCubierta } from '../cubierta/archivos'
import { avisosDeCubierta } from '../cubierta/avisos'
import { codigoSuelto, muestraDelCodigo } from '../cubierta/codigo'
import { fuentesDeCubierta } from '../cubierta/fuentes'
import { alineada, conTamano, type Alineacion } from '../cubierta/iman'
import { medirDibujo } from '../cubierta/medir'
import { escalaDe, esDeContra, movibles, type PiezaMovible } from '../cubierta/mover'
import { dibujoDeMuestra } from '../cubierta/muestra'
import { pintarSueltas, trazosDeCubierta, type ParaPintarCubierta, type QuePintar } from '../cubierta/pintar'
import { configCubiertaDe, cubiertaAlDia, datosDeCubierta, ROLES_CUBIERTA, type Medicion } from '../cubierta/preparar'
import { TEMA_DE_AVISO_CUBIERTA, TEMAS_CUBIERTA, temasCambiadosCubierta, volverATemaCubierta, type TemaCubierta } from '../cubierta/temas'
import { esperaDeCubierta, huellaDeCubierta, huellaDePortada, nombreDePortada } from '../descarga'
import type { Estado } from '../estado'
import { portadaParaKindle, type PortadaParaKindle } from '../generar'
import { bytesDeFamilia } from '../impreso/fuentes'
import { ColaDeComposicion, idDePedido } from '../impreso/hilo'
import { configDe, prepararImpreso } from '../impreso/preparar'
import { motivoIsbn } from '../isbn'
import type { Proyecto } from '../modelo'
import { IR_DESDE_CUBIERTA } from '../navegacion'
import type { Preparador } from '../preparador'
import { useVentana } from './ancho'
import { Archivo, ArchivoPreparado, DibujoHoja } from './Archivo'
import { Casilla, EntradaNumero, NumeroConDeslizador, Opciones } from './Campos'
import { useDespacho, useMedios, useTextos } from './contexto'
import { DatosDeImprenta } from './DatosDeImprenta'
import { IconoListo } from './Iconos'
import { MAS_CERRADO, type MasAbierto, type Tema } from './mas'
import { MasOpciones } from './MasOpciones'
import { useAnio, usePreparado, usePrepararSolo } from './preparado'
import { BotonIr, Nivel } from './Problemas'
import { usePrueba } from './prueba'
import { IconoAlinear, LienzoCubierta, VistaMovible } from './VistaCubierta'

type Ui = ReturnType<typeof useTextos>
type Imagenes = ReadonlyMap<RolCubierta, ImageBitmap>

/** Desde cuantos px de ventana caben la cubierta y sus archivos uno al lado del otro. */
const DOS_COLUMNAS = 1150

/** Lo que dice cada aviso: que pasa y que hacer. */
function textoDeAviso(a: AvisoCubierta, destino: Destino, ui: Ui): { que: string; haz: string } {
  const t = ui.cubierta.avisos
  const f = ui.formato.decimal
  switch (a.codigo) {
    case 'resolucionArte':
      return { que: t.resolucionArte.que(t.dibujos[a.rol], a.ppi), haz: t.resolucionArte.haz(a.pixeles.ancho, a.pixeles.alto) }
    case 'lomoSinTexto':
      return { que: t.lomoSinTexto.que(a.paginas), haz: t.lomoSinTexto.haz(a.minimo) }
    case 'isotipoOmitido':
      return { que: t.isotipoOmitido.que(f(a.lomo)), haz: t.isotipoOmitido.haz }
    case 'velo':
      return { que: t.velo.que(t.piezas[a.pieza]), haz: t.velo.haz }
    case 'contrasteBajo':
      return { que: t.contrasteBajo.que(t.piezas[a.pieza], f(a.contraste)), haz: t.contrasteBajo.haz }
    case 'piezasSeTocan':
      return { que: t.piezasSeTocan.que(t.piezas[a.a], t.piezas[a.b]), haz: t.piezasSeTocan.haz }
    // Solo Amazon pone su codigo en el hueco: en los demas sitios saldria en blanco.
    case 'codigoSinIsbn':
    case 'codigoKdp':
      return { que: t[a.codigo].que, haz: t[a.codigo].haz[destino === 'kdp' ? 'kdp' : 'otros'] }
    case 'colorRgb':
      // No sale nunca aqui (ver avisosDeCubierta): el color se dice en su tema.
      return { que: ui.cubierta.pdf.nombres.rgb, haz: ui.cubierta.pdf.ayudas.rgb }
    default:
      return t[a.codigo]
  }
}

export default function PantallaCubierta({ estado, archivos, portada }: { estado: Estado; archivos: Preparador<ArchivosCubierta>; portada: Preparador<PortadaParaKindle> }) {
  const ui = useTextos()
  const t = ui.cubierta
  const despachar = useDespacho()
  const { repo } = useMedios()
  const p = estado.proyecto as Proyecto
  const c = configCubiertaDe(p)
  const impreso = configDe(p)
  const cambiar = useCallback((cambios: Partial<ConfigCubierta>) => despachar({ tipo: 'cubierta', cambios, ahora: Date.now() }), [despachar])
  const f = ui.formato.decimal
  const nombres = useId()

  // -- el interior, para el numero de paginas -------------------------------------
  const anio = useAnio()
  const preparado = useMemo(() => prepararImpreso(p, estado.imagenes, anio), [p, estado.imagenes, anio])
  const cola = useMemo(() => new ColaDeComposicion(), [])
  const [paginas, setPaginas] = useState<{ para: unknown; n: number } | null>(null)
  /** Con lo que lo dio: al cambiarlo (o al salir bien) deja de contar, y no tapa el «Listo». */
  const [error, setError] = useState<{ para: unknown; texto: string } | null>(null)
  useEffect(() => {
    let vivo = true
    const espera = setTimeout(() => {
      void (async () => {
        try {
          const caras = await bytesDeFamilia(preparado.config.fuente)
          const r = await cola.componer({ tipo: 'componer', id: idDePedido(), contenido: preparado.contenido, config: preparado.config, imagenes: preparado.imagenes, fuente: { id: preparado.config.fuente, caras } })
          if (!vivo || !r) return
          if (r.tipo === 'componer') {
            setPaginas({ para: preparado.contenido, n: r.impreso.paginas.length })
            setError((e) => (e?.para === impreso.fuente ? e : null))
          } else if (r.tipo === 'error') setError({ para: preparado, texto: t.error(r.error) })
        } catch {
          if (vivo) setError({ para: preparado, texto: t.sinFuentes })
        }
      })()
    }, 250)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [preparado, cola, t, impreso.fuente])

  // -- las letras, las imagenes y lo que se mide de los dibujos ---------------------
  const [fuentes, setFuentes] = useState<{ id: string; f: FuentesCubierta } | null>(null)
  useEffect(() => {
    let vivo = true
    fuentesDeCubierta(impreso.fuente).then(
      (x) => {
        if (!vivo) return
        setFuentes({ id: impreso.fuente, f: x })
        setError((e) => (e?.para === impreso.fuente ? null : e))
      },
      () => vivo && setError({ para: impreso.fuente, texto: t.sinFuentes }),
    )
    return () => {
      vivo = false
    }
  }, [impreso.fuente, t])
  const ids = ROLES_CUBIERTA.map((r) => p.portada[r] ?? '').join('|')
  const [imagenes, setImagenes] = useState<{ ids: string; mapa: Imagenes; medidas: Partial<Record<'portada' | 'contraportada', Medicion>> } | null>(null)
  useEffect(() => {
    if (!repo || typeof createImageBitmap !== 'function') return undefined
    let vivo = true
    void (async () => {
      const mapa = new Map<RolCubierta, ImageBitmap>()
      const medidas: Partial<Record<'portada' | 'contraportada', Medicion>> = {}
      for (const rol of ROLES_CUBIERTA) {
        const id = p.portada[rol]
        const blob = id ? repo.blob(id) : undefined
        if (!blob) continue
        try {
          mapa.set(rol, await createImageBitmap(blob))
          if (rol === 'portada' || rol === 'contraportada') medidas[rol] = await medirDibujo(blob)
        } catch {
          // Una imagen que no se decodifica se queda fuera: la cubierta sale igual.
        }
      }
      if (vivo) setImagenes({ ids, mapa, medidas })
    })()
    return () => {
      vivo = false
    }
    // Solo cuando cambian las imagenes, no con cada cambio del libro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, repo])

  // -- la cubierta ------------------------------------------------------------------
  const n = paginas?.n ?? null
  const datos = useMemo(() => (n !== null ? datosDeCubierta(p, estado.imagenes, n, imagenes?.medidas ?? {}) : null), [p, estado.imagenes, n, imagenes])
  const compuesta = useMemo(() => (datos && fuentes ? componerCubierta(datos, c, fuentes.f) : null), [datos, fuentes, c])
  // Del libro, y no de lo compuesto: mientras se mide el lomo tambien se sabe.
  const hayDibujo = p.portada.portada !== undefined && estado.imagenes.has(p.portada.portada)
  // Sin dibujo propio, los estilos se enseñan sobre uno de ejemplo. El del Mínimo
  // trae el titulo pintado, que es para lo que sirve ese estilo.
  const muestras = useMemo(
    () => (fuentes && !hayDibujo ? { lisa: dibujoDeMuestra(fuentes.f, null), rotulada: dibujoDeMuestra(fuentes.f, t.estilos.muestraRotulo) } : null),
    [fuentes, hayDibujo, t],
  )
  const estilos = useMemo(
    () =>
      datos && fuentes
        ? ESTILOS_ORDEN.map((e) => {
            const muestra = muestras && (e === 'minimo' ? muestras.rotulada : muestras.lisa)
            const conMuestra: DatosCubierta = muestra
              ? {
                  ...datos,
                  titulo: datos.titulo.trim() || t.estilos.muestraTitulo,
                  autor: datos.autor.trim() || t.estilos.muestraAutor,
                  imagenes: { ...datos.imagenes, portada: { ancho: muestra.ancho, alto: muestra.alto, luz: muestra.medicion.luz } },
                  bordePortada: muestra.medicion.borde,
                }
              : datos
            const compuesto = componerCubierta(conMuestra, { ...c, estilo: e, titulo: null, ...(muestra ? { fondo: '', encuadre: { x: 0.5, y: 0.5 } } : {}) }, fuentes.f)
            return { e, muestra, c: compuesto, que: { capas: true, texto: true, region: compuesto.medidas.portada } satisfies QuePintar }
          })
        : [],
    // Las miniaturas no dependen del estilo elegido ni de las tintas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [datos, fuentes, muestras, t, c.encuadre, c.fondo, c.lomo, c.codigo, c.sinopsis, c.lomoManual, c.autor, c.mover],
  )
  const pintar = useMemo<ParaPintarCubierta | null>(
    () => (fuentes ? { fuentes: fuentes.f, trazo: trazosDeCubierta(fuentes.f), imagen: (rol) => imagenes?.mapa.get(rol) ?? null } : null),
    [fuentes, imagenes],
  )
  /** El mismo pincel, con el dibujo de ejemplo en el sitio del suyo. Solo para los botones de los estilos. */
  const pintarMuestra = useMemo(() => {
    const con = (bmp: HTMLCanvasElement | undefined): ParaPintarCubierta | null => (pintar && bmp ? { ...pintar, imagen: (rol) => (rol === 'portada' ? bmp : pintar.imagen(rol)) } : pintar)
    return { lisa: con(muestras?.lisa?.bmp), rotulada: con(muestras?.rotulada?.bmp) }
  }, [pintar, muestras])
  const [guias, setGuias] = useState(true)
  // La muestra del codigo cuando la caja queda libre: solo en pantalla.
  const muestra = useMemo(
    () => (compuesta && fuentes ? muestraDelCodigo(compuesta, { sinIsbn: t.codigo.muestraSinIsbn, kdp: t.codigo.muestraKdp }, fuentes.f) : []),
    [compuesta, fuentes, t],
  )
  const fondoVisto = c.fondo || datos?.bordePortada || '#1b2944'
  const queVista = useMemo<QuePintar>(() => ({ capas: true, texto: true, guias, extra: muestra }), [guias, muestra])

  // -- mover las piezas a mano -----------------------------------------------------------
  // El que se ve: el que eligio el autor, o el que toca segun haya dibujo.
  const estilo = estiloDe(c, hayDibujo)
  const [elegidaPedida, setElegida] = useState<PiezaMovible | null>(null)
  const piezasMovibles = useMemo(() => (compuesta ? movibles(compuesta) : []), [compuesta])
  // Si la pieza elegida ya no esta (otro estilo, sin titulo), no hay elegida.
  const elegida = elegidaPedida && piezasMovibles.some((x) => x.que === elegidaPedida) ? elegidaPedida : null
  // Las de la portada, por estilo; las de la contraportada, con su tamaño (el que de verdad tienen).
  const moverPieza = useCallback(
    (pieza: PiezaMovible, a: Punto | null) => {
      if (!esDeContra(pieza)) despachar({ tipo: 'moverPieza', estilo, pieza, a, ahora: Date.now() })
      else despachar({ tipo: 'ajustarContra', pieza, a: a ? { ...a, escala: compuesta ? escalaDe(compuesta, pieza) : 1 } : null, ahora: Date.now() })
    },
    [despachar, estilo, compuesta],
  )
  const ajustarPieza = useCallback((pieza: PiezaContra, a: Ajuste) => despachar({ tipo: 'ajustarContra', pieza, a, ahora: Date.now() }), [despachar])
  const movidasDelEstilo = c.mover[estilo] ?? {}
  const estaMovida = (q: PiezaMovible): boolean => (esDeContra(q) ? Boolean(c.contra[q]) : Boolean(movidasDelEstilo[q]))
  const hayMovidas = Object.keys(movidasDelEstilo).length > 0 || Object.keys(c.contra).length > 0

  // -- el color del PDF: RGB o CMYK, y la prueba de como sale impreso -----------------------
  const color: ColorCubierta = colorDe(c, impreso.destino)
  const [verPrueba, setVerPrueba] = useState(true)
  const limite = LIMITE_TINTA[impreso.destino]
  const prueba = usePrueba(color === 'cmyk' ? limite : null)
  const pruebaVista = verPrueba ? prueba.rejilla : null

  // -- el codigo suelto (SVG y PNG a 300 ppi) ------------------------------------------
  // Se prepara en cuanto hay ISBN y letras, para que el clic baje el archivo al momento.
  const suelto = useMemo(() => (fuentes ? codigoSuelto(impreso.isbn, fuentes.f) : null), [fuentes, impreso.isbn])
  const [pngCodigo, setPngCodigo] = useState<{ de: string; blob: Blob } | null>(null)
  useEffect(() => {
    if (!suelto || !pintar) return undefined
    let vivo = true
    void (async () => {
      try {
        const k = 300 / 72
        const l = lienzoDe(Math.round(suelto.caja.ancho * k), Math.round(suelto.caja.alto * k))
        const ctx = l.getContext('2d') as CanvasRenderingContext2D | null
        if (!ctx) return
        pintarSueltas(ctx, suelto.ops, suelto.caja, k, pintar)
        const bytes = conPpi(new Uint8Array(await (await blobDe(l, 'image/png')).arrayBuffer()), 300)
        if (vivo) setPngCodigo({ de: suelto.cifras, blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' }) })
      } catch {
        // Sin PNG, queda el SVG.
      }
    })()
    return () => {
      vivo = false
    }
  }, [suelto, pintar])

  // -- los archivos: el PDF y el PNG, y la portada para Kindle ---------------------------
  // Se preparan solos cuando el autor deja de tocar, y se conservan en Libro.tsx.
  // La portada es la de «Descargar EPUB»: la misma, hecha una vez.
  const huella = useMemo(() => huellaDeCubierta(p, anio), [p, anio])
  const huellaPortada = useMemo(() => huellaDePortada(p), [p])
  const hechos = usePreparado(archivos, huella)
  const jpg = usePreparado(portada, huellaPortada)
  const alDia = cubiertaAlDia({ paginasDe: paginas?.para, fuente: fuentes?.id ?? null, dibujos: imagenes?.ids ?? null }, { contenido: preparado.contenido, fuente: impreso.fuente, dibujos: ids })
  const { titulo, autor } = p.datos
  const prepararArchivos = useCallback(() => {
    if (!alDia || !compuesta || !fuentes || !pintar) return
    archivos.pedir(huella, () => archivosDeCubierta(compuesta, fuentes.f, pintar, { color, limite, titulo, autor, fecha: new Date() }))
  }, [alDia, archivos, autor, color, compuesta, fuentes, huella, limite, pintar, titulo])
  const prepararPortada = useCallback(() => {
    if (repo) portada.pedir(huellaPortada, () => portadaParaKindle(p, estado.imagenes, repo))
  }, [estado.imagenes, huellaPortada, p, portada, repo])
  usePrepararSolo(alDia && hechos.fase === 'nada' ? esperaDeCubierta(color) : null, prepararArchivos)
  usePrepararSolo(jpg.fase === 'nada' ? esperaDeCubierta('rgb') : null, prepararPortada)
  const nombre = (ext: string): string => `${nombreSeguro(p.datos.titulo) || 'libro'}-cubierta.${ext}`

  const m = compuesta?.medidas
  const avisos = useMemo(() => (compuesta ? avisosDeCubierta(compuesta.avisos) : []), [compuesta])
  const porMirar = avisos.filter((a) => a.nivel === 'aviso').length
  const conTitulo = compuesta?.conTitulo ?? false
  const motivo = motivoIsbn(impreso.isbn, ui.impreso.creditos.isbnMal)
  const nombreCodigo = (ext: string): string => `isbn-${suelto?.cifras ?? ''}.${ext}`
  const tono = (que: QuePieza | 'sinopsis' | 'lomo'): Tono => c.tintas[que] ?? 'auto'
  const [mas, setMas] = useState<MasAbierto<TemaCubierta>>(MAS_CERRADO)
  const dosColumnas = useVentana(DOS_COLUMNAS)
  const campoLomo = useRef<HTMLInputElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const papel = papelDe(impreso)
  const mm = (pt: number): string => f((pt / 72) * 25.4, 1)

  // -- «Más opciones» ---------------------------------------------------------------------
  // El Mínimo es el unico estilo que no pone el titulo.
  const cambiados = temasCambiadosCubierta(c, impreso.destino, estilo !== 'minimo')
  const valores: Record<TemaCubierta, string> = {
    texto: ((): string => {
      const v = t.mas.valores.texto
      const lleva = [...(conTitulo ? [v.titulo] : []), ...(c.autor ? [v.autor] : []), ...(c.sinopsis ? [v.sinopsis] : [])]
      const dicho = lleva.length > 0 ? ui.formato.lista(lleva) : v.nada
      return dicho.charAt(0).toLocaleUpperCase() + dicho.slice(1)
    })(),
    dibujo: !compuesta?.encuadres.portada && !compuesta?.encuadres.contraportada ? t.mas.valores.dibujo.nada : cambiados.includes('dibujo') ? t.mas.valores.dibujo.otra : t.mas.valores.dibujo.centro,
    colores: cambiados.includes('colores') ? t.mas.valores.colores.tuyos : t.mas.valores.colores.solos,
    lomo: t.lomo[c.lomo],
    codigo: c.codigo === 'kdp' ? t.mas.valores.codigo.kdp : suelto ? t.mas.valores.codigo.generar : t.mas.valores.codigo.sinIsbn,
    pdf: t.pdf.nombres[color],
  }
  const cuerpos: Record<TemaCubierta, () => React.ReactNode> = {
    texto: () => (
      <>
        <Casilla marcada={conTitulo} alCambiar={(titulo) => cambiar({ titulo })} ayuda={t.texto.tituloAyuda}>
          {t.texto.titulo}
        </Casilla>
        <Casilla marcada={c.autor} alCambiar={(autor) => cambiar({ autor })} ayuda={t.texto.autorAyuda}>
          {t.texto.autor}
        </Casilla>
        <Casilla marcada={c.sinopsis} alCambiar={(sinopsis) => cambiar({ sinopsis })} ayuda={t.texto.sinopsisAyuda}>
          {t.texto.sinopsis}
        </Casilla>
      </>
    ),
    dibujo: () => (
      <>
        {!compuesta?.encuadres.portada && !compuesta?.encuadres.contraportada ? (
          <p className="ayuda">
            {t.dibujo.sinDibujo} <BotonIr ir={{ seccion: 'portada' }} />
          </p>
        ) : (
          <p className="ayuda">{t.dibujo.ayuda}</p>
        )}
        {(['portada', 'contraportada'] as const).map((rol) => {
          const libre = compuesta?.encuadres[rol]
          if (!libre) return null
          const valor = rol === 'portada' ? c.encuadre : c.encuadreContra
          const poner = (eje: 'x' | 'y', v: number): void => cambiar(rol === 'portada' ? { encuadre: { ...c.encuadre, [eje]: v } } : { encuadreContra: { ...c.encuadreContra, [eje]: v } })
          return (
            <div key={rol}>
              <h4>{t.dibujo[rol]}</h4>
              {(['x', 'y'] as const).map((eje) => (
                <NumeroConDeslizador
                  key={eje}
                  etiqueta={eje === 'x' ? t.dibujo.horizontal : t.dibujo.vertical}
                  valor={Math.round(valor[eje] * 1000) / 10}
                  min={0}
                  max={100}
                  paso={0.1}
                  unidad="%"
                  desactivado={!libre[eje]}
                  alCambiar={(v) => poner(eje, v / 100)}
                />
              ))}
              {!libre.x && !libre.y ? <p className="ayuda">{t.dibujo.cabeEntero}</p> : (!libre.x || !libre.y) && <p className="ayuda">{t.dibujo.cabe(!libre.x ? t.dibujo.horizontal : t.dibujo.vertical)}</p>}
            </div>
          )
        })}
      </>
    ),
    colores: () => (
      <>
        <div>
          <h4>{t.colores.fondo}</h4>
          <p className="ayuda">{t.colores.fondoAyuda}</p>
          <div className="fila-botones">
            <input type="color" aria-label={t.colores.fondo} value={fondoVisto} onChange={(e) => cambiar({ fondo: e.target.value })} />
            {hayDibujo && (
              <button type="button" className="boton-secundario" disabled={!c.fondo} onClick={() => cambiar({ fondo: '' })}>
                {t.colores.fondoAuto}
              </button>
            )}
          </div>
        </div>
        <div>
          <h4>{t.colores.letras}</h4>
          {(['titulo', 'autor', 'sello', 'sinopsis', 'lomo'] as const).map((que) => (
            <label key={que} className="campo campo-en-linea">
              <span>{t.colores.piezas[que]}</span>
              <select value={tono(que)} onChange={(e) => cambiar({ tintas: { [que]: e.target.value as Tono } })}>
                {(['auto', 'clara', 'oscura'] as const).map((v) => (
                  <option key={v} value={v}>
                    {t.colores.tinta[v]}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </>
    ),
    lomo: () => (
      <Opciones
        leyenda={t.lomo.leyenda}
        valor={c.lomo}
        opciones={[
          ['descendente', t.lomo.descendente],
          ['ascendente', t.lomo.ascendente],
        ]}
        alCambiar={(lomo) => cambiar({ lomo })}
        ayuda={t.lomo.ayuda}
      />
    ),
    codigo: () => (
      <>
        <Opciones
          leyenda={t.codigo.leyenda}
          valor={c.codigo}
          opciones={[
            ['generar', t.codigo.generar],
            ['kdp', t.codigo.kdp],
          ]}
          alCambiar={(codigo) => cambiar({ codigo })}
        />
        {c.codigo === 'generar' && !suelto && (
          <div className="alerta nivel-aviso compacta">
            <p>{motivo ?? t.codigo.sinIsbn}</p>
            <BotonIr ir={{ isbn: true }} sitio={ui.impreso.creditos.isbn} />
          </div>
        )}
        {suelto && (
          <div>
            <h4>{t.codigo.suelto}</h4>
            <p className="ayuda">{t.codigo.sueltoAyuda}</p>
            <div className="fila-botones">
              <button type="button" className="boton-secundario" onClick={() => descargar(new Blob([suelto.svg], { type: 'image/svg+xml' }), nombreCodigo('svg'), 'image/svg+xml')}>
                {t.codigo.svg}
              </button>
              {pngCodigo && pngCodigo.de === suelto.cifras && (
                <button type="button" className="boton-secundario" onClick={() => descargar(pngCodigo.blob, nombreCodigo('png'), 'image/png')}>
                  {t.codigo.png300}
                </button>
              )}
            </div>
          </div>
        )}
      </>
    ),
    pdf: () => (
      <fieldset className="grupo-opciones">
        <legend>{t.pdf.leyenda}</legend>
        {(['rgb', 'cmyk'] as const).map((v) => (
          <div key={v} className="casilla-con-ayuda">
            <label className="casilla">
              <input type="radio" name={`${nombres}-color`} checked={color === v} onChange={() => cambiar({ color: v })} />
              {t.pdf.nombres[v]}
            </label>
            <p className="ayuda">
              {colorDe({ color: null }, impreso.destino) === v && `${t.pdf.recomendado(t.pdf.para[impreso.destino])}. `}
              {t.pdf.ayudas[v]}
            </p>
          </div>
        ))}
        <p className="ayuda">{t.pdf.solo}</p>
      </fieldset>
    ),
  }
  const temas: readonly Tema<TemaCubierta>[] = TEMAS_CUBIERTA.map((id) => ({ id, titulo: t.mas.temas[id], valor: valores[id], cambiado: cambiados.includes(id), cuerpo: cuerpos[id], alVolver: () => cambiar(volverATemaCubierta(id)) }))

  /** El «Ir» de un aviso: a su pantalla, al tema donde se arregla, o al ancho del lomo. */
  const irDe = (codigo: AvisoCubierta['codigo']): React.ReactNode => {
    const fuera = IR_DESDE_CUBIERTA[codigo]
    if (fuera) return <BotonIr ir={fuera} {...('isbn' in fuera ? { sitio: ui.impreso.creditos.isbn } : {})} />
    const tema = TEMA_DE_AVISO_CUBIERTA[codigo]
    if (!tema && codigo !== 'lomoDeIngram') return null
    return (
      <button
        type="button"
        className="boton-secundario boton-ir"
        aria-label={ui.ir.a(tema ? t.mas.temas[tema] : t.vista.lomoManual)}
        onClick={() => {
          if (tema) setMas((x) => ({ abierto: true, tema, pedido: x.pedido + 1 }))
          else {
            campoLomo.current?.focus({ preventScroll: true })
            campoLomo.current?.scrollIntoView({ block: 'center' })
          }
        }}
      >
        {ui.ir.boton}
      </button>
    )
  }

  // -- lo que se ve ------------------------------------------------------------------------
  const corte = CORTES.find((x) => x.id === impreso.corte)
  const tamano = corte ? `${f(corte.ancho, 2)} × ${f(corte.alto, 2)} in` : `${f(impreso.personalizado.ancho)} × ${f(impreso.personalizado.alto)} mm`

  const eligeEstilo = (
    <section>
      <h2>{t.estilos.titulo}</h2>
      {muestras && (
        <p className="ayuda">
          {t.estilos.muestras}{' '}
          <button type="button" className="enlace" onClick={() => despachar({ tipo: 'irA', seccion: 'portada' })}>
            {t.estilos.subir}
          </button>
        </p>
      )}
      <ul className="estilos-portada">
        {/* Mientras se mide el lomo, su sitio ya esta: la pantalla no da un salto al llegar. */}
        {estilos.length === 0 &&
          ESTILOS_ORDEN.map((e) => (
            <li key={e}>
              <button type="button" className={`estilo-portada${estilo === e ? ' elegido' : ''}`} disabled>
                <span className="cubierta-espera" style={{ aspectRatio: '2 / 3' }} />
                <span>{t.estilos.nombres[e]}</span>
              </button>
            </li>
          ))}
        {estilos.map(({ e, muestra, c: ce, que }) => (
          <li key={e}>
            <button type="button" className={`estilo-portada${estilo === e ? ' elegido' : ''}`} aria-pressed={estilo === e} aria-describedby={estilo === e ? `${nombres}-e` : undefined} onClick={() => cambiar({ estilo: e, titulo: null })}>
              <LienzoCubierta c={ce} px={130} pintar={!muestra ? pintar : e === 'minimo' ? pintarMuestra.rotulada : pintarMuestra.lisa} que={que} etiqueta={t.estilos.nombres[e]} />
              <span aria-hidden="true">{t.estilos.nombres[e]}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="ayuda" id={`${nombres}-e`}>
        <strong>{t.estilos.nombres[estilo]}:</strong> {t.estilos.descripciones[estilo]}
      </p>
    </section>
  )

  const ficha = ({ que }: { que: PiezaMovible }): React.ReactNode => (
    <label key={que}>
      <input type="radio" name={`${nombres}-pieza`} aria-label={t.mover.completas[que]} checked={elegida === que} onChange={() => setElegida(que)} onKeyDown={(e) => e.key === 'Enter' && lienzo.current?.focus({ preventScroll: true })} />
      <span>
        {t.mover.piezas[que]}
        {estaMovida(que) && ` · ${t.mover.movida}`}
      </span>
    </label>
  )

  const vista = !(compuesta && m && n !== null) ? (
    <section className="vista-cubierta">
      <div className="cubierta-cabecera">
        <h2>{t.vista.titulo}</h2>
      </div>
      <span className="cubierta-espera" style={{ aspectRatio: '1.38' }} />
    </section>
  ) : (
    <section className="vista-cubierta">
      <div className="cubierta-cabecera">
        <h2>{t.vista.titulo}</h2>
        <label className="casilla">
          <input type="checkbox" checked={guias} onChange={(e) => setGuias(e.target.checked)} />
          {t.vista.guias}
        </label>
        {color === 'cmyk' && (
          <label className="casilla">
            <input type="checkbox" checked={verPrueba} onChange={(e) => setVerPrueba(e.target.checked)} />
            {t.vista.prueba}
          </label>
        )}
      </div>
      <VistaMovible c={compuesta} pintar={pintar} que={queVista} etiqueta={t.vista.titulo} nombres={t.mover.completas} elegida={elegida} alElegir={setElegida} alMover={moverPieza} alAjustar={ajustarPieza} prueba={pruebaVista} lienzo={lienzo} />
      <p className="ayuda">
        {c.lomoManual > 0 ? t.vista.lomoPropio(mm(m.lomo)) : t.vista.lomo(mm(m.lomo), n)} {muestra.length > 0 && t.vista.muestra}
      </p>
      {impreso.destino !== 'kdp' && (
        <label className="campo lomo-manual">
          <span>{t.vista.lomoManual}</span>
          <span className="numero-con-unidad">
            <EntradaNumero ref={campoLomo} valor={c.lomoManual} min={0} max={120} paso={0.1} vacio={0} alCambiar={(lomoManual) => cambiar({ lomoManual })} />
            <span>mm</span>
          </span>
          <small>{t.vista.lomoManualAyuda}</small>
        </label>
      )}
      {!hayDibujo && (
        <label className="sin-dibujo">
          <span>
            <strong>{t.vista.sinDibujo}</strong>
            <span className="ayuda">{t.vista.sinDibujoAyuda}</span>
          </span>
          <input type="color" aria-label={t.vista.cambiarColor} title={t.vista.cambiarColor} value={fondoVisto} onChange={(e) => cambiar({ fondo: e.target.value })} />
        </label>
      )}
      {piezasMovibles.length > 0 && (
        <div className="mover-piezas">
          <div className="fichas" role="radiogroup" aria-label={t.mover.toca}>
            {(['portada', 'contraportada'] as const).map((lado) => {
              const del = piezasMovibles.filter(({ que }) => esDeContra(que) === (lado === 'contraportada'))
              if (del.length === 0) return null
              return (
                <div key={lado}>
                  <span className="ayuda">{lado === 'portada' ? t.mover.enPortada : t.mover.detras}</span>
                  {del.map(ficha)}
                </div>
              )
            })}
          </div>
          {elegida ? (
            <div className="pieza-elegida">
              <div className="fila-botones">
                <div className="alinear" role="group" aria-label={t.mover.alinear.titulo}>
                  {(['izquierda', 'centro', 'derecha', 'arriba', 'medio', 'abajo'] as const satisfies readonly Alineacion[]).map((como) => (
                    <button key={como} type="button" className="boton-secundario" aria-label={t.mover.alinear.ayudas[como]} title={t.mover.alinear.ayudas[como]} onClick={() => moverPieza(elegida, alineada(compuesta, elegida, como))}>
                      <IconoAlinear como={como} />
                    </button>
                  ))}
                </div>
                <button type="button" className="boton-secundario" disabled={!estaMovida(elegida)} onClick={() => moverPieza(elegida, null)}>
                  {t.mover.aSuSitio}
                </button>
                <button type="button" className="boton-secundario" disabled={!hayMovidas} onClick={() => cambiar({ mover: { ...c.mover, [estilo]: {} }, contra: {} })}>
                  {t.mover.todas}
                </button>
              </div>
              {esDeContra(elegida) && (
                <NumeroConDeslizador
                  etiqueta={t.mover.tamano}
                  valor={Math.round(escalaDe(compuesta, elegida) * 100)}
                  min={ESCALAS[elegida].min * 100}
                  max={ESCALAS[elegida].max * 100}
                  paso={1}
                  unidad="%"
                  alCambiar={(v) => ajustarPieza(elegida, conTamano(compuesta, elegida, v / 100))}
                />
              )}
              <p className="ayuda">
                {t.mover.ayuda} {esDeContra(elegida) && t.mover.ayudaTamano} {elegida === 'codigo' && t.mover.tamanoCodigo}
              </p>
              {esDeContra(elegida) && !compuesta.codigoMovible && <p className="ayuda">{t.mover.codigoFijo}</p>}
            </div>
          ) : (
            <p className="ayuda">
              {t.mover.toca}{' '}
              {hayMovidas && (
                <button type="button" className="enlace" onClick={() => cambiar({ mover: { ...c.mover, [estilo]: {} }, contra: {} })}>
                  {t.mover.todas}
                </button>
              )}
            </p>
          )}
        </div>
      )}
    </section>
  )

  const resultado = (
    <div className="papel-resultado">
      <div className="estado-descarga" role="status">
        {error && (error.para === preparado || error.para === impreso.fuente) ? (
          <p className="alerta nivel-error">{error.texto}</p>
        ) : hechos.fase === 'fallo' ? (
          <p className="alerta nivel-error">
            <span>
              <strong>{t.estado.fallo}</strong> {t.error(hechos.error)}
            </span>
          </p>
        ) : hechos.fase === 'listo' ? (
          <p className="alerta listo">
            <IconoListo />
            <span>
              <strong>{ui.impreso.estado.listo}</strong> {porMirar > 0 && ui.impreso.estado.mirar(porMirar)}
            </span>
          </p>
        ) : (
          <p className="alerta">
            <span className="progreso" aria-hidden="true" />
            <span>
              <strong>{n === null ? t.componiendo : color === 'cmyk' && hechos.fase === 'preparando' ? t.estado.separando : t.estado.preparando}</strong>
            </span>
          </p>
        )}
        {prueba.fallo && <p className="alerta nivel-error">{t.estado.sinPerfil}</p>}
      </div>

      <section className="tienda">
        <h2>{ui.impreso.archivos.para[impreso.destino]}</h2>
        <p className="ayuda">{ui.impreso.archivos.dos[impreso.destino === 'kdp' ? 'kdp' : 'otros']}</p>
        <ArchivoPreparado
          que={hechos}
          titulo={t.archivos.pdf}
          dibujo={(x) => x.url}
          detalle={(x) => `${t.archivos.pdfDetalle} · ${ui.formato.tamano(x.pdf.size)}`}
          esperando={ui.descargar.tiendas.preparando}
          fallo={() => t.estado.fallo}
          nombre={t.archivos.descargarPdf}
          alBajar={(x) => descargar(x.pdf, nombre('pdf'), 'application/pdf')}
          alReintentar={prepararArchivos}
        />
        <Archivo dibujo={<DibujoHoja />} titulo={t.archivos.interior} detalle={t.archivos.interiorDetalle} accion={<BotonIr ir={{ seccion: 'impreso' }} />} />
        {m && n !== null && (
          <DatosDeImprenta
            datos={[
              [ui.impreso.datos.formato, color === 'cmyk' ? 'PDF/X-1a' : 'PDF 1.3'],
              [t.datos.color, color === 'cmyk' ? t.datos.cmyk : t.datos.rgb],
              ...(color === 'cmyk' ? [[ui.impreso.datos.tintaMaxima, `${f(limite * 100, 0)} %`] as const] : []),
              [t.datos.hoja, t.datos.conSangrado(ui.impreso.formato.corteNombre(`${f(m.ancho / 72, 2)} × ${f(m.alto / 72, 2)}`, `${f((m.ancho / 72) * 2.54, 2)} × ${f((m.alto / 72) * 2.54, 2)}`))],
              [t.datos.lomo, t.datos.lomoDe(mm(m.lomo), n, t.papeles[papel])],
              [t.datos.texto, t.datos.vectores],
            ]}
          />
        )}
      </section>

      {compuesta && (
        <section className="avisos-impreso">
          <h2>{t.avisos.titulo}</h2>
          {avisos.length === 0 ? (
            <p className="todo-bien">{t.avisos.todoBien}</p>
          ) : (
            <ul className="revision">
              {avisos.map(({ aviso, nivel }, i) => {
                const { que, haz } = textoDeAviso(aviso, impreso.destino, ui)
                return (
                  <li key={i} className={`nivel-${nivel}`}>
                    <Nivel nivel={nivel} />
                    <div className="revision-texto">
                      <p>
                        <strong>{que}</strong>
                      </p>
                      <p className="ayuda">{haz}</p>
                    </div>
                    {irDe(aviso.codigo)}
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
      estado={cambiados.length > 0 ? ui.impreso.mas.cambios(cambiados.length, ui.formato.lista(cambiados.map((x) => t.mas.enFrase[x]))) : null}
      sinCambios={t.mas.sinCambios}
      temas={temas}
      abierto={mas}
      alCambiar={setMas}
      volver={t.mas.volver}
    />
  )

  // Lo que no es papel: la misma portada, para el ebook y para enseñarla.
  const pantallas = (
    <section className="tienda para-pantallas">
      <h2>{t.archivos.pantallas}</h2>
      <p className="ayuda">{t.archivos.pantallasAyuda}</p>
      <ArchivoPreparado
        que={jpg}
        titulo={t.archivos.jpg}
        dibujo={(x) => x.url}
        detalle={(x) => `${t.archivos.jpgDetalle} · ${ui.formato.tamano(x.blob.size)}`}
        esperando={ui.descargar.tiendas.preparando}
        fallo={t.error}
        nombre={ui.descargar.tiendas.descargarPortada}
        secundario
        alBajar={(x) => descargar(x.blob, nombreDePortada(p), 'image/jpeg')}
        alReintentar={prepararPortada}
      />
      <Casilla marcada={c.enEpub} alCambiar={(enEpub) => cambiar({ enEpub })} ayuda={t.archivos.enEpubAyuda[hayDibujo ? 'conDibujo' : 'sinDibujo']}>
        {t.archivos.enEpub}
      </Casilla>
      <ArchivoPreparado
        que={hechos}
        titulo={t.archivos.png}
        dibujo={(x) => x.url}
        detalle={(x) => `${t.archivos.pngDetalle} · ${ui.formato.tamano(x.png.size)}`}
        esperando={ui.descargar.tiendas.preparando}
        fallo={() => t.estado.fallo}
        nombre={t.archivos.descargarPng}
        secundario
        alBajar={(x) => descargar(x.png, nombre('png'), 'image/png')}
        alReintentar={prepararArchivos}
      />
    </section>
  )

  return (
    <div className="pantalla pantalla-papel pantalla-cubierta">
      <h1>{t.titulo}</h1>
      <p className="ayuda entrada">
        {t.para(t.destinos[impreso.destino], tamano, t.papeles[papel])}{' '}
        <button type="button" className="enlace" onClick={() => despachar({ tipo: 'irA', seccion: 'impreso' })}>
          {t.cambiar}
        </button>
      </p>
      {dosColumnas ? (
        <div className="papel-columnas">
          <div>
            {eligeEstilo}
            {vista}
          </div>
          <div>
            {resultado}
            {opciones}
            {pantallas}
          </div>
        </div>
      ) : (
        <>
          {eligeEstilo}
          {vista}
          {resultado}
          {opciones}
          {pantallas}
        </>
      )}
    </div>
  )
}

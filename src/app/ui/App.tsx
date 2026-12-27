import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  abrirAlmacen,
  borrarProyecto,
  guardarProyecto,
  leerProyecto,
  limpiarImagenes,
  limpiarMedios,
  listarProyectos,
  pedirPersistencia,
  type Almacen,
  type ResumenProyecto,
} from '../almacen'
import { leerCopia, leerZip, libroDeCopia, type Copia } from '../abrir-copia'
import { descargar, nombreDeCopia, segmentosDeCopia } from '../copia'
import {
  alCambiarDePantalla,
  alLlegar,
  direccionDe,
  EN_EL_INICIO,
  escribirDireccion,
  leerDireccion,
  loQueSePierde,
  sitioDe,
  type Sitio,
} from '../direccion'
import { ESTADO_INICIAL, reducir, trasAviso } from '../estado'
import { exportar } from '../exportar'
import { blobDeSegmentos, blobsDeHuecos, bytesDelProyecto, cargarFuentes } from '../generar'
import { Guardador } from '../guardado'
import { crearId } from '../ids'
import { desdeDialecto, desdeParrafos, desdePropuesta, resultadoImportacion, type ImagenImportada, type Importacion } from '../importacion'
import { importarDocx } from '../importar/docx'
import { ENTREGA_KINDLE_POR_DEFECTO, idsDeImagenes, idsDeMedios, type Imagen, type Proyecto } from '../modelo'
import { abrirListas, borrarLista, guardarLista, leerLista, limpiarListas, type ListaGuardada, type Listas } from '../lista-guardada'
import { lineasDeHtml, lineasDeTexto } from '../pegar'
import { Repositorio } from '../repositorio'
import { decodifica, inspeccionarArchivo } from '../subir'
import { elegirArchivos, esArrastreDeArchivos } from './archivos'
import { CLAVE_GUARDADA, idiomaInicial, textos, type Idioma } from '../../i18n'
import { AjustarCtx, AvisosCtx, conMod, DespachoCtx, LenguaCtx, MediosCtx, MultimediaCtx, TextosCtx, type Aviso, type Lengua, type Medios, type MotivoAjuste, type Multimedia } from './contexto'
import { AjustarImagen } from './AjustarImagen'
import { ElegirPoster } from './ElegirPoster'
import { PrepararMedio } from './PrepararMedio'
import { limpiarOpfs } from '../medios/convertir'
import { cerrarCuadro } from './cuadros'
import { Historial } from './historial'
import type { Accion, Donde } from '../estado'
import type { BloqueMedio } from '../modelo'
import { PantallaImportar } from './Importar'
import { ACEPTA_MANUSCRITO, PantallaInicio } from './Inicio'
import { PantallaLibro, type EstadoGuardado } from './Libro'

/** Cuanto se espera tras la ultima tecla para guardar. */
const ESPERA_GUARDAR = 700
/** Si la copia tarda mas que esto, Safari ya no deja descargarla sin otro clic. */
const ESPERA_COPIA = 800

const EXT_TEXTO = /\.(md|markdown|txt)$/iu
const EXT_IMAGEN = /\.(png|jpe?g)$/iu

function stem(nombre: string): string {
  return nombre.replace(/\.[^.]+$/u, '')
}

export default function App() {
  const [estado, despachar] = useReducer(reducir, ESTADO_INICIAL)
  const [db, setDb] = useState<Almacen | null>(null)
  /** Por que no se puede guardar. Sin detalle, lo dice la interfaz en su idioma. */
  const [sinAlmacen, setSinAlmacen] = useState<{ detalle: string | null } | null>(null)
  /** null: aun no se sabe si hay libros, y el inicio es otro segun los haya o no. */
  const [proyectos, setProyectos] = useState<ResumenProyecto[] | null>(null)
  const [repo, setRepo] = useState<Repositorio | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [importando, setImportando] = useState(false)
  /** La copia que se prepara, y de que libro: se puede salir y abrir otro mientras tanto. */
  const [copia, setCopia] = useState<{ readonly fase: 'preparando' | 'lista'; readonly libro: string } | null>(null)
  const copiaLista = useRef<{ datos: Blob; nombre: string } | null>(null)
  const [avisos, setAvisos] = useState<Aviso[]>([])
  const siguienteAviso = useRef(0)

  // -- idioma de la interfaz --------------------------------------------------
  // Se lee una vez, al arrancar: lo que el autor eligio alguna vez, y si no,
  // el primero de los idiomas del navegador que Pubteca hable. El acceso va en
  // try/catch porque en una ventana privada de Safari leer localStorage lanza.
  const [idioma, setIdioma] = useState<Idioma>(() => {
    let guardado: string | null = null
    try {
      guardado = localStorage.getItem(CLAVE_GUARDADA)
    } catch {
      guardado = null
    }
    return idiomaInicial(typeof navigator === 'undefined' ? [] : navigator.languages, guardado)
  })
  const ui = textos(idioma)

  const cambiarIdioma = useCallback((i: Idioma) => {
    setIdioma(i)
    try {
      localStorage.setItem(CLAVE_GUARDADA, i)
    } catch {
      // Sin almacen no se recuerda, pero el idioma de esta sesion si cambia.
    }
  }, [])

  const lengua = useMemo<Lengua>(() => ({ idioma, cambiar: cambiarIdioma }), [idioma, cambiarIdioma])

  // Lo que quedara en OPFS de una conversion a medias (una pestaña cerrada
  // mientras convertia): se borra al abrir la app.
  useEffect(() => {
    void limpiarOpfs()
  }, [])

  // El `lang` del documento: los lectores de pantalla eligen la voz con el, y
  // sin esto leerian la interfaz inglesa con pronunciacion española.
  useEffect(() => {
    document.documentElement.lang = idioma
  }, [idioma])

  // El titulo de la pestaña: con dos libros abiertos en dos pestañas, las dos
  // decian «Pubteca».
  const tituloAbierto = estado.proyecto ? estado.proyecto.datos.titulo.trim() || ui.inicio.sinTitulo : null
  useEffect(() => {
    document.title = tituloAbierto === null ? ui.nombre : `${tituloAbierto} · ${ui.nombre}`
  }, [tituloAbierto, ui])

  // Un archivo soltado donde nadie lo recoge lo abria el navegador, y la app
  // desaparecia de la pestaña. Quien si lo recoge ya ha llamado a preventDefault.
  useEffect(() => {
    const encima = (e: DragEvent): void => {
      if (e.defaultPrevented || !esArrastreDeArchivos(e)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none'
    }
    const soltar = (e: DragEvent): void => {
      if (esArrastreDeArchivos(e)) e.preventDefault()
    }
    window.addEventListener('dragover', encima)
    window.addEventListener('drop', soltar)
    return () => {
      window.removeEventListener('dragover', encima)
      window.removeEventListener('drop', soltar)
    }
  }, [])

  // -- avisos breves ---------------------------------------------------------
  const avisar = useCallback((texto: string, opciones: { tipo?: 'info' | 'error'; deshacer?: readonly Accion[] } = {}) => {
    const id = ++siguienteAviso.current
    setAvisos((a) => [...a.slice(-2), { id, texto, tipo: opciones.tipo ?? 'info', ...(opciones.deshacer ? { deshacer: opciones.deshacer } : {}) }])
    setTimeout(() => setAvisos((a) => a.filter((x) => x.id !== id)), opciones.tipo === 'error' ? 12_000 : 7_000)
  }, [])

  // -- autoguardado -----------------------------------------------------------
  // El estado de guardado se DERIVA: lo guardado es el ultimo proyecto que
  // llego a IndexedDB, y si el actual es otro objeto, hay cambios en camino.
  // La logica (la cola, un pendiente por libro, los conflictos) esta en
  // guardado.ts, con sus tests.
  const [guardadoHasta, setGuardadoHasta] = useState<Proyecto | null>(null)
  const [errorGuardar, setErrorGuardar] = useState(false)
  /**
   * El libro que se dejo de guardar porque otra pestaña lo cambio. Escribir
   * encima borraria esos cambios sin avisar; ver guardarProyecto.
   */
  const [conflicto, setConflicto] = useState<string | null>(null)
  /** Donde se guarda la lista de una importacion a medias. undefined: aun no se sabe; null: no se puede. */
  const [listas, setListas] = useState<Listas | null | undefined>(undefined)
  /** Nace con el almacen: ver el efecto que lo abre. */
  const [guardador, setGuardador] = useState<Guardador | null>(null)

  // -- almacen ----------------------------------------------------------------
  // Una sola vez: aqui no puede entrar nada que cambie con la app abierta, como
  // los textos. El Guardador es quien sabe que hay guardado de cada libro; uno
  // nuevo a mitad de un libro no lo sabe, toma lo de esta misma pestaña por un
  // cambio de otra y deja de guardar. Pasaba al cambiar de idioma.
  useEffect(() => {
    // En desarrollo, React hace esto dos veces: lo que traiga la primera ya no
    // cuenta, o quedarian dos Guardador, y el segundo no sabria nada del libro
    // que se abre solo al recargar.
    let vivo = true
    abrirListas().then(
      (l) => (vivo ? setListas(l) : l.close()),
      () => vivo && setListas(null),
    )
    abrirAlmacen()
      .then(async (d) => {
        if (!vivo) return d.close()
        setDb(d)
        setGuardador(
          new Guardador({
            guardar: (p, cuando, esperado) => guardarProyecto(d, p, cuando, esperado),
            ahora: Date.now,
            espera: ESPERA_GUARDAR,
            alGuardar: (p) => {
              setGuardadoHasta(p)
              setErrorGuardar(false)
            },
            alConflicto: setConflicto,
            alError: (e) => {
              setErrorGuardar(true)
              avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
            },
          }),
        )
        setProyectos(await listarProyectos(d))
      })
      .catch((e: unknown) => {
        if (vivo) setSinAlmacen({ detalle: e instanceof Error ? e.message : null })
      })
    return () => {
      vivo = false
    }
  }, [avisar])

  /** Guarda ya todo lo pendiente; se puede esperar antes de leer de IndexedDB. */
  const guardarYa = useCallback(async () => {
    await guardador?.ya()
  }, [guardador])

  useEffect(() => {
    if (estado.proyecto && estado.proyecto !== guardadoHasta) guardador?.programar(estado.proyecto)
  }, [estado.proyecto, guardador, guardadoHasta])

  // Al volver al inicio se refresca la lista, DESPUES de guardar lo pendiente:
  // si no, el libro del que se acaba de salir saldria con su fecha vieja.
  useEffect(() => {
    if (estado.pantalla !== 'inicio' || !db) return
    void guardarYa().then(() => listarProyectos(db)).then(setProyectos)
    // Al salir del inicio, «no hay libros» deja de ser verdad: quien vuelve de
    // crear el primero veria un instante la presentacion en vez de su libro.
    return () => setProyectos((v) => (v?.length ? v : null))
  }, [estado.pantalla, db, guardarYa])

  const guardado: EstadoGuardado = sinAlmacen
    ? 'sinAlmacen'
    : conflicto !== null && conflicto === estado.proyecto?.id
      ? 'conflicto'
      : errorGuardar
      ? 'error'
      : estado.proyecto === guardadoHasta
        ? 'guardado'
        : 'guardando'

  const seGuarda = guardado === 'guardado' || guardado === 'guardando'

  // Al ocultar la pestana (cerrar el portatil, cambiar de app en el iPad) se
  // guarda sin esperar: puede que no haya un despues.
  useEffect(() => {
    const oculta = (): void => {
      if (document.visibilityState === 'hidden') void guardarYa()
    }
    const sale = (): void => void guardarYa()
    document.addEventListener('visibilitychange', oculta)
    window.addEventListener('pagehide', sale)
    return () => {
      document.removeEventListener('visibilitychange', oculta)
      window.removeEventListener('pagehide', sale)
    }
  }, [guardarYa])

  // -- repositorio de imagenes ------------------------------------------------
  // Se cambia en los mismos gestos que abren o crean un libro, nunca en un
  // efecto: asi el repositorio que se carga al abrir es el que se usa.
  const cambiarRepo = useCallback((nuevo: Repositorio | null) => {
    setRepo((viejo) => {
      if (viejo && viejo !== nuevo) viejo.liberar()
      return nuevo
    })
  }, [])

  const subir = useCallback(
    async (archivos: readonly File[]): Promise<readonly Imagen[]> => {
      if (!repo) return []
      const subidas: Imagen[] = []
      for (const f of archivos) {
        // Los bytes ANTES que ningun canvas: ver subir.ts.
        const lectura = await inspeccionarArchivo(f)
        if (!lectura.ok) {
          avisar(`${f.name}: ${ui.imagen.rechazada[lectura.motivo]}`, { tipo: 'error' })
          continue
        }
        if (!(await decodifica(f))) {
          avisar(`${f.name}: ${ui.imagen.rechazada.ilegible}`, { tipo: 'error' })
          continue
        }
        try {
          subidas.push(await repo.anadir(crearId('img'), f.name, f, lectura.info, lectura.tipo))
        } catch (e) {
          avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
        }
      }
      if (subidas.length > 0) despachar({ tipo: 'registrarImagenes', imagenes: subidas })
      return subidas
    },
    [repo, avisar, ui],
  )

  const deTodas = estado.proyecto?.kindle ?? ENTREGA_KINDLE_POR_DEFECTO
  const propios = estado.proyecto?.kindlePorImagen
  const medios = useMemo<Medios>(
    () => ({
      repo,
      imagenes: estado.imagenes,
      subir,
      comprimeKindle: (id) => deTodas.comprimir || propios?.[id] !== undefined,
    }),
    [repo, estado.imagenes, subir, deTodas.comprimir, propios],
  )

  // -- ajustar una imagen -----------------------------------------------------
  // El cuadro se pinta una sola vez, aqui; cualquier tarjeta lo abre por el
  // contexto. Lo que sale es una imagen NUEVA y `sustituirImagen` apunta a ella
  // en todos los sitios donde se usaba la vieja, asi que «Deshacer» funciona
  // y los bytes del original siguen intactos en el almacen.
  const [ajustando, setAjustando] = useState<{ imagen: Imagen; motivo?: MotivoAjuste } | null>(null)
  const ajustar = useCallback(
    (imagen: Imagen, motivo?: MotivoAjuste) => setAjustando({ imagen, ...(motivo ? { motivo } : {}) }),
    [],
  )
  // Audio y video: el archivo que se esta añadiendo, o el video cuyo poster se elige.
  const [preparando, setPreparando] = useState<{ archivo: File; donde: Donde; indice: number } | null>(null)
  const [eligiendoPoster, setEligiendoPoster] = useState<{ bloque: Extract<BloqueMedio, { tipo: 'video' }>; donde: Donde } | null>(null)
  const multimedia = useMemo<Multimedia>(
    () => ({
      anadir: (archivo, donde, indice) => setPreparando({ archivo, donde, indice }),
      elegirPoster: (bloque, donde) => setEligiendoPoster({ bloque, donde }),
    }),
    [],
  )

  // -- abrir, crear, borrar ---------------------------------------------------
  const nuevo = useCallback(() => {
    void pedirPersistencia()
    const id = crearId('libro')
    guardador?.conocer(id, null)
    cambiarRepo(new Repositorio(db, id))
    despachar({ tipo: 'nuevoProyecto', id, capitulo: crearId('cap'), bloque: crearId('b'), idioma })
  }, [db, cambiarRepo, guardador, idioma])

  /** Que libro se esta abriendo: si el autor se va a otro sitio mientras se lee, ya no se abre. */
  const turno = useRef(0)
  const abriendo = useRef(false)
  /** Al recargar dentro de un libro, hasta que se abre: el inicio no tiene que asomar. */
  const [volviendo, setVolviendo] = useState(() => leerDireccion(location.hash).tipo !== 'inicio')
  /** Lo que decia la direccion y no estaba. Se dice en el inicio, a la vista. */
  const [falta, setFalta] = useState<'libro' | 'lista' | null>(null)
  useEffect(() => (estado.pantalla === 'inicio' ? () => setFalta(null) : undefined), [estado.pantalla])

  const noAbrir = useCallback(() => {
    turno.current++
    setVolviendo(false)
    if (!abriendo.current) return
    abriendo.current = false
    setOcupado(null)
  }, [])

  /**
   * `otro`: mientras se leia, el autor se fue a otro sitio. `encima` va en el
   * mismo gesto que abrir: si no, el libro contaria como una pantalla de paso.
   */
  const abrir = useCallback(
    async (id: string, sitio?: Sitio, encima?: Accion): Promise<'abierto' | 'noEsta' | 'error' | 'otro'> => {
      const mio = ++turno.current
      abriendo.current = true
      setOcupado(ui.inicio.cargando)
      try {
        // Lo que quede por guardar se guarda ANTES de leer: si el autor sale y
        // vuelve a entrar enseguida, se leeria la version de antes y lo ultimo
        // que escribio se perderia al seguir editando.
        await guardarYa()
        const p = db ? await leerProyecto(db, id) : null
        if (mio !== turno.current) return 'otro'
        if (!p) return 'noEsta'
        // Al abrir, y solo al abrir: el historial de deshacer esta vacio, asi
        // que nada puede devolver una imagen que el libro ya no usa.
        // Si falla, el libro se abre igual: es limpieza, no puede costar el libro.
        if (db) await limpiarImagenes(db, id, idsDeImagenes(p), Date.now()).catch(() => 0)
        if (db) await limpiarMedios(db, id, idsDeMedios(p), Date.now()).catch(() => 0)
        const { repo: r, imagenes } = await Repositorio.abrir(db, id)
        if (mio !== turno.current) return 'otro'
        cambiarRepo(r)
        // Recien leido de IndexedDB: no hay nada que volver a guardar.
        guardador?.conocer(id, p.modificado)
        setGuardadoHasta(p)
        setConflicto(null)
        despachar({ tipo: 'abrir', proyecto: p, imagenes, ...(sitio ? { sitio } : {}) })
        if (encima) despachar(encima)
        return 'abierto'
      } catch (e) {
        if (mio !== turno.current) return 'otro'
        avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
        return 'error'
      } finally {
        if (mio === turno.current) {
          abriendo.current = false
          setOcupado(null)
        }
      }
    },
    [db, avisar, cambiarRepo, guardarYa, guardador, ui],
  )

  const continuar = useCallback(
    async (id: string) => {
      setFalta(null)
      if ((await abrir(id)) !== 'noEsta') return
      // Se borro desde otra pestaña: la lista de aqui es de antes.
      setFalta('libro')
      if (db) setProyectos(await listarProyectos(db))
    },
    [abrir, db],
  )

  /** El «Recargar» del aviso de otra pestaña. Si alli se borro, aqui se queda abierto: es lo unico que hay. */
  const releer = async (): Promise<void> => {
    if (estado.proyecto && (await abrir(estado.proyecto.id, sitioDe(estado))) === 'noEsta') avisar(ui.inicio.falta.libro, { tipo: 'error' })
  }

  const borrar = useCallback(
    async (p: ResumenProyecto) => {
      if (!db || !window.confirm(ui.inicio.confirmarBorrar(p.titulo || ui.inicio.sinTitulo, ui.formato.diaYHora(p.modificado, Date.now())))) return
      await borrarProyecto(db, p.id)
      setProyectos(await listarProyectos(db))
    },
    [db, ui],
  )

  // -- abrir una copia (.zip) ---------------------------------------------------
  // Primero se lee y se enseña lo que trae; se abre al confirmar.
  const [copiaPendiente, setCopiaPendiente] = useState<Copia | null>(null)
  /** Mientras se guardan las imagenes de algo que esta entrando: «Atras» espera, o quedarian sueltas. */
  const noInterrumpir = useRef(false)

  const leerArchivoDeCopia = useCallback(
    async (f: File) => {
      setOcupado(ui.copia.leyendo)
      try {
        // Sin cargar el .zip entero: los audios y videos de la copia se quedan
        // en el archivo hasta que se guardan en el almacen.
        const z = await leerZip(f)
        if (!z) {
          avisar(ui.copia.errores.noEsZip, { tipo: 'error' })
          return
        }
        const r = leerCopia(z.archivos, crearId, z.grandes)
        if (!r.ok) avisar(ui.copia.errores[r.error], { tipo: 'error' })
        else setCopiaPendiente(r.copia)
      } catch (e) {
        avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
      } finally {
        setOcupado(null)
      }
    },
    [avisar, ui],
  )

  const elegirCopia = useCallback(async () => {
    const [f] = await elegirArchivos('.zip,application/zip', false)
    if (f) await leerArchivoDeCopia(f)
  }, [leerArchivoDeCopia])

  const abrirCopiaPendiente = useCallback(async () => {
    const c = copiaPendiente
    if (!c) return
    noInterrumpir.current = true
    setOcupado(ui.inicio.cargando)
    try {
      // Un libro NUEVO, con su repositorio: los ids de la copia ya son nuevos.
      const destino = new Repositorio(db, c.proyecto.id)
      const imagenes: Imagen[] = []
      for (const i of c.imagenes) {
        if (i.info.tipo === null) continue
        imagenes.push(await destino.anadir(i.id, i.nombreOriginal, new Blob([i.bytes as Uint8Array<ArrayBuffer>]), i.info, i.info.tipo))
      }
      for (const m of c.medios) {
        const datos = m.datos instanceof Blob ? m.datos : new Blob([m.datos as Uint8Array<ArrayBuffer>])
        const { hz, canales, ancho, alto } = m
        await destino.anadirMedio(
          m.id,
          m.nombreOriginal,
          datos,
          {
            tipo: m.tipo,
            segundos: m.segundos,
            crc32: m.crc32,
            ...(hz !== undefined ? { hz } : {}),
            ...(canales !== undefined ? { canales } : {}),
            ...(ancho !== undefined ? { ancho } : {}),
            ...(alto !== undefined ? { alto } : {}),
          },
          Date.now(),
        )
      }
      void pedirPersistencia()
      // Nada guardado aun: el autoguardado lo escribe en cuanto se abre.
      guardador?.conocer(c.proyecto.id, null)
      cambiarRepo(destino)
      setCopiaPendiente(null)
      despachar({ tipo: 'abrir', proyecto: libroDeCopia(c), imagenes })
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
    } finally {
      noInterrumpir.current = false
      setOcupado(null)
    }
  }, [copiaPendiente, db, guardador, cambiarRepo, avisar, ui])

  // -- importar ---------------------------------------------------------------
  const tieneDedicatoria = Boolean(estado.proyecto?.extras.some((x) => x.tipo === 'dedicatoria'))

  /** Lo que se ve AHORA, para lo que empezo antes de una espera. */
  const ahora = useRef(estado)
  useLayoutEffect(() => {
    ahora.current = estado
  })

  const empezarConArchivos = useCallback(
    async (archivos: readonly File[]) => {
      if (archivos.length === 0) return
      const para = ahora.current.proyecto?.id
      const empezar = (importacion: Importacion): void => {
        // Si mientras se leia el documento el autor se fue a otro libro, o al
        // inicio, los capitulos acabarian donde no los pidio.
        if (ahora.current.proyecto?.id === para) despachar({ tipo: 'empezarImportacion', lista: crearId('lista'), importacion })
      }
      // Una copia se abre sola, por su camino: no es un manuscrito que cortar.
      const zip = archivos.find((f) => /\.zip$/iu.test(f.name))
      if (zip) {
        if (archivos.length > 1) avisar(ui.copia.soloCopia)
        await leerArchivoDeCopia(zip)
        return
      }
      const docx = archivos.filter((f) => /\.docx$/iu.test(f.name))
      const textos = archivos.filter((f) => EXT_TEXTO.test(f.name))
      const imagenes = archivos.filter((f) => EXT_IMAGEN.test(f.name) || f.type.startsWith('image/'))
      const otros = archivos.filter((f) => !docx.includes(f) && !textos.includes(f) && !imagenes.includes(f))
      for (const f of otros) avisar(ui.importar.noEntiendo(f.name), { tipo: 'error' })
      setOcupado(ui.importar.leyendo)
      try {
        if (docx.length > 0) {
          if (docx.length > 1) avisar(ui.importar.variosDocx, { tipo: 'error' })
          if (textos.length > 0 || imagenes.length > 0) avisar(ui.importar.docxYOtros)
          const f = docx[0] as File
          const propuesta = await importarDocx(await f.arrayBuffer(), { nombreArchivo: stem(f.name), nuevoId: crearId })
          empezar(desdePropuesta(propuesta, f.name, tieneDedicatoria))
          return
        }
        if (textos.length === 0) {
          if (imagenes.length > 0) avisar(ui.importar.noEntiendo(imagenes[0]?.name ?? ''), { tipo: 'error' })
          return
        }
        const leidos = await Promise.all(textos.map(async (f) => ({ nombre: f.name, texto: await f.text() })))
        const imgs: ImagenImportada[] = []
        for (const f of imagenes) {
          const lectura = await inspeccionarArchivo(f)
          const bytes = new Uint8Array(await f.arrayBuffer())
          if (lectura.ok) imgs.push({ id: crearId('img'), nombreOriginal: f.name, bytes, info: lectura.info })
          else avisar(`${f.name}: ${ui.imagen.rechazada[lectura.motivo]}`, { tipo: 'error' })
        }
        empezar(desdeDialecto(leidos, imgs, crearId))
      } catch (e) {
        avisar(ui.importar.error(archivos[0]?.name ?? '', e instanceof Error ? e.message : String(e)), { tipo: 'error' })
      } finally {
        setOcupado(null)
      }
    },
    [avisar, tieneDedicatoria, leerArchivoDeCopia, ui],
  )

  const elegirManuscrito = useCallback(async () => {
    await empezarConArchivos(await elegirArchivos(ACEPTA_MANUSCRITO, true))
  }, [empezarConArchivos])

  const empezarConTexto = useCallback(
    (texto: string, html: string) => {
      const lineas = html ? lineasDeHtml(html) : lineasDeTexto(texto)
      despachar({
        tipo: 'empezarImportacion',
        lista: crearId('lista'),
        importacion: desdeParrafos(lineas.length > 0 ? lineas : lineasDeTexto(texto), ui.importar.textoPegado, crearId, tieneDedicatoria),
      })
    },
    [tieneDedicatoria, ui],
  )

  // -- la lista de una importacion a medias --------------------------------------
  /** Los libros y las listas que ya se busco y no estan, o que el autor descarto. */
  const [perdidos] = useState(() => new Set<string>())
  /** La lista de la que se salio con «Atras» sin haber tocado nada, por si «Adelante». */
  const dejada = useRef<(ListaGuardada & { readonly lista: string }) | null>(null)
  /**
   * Las listas de las que ya se salio. React guarda lo ultimo un instante despues
   * de pintarlo: sin esto, importar nada mas verla la borraria ANTES de ese
   * guardado, y el manuscrito se quedaria en el almacen sin nadie que lo use.
   */
  const [cerradas] = useState(() => new Set<string>())
  /** Lo ultimo de la lista que llego al almacen. */
  const listaAlDia = useRef<Importacion | null>(null)

  useEffect(() => {
    const imp = estado.importacion
    if (!imp || !estado.lista || !listas || cerradas.has(estado.lista)) return
    // No sube al autor ningun error: si no cabe, la lista sigue en pantalla, y al
    // salir el navegador pregunta (ver «salir de Pubteca»).
    guardarLista(listas, estado.lista, imp, estado.proyecto && { libro: estado.proyecto.id, ...sitioDe(estado) }, Date.now()).then(
      () => (listaAlDia.current = imp),
      () => undefined,
    )
    // Solo al corregir algo: mientras se revisa la lista, el libro no cambia.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.importacion, estado.lista, listas])

  const cerrarLista = useCallback(() => {
    if (!estado.lista) return
    cerradas.add(estado.lista)
    if (listas) void borrarLista(listas, estado.lista).catch(() => undefined)
  }, [estado.lista, listas, cerradas])

  const descartarLista = useCallback(() => {
    if (estado.importacion?.corregida && !window.confirm(ui.importar.confirmarDescartar)) return
    cerrarLista()
    if (estado.lista) perdidos.add(estado.lista)
    despachar({ tipo: 'cancelarImportacion' })
  }, [estado.importacion, estado.lista, cerrarLista, perdidos, ui])

  const confirmarImportacion = useCallback(async () => {
    const imp = estado.importacion
    if (!imp) return
    noInterrumpir.current = true
    setImportando(true)
    try {
      const r = resultadoImportacion(imp, crearId)
      const idP = estado.proyecto?.id ?? crearId('libro')
      const destino = repo && repo.proyectoId === idP ? repo : new Repositorio(db, idP)
      const imagenes: Imagen[] = []
      for (const i of r.imagenes) {
        if (i.info.tipo === null) continue
        const ext = i.info.tipo === 'png' ? '.png' : '.jpg'
        const nombre = EXT_IMAGEN.test(i.nombreOriginal) ? i.nombreOriginal : `${i.nombreOriginal}${ext}`
        imagenes.push(await destino.anadir(i.id, nombre, new Blob([i.bytes as Uint8Array<ArrayBuffer>]), i.info, i.info.tipo))
      }
      if (!estado.proyecto) {
        void pedirPersistencia()
        guardador?.conocer(idP, null)
      }
      cambiarRepo(destino)
      despachar({ tipo: 'incorporar', idProyecto: idP, idioma, capitulos: r.capitulos, extras: r.extras, imagenes, ...(r.datos ? { datos: r.datos } : {}) })
      cerrarLista()
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
    } finally {
      noInterrumpir.current = false
      setImportando(false)
    }
  }, [estado.importacion, estado.proyecto, repo, db, avisar, cambiarRepo, guardador, idioma, cerrarLista])

  // -- copia (.zip) -----------------------------------------------------------
  /** La copia ya hecha se baja YA, dentro de este clic, aunque se haya salido del libro. */
  const bajarCopia = useCallback(() => {
    if (!copiaLista.current || !copia) return
    descargar(copiaLista.current.datos, copiaLista.current.nombre, 'application/zip')
    copiaLista.current = null
    setCopia(null)
    despachar({ tipo: 'copiaGuardada', libro: copia.libro, cuando: Date.now() })
  }, [copia])

  const guardarCopia = useCallback(async () => {
    const p = estado.proyecto
    if (!p || !repo) return
    if (copia?.fase === 'lista' && copia.libro === p.id) {
      bajarCopia()
      return
    }
    setCopia({ fase: 'preparando', libro: p.id })
    const empezo = performance.now()
    try {
      const [bytes, fuentes] = await Promise.all([bytesDelProyecto(p, repo), cargarFuentes()])
      // Los audios y videos van como hueco y se rellenan con su Blob del
      // almacen: la copia de un libro con video no pasa por la memoria.
      const medios = repo.medios()
      const e = exportar(p, estado.imagenes, bytes, fuentes, medios)
      const zip = blobDeSegmentos(
        segmentosDeCopia(e, p, estado.imagenes, new Date(), medios),
        blobsDeHuecos(e.rutasMedios, (id) => repo.blobMedio(id)),
        'application/zip',
      )
      const nombre = nombreDeCopia(p.datos.titulo, new Date())
      if (performance.now() - empezo < ESPERA_COPIA) {
        descargar(zip, nombre, 'application/zip')
        setCopia(null)
        despachar({ tipo: 'copiaGuardada', libro: p.id, cuando: Date.now() })
      } else {
        // Safari ya no deja descargar sin otro clic: se deja lista.
        copiaLista.current = { datos: zip, nombre }
        setCopia({ fase: 'lista', libro: p.id })
        avisar(ui.barra.copiaLista)
      }
    } catch (e) {
      setCopia(null)
      avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
    }
  }, [estado.proyecto, estado.imagenes, repo, copia, bajarCopia, avisar, ui])

  // -- deshacer fuera de los campos de texto ------------------------------------
  useEffect(() => {
    const teclas = (e: KeyboardEvent): void => {
      if (!conMod(e) || e.key.toLowerCase() !== 'z' || e.defaultPrevented) return
      const el = e.target as HTMLElement | null
      // Un input o un textarea tienen su propio deshacer; los bloques, el suyo.
      if (el && (el.isContentEditable || el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return
      if (estado.pantalla !== 'libro') return
      e.preventDefault()
      despachar({ tipo: e.shiftKey ? 'rehacer' : 'deshacer' })
    }
    document.addEventListener('keydown', teclas)
    return () => document.removeEventListener('keydown', teclas)
  }, [estado.pantalla])

  // -- «Atras», «Adelante» y recargar --------------------------------------------
  // Que hacer en cada caso se decide en direccion.ts; con el navegador habla
  // historial.ts. Aqui se junta con lo que hay que abrir, guardar o preguntar.
  //
  // La direccion cambia A LA VEZ que la pantalla, y por eso va en
  // `useLayoutEffect`: un «Atras» que llegara entre las dos saldria de la
  // pantalla de antes, no de la que se esta viendo.
  const [historial] = useState(() => new Historial())
  useLayoutEffect(() => historial.arrancar(), [historial])

  /** Lo que decia la direccion no esta: al inicio, que es quien lo cuenta. */
  const irseSinEl = useCallback(
    (que: 'libro' | 'lista' | null) => {
      // La direccion, antes que la pantalla: si no, volver al inicio seria otra parada.
      historial.ocupar(EN_EL_INICIO)
      despachar({ tipo: 'cerrar' })
      setFalta(que)
    },
    [historial],
  )

  const volverAlLibro = useCallback(
    async (id: string, sitio: Sitio, encima?: Accion): Promise<boolean> => {
      const r = await abrir(id, sitio, encima)
      if (r === 'noEsta') perdidos.add(id)
      // El error ya se dijo en su aviso.
      if (r === 'noEsta' || r === 'error') irseSinEl(r === 'noEsta' ? 'libro' : null)
      return r === 'abierto'
    },
    [abrir, irseSinEl, perdidos],
  )

  const volverALaLista = useCallback(
    async (lista: string, libro: string | null) => {
      const mio = ++turno.current
      const g = dejada.current?.lista === lista ? dejada.current : listas ? await leerLista(listas, lista).catch(() => null) : null
      if (mio !== turno.current) return
      if (g) cerradas.delete(lista)
      else perdidos.add(lista)
      const revisar: Accion | undefined = g ? { tipo: 'empezarImportacion', lista, importacion: g.importacion } : undefined
      const de = g ? g.de : libro === null ? null : { libro, seccion: 'capitulos' as const, parte: null }
      if (de === null) {
        if (!revisar) return irseSinEl('lista')
        if (ahora.current.proyecto) despachar({ tipo: 'cerrar' })
        return despachar(revisar)
      }
      // Los capitulos eran para un libro: primero el, y la lista encima.
      if (ahora.current.proyecto?.id !== de.libro) {
        if (!(await volverAlLibro(de.libro, de, revisar))) return
      } else if (revisar) despachar(revisar)
      else historial.ocupar(direccionDe(ahora.current))
      if (!revisar) avisar(ui.inicio.falta.lista, { tipo: 'error' })
    },
    [listas, historial, volverAlLibro, irseSinEl, avisar, perdidos, cerradas, ui],
  )

  // Al abrir la app con la direccion de un libro: recargar, una pestaña que el
  // iPad habia cerrado, un marcador. Una sola vez, cuando ya se puede leer.
  const arrancado = useRef(false)
  useEffect(() => {
    if (arrancado.current || (!guardador && !sinAlmacen)) return
    // La de AHORA, no la de entrada: puede haber pulsado «Atras» o haber empezado
    // un libro antes de que el almacen conteste.
    const d = historial.aqui
    if (d.tipo === 'importar' && listas === undefined) return
    arrancado.current = true
    void (async () => {
      if (escribirDireccion(d) !== escribirDireccion(direccionDe(estado))) {
        if (d.tipo === 'libro') await volverAlLibro(d.libro, d)
        else if (d.tipo === 'importar') await volverALaLista(d.lista, d.libro)
      }
      setVolviendo(false)
    })()
  }, [guardador, sinAlmacen, listas, historial, estado, volverAlLibro, volverALaLista])

  // Despues de buscar la de esta pestaña, que podria ser una de las viejas.
  useEffect(() => {
    if (listas && !volviendo) void limpiarListas(listas, Date.now()).catch(() => 0)
  }, [listas, volviendo])

  // El autor fue a otra pantalla: una parada mas. Solo cuando cambia la
  // direccion: mientras se abre otro libro con «Atras», la pantalla sigue siendo
  // la del de antes, y escribir en el no lo devuelve a su sitio.
  const donde = escribirDireccion(direccionDe(estado))
  useLayoutEffect(() => {
    if (volviendo) return
    const que = alCambiarDePantalla(historial.aqui, estado)
    if (que === 'nada') return
    noAbrir()
    if (que === 'enSuSitio') historial.ocupar(direccionDe(estado))
    else {
      historial.anadir(direccionDe(estado))
      // Ya no hay «Adelante» que valga.
      dejada.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [donde, volviendo])

  const pregunta = { libro: ui.barra.salirSinGuardar, lista: ui.importar.confirmarDescartar }
  const mover = (): void => {
    const m = historial.movimiento()
    if (!m) return
    // El almacen aun no ha contestado: lo que toque lo abre el arranque.
    if (!arrancado.current) {
      m.aceptar()
      if (m.destino.tipo === 'inicio') setVolviendo(false)
      return
    }
    if (noInterrumpir.current || cerrarCuadro()) {
      m.rechazar()
      return
    }
    const pierde = loQueSePierde(estado, m.destino, seGuarda)
    if (pierde && !window.confirm(pregunta[pierde])) {
      m.rechazar()
      return
    }
    m.aceptar()
    noAbrir()
    if (estado.lista && estado.importacion) {
      const { lista, importacion, proyecto } = estado
      cerrarLista()
      if (importacion.corregida) perdidos.add(lista)
      else dejada.current = { lista, importacion, de: proyecto && { libro: proyecto.id, ...sitioDe(estado) } }
    }
    const llegada = alLlegar(m.destino, m.antes, estado, perdidos)
    switch (llegada.que) {
      case 'nada':
        break
      case 'saltar':
        historial.ocupar(direccionDe(estado))
        historial.seguir(m.sentido)
        break
      case 'inicio':
        despachar({ tipo: 'cerrar' })
        break
      case 'mostrar':
        despachar({ tipo: 'mostrar', sitio: llegada.sitio })
        break
      case 'abrir':
        void volverAlLibro(llegada.libro, llegada.sitio)
        break
      case 'importar':
        void volverALaLista(llegada.lista, llegada.libro)
        break
    }
  }

  const salirDelLibro = (): void => {
    if (loQueSePierde(estado, EN_EL_INICIO, seGuarda) && !window.confirm(pregunta.libro)) return
    despachar({ tipo: 'cerrar' })
  }

  // -- salir de Pubteca ----------------------------------------------------------
  // Recargar, cerrar la pestaña o ir a otra pagina. Solo se pregunta por lo que de
  // verdad se perderia. Safari en el iPad y el iPhone no hace caso, y por eso todo
  // lo que se puede guardar se guarda.
  const antesDeSalir = (e: BeforeUnloadEvent): void => {
    void guardarYa()
    const pierde = loQueSePierde(estado, null, seGuarda)
    if (pierde === null || (pierde === 'lista' && listaAlDia.current === estado.importacion)) return
    e.preventDefault()
    e.returnValue = ''
  }

  const alNavegador = useRef({ mover, antesDeSalir })
  useLayoutEffect(() => {
    alNavegador.current = { mover, antesDeSalir }
  })
  useEffect(() => {
    const seMovio = (): void => alNavegador.current.mover()
    const sale = (e: BeforeUnloadEvent): void => alNavegador.current.antesDeSalir(e)
    window.addEventListener('popstate', seMovio)
    window.addEventListener('beforeunload', sale)
    return () => {
      window.removeEventListener('popstate', seMovio)
      window.removeEventListener('beforeunload', sale)
    }
  }, [])

  // El inicio y la lista de importar, por arriba. Entre las pantallas de un libro
  // lo hace ui/Libro.tsx, que ademas sabe si se viene a un sitio concreto.
  useEffect(() => {
    if (estado.pantalla !== 'libro') window.scrollTo({ top: 0 })
  }, [estado.pantalla])

  // Un aviso con «Deshacer» solo se ve mientras deshaga algo: si el capitulo ya
  // volvio por otro camino (la barra, ⌘Z), «Borraste…» seria mentira.
  const vivos = avisos.filter((a) => !a.deshacer || trasAviso(estado, a.deshacer))

  return (
    <TextosCtx.Provider value={ui}>
     <LenguaCtx.Provider value={lengua}>
      <DespachoCtx.Provider value={despachar}>
      <MediosCtx.Provider value={medios}>
      <AjustarCtx.Provider value={ajustar}>
      <MultimediaCtx.Provider value={multimedia}>
        <AvisosCtx.Provider value={avisar}>
          {estado.pantalla === 'inicio' && volviendo && (
            <main className="volviendo" role="status">
              {ui.inicio.cargando}
            </main>
          )}
          {estado.pantalla === 'inicio' && !volviendo && (
            <PantallaInicio
              proyectos={proyectos}
              sinAlmacen={sinAlmacen && (sinAlmacen.detalle || ui.inicio.privado)}
              falta={falta}
              ocupado={ocupado}
              alNuevo={nuevo}
              alImportar={() => void elegirManuscrito()}
              alSoltar={(a) => void empezarConArchivos(a)}
              alPegar={empezarConTexto}
              alAbrir={(id) => void continuar(id)}
              alBorrar={(p) => void borrar(p)}
              alAbrirCopia={() => void elegirCopia()}
              copia={copiaPendiente}
              alConfirmarCopia={() => void abrirCopiaPendiente()}
              alCancelarCopia={() => setCopiaPendiente(null)}
            />
          )}
          {estado.pantalla === 'importar' && estado.importacion && (
            <PantallaImportar
              imp={estado.importacion}
              tieneDedicatoria={tieneDedicatoria}
              ocupado={importando}
              alConfirmar={() => void confirmarImportacion()}
              alDescartar={descartarLista}
            />
          )}
          {estado.pantalla === 'libro' && estado.proyecto && conflicto === estado.proyecto.id && (
            <div className="alerta nivel-error conflicto" role="alert">
              <p>
                <strong>{ui.barra.conflicto}</strong> {ui.barra.conflictoDetalle}
              </p>
              <button type="button" onClick={() => void releer()}>
                {ui.barra.recargar}
              </button>
            </div>
          )}
          {estado.pantalla === 'libro' && estado.proyecto && (
            <PantallaLibro
              // «Atras» puede pasar de un libro a otro sin pisar el inicio, y los
              // archivos preparados y lo desplegado son del primero.
              key={estado.proyecto.id}
              estado={estado}
              guardado={guardado}
              alSalir={salirDelLibro}
              alGuardarCopia={() => void guardarCopia()}
              copia={copia && copia.libro === estado.proyecto.id ? copia.fase : null}
              alImportar={() => void elegirManuscrito()}
            />
          )}
          <footer className="credito">{ui.credito}</footer>
          <div className="avisos" aria-live="polite">
            {vivos.map((a) => (
              <div key={a.id} className={`aviso-breve aviso-${a.tipo}`} role={a.tipo === 'error' ? 'alert' : 'status'}>
                <span>{a.texto}</span>
                {a.deshacer && (
                  <button
                    type="button"
                    onClick={() => {
                      for (const accion of a.deshacer ?? []) despachar(accion)
                      setAvisos((x) => x.filter((y) => y.id !== a.id))
                    }}
                  >
                    {ui.deshacer}
                  </button>
                )}
                {copia?.fase === 'lista' && a.texto === ui.barra.copiaLista && (
                  <button type="button" onClick={bajarCopia}>
                    {ui.barra.descargarCopia}
                  </button>
                )}
                <button type="button" className="cerrar" aria-label={ui.cerrar} onClick={() => setAvisos((x) => x.filter((y) => y.id !== a.id))}>
                  ×
                </button>
              </div>
            ))}
          </div>
          {ajustando && (
            <AjustarImagen
              imagen={ajustando.imagen}
              motivo={ajustando.motivo}
              kindleGeneral={deTodas}
              kindlePropio={propios?.[ajustando.imagen.id]}
              alCerrar={() => setAjustando(null)}
            />
          )}
          {preparando && estado.proyecto && (
            <PrepararMedio
              archivo={preparando.archivo}
              donde={preparando.donde}
              indice={preparando.indice}
              proyecto={estado.proyecto}
              alCerrar={() => setPreparando(null)}
            />
          )}
          {eligiendoPoster && (
            <ElegirPoster bloque={eligiendoPoster.bloque} donde={eligiendoPoster.donde} alCerrar={() => setEligiendoPoster(null)} />
          )}
        </AvisosCtx.Provider>
      </MultimediaCtx.Provider>
      </AjustarCtx.Provider>
      </MediosCtx.Provider>
      </DespachoCtx.Provider>
     </LenguaCtx.Provider>
    </TextosCtx.Provider>
  )
}

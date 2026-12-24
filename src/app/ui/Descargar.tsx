import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { TARIFA_POR_MB } from '../../core/reporte'
import { descargar } from '../copia'
import { huellaDeEpubs, huellaDePortada, nombreDePortada, pesoDeImagenes, sePreparaSolo } from '../descarga'
import { imagenesDeKindle, pesoDeMedios } from '../entrega'
import type { Estado } from '../estado'
import { blobDelLibro, generarLibros, portadaParaKindle, type Generado, type PortadaParaKindle } from '../generar'
import type { Proyecto } from '../modelo'
import type { Huella, Preparado, Preparador } from '../preparador'
import { revisionDeDescarga } from '../revision-descarga'
import { useAvisar, useDespacho, useMedios, useTextos } from './contexto'
import { IconoListo } from './Iconos'
import { ImagenesKindle } from './ImagenesKindle'
import { Plegable } from './Plegable'
import { BotonIr } from './Problemas'
import { Monton } from './RevisionDescarga'
import { VistaPrevia } from './VistaPrevia'

/**
 * Cuanto se espera tras un cambio hecho AQUI (el deslizador de calidad, sobre
 * todo) antes de volver a preparar.
 */
const ESPERA = 300

/** Lo que hay preparado de este libro. Vive en Libro.tsx, para no perderse al cambiar de pantalla. */
function usePreparado<T>(preparador: Preparador<T>, huella: Huella): Preparado<T> {
  useSyncExternalStore(preparador.suscribir, preparador.leer)
  return preparador.de(huella)
}

/** Un archivo de una tienda: que es, lo que pesa y su boton. */
function Archivo({ dibujo, titulo, detalle, accion }: { dibujo: ReactNode; titulo: string; detalle: ReactNode; accion: ReactNode }) {
  return (
    <div className="archivo">
      <span className="archivo-dibujo">{dibujo}</span>
      <div className="archivo-texto">
        <h3>{titulo}</h3>
        <p className="ayuda">{detalle}</p>
      </div>
      {accion}
    </div>
  )
}

/** «Descargar», con el nombre completo para quien no ve la tarjeta. */
function BotonBajar({ nombre, listo, alPulsar }: { nombre: string; listo: boolean; alPulsar: () => void }) {
  const ui = useTextos()
  return (
    <button type="button" className="boton-principal" aria-label={nombre} disabled={!listo} onClick={alPulsar}>
      {ui.descargar.tiendas.descargar}
    </button>
  )
}

const DibujoEpub = () => <span className="dibujo-epub" aria-hidden="true" />

export function PantallaDescargar({ estado, epubs, portada }: { estado: Estado; epubs: Preparador<Generado>; portada: Preparador<PortadaParaKindle> }) {
  const ui = useTextos()
  const t = ui.descargar
  const despachar = useDespacho()
  const avisar = useAvisar()
  const { repo } = useMedios()
  const p = estado.proyecto as Proyecto
  const imagenes = estado.imagenes
  const revision = useRef<HTMLHeadingElement>(null)

  const huella = useMemo(() => huellaDeEpubs(p), [p])
  const huellaPortada = useMemo(() => huellaDePortada(p), [p])
  const libros = usePreparado(epubs, huella)
  const jpg = usePreparado(portada, huellaPortada)
  const generado = libros.fase === 'listo' ? libros.valor : null

  const { arreglar, mirar } = useMemo(
    () => revisionDeDescarga({ p, imagenes, medios: repo?.medios() ?? new Map(), generado, nombres: ui.nombres }),
    [p, imagenes, repo, generado, ui],
  )
  const impide = arreglar.some((r) => r.impide)
  const solo = sePreparaSolo(p, imagenes)
  const conDibujo = p.portada.portada !== undefined

  const prepararEpubs = useCallback(() => {
    if (repo) epubs.pedir(huella, () => generarLibros(p, imagenes, repo, new Date()))
  }, [epubs, huella, imagenes, p, repo])
  const prepararPortada = useCallback(() => {
    if (repo) portada.pedir(huellaPortada, () => portadaParaKindle(p, imagenes, repo))
  }, [portada, huellaPortada, imagenes, p, repo])

  // Los archivos se preparan solos al entrar: Safari descarta una descarga que
  // llega tarde tras el clic, asi que tienen que estar hechos antes. Un fallo no
  // se reintenta solo, o se repetiria sin fin.
  const faltanEpubs = solo && !impide && libros.fase === 'nada'
  const faltaPortada = conDibujo && !impide && jpg.fase === 'nada'
  useEffect(() => {
    if (!faltanEpubs) return undefined
    const espera = setTimeout(prepararEpubs, ESPERA)
    return () => clearTimeout(espera)
  }, [faltanEpubs, prepararEpubs])
  useEffect(() => {
    if (!faltaPortada) return undefined
    const espera = setTimeout(prepararPortada, ESPERA)
    return () => clearTimeout(espera)
  }, [faltaPortada, prepararPortada])

  const preparando = libros.fase === 'preparando' || faltanEpubs
  const motor = generado?.motor
  const kindle = motor?.resultados.find((r) => r.tienda === 'Kindle')
  const apple = motor?.resultados.find((r) => r.tienda === 'AppleBooks')

  const bajar = (libro: typeof kindle): void => {
    if (!libro || !generado || !repo) return
    // Dentro del clic, por Safari. Armar el Blob es sincrono y no copia los
    // videos, asi que cabe aqui.
    try {
      descargar(blobDelLibro(libro, generado.exportado, repo), libro.nombreArchivo, 'application/epub+zip')
    } catch (e) {
      avisar(e instanceof Error ? e.message : String(e), { tipo: 'error' })
      return
    }
    despachar({ tipo: 'descargado', uid: generado.motor.uid, cuando: Date.now() })
  }

  // La vista previa reproduce cada audio o video desde el almacen.
  const urlDeMedio = useCallback(
    (ruta: string): string | undefined => {
      if (!generado || !repo) return undefined
      for (const [id, r] of generado.exportado.rutasMedios) if (r === ruta) return repo.urlMedio(id)
      return undefined
    },
    [generado, repo],
  )

  const tamano = ui.formato.tamano
  const medios = pesoDeMedios(p, repo?.medios() ?? new Map(), imagenes)
  const conMedios = medios.videos + medios.audios > 0
  // Sin preparar todavia, lo que se sabe: lo que pesan sus imagenes. Con el JPEG
  // de Kindle encendido, ni eso.
  const aun = (peso: number | null): string => (impide ? '' : preparando ? t.tiendas.preparando : solo || peso === null ? t.tiendas.sinPreparar : t.tiendas.aproximado(tamano(peso)))
  const deLaPortada = !conDibujo ? t.tiendas.sinPortada : generado?.portadaConTexto === 'puesta' ? t.tiendas.conPortadaYTexto : t.tiendas.conPortada

  return (
    <div className="pantalla pantalla-descargar">
      <h1>{t.titulo}</h1>
      <div className="datos-resumen">
        <p>
          <strong>{p.datos.titulo.trim() || ui.inicio.sinTitulo}</strong>
          {p.datos.autor.trim() && <span> · {p.datos.autor}</span>}
        </p>
        <button type="button" className="enlace" onClick={() => despachar({ tipo: 'irADato', campo: 'titulo' })}>
          {t.cambiarDatos}
        </button>
      </div>

      <div className="estado-descarga" role="status">
        {impide ? (
          <p className="alerta nivel-bloquea">
            <span>
              <strong>{t.estado.impedido}</strong> {t.estado.impedidoDetalle}
            </span>
          </p>
        ) : preparando ? (
          <p className="alerta">
            <span className="progreso" aria-hidden="true" />
            <span>
              <strong>{t.estado.preparando}</strong> {t.estado.preparandoDetalle}
            </span>
          </p>
        ) : libros.fase === 'fallo' ? (
          <div className="alerta nivel-error">
            <p>
              <strong>{t.estado.fallo}</strong> {libros.error}
            </p>
            <button type="button" onClick={prepararEpubs}>
              {t.estado.reintentar}
            </button>
          </div>
        ) : generado ? (
          <p className={`alerta ${arreglar.length > 0 ? 'nivel-aviso' : 'listo'}`}>
            {arreglar.length === 0 && <IconoListo />}
            <span>
              <strong>{t.estado.listos}</strong>
              {arreglar.length > 0 ? t.estado.porArreglar(arreglar.length, mirar.length) : mirar.length > 0 ? t.estado.porMirar(mirar.length) : t.estado.limpio}{' '}
              {arreglar.length + mirar.length > 0 && (
                <button type="button" className="enlace" onClick={() => revision.current?.focus()}>
                  {t.estado.verRevision}
                </button>
              )}
            </span>
          </p>
        ) : (
          <div className="alerta nivel-nota">
            <p>
              <strong>{t.estado.grande(tamano(pesoDeImagenes(p, imagenes)))}</strong> {t.estado.grandeDetalle}
            </p>
            <button type="button" className="boton-principal" disabled={!repo} onClick={prepararEpubs}>
              {t.estado.preparar}
            </button>
          </div>
        )}
      </div>

      {/* Lo que impide descargar va lo primero: sin eso, los botones no sirven. */}
      {impide && <Monton cual="arreglar" renglones={arreglar} />}

      <div className="tiendas">
        <section className="tienda">
          <h2>{t.tiendas.kindle}</h2>
          <p className="ayuda">{t.tiendas.kindleDetalle}</p>
          <Archivo
            dibujo={<DibujoEpub />}
            titulo={t.tiendas.libro}
            detalle={
              kindle
                ? `${tamano(kindle.tamano)} · ${t.tiendas.entrega(ui.formato.dolares((kindle.tamano / 1e6) * TARIFA_POR_MB))}`
                : aun(p.kindle?.comprimir ? null : imagenesDeKindle(p, imagenes).reduce((n, i) => n + i.bytes, 0))
            }
            accion={<BotonBajar nombre={t.tiendas.descargarKindle} listo={kindle !== undefined} alPulsar={() => bajar(kindle)} />}
          />
          <Archivo
            dibujo={jpg.fase === 'listo' ? <img src={jpg.valor.url} alt="" /> : <DibujoEpub />}
            titulo={t.tiendas.portada}
            detalle={
              !conDibujo
                ? t.tiendas.sinDibujo
                : impide
                  ? ''
                  : jpg.fase === 'listo'
                    ? `${t.tiendas.medidas(jpg.valor.ancho, jpg.valor.alto)} · ${tamano(jpg.valor.blob.size)}`
                    : jpg.fase === 'fallo'
                      ? t.tiendas.portadaFallo
                      : t.tiendas.preparando
            }
            accion={
              !conDibujo ? (
                <BotonIr ir={{ seccion: 'portada' }} />
              ) : jpg.fase === 'fallo' && !impide ? (
                <button type="button" className="boton-secundario" onClick={prepararPortada}>
                  {t.estado.reintentar}
                </button>
              ) : (
                <BotonBajar
                  nombre={t.tiendas.descargarPortada}
                  listo={jpg.fase === 'listo' && !impide}
                  alPulsar={() => {
                    if (jpg.fase === 'listo') descargar(jpg.valor.blob, nombreDePortada(p), 'image/jpeg')
                  }}
                />
              )
            }
          />
          <p className="tienda-pie">
            {t.tiendas.aparte}{' '}
            {conDibujo && (
              <button type="button" className="enlace" onClick={() => despachar({ tipo: 'irA', seccion: 'cubierta' })}>
                {t.tiendas.cambiarPortada}
              </button>
            )}
          </p>
          {conMedios && <p className="tienda-pie">{t.tiendas.sinMedios}</p>}
          <p className="tienda-pie">{t.tiendas.entregaAyuda}</p>
        </section>
        <section className="tienda">
          <h2>{t.tiendas.apple}</h2>
          <p className="ayuda">{t.tiendas.appleDetalle}</p>
          <Archivo
            dibujo={<DibujoEpub />}
            titulo={t.tiendas.libro}
            detalle={[apple ? tamano(apple.tamano) : aun(medios.estimado), ...(impide ? [] : [deLaPortada]), ...(conMedios ? [t.tiendas.medios(medios.videos, medios.audios)] : [])].filter(Boolean).join(' · ')}
            accion={<BotonBajar nombre={t.tiendas.descargarApple} listo={apple !== undefined} alPulsar={() => bajar(apple)} />}
          />
        </section>
      </div>

      <ImagenesKindle p={p} imagenes={imagenes} real={generado?.kindle ?? null} />

      {(mirar.length > 0 || (arreglar.length > 0 && !impide)) && (
        <section className="revision-descarga">
          <h2 ref={revision} tabIndex={-1}>
            {t.revision.titulo}
          </h2>
          {!impide && <Monton cual="arreglar" renglones={arreglar} />}
          <Monton cual="mirar" renglones={mirar} />
          {!impide && <p className="ayuda">{t.revision.nadaImpide}</p>}
        </section>
      )}

      {motor && motor.bloqueado === null && (
        <Plegable titulo={ui.vistaPrevia.titulo} detalle={ui.vistaPrevia.resumen} abrir={ui.vistaPrevia.abrir} cerrar={ui.vistaPrevia.cerrar}>
          <VistaPrevia resultados={motor.resultados} medio={urlDeMedio} />
        </Plegable>
      )}
      {motor && (
        <button type="button" className="enlace" onClick={() => descargar(new TextEncoder().encode(motor.reporte), 'reporte.txt', 'text/plain;charset=utf-8')}>
          {t.reporte}
        </button>
      )}
    </div>
  )
}

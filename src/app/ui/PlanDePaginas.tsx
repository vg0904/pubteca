/** Las paginas del libro como saldran, de dos en dos: la vista previa de «Libro impreso». */
import { useEffect, useRef, useState } from 'react'
import type { Impreso, Pieza } from '../../core/impreso/plan'
import type { PaginaCompuesta } from '../../core/impreso/tipos'
import { pintarPagina, type ParaPintar } from '../impreso/lienzo'
import { useTextos } from './contexto'
import { useCuadro } from './cuadros'

type Ui = ReturnType<typeof useTextos>

/**
 * Una pagina pintada en un lienzo, cuando entra en pantalla (con 300 paginas no se
 * pintan todas de golpe). `fluido`: ocupa lo que le den, y `px` solo dice con
 * cuanto detalle se pinta.
 */
export function Lienzo({ pagina, ancho, alto, px, pintar, etiqueta, fluido = false }: { pagina: PaginaCompuesta; ancho: number; alto: number; px: number; pintar: ParaPintar | null; etiqueta: string; fluido?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Sin IntersectionObserver (un navegador viejo) se pinta todo de una vez.
  const [visible, setVisible] = useState(() => typeof IntersectionObserver !== 'function')
  useEffect(() => {
    const el = ref.current
    if (!el || visible) return undefined
    const io = new IntersectionObserver(
      (e) => {
        if (e.some((x) => x.isIntersecting)) {
          setVisible(true)
          io.disconnect()
        }
      },
      { rootMargin: '300px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [visible])
  const altoPx = Math.round((px * alto) / ancho)
  useEffect(() => {
    const el = ref.current
    if (!visible || !pintar || !el) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    el.width = Math.round(px * dpr)
    el.height = Math.round(altoPx * dpr)
    const ctx = el.getContext('2d')
    if (ctx) pintarPagina(ctx, pagina, ancho, alto, el.width / ancho, pintar)
  }, [visible, pintar, pagina, ancho, alto, px, altoPx])
  return <canvas ref={ref} className="pagina-impresa" style={fluido ? { width: '100%', aspectRatio: `${ancho} / ${alto}` } : { width: px, height: altoPx }} role="img" aria-label={etiqueta} />
}

/** Como se llama una pagina en el plan: «Capítulo 3», «Créditos», «en blanco». */
function etiquetaDe(p: PaginaCompuesta, piezas: readonly Pieza[], ui: Ui): string {
  const t = ui.impreso.plan
  if (p.tipo === 'blanca') return t.blanca
  const pz = piezas[p.seccion]
  if (!pz) return t.pagina(p.numero)
  if (pz.clase === 'capitulo') return pz.numero ?? (pz.titulo || t.clases.capitulo)
  if (pz.clase === 'extra' || pz.clase === 'lamina') return pz.titulo || t.clases[pz.clase]
  return t.clases[pz.clase]
}

/** Las paginas en pares, como el libro abierto: la 1 sola a la derecha. */
function pliegos(paginas: readonly PaginaCompuesta[]): (PaginaCompuesta | null)[][] {
  const r: (PaginaCompuesta | null)[][] = [[null, paginas[0] ?? null]]
  for (let i = 1; i < paginas.length; i += 2) r.push([paginas[i] ?? null, paginas[i + 1] ?? null])
  return r
}

/** Los pliegos que se ven sin pedir mas: hasta el principio del primer capitulo en casi todos los libros. */
const PRIMEROS = 8

/** Dos paginas enfrentadas de texto corrido: donde se ve la letra, las lineas y los margenes. */
function parDeMuestra(impreso: Impreso): readonly PaginaCompuesta[] {
  const { paginas } = impreso
  for (let i = 1; i + 1 < paginas.length; i += 2) {
    if (paginas[i]?.tipo === 'texto' && paginas[i + 1]?.tipo === 'texto') return [paginas[i] as PaginaCompuesta, paginas[i + 1] as PaginaCompuesta]
  }
  // Un libro de capitulos muy cortos no tiene dos seguidas: con una basta.
  const una = paginas.find((p) => p.tipo === 'texto' || p.tipo === 'apertura')
  return una ? [una] : []
}

export function AsiQueda({ impreso, pintar }: { impreso: Impreso; pintar: ParaPintar | null }) {
  const ui = useTextos()
  const t = ui.impreso.letra
  const par = parDeMuestra(impreso)
  const { ancho, alto } = impreso.formato
  if (par.length === 0) return null
  return (
    <div className="muestra-paginas">
      <h4>{t.asiQueda}</h4>
      <div className="muestra-paginas-par">
        {par.map((p) => (
          <Lienzo key={p.numero} pagina={p} ancho={ancho} alto={alto} px={190} pintar={pintar} fluido etiqueta={ui.impreso.plan.pagina(p.numero)} />
        ))}
      </div>
      <p className="ayuda" role="status">
        {t.medida(impreso.caracteres, impreso.lineasPorPagina)}
      </p>
    </div>
  )
}

function VerPagina({ impreso, i, pintar, alCambiar, alCerrar }: { impreso: Impreso; i: number; pintar: ParaPintar | null; alCambiar: (i: number) => void; alCerrar: () => void }) {
  const ui = useTextos()
  const t = ui.impreso.plan
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal?.()
  }, [])
  // Con close() y no con alCerrar: es el navegador quien devuelve el foco a la hoja.
  useCuadro(() => ref.current?.close())
  const p = impreso.paginas[i] as PaginaCompuesta
  const { ancho, alto } = impreso.formato
  const px = Math.min(520, (typeof window === 'undefined' ? 520 : window.innerWidth) - 64, Math.round(((typeof window === 'undefined' ? 800 : window.innerHeight) - 170) * (ancho / alto)))
  return (
    <dialog
      ref={ref}
      className="ajustar ver-pagina"
      onClose={alCerrar}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' && i > 0) alCambiar(i - 1)
        if (e.key === 'ArrowRight' && i < impreso.paginas.length - 1) alCambiar(i + 1)
      }}
    >
      <header>
        <h2>
          {t.pagina(p.numero)} · {etiquetaDe(p, impreso.piezas, ui)}
          {p.folio && <span className="ayuda"> · {t.folio(p.folio)}</span>}
        </h2>
        <button type="button" className="cerrar" aria-label={ui.cerrar} onClick={() => ref.current?.close()}>
          ×
        </button>
      </header>
      <div className="ver-pagina-hoja">
        <Lienzo pagina={p} ancho={ancho} alto={alto} px={Math.max(160, px)} pintar={pintar} etiqueta={`${t.pagina(p.numero)} · ${etiquetaDe(p, impreso.piezas, ui)}`} />
      </div>
      <div className="ver-pagina-mandos">
        <button type="button" className="boton-secundario" disabled={i === 0} onClick={() => alCambiar(i - 1)}>
          ← {t.anterior}
        </button>
        <button type="button" className="boton-secundario" disabled={i >= impreso.paginas.length - 1} onClick={() => alCambiar(i + 1)}>
          {t.siguiente} →
        </button>
      </div>
    </dialog>
  )
}

export function PlanDePaginas({ impreso, pintar }: { impreso: Impreso; pintar: ParaPintar | null }) {
  const ui = useTextos()
  const t = ui.impreso.plan
  const [viendo, setViendo] = useState<number | null>(null)
  const [todas, setTodas] = useState(false)
  const { ancho, alto } = impreso.formato
  const px = 80
  const pares = pliegos(impreso.paginas)
  const hayMas = pares.length > PRIMEROS
  return (
    <section className="plan-de-paginas">
      <h2>{t.titulo}</h2>
      <p className="ayuda">{t.ayuda}</p>
      <ol className="pliegos">
        {(todas ? pares : pares.slice(0, PRIMEROS)).map((par, k) => (
          <li key={k} className="pliego">
            {par.map((p, lado) =>
              p ? (
                <button key={p.numero} type="button" className={`hoja hoja-${p.numero % 2 === 1 ? 'impar' : 'par'}${p.tipo === 'blanca' ? ' en-blanco' : ''}`} onClick={() => setViendo(p.numero - 1)} title={`${t.pagina(p.numero)} · ${etiquetaDe(p, impreso.piezas, ui)}`}>
                  <Lienzo pagina={p} ancho={ancho} alto={alto} px={px} pintar={pintar} etiqueta={`${t.pagina(p.numero)} · ${etiquetaDe(p, impreso.piezas, ui)}`} />
                  <span className="hoja-pie">
                    <span className="hoja-numero">{p.numero}</span> {etiquetaDe(p, impreso.piezas, ui)}
                  </span>
                </button>
              ) : (
                <span key={`vacio-${lado}`} className="hoja hoja-vacia" style={{ width: px }} aria-hidden="true" />
              ),
            )}
          </li>
        ))}
      </ol>
      {hayMas && (
        <p>
          <button type="button" className="boton-secundario" aria-expanded={todas} onClick={() => setTodas(!todas)}>
            {todas ? t.verMenos : t.verTodas(impreso.paginas.length)}
          </button>
        </p>
      )}
      {viendo !== null && impreso.paginas[viendo] && <VerPagina impreso={impreso} i={viendo} pintar={pintar} alCambiar={setViendo} alCerrar={() => setViendo(null)} />}
    </section>
  )
}

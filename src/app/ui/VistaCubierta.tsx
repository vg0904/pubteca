/** La cubierta pintada: una miniatura, o entera y con las piezas que se arrastran. */
import { useEffect, useRef, useState } from 'react'
import type { CubiertaCompuesta } from '../../core/impreso/cubierta'
import type { Ajuste, PiezaContra, Punto } from '../../core/impreso/cubierta-config'
import { probarFilas, type RejillaRgb } from '../../core/impreso/color'
import { ASA, cursorDeEsquina, pintarCapa } from '../cubierta/capa'
import { colocar, conTamano, esquinaEn, tirarDeEsquina, type Alineacion, type Esquina, type Guia } from '../cubierta/iman'
import { arrastrada, direccionDeTecla, escalaDe, esDeContra, movidaDe, paso, piezaEn, type Direccion, type PiezaMovible } from '../cubierta/mover'
import { pintarCubierta, type ParaPintarCubierta, type QuePintar } from '../cubierta/pintar'

/** La cubierta (o un trozo) pintada en un lienzo de `px` de ancho. */
export function LienzoCubierta({ c, px, pintar, que, etiqueta }: { c: CubiertaCompuesta; px: number; pintar: ParaPintarCubierta | null; que: QuePintar; etiqueta: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const r = que.region ?? { x: 0, y: 0, ancho: c.medidas.ancho, alto: c.medidas.alto }
  const altoPx = Math.round((px * r.alto) / r.ancho)
  useEffect(() => {
    const el = ref.current
    if (!el || !pintar) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    el.width = Math.round(px * dpr)
    el.height = Math.round(altoPx * dpr)
    const ctx = el.getContext('2d')
    if (ctx) pintarCubierta(ctx, c, el.width / r.ancho, pintar, que)
  }, [c, px, altoPx, pintar, que, r.ancho])
  return <canvas ref={ref} className="lienzo-cubierta" style={{ width: px, height: altoPx }} role="img" aria-label={etiqueta} />
}

/**
 * La cubierta entera, con las piezas que se arrastran. Con raton o lapiz se
 * arrastra en el acto; con el dedo, primero se toca la pieza (asi el dedo
 * sigue desplazando la pagina hasta que el autor elige algo).
 *
 * Al arrastrar, la pieza se pega a los centros, a los margenes y a las otras
 * piezas (iman.ts), con Alt suelta; nunca sale de lo seguro ni pisa a otra.
 * Las de la contraportada cambian de tamaño tirando de una esquina del marco.
 * Con el teclado: las flechas afinan 1 mm (5 con Mayusculas), y + y - cambian
 * el tamaño de las de la contraportada.
 *
 * Encima va otro lienzo (capa.ts) con lo que ayuda y no se imprime: los
 * contornos, el marco, las asas y las guias. Asi pasar el raton no repinta la
 * cubierta.
 */
export function VistaMovible({
  c,
  pintar,
  que,
  etiqueta,
  nombres,
  elegida,
  alElegir,
  alMover,
  alAjustar,
  prueba,
  lienzo: ref,
}: {
  c: CubiertaCompuesta
  pintar: ParaPintarCubierta | null
  que: QuePintar
  etiqueta: string
  nombres: Readonly<Record<PiezaMovible, string>>
  elegida: PiezaMovible | null
  alElegir: (q: PiezaMovible | null) => void
  alMover: (q: PiezaMovible, a: Punto) => void
  alAjustar: (q: PiezaContra, a: Ajuste) => void
  /** La prueba de CMYK: los colores como saldran impresos. */
  prueba: RejillaRgb | null
  /** Para llevarle el foco desde fuera: las flechas solo mueven la pieza con el foco en el dibujo. */
  lienzo: React.RefObject<HTMLCanvasElement | null>
}) {
  const refCapa = useRef<HTMLCanvasElement>(null)
  const px = 760
  const altoPx = Math.round((px * c.medidas.alto) / c.medidas.ancho)
  // La ultima cubierta compuesta: cada cuadro del arrastre parte de lo que de verdad se movio.
  const ultima = useRef(c)
  useEffect(() => {
    ultima.current = c
  }, [c])
  const arrastre = useRef<
    | { modo: 'mover'; que: PiezaMovible; id: number; desde: { x: number; y: number }; base: Punto; cuadro: number }
    | { modo: 'tamano'; que: PiezaContra; esquina: Esquina; id: number; cuadro: number }
    | null
  >(null)
  const [dentro, setDentro] = useState(false)
  const [sobre, setSobre] = useState<PiezaMovible | null>(null)
  const [guias, setGuias] = useState<readonly Guia[]>([])
  const [arrastrando, setArrastrando] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el || !pintar) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    el.width = Math.round(px * dpr)
    el.height = Math.round(altoPx * dpr)
    const ctx = el.getContext('2d')
    if (!ctx) return
    const escala = el.width / c.medidas.ancho
    if (!prueba) {
      pintarCubierta(ctx, c, escala, pintar, que)
      return
    }
    // Con la prueba: la cubierta, sus pixeles pasados por el papel, y las guias encima, sin pasar.
    pintarCubierta(ctx, c, escala, pintar, { ...que, guias: false })
    const img = ctx.getImageData(0, 0, el.width, el.height)
    probarFilas(prueba, img.data, el.width, 0, el.height)
    ctx.putImageData(img, 0, 0)
    pintarCubierta(ctx, c, escala, pintar, { capas: false, texto: false, guias: que.guias ?? false, sinFondo: true })
  }, [ref, c, altoPx, pintar, que, prueba])

  // La capa de encima: barata, se repinta con cada cambio del raton.
  useEffect(() => {
    const el = refCapa.current
    if (!el) return
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    const w = Math.round(px * dpr)
    const h = Math.round(altoPx * dpr)
    if (el.width !== w) el.width = w
    if (el.height !== h) el.height = h
    const ctx = el.getContext('2d')
    if (!ctx) return
    // Los pixeles CSS de verdad (la vista encoge con la ventana): asi las rayas y las asas no adelgazan.
    const real = el.getBoundingClientRect().width || px
    pintarCapa(ctx, c, w / c.medidas.ancho, (dpr * px) / real, { dentro, sobre, elegida, nombre: elegida ? nombres[elegida] : '', guias, arrastrando }, w, h)
  }, [c, altoPx, dentro, sobre, elegida, nombres, guias, arrastrando])

  const enHoja = (e: { clientX: number; clientY: number }): { x: number; y: number } => {
    const r = (ref.current as HTMLCanvasElement).getBoundingClientRect()
    return { x: ((e.clientX - r.left) * c.medidas.ancho) / r.width, y: ((e.clientY - r.top) * c.medidas.alto) / r.height }
  }
  /** Puntos de la hoja por pixel de pantalla: el iman y las asas se miden en pixeles. */
  const puntosPorPixel = (): number => c.medidas.ancho / ((ref.current as HTMLCanvasElement).getBoundingClientRect().width || px)
  const esquinaBajo = (pt: { x: number; y: number }): Esquina | null => (elegida && esDeContra(elegida) ? esquinaEn(c, elegida, pt.x, pt.y, (ASA / 2 + 4) * puntosPorPixel()) : null)
  const soltar = (): void => {
    const a = arrastre.current
    if (!a) return
    cancelAnimationFrame(a.cuadro)
    arrastre.current = null
    setArrastrando(false)
    setGuias([])
  }
  /** Las flechas: un paso, sin iman, sin salir de lo seguro ni pisar a otra. */
  const mover = (q: PiezaMovible, d: Direccion, mm: number): void => alMover(q, colocar(c, q, paso(c, q, d, mm), { umbral: 0, iman: false }).movida)

  return (
    <div className="lienzo-con-capa" style={{ width: px }}>
      <canvas
        ref={ref}
        className={`lienzo-cubierta lienzo-movible${elegida ? ' con-pieza' : ''}`}
        style={{ width: px, height: altoPx }}
        role="img"
        aria-label={etiqueta}
        tabIndex={0}
        onPointerEnter={() => setDentro(true)}
        onPointerLeave={() => {
          setDentro(false)
          setSobre(null)
        }}
        onPointerDown={(e) => {
          const pt = enHoja(e)
          const esquina = esquinaBajo(pt)
          const q = esquina ? elegida : piezaEn(c, pt.x, pt.y)
          if (!q) {
            alElegir(null)
            return
          }
          const yaElegida = q === elegida
          alElegir(q)
          // El preventDefault de abajo se lleva tambien el foco, y sin el las flechas no la mueven.
          e.currentTarget.focus({ preventScroll: true })
          // El dedo: el primer toque elige; arrastrar, despues (ver touch-action en el CSS).
          if (e.pointerType === 'touch' && !yaElegida) return
          e.preventDefault()
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // Sin captura, el arrastre sigue mientras el puntero no salga del lienzo.
          }
          arrastre.current = esquina && esDeContra(q) ? { modo: 'tamano', que: q, esquina, id: e.pointerId, cuadro: 0 } : { modo: 'mover', que: q, id: e.pointerId, desde: pt, base: movidaDe(c, q), cuadro: 0 }
        }}
        onPointerMove={(e) => {
          const a = arrastre.current
          const pt = enHoja(e)
          if (!a || a.id !== e.pointerId) {
            if (e.pointerType === 'touch') return
            const esquina = esquinaBajo(pt)
            const q = esquina ? elegida : piezaEn(c, pt.x, pt.y)
            setSobre(q)
            e.currentTarget.style.cursor = esquina ? cursorDeEsquina(esquina) : q ? 'move' : ''
            return
          }
          setArrastrando(true)
          const libre = e.altKey
          const umbral = 8 * puntosPorPixel()
          // Un movimiento por cuadro: componer y pintar cada evento seria llegar tarde.
          cancelAnimationFrame(a.cuadro)
          a.cuadro = requestAnimationFrame(() => {
            const k = ultima.current
            if (a.modo === 'tamano') {
              alAjustar(a.que, tirarDeEsquina(k, a.que, a.esquina, pt))
              return
            }
            const r = colocar(k, a.que, arrastrada(k, a.base, a.desde, pt), { umbral, iman: !libre })
            setGuias(r.guias)
            alMover(a.que, r.movida)
          })
        }}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            alElegir(null)
            return
          }
          if (elegida && esDeContra(elegida) && (e.key === '+' || e.key === '-')) {
            e.preventDefault()
            alAjustar(elegida, conTamano(c, elegida, escalaDe(c, elegida) + (e.key === '+' ? 0.05 : -0.05)))
            return
          }
          const d = direccionDeTecla(e.key)
          if (!d || !elegida) return
          e.preventDefault()
          mover(elegida, d, e.shiftKey ? 5 : 1)
        }}
      />
      <canvas ref={refCapa} className="capa-de-ayuda" aria-hidden="true" />
    </div>
  )
}

/** Un dibujo para cada boton de alinear: la raya a la que se alinea y la pieza junto a ella. */
export function IconoAlinear({ como }: { como: Alineacion }) {
  const vertical = como === 'izquierda' || como === 'centro' || como === 'derecha'
  const en = como === 'izquierda' || como === 'arriba' ? 3 : como === 'derecha' || como === 'abajo' ? 17 : 10
  const pieza = vertical ? { x: en === 3 ? 3 : en === 17 ? 9 : 6, y: 6, w: 8, h: 8 } : { x: 6, y: en === 3 ? 3 : en === 17 ? 9 : 6, w: 8, h: 8 }
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" className="icono-alinear">
      {vertical ? <line x1={en} y1="1" x2={en} y2="19" /> : <line x1="1" y1={en} x2="19" y2={en} />}
      <rect x={pieza.x} y={pieza.y} width={pieza.w} height={pieza.h} rx="1.5" />
    </svg>
  )
}

/**
 * El dibujo de ejemplo de los estilos de portada.
 *
 * Sin dibujo propio, los seis estilos eran seis rectangulos lisos casi iguales, y
 * no habia forma de saber que cambia al elegir uno. Las muestras son la portada de
 * verdad, compuesta con este dibujo en el sitio del suyo. Solo se ven en los
 * botones: ni la cubierta entera ni ningun archivo lo llevan nunca.
 *
 * Se dibuja aqui y no es un archivo: son unas lineas, y vale para cualquier tamaño.
 */
import type { FuentesCubierta } from '../../core/impreso/cubierta'
import { colorMedio, luminanciasDe } from './medir'
import type { Medicion } from './preparar'

export interface Muestra {
  readonly bmp: HTMLCanvasElement
  readonly ancho: number
  readonly alto: number
  readonly medicion: Medicion
}

/** Bastante para una miniatura de 120 px en una pantalla de tres pixeles por punto. */
const ANCHO = 400
const ALTO = 604

/** Lomas y un sol, de tonos medios: arriba se lee una letra oscura y abajo una clara, que es lo que pone a prueba un estilo. */
function paisaje(g: CanvasRenderingContext2D, w: number, h: number): void {
  const cielo = g.createLinearGradient(0, 0, 0, h * 0.6)
  cielo.addColorStop(0, '#e9c98f')
  cielo.addColorStop(1, '#f3e3c0')
  g.fillStyle = cielo
  g.fillRect(0, 0, w, h)
  g.fillStyle = '#d9704a'
  g.beginPath()
  g.arc(w * 0.5, h * 0.47, w * 0.17, 0, 7)
  g.fill()
  const loma = (color: string, a: number, b: number, c: number, d: number): void => {
    g.fillStyle = color
    g.beginPath()
    g.moveTo(0, h * a)
    g.bezierCurveTo(w * 0.3, h * b, w * 0.6, h * c, w, h * d)
    g.lineTo(w, h)
    g.lineTo(0, h)
    g.fill()
  }
  loma('#8fa58c', 0.56, 0.47, 0.64, 0.52)
  loma('#567a6c', 0.66, 0.7, 0.55, 0.64)
  loma('#2f5450', 0.75, 0.68, 0.8, 0.73)
  loma('#1f3b3c', 0.86, 0.8, 0.9, 0.83)
  for (const [x, y, k] of [[0.2, 0.715, 1], [0.27, 0.725, 0.75], [0.8, 0.76, 0.9]] as const) {
    g.beginPath()
    g.ellipse(w * x, h * (y - 0.045 * k), w * 0.03 * k, h * 0.045 * k, 0, 0, 7)
    g.fill()
    g.fillRect(w * x - w * 0.004, h * (y - 0.03), w * 0.008, h * 0.04)
  }
}

/** Un titulo pintado DENTRO del dibujo, que es para lo que sirve el Mínimo. Con los contornos de la letra: no depende de las del sistema. */
function rotular(g: CanvasRenderingContext2D, w: number, h: number, texto: string, f: FuentesCubierta): void {
  const letra = f.libro.negritaCursiva
  const forma = letra.formar(texto)
  const largo = forma.glifos.reduce((n, x) => n + x.avance, 0)
  const k = (w * 0.56) / Math.max(1, largo)
  g.save()
  g.translate(w * 0.5, h * 0.2)
  g.rotate(-0.07)
  g.fillStyle = '#8c3a22'
  let x = -largo / 2
  for (const glifo of forma.glifos) {
    const d = letra.contorno(glifo.id)
    if (d) {
      g.save()
      g.scale(k, -k)
      g.translate(x, 0)
      g.fill(new Path2D(d))
      g.restore()
    }
    x += glifo.avance
  }
  g.strokeStyle = '#8c3a22'
  g.lineWidth = w * 0.011
  g.lineCap = 'round'
  g.beginPath()
  g.moveTo(-w * 0.29, h * 0.035)
  g.quadraticCurveTo(0, h * 0.012, w * 0.3, h * 0.038)
  g.stroke()
  g.restore()
}

/** El dibujo, con un titulo pintado dentro si se da. null si este navegador no deja dibujar. */
export function dibujoDeMuestra(fuentes: FuentesCubierta, titulo: string | null): Muestra | null {
  const l = document.createElement('canvas')
  l.width = ANCHO
  l.height = ALTO
  const g = l.getContext('2d')
  if (!g) return null
  paisaje(g, ANCHO, ALTO)
  if (titulo !== null) rotular(g, ANCHO, ALTO, titulo, fuentes)
  const datos = g.getImageData(0, 0, ANCHO, ALTO).data
  return { bmp: l, ancho: ANCHO, alto: ALTO, medicion: { luz: luminanciasDe(datos, ANCHO, ALTO), borde: colorMedio(datos, ANCHO, ALTO, 2, (ALTO * 2) / 3) } }
}

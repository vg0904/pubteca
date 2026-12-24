import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { archivosDeZip, leerCopia } from '../src/app/abrir-copia'
import { abrirAlmacen, guardarProyecto, leerProyecto } from '../src/app/almacen'
import { zipDeCopia } from '../src/app/copia'
import { avisosDeCubierta } from '../src/app/cubierta/avisos'
import { configCubiertaDe, datosDeCubierta } from '../src/app/cubierta/preparar'
import { TEMA_DE_AVISO_CUBIERTA, TEMAS_CUBIERTA, temasCambiadosCubierta, volverATemaCubierta } from '../src/app/cubierta/temas'
import { huellaDeCubierta, huellaDePortada } from '../src/app/descarga'
import { ESTADO_INICIAL, proyectoVacio, reducir, type Accion, type Estado } from '../src/app/estado'
import { exportar } from '../src/app/exportar'
import type { Imagen, Proyecto } from '../src/app/modelo'
import { IR_DESDE_CUBIERTA } from '../src/app/navegacion'
import { componerCubierta, type CubiertaCompuesta } from '../src/core/impreso/cubierta'
import { CONFIG_CUBIERTA_POR_DEFECTO, estiloDe, normalizarCubierta, type ConfigCubierta } from '../src/core/impreso/cubierta-config'
import { FECHA } from '../scripts/impreso-prueba'
import { fuentesCubiertaDelRepo } from '../scripts/cubierta-prueba'

// El estilo que sale cuando el autor no ha elegido, y «Más opciones» de la cubierta.
//
// Sin dibujo, el Mínimo dejaba una cubierta lisa y sin titulo. Pero dejar puesto
// el Clásico para siempre diria el titulo dos veces en cuanto se subiera una
// portada que ya lo trae pintado: en la cubierta impresa y en el JPG de Kindle.

const dibujo: Imagen = { id: 'img-faro', nombreOriginal: 'faro.png', tipo: 'png', bytes: 10, ancho: 1838, alto: 2775 }
const libro: Proyecto = { ...proyectoVacio('p-estilo', 'c', 'b'), datos: { ...proyectoVacio('p', 'c', 'b').datos, titulo: 'El faro', autor: 'Nadie', descripcion: 'Una sinopsis.' } }
const abierto: Estado = reducir(ESTADO_INICIAL, { tipo: 'abrir', proyecto: libro, imagenes: [dibujo] })
let reloj = 0
const hacer = (e: Estado, ...acciones: (Accion | Partial<ConfigCubierta>)[]): Estado =>
  acciones.reduce<Estado>((x, a) => reducir(x, 'tipo' in a ? (a as Accion) : { tipo: 'cubierta', cambios: a as Partial<ConfigCubierta>, ahora: (reloj += 60_000) }), e)
const conDibujo: Accion = { tipo: 'portada', cambios: { portada: 'img-faro' } }
const p = (e: Estado): Proyecto => e.proyecto as Proyecto
const fuentes = fuentesCubiertaDelRepo()
/** La cubierta como la componen la pantalla, el JPG de Kindle y el EPUB: por el mismo camino. */
const compuesta = (e: Estado): CubiertaCompuesta => componerCubierta(datosDeCubierta(p(e), e.imagenes, 200), configCubiertaDe(p(e)), fuentes)
const sale = (e: Estado): [string, boolean] => {
  const c = compuesta(e)
  return [c.estilo, c.conTitulo]
}

describe('el estilo que sale si el autor no ha elegido', () => {
  it('sin dibujo, el Clásico, con su titulo; al subirlo, el Mínimo, sin decirlo dos veces', () => {
    expect(sale(abierto)).toEqual(['clasico', true])
    const e = hacer(abierto, conDibujo)
    expect(p(e).portada.portada).toBe('img-faro')
    expect(sale(e)).toEqual(['minimo', false])
    // Y si se arrepiente, vuelve: no se guarda, se calcula.
    expect(sale(hacer(e, { tipo: 'deshacer' }))).toEqual(['clasico', true])
  })

  it('tocar otra cosa no es elegir un estilo: un color, o mover una pieza', () => {
    const e = hacer(abierto, { fondo: '#336699' }, { tipo: 'moverPieza', estilo: 'clasico', pieza: 'titulo', a: { x: 0, y: 0.1 }, ahora: (reloj += 60_000) })
    expect(p(e).cubierta?.estilo).toBeNull()
    expect(sale(e)).toEqual(['clasico', true])
    const f = hacer(e, conDibujo)
    expect(sale(f)).toEqual(['minimo', false])
    // Lo que movio en el Clásico sigue guardado, por si lo elige.
    expect(p(f).cubierta?.mover.clasico).toEqual({ titulo: { x: 0, y: 0.1 } })
  })

  it('el que elige a mano se respeta siempre, con dibujo y sin el', () => {
    expect(sale(hacer(abierto, { estilo: 'clasico' }, conDibujo))).toEqual(['clasico', true])
    expect(sale(hacer(abierto, { estilo: 'minimo' }))).toEqual(['minimo', false])
    expect(sale(hacer(abierto, conDibujo, { estilo: 'cartel' }, { fondo: '#000000' }))).toEqual(['cartel', true])
  })

  it('un libro ya guardado no cambia de estilo', () => {
    // Antes, tocar lo que fuera guardaba tambien `minimo`: no se sabe si lo eligio, y se respeta.
    const viejo = normalizarCubierta({ estilo: 'minimo', fondo: '#112233' })
    expect(viejo.estilo).toBe('minimo')
    expect(estiloDe(viejo, false)).toBe('minimo')
    expect(estiloDe(viejo, true)).toBe('minimo')
    // Y uno con dibujo que nunca toco la cubierta sigue en el Mínimo.
    expect(estiloDe(CONFIG_CUBIERTA_POR_DEFECTO, true)).toBe('minimo')
  })

  it('«sin elegir» va y vuelve de IndexedDB y de la copia (.zip)', async () => {
    const q = p(hacer(abierto, { fondo: '#336699' }))
    const db = await abrirAlmacen()
    await guardarProyecto(db, q, 1000)
    expect((await leerProyecto(db, q.id))?.cubierta).toEqual(q.cubierta)
    db.close()
    let n = 0
    const r = leerCopia(archivosDeZip(zipDeCopia(exportar(q, new Map(), new Map()), q, new Map(), FECHA)) as Map<string, Uint8Array>, (x) => `${x}-${++n}`)
    if (!r.ok) throw new Error(r.error)
    expect(r.copia.proyecto.cubierta).toMatchObject({ estilo: null, fondo: '#336699' })
  })

  it('subir el dibujo deja viejos los archivos ya hechos: llevan otro estilo', () => {
    const [a, b] = [p(abierto), p(hacer(abierto, conDibujo))]
    const iguales = (x: readonly unknown[], y: readonly unknown[]): boolean => x.length === y.length && x.every((v, i) => Object.is(v, y[i]))
    expect(iguales(huellaDeCubierta(a, 2026), huellaDeCubierta(b, 2026))).toBe(false)
    expect(iguales(huellaDePortada(a), huellaDePortada(b))).toBe(false)
  })
})

describe('«Más opciones» de la cubierta', () => {
  const d = CONFIG_CUBIERTA_POR_DEFECTO
  const cambiados = (c: Partial<ConfigCubierta>, titulo = true): string[] => temasCambiadosCubierta({ ...d, ...c }, 'kdp', titulo)

  it('dice que ha cambiado el autor, y decir lo mismo que ya salia no es cambiar', () => {
    expect(cambiados({})).toEqual([])
    expect(cambiados({ titulo: true }, true)).toEqual([])
    expect(cambiados({ titulo: true }, false)).toEqual(['texto'])
    expect(cambiados({ autor: false, lomo: 'ascendente' })).toEqual(['texto', 'lomo'])
    expect(cambiados({ encuadreContra: { x: 0.5, y: 0.2 }, tintas: { titulo: 'clara' }, codigo: 'kdp' })).toEqual(['dibujo', 'colores', 'codigo'])
    // El estilo no es una opcion escondida: elegirlo no sale aqui.
    expect(cambiados({ estilo: 'cartel' })).toEqual([])
  })

  it('el color del PDF: solo si no es el que pide el sitio donde se imprime', () => {
    expect(temasCambiadosCubierta({ ...d, color: 'rgb' }, 'kdp', true)).toEqual([])
    expect(temasCambiadosCubierta({ ...d, color: 'rgb' }, 'ingram', true)).toEqual(['pdf'])
    expect(temasCambiadosCubierta({ ...d, color: 'cmyk' }, 'ingram', true)).toEqual([])
  })

  it('volver atras deja cada tema como sale solo, tambien las letras (que se suman a las que hay)', () => {
    let e = hacer(abierto, { titulo: false, autor: false, encuadre: { x: 0.1, y: 0.9 }, fondo: '#000000', tintas: { titulo: 'clara', lomo: 'oscura' }, lomo: 'ascendente', codigo: 'kdp', color: 'cmyk' })
    const quedan = (): string[] => temasCambiadosCubierta(configCubiertaDe(p(e)), 'kdp', true)
    expect(quedan()).toEqual([...TEMAS_CUBIERTA])
    for (const t of TEMAS_CUBIERTA) {
      e = hacer(e, volverATemaCubierta(t))
      expect(quedan(), t).not.toContain(t)
    }
    expect(quedan()).toEqual([])
  })

  it('sin ISBN se dice una vez, y con su «Ir»; el hueco elegido a mano lleva a su tema', () => {
    const codigos = (c: Partial<ConfigCubierta>): string[] => avisosDeCubierta(compuesta(hacer(abierto, c)).avisos).map((x) => x.aviso.codigo)
    const sin = codigos({ sinopsis: false })
    expect(sin).toContain('codigoSinIsbn')
    expect(sin).not.toContain('codigoKdp')
    expect(codigos({ codigo: 'kdp' })).toContain('codigoKdp')
    for (const codigo of Object.keys(TEMA_DE_AVISO_CUBIERTA)) expect(IR_DESDE_CUBIERTA, codigo).not.toHaveProperty(codigo)
  })
})

import { useEffect, useMemo, useState } from 'react'
import { ajusteKindle, conAjustePropio, entregaKindle, imagenesDeKindle, muestrasPara } from '../entrega'
import { conLienzo } from '../generar'
import { bppJpeg, bppMedido, pesoTotalEstimado } from '../imagen-ajuste'
import type { EntregaKindle, Imagen, Proyecto } from '../modelo'
import type { Repositorio } from '../repositorio'
import { useDespacho, useMedios, useTextos } from './contexto'
import { Plegable } from './Plegable'

/**
 * Codifica de verdad una muestra de las imagenes y devuelve sus bytes por
 * pixel, o `null` si el navegador no pudo con ninguna.
 */
async function medirKindle(suyas: readonly Imagen[], repo: Repositorio, k: EntregaKindle): Promise<number | null> {
  const muestras: { bytes: number; pixeles: number }[] = []
  for (const imagen of muestrasPara(suyas)) {
    try {
      const origen = await repo.bytes(imagen.id)
      if (!origen) continue
      const c = await conLienzo(origen, imagen, ajusteKindle(imagen, k))
      muestras.push({ bytes: c.bytes.length, pixeles: c.ancho * c.alto })
    } catch {
      // Una imagen que no se lee o no se abre no estropea la medida de las otras.
    }
  }
  return bppMedido(muestras)
}

/**
 * Si a Kindle se le mandan las imagenes mas ligeras.
 *
 * Esto va AQUI y no en el cuadro de ajustar una imagen porque es una decision
 * de entrega: vale igual para las treinta ilustraciones del libro, y pedirsela
 * al autor imagen por imagen seria treinta veces el mismo gesto. Lo que si se
 * decide imagen por imagen (que trozo se ve, a que resolucion) esta alli.
 *
 * El peso que se enseña no es una tabla: se codifican de verdad las dos o tres
 * imagenes mas grandes del libro con la calidad elegida y se extrapola por
 * pixeles. Los bytes por pixel de un JPEG dependen del dibujo mucho mas que de
 * la calidad — una acuarela y una linea plana se llevan un factor de cinco —,
 * asi que un numero de tabla puede estar al doble del real, y un numero
 * equivocado en la pantalla de descarga es peor que no dar ninguno.
 */
export function ImagenesKindle({ p, imagenes, real }: { p: Proyecto; imagenes: ReadonlyMap<string, Imagen>; /** Lo que pesaban y lo que pesan, si ya se comprimieron. */ real: { readonly antes: number; readonly ahora: number } | null }) {
  const ui = useTextos()
  const t = ui.descargar.imagenes
  const despachar = useDespacho()
  const { repo } = useMedios()
  const k = entregaKindle(p)
  // Las de Kindle, no todas: la portada y el logo no viajan alli, y contarlas
  // enganaria con el numero que paga la tarifa de Amazon.
  const suyas = useMemo(() => imagenesDeKindle(p, imagenes), [p, imagenes])
  const pesoOriginal = suyas.reduce((n, i) => n + i.bytes, 0)

  // La medida que hay, con la etiqueta de PARA QUE ajustes se tomo. Asi
  // «estamos midiendo» se deriva al pintar (la medida es de otros ajustes) en
  // vez de ponerse a mano dentro del efecto, que dispararia otro render.
  const clave = `${k.calidad}|${k.grises}|${suyas.map((i) => `${i.id}:${i.bytes}`).join(',')}`
  const [medida, setMedida] = useState<{ clave: string; bpp: number | null } | null>(null)
  const alDia = medida?.clave === clave

  // Se mide con retraso: el deslizador manda un valor por pixel de recorrido y
  // codificar en todos dejaria la pagina pegada.
  useEffect(() => {
    if (!repo || suyas.length === 0 || alDia) return undefined
    let vivo = true
    const espera = setTimeout(() => {
      void (async () => {
        const bpp = await medirKindle(suyas, repo, k)
        if (vivo) setMedida({ clave, bpp })
      })()
    }, 400)
    return () => {
      vivo = false
      clearTimeout(espera)
    }
  }, [alDia, clave, k, repo, suyas])

  // Casi ninguna novela lleva imagenes: una caja para decir que no hay nada que
  // decidir es una cosa mas que leer.
  if (suyas.length === 0) return null

  const bpp = alDia ? medida.bpp : null
  const noSePudo = alDia && medida.bpp === null
  // Comprimir nunca puede dar un libro mas gordo: si sale asi, se queda el
  // original imagen por imagen (ver `paraKindle`), y eso es lo que se dice.
  const conKindle = Math.min(pesoTotalEstimado(suyas, bpp ?? bppJpeg(k.calidad, k.grises)), pesoOriginal)
  const ahorra = conKindle < pesoOriginal
  const cambiar = (cambios: Partial<EntregaKindle>): void => despachar({ tipo: 'entregaKindle', cambios, ahora: Date.now() })
  const kb = ui.formato.tamano

  const propias = conAjustePropio(p).length
  const titulo = k.comprimir ? t.comprimidas(k.calidad) : propias > 0 ? t.propias(propias) : t.sinComprimir
  // Lo que salio de verdad manda sobre lo estimado.
  const detalle =
    k.comprimir && real
      ? t.ahorro(kb(real.antes), kb(real.ahora))
      : !k.comprimir && alDia && !noSePudo && ahorra
        ? `${t.porMb} ${t.bajarian(kb(pesoOriginal), kb(conKindle))}`
        : t.porMb

  return (
    <Plegable titulo={titulo} detalle={detalle} abrir={t.cambiar} cerrar={t.cerrar}>
      <p className="ayuda">{t.ayuda}</p>
      <label className="casilla">
        <input type="checkbox" checked={k.comprimir} onChange={(e) => cambiar({ comprimir: e.target.checked })} />
        {t.comprimir}
      </label>
      {k.comprimir && (
        <div className="mandos-kindle">
          <label className="campo">
            <span>
              {t.calidad} · {k.calidad}
            </span>
            <input type="range" min={40} max={95} step={1} value={k.calidad} onChange={(e) => cambiar({ calidad: Number(e.target.value) })} />
            <small>{t.calidadAyuda}</small>
          </label>
          <label className="casilla">
            <input type="checkbox" checked={k.grises} onChange={(e) => cambiar({ grises: e.target.checked })} />
            {t.grises}
          </label>
          <p className="ayuda">{t.grisesAyuda}</p>
          {/* Comprimir no siempre adelgaza: un dibujo de linea plana lo guarda
              mejor el PNG. Decirlo es mas util que «105 kB → 105 kB». */}
          <p className="estimado">
            {!alDia ? t.calculando : ahorra ? <strong>{t.ahorro(kb(pesoOriginal), `≈ ${kb(conKindle)}`)}</strong> : <span className="ayuda">{t.sinAhorro}</span>}
          </p>
          {noSePudo && <p className="alerta nivel-nota">{t.noSePudo}</p>}
          {suyas.some((i) => i.alfa) && <p className="alerta nivel-nota">{t.transparencia}</p>}
          <p className="ayuda">{t.soloKindle}</p>
        </div>
      )}
    </Plegable>
  )
}

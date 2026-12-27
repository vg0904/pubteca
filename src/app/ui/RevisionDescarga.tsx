import { useState } from 'react'
import type { Accion } from '../estado'
import { ajusteEnLote, conSufijo } from '../imagen-ajuste'
import { ajustarImagen } from '../imagen-canvas'
import type { QueDice, Renglon, RevisionDeDescarga } from '../revision-descarga'
import { useAvisar, useDespacho, useMedios, useTextos } from './contexto'
import { BotonIr, Nivel } from './Problemas'

/** Cuantos nombres de imagen se escriben antes de cortar la lista. */
const MAX_NOMBRES = 6
const cortar = (nombres: readonly string[]): string => nombres.slice(0, MAX_NOMBRES).join(', ') + (nombres.length > MAX_NOMBRES ? '…' : '')

type Lote = Extract<QueDice, { de: 'lote' }>

/**
 * Arregla de una vez lo que tiene una sola respuesta correcta: reducir lo que se
 * pasa de grande o de pesado y dejarlo en sRGB. Lo que se arregla RECORTANDO no
 * entra: en lote cortaria cabezas (ver `ARREGLABLES_EN_LOTE`).
 */
function BotonLote({ lote }: { lote: Lote }) {
  const ui = useTextos()
  const t = ui.descargar.revision.lote
  const despachar = useDespacho()
  const avisar = useAvisar()
  const { repo, imagenes, subir } = useMedios()
  const [ocupado, setOcupado] = useState(false)

  const arreglar = async (): Promise<void> => {
    if (!repo || ocupado) return
    setOcupado(true)
    let hechas = 0
    const vuelta: Accion[] = []
    try {
      for (const id of lote.imagenes) {
        const imagen = imagenes.get(id)
        const origen = imagen ? repo.blob(id) : undefined
        if (!imagen || !origen) continue
        try {
          const salida = await ajustarImagen(origen, ajusteEnLote(imagen))
          const [nueva] = await subir([new File([salida.blob], conSufijo(imagen.nombreOriginal, salida.tipo), { type: salida.blob.type })])
          if (!nueva) continue
          despachar({ tipo: 'sustituirImagen', viejo: id, nuevo: nueva.id })
          vuelta.push({ tipo: 'sustituirImagen', viejo: nueva.id, nuevo: id })
          hechas++
        } catch {
          // Una imagen que este navegador no sabe codificar no para a las
          // demas: se queda como estaba y sigue saliendo en la revision.
        }
      }
      if (lote.comprimir) {
        despachar({ tipo: 'entregaKindle', cambios: { comprimir: true }, ahora: Date.now() })
        vuelta.push({ tipo: 'entregaKindle', cambios: { comprimir: false }, ahora: Date.now() })
      }
      // Lo que se diga tiene que ser lo que de verdad paso.
      const dicho = [hechas > 0 ? t.hecho(hechas) : '', lote.comprimir ? t.comprimidas : ''].filter(Boolean).join(' ')
      avisar(dicho || t.nada, vuelta.length > 0 ? { deshacer: vuelta } : {})
    } finally {
      setOcupado(false)
    }
  }

  return (
    <button type="button" className="boton-secundario" disabled={ocupado || !repo} onClick={() => void arreglar()}>
      {ocupado ? t.arreglando : lote.imagenes.length === 0 ? t.comprimir : lote.imagenes.length === 1 ? t.arreglarUna : t.arreglarVarias}
    </button>
  )
}

/** Lo que dice un renglon: que pasa y que hacer. */
function useDicho(): (r: Renglon) => { titulo: string; consejo: string } {
  const ui = useTextos()
  const t = ui.descargar.revision
  return ({ dice, n }) => {
    switch (dice.de) {
      case 'problema': {
        const varios: Partial<Record<typeof dice.clave, (n: number) => string>> = t.varios
        return { titulo: (n > 1 && varios[dice.clave]?.(n)) || ui.problemas[dice.clave], consejo: '' }
      }
      case 'grupo': {
        const g: { titulo: string; consejo: string; uno?: { titulo: string; consejo?: string } } = ui.grupos[dice.clave]
        return n === 1 && g.uno ? { consejo: '', ...g.uno } : g
      }
      case 'lote':
        // Ninguna que reducir: solo pesan, y lo arregla el JPEG de Kindle.
        return { titulo: n > 0 ? t.lote.titulo(n) : (dice.motivos[0]?.nombres.length === 1 ? ui.grupos.peso.uno : ui.grupos.peso).titulo, consejo: '' }
      case 'perdida':
        return { titulo: dice.perdida.que, consejo: `${dice.perdida.porque} ${dice.perdida.sugerencia}` }
      case 'motor':
        return { titulo: dice.mensaje, consejo: '' }
      case 'identidad':
        return { titulo: t.identidad, consejo: ui.datos.identidad(dice.antes.titulo, dice.antes.autor) }
      case 'sinFuentes':
        return { titulo: t.sinFuentes, consejo: '' }
      case 'portadaSinTexto':
        return { titulo: t.portadaSinTexto, consejo: '' }
    }
  }
}

/** Por que, y a cuales. Si a todas les pasa lo mismo, sus nombres se dicen una vez. */
function Motivos({ lote }: { lote: Lote }) {
  const ui = useTextos()
  const nombres = lote.motivos.map((m) => cortar(m.nombres))
  const iguales = nombres.every((x) => x === nombres[0])
  const reducir = lote.imagenes.length > 0
  return (
    <ul className="motivos ayuda">
      {iguales && <li>{nombres[0]}</li>}
      {/* Si solo pesan, el porque ya es el titulo del renglon. */}
      {reducir &&
        lote.motivos.map((m, i) => {
          const g: { titulo: string; uno?: { titulo: string } } = ui.grupos[m.clave]
          const titulo = m.nombres.length === 1 && g.uno ? g.uno.titulo : g.titulo
          return <li key={m.clave}>{iguales ? titulo : `${titulo} · ${nombres[i]}`}</li>
        })}
      {reducir && lote.comprimir && <li>{ui.descargar.revision.lote.tambienKindle}</li>}
    </ul>
  )
}

function UnRenglon({ r }: { r: Renglon }) {
  const ui = useTextos()
  const t = ui.descargar.revision
  const dicho = useDicho()
  const [abierto, setAbierto] = useState(false)
  const { titulo, consejo } = dicho(r)
  const { dice, sitios } = r
  const [unico] = sitios
  // La tienda solo si el titulo no la nombra ya.
  const tienda = r.solo && !titulo.includes(ui.tiendas[r.solo]) ? ui.tiendas[r.solo] : null
  const detalle = [sitios.length === 1 ? unico?.que : '', consejo].filter(Boolean).join('. ')

  return (
    <li>
      <div className="revision-texto">
        <p>
          <strong>{titulo}</strong> {r.impide && <Nivel nivel="bloquea" />}
          {tienda && <span className="solo-tienda">{t.soloEn(tienda)}</span>}
        </p>
        {detalle && <p className="ayuda">{detalle}</p>}
        {dice.de === 'lote' && <Motivos lote={dice} />}
        {abierto && (
          <ul className="sitios">
            {sitios.map((s, i) => (
              <li key={i}>
                <span>{s.que}</span>
                {s.ir && <BotonIr ir={s.ir} {...(s.que ? { sitio: s.que } : {})} />}
              </li>
            ))}
          </ul>
        )}
      </div>
      {dice.de === 'lote' && <BotonLote lote={dice} />}
      {sitios.length === 1 && unico?.ir && <BotonIr ir={unico.ir} {...(unico.que ? { sitio: unico.que } : {})} />}
      {sitios.length > 1 && (
        <button type="button" className="boton-secundario" aria-expanded={abierto} aria-label={`${abierto ? t.ocultar : t.ver(sitios.length)}: ${titulo}`} onClick={() => setAbierto(!abierto)}>
          {abierto ? t.ocultar : t.ver(sitios.length)}
        </button>
      )}
    </li>
  )
}

/** Uno de los dos montones. El titulo dice el nivel con palabras, no solo con el color. */
export function Monton({ cual, renglones }: { cual: keyof RevisionDeDescarga; renglones: readonly Renglon[] }) {
  const ui = useTextos()
  if (renglones.length === 0) return null
  return (
    <div className={`monton monton-${cual}`}>
      <h3>
        {ui.descargar.revision[cual]} · {renglones.length}
      </h3>
      <ul className="revision">
        {renglones.map((r, i) => (
          <UnRenglon key={`${r.dice.de}-${'clave' in r.dice ? r.dice.clave : i}`} r={r} />
        ))}
      </ul>
    </div>
  )
}

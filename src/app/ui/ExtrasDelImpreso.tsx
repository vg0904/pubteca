import type { ConfigImpreso, ExtraImpreso } from '../../core/impreso/config'
import { extrasDelImpreso } from '../impreso/preparar'
import { textoDeTramos, type Extra, type Proyecto } from '../modelo'
import { useTextos } from './contexto'

type Ui = ReturnType<typeof useTextos>

/** El nombre de un extra para el autor: su titulo, o lo que es. */
function nombreDeExtra(x: Extra, ui: Ui): string {
  if (x.tipo === 'dedicatoria') return ui.impreso.lleva.dedicatoria
  if (x.tipo === 'epigrafe') return ui.impreso.lleva.epigrafe
  return textoDeTramos(x.titulo) || x.nombreArchivo || ui.impreso.plan.clases.extra
}

/** Las paginas extra del impreso: si van, antes o despues, y su orden. */
export function ExtrasDelImpreso({ p, cambiar }: { p: Proyecto; cambiar: (x: Partial<ConfigImpreso>) => void }) {
  const ui = useTextos()
  const t = ui.impreso.lleva
  const orden = extrasDelImpreso(p)
  const porId = new Map(p.extras.map((x) => [x.id, x]))
  if (orden.length === 0) return <p className="ayuda">{t.sinExtras}</p>
  const poner = (nuevo: readonly ExtraImpreso[]): void => cambiar({ extras: nuevo })
  const mover = (i: number, delta: -1 | 1): void => {
    const j = i + delta
    const a = orden[i]
    const b = orden[j]
    if (!a || !b || a.donde !== b.donde) return
    const n = [...orden]
    n[i] = b
    n[j] = a
    poner(n)
  }
  return (
    <ol className="extras-impreso">
      {orden.map((e, i) => {
        const x = porId.get(e.id)
        if (!x) return null
        const nombre = nombreDeExtra(x, ui)
        return (
          <li key={e.id} className={e.incluir ? '' : 'fuera'}>
            <label className="casilla">
              <input type="checkbox" checked={e.incluir} onChange={(ev) => poner(orden.map((y) => (y.id === e.id ? { ...y, incluir: ev.target.checked } : y)))} />
              <strong>{nombre}</strong>
            </label>
            <select
              aria-label={`${nombre}: ${t.antes} / ${t.despues}`}
              value={e.donde}
              disabled={!e.incluir}
              onChange={(ev) => {
                const donde = ev.target.value === 'final' ? 'final' : 'inicio'
                // Al cambiar de grupo va al final del nuevo: ordenDeExtras pone las de inicio delante.
                poner([...orden.filter((y) => y.id !== e.id), { ...e, donde }])
              }}
            >
              <option value="inicio">{t.antes}</option>
              <option value="final">{t.despues}</option>
            </select>
            <span className="mover">
              <button type="button" className="boton-icono" aria-label={`${t.subir}: ${nombre}`} title={t.subir} disabled={orden[i - 1]?.donde !== e.donde} onClick={() => mover(i, -1)}>
                ↑
              </button>
              <button type="button" className="boton-icono" aria-label={`${t.bajar}: ${nombre}`} title={t.bajar} disabled={orden[i + 1]?.donde !== e.donde} onClick={() => mover(i, 1)}>
                ↓
              </button>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

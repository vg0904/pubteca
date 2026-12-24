/** Los campos de «Libro impreso» y «Cubierta»: elegir entre pocos, un deslizador, un numero en milimetros. */
import { useId, useState, type ReactNode } from 'react'
import { RANGOS } from '../../core/impreso/config'

/**
 * Elegir uno entre dos o tres, a la vista y con el dedo. Son radios de verdad:
 * las flechas recorren el grupo, y lo elegido se dice con el borde y la negrita,
 * no solo con el color.
 */
export function Elegir<T extends string>({
  leyenda,
  valor,
  opciones,
  alCambiar,
  ayuda,
}: {
  leyenda: string
  valor: T
  opciones: readonly { readonly valor: T; readonly etiqueta: string; readonly desactivada?: boolean }[]
  alCambiar: (v: T) => void
  ayuda?: ReactNode
}) {
  const id = useId()
  return (
    <fieldset className="elegir" {...(ayuda ? { 'aria-describedby': `${id}-a` } : {})}>
      <legend>{leyenda}</legend>
      <div className="elegir-opciones">
        {opciones.map((o) => (
          <label key={o.valor}>
            <input type="radio" name={id} checked={valor === o.valor} disabled={o.desactivada ?? false} onChange={() => alCambiar(o.valor)} />
            <span>{o.etiqueta}</span>
          </label>
        ))}
      </div>
      {ayuda && (
        <p className="ayuda" id={`${id}-a`}>
          {ayuda}
        </p>
      )}
    </fieldset>
  )
}

/** Un grupo de radios con su leyenda y, si la hay, su frase. */
export function Opciones<T extends string>({ leyenda, valor, opciones, alCambiar, ayuda }: { leyenda: string; valor: T; opciones: readonly (readonly [T, string])[]; alCambiar: (v: T) => void; ayuda?: string }) {
  // Con nombre: las flechas recorren el grupo, como en cualquier formulario.
  const nombre = useId()
  return (
    <fieldset className="grupo-opciones">
      <legend>{leyenda}</legend>
      {opciones.map(([v, etiqueta]) => (
        <label key={v} className="casilla">
          <input type="radio" name={nombre} checked={valor === v} onChange={() => alCambiar(v)} />
          {etiqueta}
        </label>
      ))}
      {ayuda && <p className="ayuda">{ayuda}</p>}
    </fieldset>
  )
}

/** Una casilla con su frase debajo. */
export function Casilla({ marcada, alCambiar, ayuda, children }: { marcada: boolean; alCambiar: (v: boolean) => void; ayuda?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div className="casilla-con-ayuda">
      <label className="casilla">
        <input type="checkbox" checked={marcada} onChange={(e) => alCambiar(e.target.checked)} {...(ayuda ? { 'aria-describedby': id } : {})} />
        {children}
      </label>
      {ayuda && (
        <p className="ayuda" id={id}>
          {ayuda}
        </p>
      )}
    </div>
  )
}

/** Un deslizador con su valor escrito al lado. */
export function Deslizador({ etiqueta, valor, texto, min, max, paso, alCambiar, ayuda }: { etiqueta: string; valor: number; texto: string; min: number; max: number; paso: number; alCambiar: (v: number) => void; ayuda: string }) {
  return (
    <label className="campo deslizador">
      <span>
        {etiqueta} <output>{texto}</output>
      </span>
      {/* Con nombre propio: un <label> nombra al PRIMER campo que lleva dentro, y
          <output> cuenta como campo, asi que el deslizador se quedaba sin el. */}
      <input type="range" aria-label={etiqueta} aria-valuetext={texto} min={min} max={max} step={paso} value={valor} onChange={(e) => alCambiar(Number(e.target.value))} />
      <small>{ayuda}</small>
    </label>
  )
}

/** Un numero en milimetros. Lo vacio o lo que no es numero no se manda. */
export function Milimetros({ etiqueta, valor, alCambiar, min = RANGOS.margen.min, max = RANGOS.margen.max }: { etiqueta: string; valor: number; alCambiar: (v: number) => void; min?: number; max?: number }) {
  const [texto, setTexto] = useState(String(valor))
  const [de, setDe] = useState(valor)
  // Si el valor cambia desde fuera (deshacer, otro estilo), el campo lo sigue.
  if (de !== valor) {
    setDe(valor)
    setTexto(String(valor))
  }
  return (
    <label className="campo milimetros">
      <span>{etiqueta}</span>
      <span className="numero-con-unidad">
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={0.5}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value)
            const v = Number(e.target.value.replace(',', '.'))
            if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) alCambiar(v)
          }}
          onBlur={() => setTexto(String(valor))}
        />
        <span>mm</span>
      </span>
    </label>
  )
}

/**
 * Un valor con su deslizador y su numero escrito, para afinar: lo que se
 * escribe fuera de rango, o lo que no es numero, no se manda (y al salir del
 * campo vuelve el valor de verdad). Si el valor cambia desde fuera (deshacer,
 * arrastrar), el campo lo sigue.
 */
export function NumeroConDeslizador({ etiqueta, valor, min, max, paso, unidad, desactivado = false, alCambiar }: { etiqueta: string; valor: number; min: number; max: number; paso: number; unidad: string; desactivado?: boolean; alCambiar: (v: number) => void }) {
  const [texto, setTexto] = useState(String(valor))
  const [de, setDe] = useState(valor)
  if (de !== valor) {
    setDe(valor)
    setTexto(String(valor))
  }
  const id = useId()
  return (
    <div className="campo-numero">
      <label htmlFor={id}>{etiqueta}</label>
      <input type="range" min={min} max={max} step={paso} value={valor} disabled={desactivado} aria-label={etiqueta} onChange={(e) => alCambiar(Number(e.target.value))} />
      <span className="numero-con-unidad">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={paso}
          value={texto}
          disabled={desactivado}
          onChange={(e) => {
            setTexto(e.target.value)
            const v = Number(e.target.value.replace(',', '.'))
            if (e.target.value.trim() !== '' && Number.isFinite(v) && v >= min && v <= max) alCambiar(v)
          }}
          onBlur={() => setTexto(String(valor))}
        />
        <span aria-hidden="true">{unidad}</span>
      </span>
    </div>
  )
}

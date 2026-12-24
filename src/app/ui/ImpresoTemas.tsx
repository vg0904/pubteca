/** Lo que hay dentro de cada tema de «Más opciones» en «Libro impreso». */
import { RANGOS, interlineaDe, type ConfigImpreso, type Margenes } from '../../core/impreso/config'
import { FAMILIAS, familia } from '../../core/impreso/familias'
import type { Impreso } from '../../core/impreso/plan'
import type { ParaPintar } from '../impreso/lienzo'
import { extrasDelImpreso } from '../impreso/preparar'
import { TEMAS_IMPRESO, temasCambiados, volverATema, type TemaImpreso } from '../impreso/temas'
import type { Proyecto } from '../modelo'
import { Casilla, Deslizador, Milimetros, Opciones } from './Campos'
import { useTextos } from './contexto'
import { ExtrasDelImpreso } from './ExtrasDelImpreso'
import type { Tema } from './mas'
import { AsiQueda } from './PlanDePaginas'

type Ui = ReturnType<typeof useTextos>
type Cambiar = (x: Partial<ConfigImpreso>) => void

/** Lo que tiene puesto cada tema, en una linea. */
function valorDe(tema: TemaImpreso, p: Proyecto, c: ConfigImpreso, ui: Ui): string {
  const t = ui.impreso.mas.valores
  const f = ui.formato.decimal
  switch (tema) {
    case 'letra':
      return t.letra(familia(c.fuente).nombre, f(c.cuerpo))
    case 'margenes':
      return t.margenes(f(c.margenes.interior), f(c.margenes.exterior), f(c.margenes.superior), f(c.margenes.inferior))
    case 'capitulos':
      return c.capituloEnImpar ? t.capitulos.derecha : t.capitulos.seguidos
    case 'numeros':
      return `${t.numeros[c.folio]}, ${t.cabeceras[c.cabecera]}`
    case 'paginas': {
      const extras = extrasDelImpreso(p).filter((e) => e.incluir).length
      const lista = [t.paginas.portada, t.paginas.creditos, ...(c.indice ? [t.paginas.indice] : []), ...(extras > 0 ? [t.paginas.extras(extras)] : []), ...(c.colofon ? [t.paginas.colofon] : [])]
      const dicho = ui.formato.lista(lista)
      return dicho.charAt(0).toLocaleUpperCase() + dicho.slice(1)
    }
  }
}

export function useTemas({ p, c, cambiar, impreso, pintar }: { p: Proyecto; c: ConfigImpreso; cambiar: Cambiar; impreso: Impreso | null; pintar: ParaPintar | null }): readonly Tema<TemaImpreso>[] {
  const ui = useTextos()
  const t = ui.impreso
  const f = ui.formato.decimal
  const cambiados = temasCambiados(p)
  const margen = (lado: keyof Margenes, v: number): void => cambiar({ margenes: { ...c.margenes, [lado]: v } })
  const aColor = c.tinta !== 'negro'

  const cuerpos: Record<TemaImpreso, () => React.ReactNode> = {
    letra: () => (
      <>
        <label className="campo">
          <span>{t.letra.fuente}</span>
          <select value={c.fuente} onChange={(e) => cambiar({ fuente: e.target.value })}>
            {FAMILIAS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
          <small>{t.letra.fuenteAyuda}</small>
        </label>
        {impreso && <AsiQueda impreso={impreso} pintar={pintar} />}
        <Deslizador etiqueta={t.letra.cuerpo} valor={c.cuerpo} texto={t.letra.puntos(f(c.cuerpo))} min={8} max={14} paso={RANGOS.cuerpo.paso} alCambiar={(cuerpo) => cambiar({ cuerpo })} ayuda={t.letra.cuerpoAyuda} />
        <Deslizador
          etiqueta={t.letra.interlineado}
          valor={c.interlineado}
          texto={t.letra.porcentaje(c.interlineado, f(interlineaDe(c)))}
          min={115}
          max={160}
          paso={1}
          alCambiar={(interlineado) => cambiar({ interlineado })}
          ayuda={t.letra.interlineadoAyuda}
        />
        <Deslizador etiqueta={t.letra.sangria} valor={c.sangria} texto={t.letra.em(f(c.sangria))} min={0} max={RANGOS.sangria.max} paso={RANGOS.sangria.paso} alCambiar={(sangria) => cambiar({ sangria })} ayuda={t.letra.sangriaAyuda} />
        <Opciones
          leyenda={t.letra.alineacion}
          valor={c.alineacion}
          opciones={[
            ['justificado', t.letra.justificado],
            ['bandera', t.letra.bandera],
          ]}
          alCambiar={(alineacion) => cambiar({ alineacion })}
        />
      </>
    ),
    margenes: () => (
      <>
        <div className="rejilla-margenes">
          {(['interior', 'exterior', 'superior', 'inferior'] as const).map((lado) => (
            <Milimetros key={lado} etiqueta={t.margenes[lado]} valor={c.margenes[lado]} alCambiar={(v) => margen(lado, v)} />
          ))}
        </div>
        <p className="ayuda">
          {t.margenes.ayuda} {impreso && impreso.medianilMinimo > 0 && t.margenes.medianil(f(impreso.medianilMinimo), impreso.paginas.length)}
        </p>
        {impreso && <AsiQueda impreso={impreso} pintar={pintar} />}
      </>
    ),
    capitulos: () => (
      <>
        <Casilla marcada={c.capituloEnImpar} alCambiar={(capituloEnImpar) => cambiar({ capituloEnImpar })} ayuda={t.capitulos.imparAyuda}>
          {t.capitulos.impar}
        </Casilla>
        <Opciones
          leyenda={t.capitulos.caida}
          valor={c.caida}
          opciones={[
            ['alta', t.capitulos.alta],
            ['media', t.capitulos.media],
            ['baja', t.capitulos.baja],
          ]}
          alCambiar={(caida) => cambiar({ caida })}
        />
        <Opciones
          leyenda={t.capitulos.escena}
          valor={c.escena}
          opciones={[
            ['adorno', t.capitulos.adorno(p.datos.separadorDeEscena || '* * *')],
            ['blanco', t.capitulos.blanco],
          ]}
          alCambiar={(escena) => cambiar({ escena })}
          ayuda={t.capitulos.escenaAyuda}
        />
      </>
    ),
    numeros: () => (
      <>
        <Opciones
          leyenda={t.numeros.cabecera}
          valor={c.cabecera}
          opciones={[
            ['titulo', t.numeros.cabeceraTitulo],
            ['autor', t.numeros.cabeceraAutor],
            ['ninguna', t.numeros.cabeceraNinguna],
          ]}
          alCambiar={(cabecera) => cambiar({ cabecera })}
          ayuda={t.numeros.cabeceraAyuda}
        />
        <Opciones
          leyenda={t.numeros.folio}
          valor={c.folio}
          opciones={[
            ['arriba', t.numeros.arriba],
            ['abajo', t.numeros.abajo],
          ]}
          alCambiar={(folio) => cambiar({ folio })}
        />
        <Opciones
          leyenda={t.numeros.preliminares}
          valor={c.preliminares}
          opciones={[
            ['sin', t.numeros.sin],
            ['romanos', t.numeros.romanos],
          ]}
          alCambiar={(preliminares) => cambiar({ preliminares })}
        />
      </>
    ),
    paginas: () => (
      <>
        <p className="ayuda">{t.lleva.ayuda}</p>
        <Casilla marcada={c.anteportada} alCambiar={(anteportada) => cambiar({ anteportada })} ayuda={t.lleva.anteportadaAyuda}>
          {t.lleva.anteportada}
        </Casilla>
        <Casilla marcada={c.indice} alCambiar={(indice) => cambiar({ indice })}>
          {t.lleva.indice}
        </Casilla>
        <Casilla marcada={c.colofon} alCambiar={(colofon) => cambiar({ colofon })} ayuda={t.lleva.colofonAyuda}>
          {t.lleva.colofon}
        </Casilla>
        <h4>{t.lleva.extras}</h4>
        {p.extras.length > 0 && <p className="ayuda">{t.lleva.extrasAyuda}</p>}
        <ExtrasDelImpreso p={p} cambiar={cambiar} />
        {p.laminas.length > 0 && (
          <Opciones
            leyenda={t.lleva.laminas(p.laminas.length)}
            valor={c.laminas}
            opciones={[
              ['grises', aColor ? t.lleva.aColor : t.lleva.enGrises],
              ['omitir', t.lleva.omitir],
            ]}
            alCambiar={(laminas) => cambiar({ laminas })}
            {...(aColor ? {} : { ayuda: t.lleva.laminasAyuda })}
          />
        )}
      </>
    ),
  }

  return TEMAS_IMPRESO.map((id) => ({ id, titulo: t.mas.temas[id], valor: valorDe(id, p, c, ui), cambiado: cambiados.includes(id), cuerpo: cuerpos[id], alVolver: () => cambiar(volverATema(p, id)) }))
}

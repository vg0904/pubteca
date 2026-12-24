/**
 * Ajustar UNA imagen: que trozo se ve y a que tamano sale.
 *
 * Es la parte del ajuste que no necesita navegador, asi que vive aqui y se
 * prueba en node. El lienzo solo decodifica y vuelve a codificar; TODO lo que
 * se decide (el encuadre, el tamano que se recomienda, el peso que va a tener)
 * esta en funciones puras, igual que en `subir.ts` con el logo blanco.
 *
 * Por que hace falta: la queja real del autor es que una imagen de Procreate
 * llega a 4000 x 4000 px y 12 MB, y el aviso de «redúcela» le manda a otro
 * programa. Esto lo hace aqui. Y las PROPORCIONES no son un capricho: una
 * ilustracion que no es 2:3 sale con franjas vacias en la pantalla del lector,
 * que es alta y estrecha, pero 2:3 no vale para todo (un mapa es horizontal),
 * asi que se ofrecen varias y se recomienda una.
 */
import { MAX_PIXELES, MIN_ALTO, MIN_ANCHO } from '../core/imagen-validacion'
import type { ClaveGrupo } from './avisos'

/**
 * Las proporciones que se ofrecen.
 *
 * `original` conserva la de la imagen; el resto se nombran ancho:alto.
 *
 * NO hay un encuadre «a mano» con tiradores: el marco se elige con una
 * proporcion y un zoom, y se arrastra para moverlo. Con tiradores el autor
 * puede dejar una proporcion cualquiera sin darse cuenta, que es justo el
 * problema que esto viene a resolver.
 */
export type ClaveAspecto = '2:3' | '3:4' | '1:1' | '3:2' | '4:3' | 'original'

export const ASPECTOS: readonly ClaveAspecto[] = ['2:3', '3:4', '1:1', '3:2', '4:3', 'original']

/** La que se recomienda: es la que mejor cabe en la pantalla de un lector. */
export const ASPECTO_RECOMENDADO: ClaveAspecto = '2:3'

const RAZONES: Readonly<Partial<Record<ClaveAspecto, number>>> = {
  '2:3': 2 / 3,
  '3:4': 3 / 4,
  '1:1': 1,
  '3:2': 3 / 2,
  '4:3': 4 / 3,
}

/**
 * Ancho / alto de una proporcion, o `null` si no fija ninguna.
 *
 * `original` necesita las medidas de la imagen; `libre` no fija nada.
 */
export function razonDe(clave: ClaveAspecto, ancho: number, alto: number): number | null {
  if (clave === 'original') return alto > 0 ? ancho / alto : null
  return RAZONES[clave] ?? null
}

/**
 * Los avisos que ESTE cuadro puede arreglar de verdad.
 *
 * La lista es corta a proposito. Pasar una imagen por el lienzo la reduce
 * (`pixeles`, `peso`), la recorta a otra proporcion (`proporcion`,
 * `horizontal`), la aplana sobre blanco si sale en JPEG (`transparencia`) y la
 * deja en sRGB, porque el lienzo descarta el perfil al decodificar (`p3`,
 * `cmyk`).
 *
 * Lo que NO esta aqui es lo que el cuadro no puede arreglar aunque lo parezca:
 * una imagen pequena (`resolucion`, `portadaLadoCorto`, `portadaBaja`) no se
 * arregla agrandandola — no hay detalle que inventar, solo se emborrona —, y
 * un logo con el fondo pintado (`logoOpaco`) no recupera la transparencia.
 * Ofrecer «Arreglar» ahi seria mentirle al autor.
 */
export const ARREGLABLES: readonly ClaveGrupo[] = [
  'pixeles',
  'peso',
  'proporcion',
  'horizontal',
  'transparencia',
  'p3',
  'cmyk',
]

export const arreglable = (clave: ClaveGrupo): boolean => ARREGLABLES.includes(clave)

/**
 * Los avisos que el arreglo EN LOTE puede quitar sin tocar el dibujo.
 *
 * Mas corta que `ARREGLABLES`, y a proposito: en lote se arreglan treinta
 * imagenes sin que el autor mire ninguna, asi que solo puede hacer lo que no
 * tiene vuelta de hoja. Reducir una imagen que se pasa del tope, o que pesa de
 * mas, es una sola respuesta correcta; volverla a codificar la deja en sRGB de
 * paso (`p3`, `cmyk`).
 *
 * Lo que NO entra aunque `ARREGLABLES` lo tenga:
 *
 * - `proporcion` y `horizontal` se arreglan RECORTANDO, y recortar es elegir
 *   que parte del dibujo se pierde. Eso lo decide el autor, imagen por imagen,
 *   mirandola. En lote cortaria cabezas.
 * - `transparencia` se arregla aplanando sobre un fondo, y el fondo de un
 *   dibujo no tiene por que ser blanco. Para Kindle se resuelve solo con
 *   «Comprimirlas en JPEG», que es lo que Kindle hace de todos modos.
 */
export const ARREGLABLES_EN_LOTE: readonly ClaveGrupo[] = ['pixeles', 'peso', 'p3', 'cmyk']

export const arreglableEnLote = (clave: ClaveGrupo): boolean => ARREGLABLES_EN_LOTE.includes(clave)

/**
 * Con que proporcion se abre el cuadro.
 *
 * Con la de la imagen, salvo que se venga a arreglar justo la proporcion. Antes
 * se abria siempre en 2:3: al autor se le decia «demasiado grande», pulsaba
 * «Arreglar», aceptaba lo que venia puesto y perdia un trozo del dibujo que
 * nadie le habia dicho que se iba a recortar.
 */
export function aspectoInicial(clave?: ClaveGrupo): ClaveAspecto {
  return clave === 'proporcion' || clave === 'horizontal' ? ASPECTO_RECOMENDADO : 'original'
}

/**
 * Los avisos que la version de Kindle contesta sola, sin tocar la imagen: al
 * comprimirla en JPEG pesa menos y lo transparente sale blanco, que es lo que
 * Kindle hace de todos modos.
 */
export const seArreglaEnKindle = (clave: ClaveGrupo): boolean => clave === 'peso' || clave === 'transparencia'

export type Formato = 'png' | 'jpeg'

/** Un trozo de la imagen, en pixeles de la imagen original. */
export interface Recorte {
  readonly x: number
  readonly y: number
  readonly ancho: number
  readonly alto: number
}

/** El recorte que lo coge todo. */
export function recorteCompleto(ancho: number, alto: number): Recorte {
  return { x: 0, y: 0, ancho, alto }
}

/**
 * El recorte mas grande con esa proporcion, centrado.
 *
 * Centrado y no arriba porque en una ilustracion de libro lo que importa esta
 * casi siempre en el medio; el autor lo mueve si no.
 */
export function recorteCentrado(ancho: number, alto: number, clave: ClaveAspecto): Recorte {
  const razon = razonDe(clave, ancho, alto)
  if (razon === null || ancho <= 0 || alto <= 0) return recorteCompleto(ancho, alto)
  // El lado que sobra es el que se recorta.
  let w = ancho
  let h = Math.round(ancho / razon)
  if (h > alto) {
    h = alto
    w = Math.round(alto * razon)
  }
  return {
    x: Math.round((ancho - w) / 2),
    y: Math.round((alto - h) / 2),
    ancho: Math.min(w, ancho),
    alto: Math.min(h, alto),
  }
}

/**
 * Cuanto del dibujo se queda fuera, en tanto por ciento de cada lado. Un
 * recorte pequeño cuenta como 1 %: decir «0 %» seria decir que no se recorta.
 */
export function recortado(r: Recorte, ancho: number, alto: number): { ancho: number; alto: number } {
  const fuera = (dentro: number, total: number): number =>
    dentro >= total || total <= 0 ? 0 : Math.max(1, Math.round((1 - dentro / total) * 100))
  return { ancho: fuera(r.ancho, ancho), alto: fuera(r.alto, alto) }
}

/** El centro de un recorte, en pixeles de la imagen. */
export function centroDe(r: Recorte): { x: number; y: number } {
  return { x: r.x + r.ancho / 2, y: r.y + r.alto / 2 }
}

/** Cuanto se puede acercar el marco. 1 es «lo mas grande que cabe». */
export const ZOOM_MINIMO = 1
export const ZOOM_MAXIMO = 4

/**
 * El marco: la proporcion elegida, al zoom pedido y alrededor de ese centro.
 *
 * Es lo que se recalcula cada vez que el autor cambia de proporcion o mueve el
 * zoom, y conserva el centro a proposito: si ya habia encuadrado la cara del
 * personaje, cambiar de 2:3 a 3:4 no se la quita de en medio.
 */
export function recorteDesde(
  ancho: number,
  alto: number,
  clave: ClaveAspecto,
  zoom: number,
  centro: { x: number; y: number },
): Recorte {
  const base = recorteCentrado(ancho, alto, clave)
  const z = Math.max(ZOOM_MINIMO, Math.min(ZOOM_MAXIMO, zoom))
  const w = Math.max(1, Math.min(ancho, Math.round(base.ancho / z)))
  const h = Math.max(1, Math.min(alto, Math.round(base.alto / z)))
  return {
    x: Math.max(0, Math.min(ancho - w, Math.round(centro.x - w / 2))),
    y: Math.max(0, Math.min(alto - h, Math.round(centro.y - h / 2))),
    ancho: w,
    alto: h,
  }
}

/** Mueve el recorte sin dejarlo salir de la imagen. */
export function moverRecorte(r: Recorte, dx: number, dy: number, ancho: number, alto: number): Recorte {
  return {
    ...r,
    x: Math.max(0, Math.min(ancho - r.ancho, Math.round(r.x + dx))),
    y: Math.max(0, Math.min(alto - r.alto, Math.round(r.y + dy))),
  }
}

/**
 * Escala unas medidas para que no pasen de `maxPixeles`, conservando la
 * proporcion. Nunca sube de tamano.
 */
export function limitarPixeles(
  ancho: number,
  alto: number,
  maxPixeles: number = MAX_PIXELES,
): { ancho: number; alto: number } {
  if (ancho <= 0 || alto <= 0) return { ancho: 0, alto: 0 }
  const pixeles = ancho * alto
  if (pixeles <= maxPixeles) return { ancho, alto }
  const factor = Math.sqrt(maxPixeles / pixeles)
  // Se redondea hacia abajo: con `round` el resultado puede volver a pasarse.
  return { ancho: Math.max(1, Math.floor(ancho * factor)), alto: Math.max(1, Math.floor(alto * factor)) }
}

/** El lado largo al que se apunta: 2400 px es 1600x2400 en 2:3, lo recomendado. */
export const LADO_LARGO_RECOMENDADO = 2400

/**
 * El tamano que se propone para un recorte.
 *
 * La regla es: el lado largo a 2400 px (de ahi sale el 1600 x 2400 que
 * recomienda `imagen-validacion`), NUNCA agrandando mas alla del trozo
 * encuadrado (agrandar no anade detalle, solo peso y borrosidad), y luego por
 * debajo del tope de Apple Books. El tope muerde de verdad: una imagen
 * cuadrada a 2400 x 2400 son 5,76 millones de pixeles y Apple admite 5,6.
 */
export function tamanoRecomendado(r: Recorte): { ancho: number; alto: number } {
  if (r.ancho <= 0 || r.alto <= 0) return { ancho: 0, alto: 0 }
  const largo = Math.max(r.ancho, r.alto)
  const factor = Math.min(1, LADO_LARGO_RECOMENDADO / largo)
  return limitarPixeles(Math.max(1, Math.round(r.ancho * factor)), Math.max(1, Math.round(r.alto * factor)))
}

/**
 * Lo mas pequeño que tiene sentido ofrecer en el deslizador de resolucion.
 *
 * Por debajo de esto la ilustracion se ve mal hasta en un telefono, y el
 * deslizador dejaria de ser una eleccion para ser una trampa. Quien de verdad
 * quiera menos todavia puede escribirlo en los campos de ancho y alto.
 */
export const LADO_LARGO_MINIMO = 400

/** El lado mayor de unas medidas. */
export function ladoLargo(ancho: number, alto: number): number {
  return Math.max(ancho, alto)
}

/**
 * Hasta donde llega el deslizador de resolucion.
 *
 * El tope es el trozo encuadrado, NUNCA mas: pedir mas pixeles de los que hay
 * solo emborrona, y el deslizador no debe poder llegar a un sitio que la
 * propia pantalla marca como error (`reparoDe`). Los campos de ancho y alto
 * siguen admitiendolo, con su aviso, para quien sepa lo que hace.
 */
export function rangoDeResolucion(r: Recorte): { min: number; max: number } {
  const max = Math.max(LADO_LARGO_MINIMO, ladoLargo(r.ancho, r.alto))
  return { min: Math.min(LADO_LARGO_MINIMO, max), max }
}

/**
 * Las medidas que salen de pedir ese lado largo, con la proporcion del
 * recorte y sin pasar del tope de Apple Books.
 */
export function tamanoPorResolucion(r: Recorte, largo: number): { ancho: number; alto: number } {
  if (r.ancho <= 0 || r.alto <= 0) return { ancho: 0, alto: 0 }
  const { min, max } = rangoDeResolucion(r)
  const v = Math.max(min, Math.min(max, Math.round(largo)))
  const lado = r.ancho >= r.alto ? 'ancho' : 'alto'
  const m = conProporcion(r, lado, v)
  return limitarPixeles(m.ancho, m.alto)
}

/** Las medidas con la proporcion del recorte, dado uno de los dos lados. */
export function conProporcion(r: Recorte, lado: 'ancho' | 'alto', valor: number): { ancho: number; alto: number } {
  const v = Math.max(1, Math.round(valor))
  if (r.ancho <= 0 || r.alto <= 0) return { ancho: v, alto: v }
  return lado === 'ancho'
    ? { ancho: v, alto: Math.max(1, Math.round((v * r.alto) / r.ancho)) }
    : { ancho: Math.max(1, Math.round((v * r.ancho) / r.alto)), alto: v }
}

/** Lo que el autor pide: que trozo, a que tamano y en que formato. */
export interface Ajuste {
  readonly recorte: Recorte
  readonly ancho: number
  readonly alto: number
  readonly formato: Formato
  /** 1..100. Solo cuenta en JPEG. */
  readonly calidad: number
  readonly grises: boolean
  /** Si la imagen que sale lleva canal alfa. Ver `necesitaAlfa`. */
  readonly conservarAlfa: boolean
}

/**
 * El ajuste PROPIO que una imagen puede tener para Kindle.
 *
 * Por que esto y no una segunda imagen guardada: el encuadre es una decision
 * de autor y es UNA sola (el dibujo es el mismo en las dos tiendas); lo que de
 * verdad cambia entre tiendas es cuanto puede pesar. Guardando los AJUSTES en
 * vez de un segundo archivo, el almacen sigue teniendo un blob por imagen, la
 * copia (.zip) sigue llevando un archivo por imagen, deshacer sigue siendo un
 * id, y la version de Kindle se sigue codificando al generar, que es donde ya
 * se hacia (ver `entrega.ts`).
 *
 * `ladoLargo` 0 significa «el mismo tamaño que para Apple Books»: asi un
 * ajuste recien creado no encoge nada sin que el autor lo pida.
 */
export interface KindlePropio {
  readonly calidad: number
  readonly grises: boolean
  readonly ladoLargo: number
}

export const KINDLE_PROPIO_POR_DEFECTO: KindlePropio = { calidad: 80, grises: false, ladoLargo: 0 }

/** Si dos ajustes de Kindle son el mismo. `undefined` es «sigue el de todas». */
export function mismoKindle(a: KindlePropio | undefined, b: KindlePropio | undefined): boolean {
  if (!a || !b) return a === b
  return a.calidad === b.calidad && a.grises === b.grises && a.ladoLargo === b.ladoLargo
}

/**
 * Si la imagen que sale tiene que llevar canal alfa.
 *
 * Importa mas de lo que parece. Un lienzo normal escribe SIEMPRE un PNG RGBA,
 * aunque no haya un solo pixel transparente, y el motor avisa de transparencia
 * mirando el tipo de color del PNG, no sus pixeles. Resultado: ajustar una
 * ilustracion opaca para quitarle el aviso de «demasiado grande» le ponia
 * encima un aviso de «tiene transparencia» que era mentira. Pidiendole al
 * lienzo un contexto opaco, el PNG sale RGB — y encima pesa menos.
 *
 * Se decide por el canal del ORIGINAL, no por sus pixeles: un PNG sin canal
 * alfa no puede tener transparencia, y uno que lo tiene se respeta sin mirar,
 * porque equivocarse hacia ese lado aplanaria el logo de un autor contra un
 * fondo blanco. Un JPEG nunca lleva alfa.
 */
export function necesitaAlfa(formato: Formato, origenConAlfa: boolean): boolean {
  return formato === 'png' && origenConAlfa
}

/**
 * El ajuste que aplica el arreglo EN LOTE a una imagen.
 *
 * La imagen ENTERA (no recorta: ver `ARREGLABLES_EN_LOTE`), al tamaño que se
 * recomienda para su propia proporcion, en su mismo formato y conservando el
 * alfa que tuviera. Asi lo unico que cambia es que deja de pasarse de grande,
 * y el dibujo sigue siendo el mismo dibujo.
 */
export function ajusteEnLote(imagen: {
  ancho: number
  alto: number
  tipo: Formato
  alfa?: boolean
}): Ajuste {
  const recorte = recorteCompleto(imagen.ancho, imagen.alto)
  const { ancho, alto } = tamanoRecomendado(recorte)
  return {
    recorte,
    ancho,
    alto,
    formato: imagen.tipo,
    calidad: 85,
    grises: false,
    conservarAlfa: necesitaAlfa(imagen.tipo, imagen.alfa ?? false),
  }
}

/**
 * Si el ajuste deja la imagen tal como estaba. Evita gastar una imagen nueva
 * (y un paso de deshacer) en no hacer nada.
 */
export function sinCambios(a: Ajuste, imagen: { ancho: number; alto: number; tipo: Formato }): boolean {
  return (
    a.recorte.x === 0 &&
    a.recorte.y === 0 &&
    a.recorte.ancho === imagen.ancho &&
    a.recorte.alto === imagen.alto &&
    a.ancho === imagen.ancho &&
    a.alto === imagen.alto &&
    a.formato === imagen.tipo &&
    !a.grises
  )
}

/**
 * Si el arreglo en lote le cambia algo a esta imagen. Una en Display P3 o en CMYK
 * se vuelve a codificar aunque ya mida lo recomendado: es lo que la deja en sRGB.
 * Mirando solo las medidas, el boton prometia arreglarla y se la saltaba.
 */
export function cambiaEnLote(imagen: { ancho: number; alto: number; tipo: Formato; alfa?: boolean; p3?: boolean; cmyk?: boolean }): boolean {
  return imagen.p3 === true || imagen.cmyk === true || !sinCambios(ajusteEnLote(imagen), imagen)
}

/** Lo que hay que decirle al autor antes de aplicar, o null si no hay nada. */
export type ReparoAjuste = 'subira' | 'tope'

export function reparoDe(a: Ajuste): ReparoAjuste | null {
  if (a.ancho * a.alto > MAX_PIXELES) return 'tope'
  // Pedir mas pixeles de los que tiene el trozo encuadrado solo lo emborrona.
  if (a.ancho > a.recorte.ancho || a.alto > a.recorte.alto) return 'subira'
  return null
}

/**
 * El nombre de una imagen ajustada: el del autor, con la extension del formato
 * que sale. Lo lee en la lista de imagenes afectadas de un aviso y en la copia
 * (.zip), asi que tiene que reconocerlo.
 */
export function conSufijo(nombre: string, tipo: Formato): string {
  const base = nombre.replace(/\.(png|jpe?g)$/iu, '')
  return `${base}${tipo === 'png' ? '.png' : '.jpg'}`
}

/** Si el tamano se queda por debajo de lo que se recomienda para una ilustracion. */
export function quedaCorta(ancho: number, alto: number): boolean {
  return ancho < MIN_ANCHO || alto < MIN_ALTO
}

// ---------------------------------------------------------------------------
// Prediccion del peso
// ---------------------------------------------------------------------------

/**
 * Bytes por pixel tipicos. Son una ESTIMACION y se usan solo mientras no haya
 * una medida de verdad: en cuanto se codifica una imagen, `bppMedido` da el
 * numero real de ESTE libro, que depende mucho del dibujo (una acuarela
 * comprime fatal, una linea plana comprime mucho).
 */
export function bppJpeg(calidad: number, grises: boolean): number {
  const q = Math.max(1, Math.min(100, calidad))
  // Crece casi exponencialmente con la calidad: de 0,09 B/px a 40 a 0,55 a 95.
  const bpp = 0.045 * Math.exp(0.0255 * q)
  return grises ? bpp * 0.62 : bpp
}

export function bppPng(grises: boolean): number {
  return grises ? 0.75 : 1.5
}

/** Los bytes por pixel que salieron de verdad, o null sin muestras utiles. */
export function bppMedido(muestras: readonly { bytes: number; pixeles: number }[]): number | null {
  const utiles = muestras.filter((m) => m.pixeles > 0 && m.bytes > 0)
  if (utiles.length === 0) return null
  const bytes = utiles.reduce((n, m) => n + m.bytes, 0)
  const pixeles = utiles.reduce((n, m) => n + m.pixeles, 0)
  return bytes / pixeles
}

/**
 * Lo que van a pesar unas imagenes de ese tamano, en bytes.
 *
 * Es lo que la pantalla de descarga ensena al mover el deslizador: se suman
 * los pixeles de todas y se aplica el mismo bytes/pixel, medido sobre una
 * muestra de este mismo libro.
 *
 * Esto NO sirve para una imagen sola. Una tabla de bytes por pixel se equivoca
 * por mucho con un dibujo concreto, asi que el cuadro de ajustar una imagen la
 * codifica de verdad y mira sus bytes: ahi es una, y cuesta poco.
 */
export function pesoTotalEstimado(
  imagenes: readonly { readonly ancho: number; readonly alto: number }[],
  bpp: number,
): number {
  const pixeles = imagenes.reduce((n, i) => n + Math.max(0, i.ancho) * Math.max(0, i.alto), 0)
  return Math.max(0, Math.round(pixeles * bpp))
}

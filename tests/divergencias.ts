/**
 * EL REGISTRO DE DIVERGENCIAS.
 *
 * Todo sitio donde Pubteca se aparta a proposito de generar_epub.py esta aqui,
 * con su motivo. El oraculo (tests/casos-texto.json) sigue siendo la verdad
 * sobre lo que hace el Python; este archivo dice en que no lo imitamos y por
 * que, y los tests de paridad lo consultan.
 *
 * Si manana alguien se pregunta «¿por que esto no coincide con el script?», la
 * respuesta tiene que estar en este archivo o es un bug.
 */
import type { Tupla } from './oraculo'

export interface DivergenciaValor {
  readonly motivo: string
  readonly python: string
  readonly nuestro: string
}

export interface DivergenciaCapitulo {
  readonly motivo: string
  readonly titulo: string | null
  readonly bloques: Tupla[]
  readonly tramos: Tupla[]
}

const MOTIVO_ESCAPE =
  'Escapar un marcador de BLOQUE no lo desactivaba. El Python clasifica la linea sobre su ' +
  'version desescapada, asi que el marcador se reconocia igual, pero el contenido salia de la ' +
  'linea original y encima quedaba basura impresa. El escritor seguia la documentacion, ' +
  'escapaba, y acababa con una barra invertida o una almohadilla en su libro. Ademas la ' +
  'interfaz grafica NECESITA que el escape funcione: su modelo de bloques se serializa a este ' +
  'dialecto, y un parrafo que empiece por «>», «#» o «* * *» tiene que poder escaparse o se ' +
  'convertiria en otro tipo de bloque al volver a leerlo.'

/** Pares entrada -> salida donde nuestro resultado es distinto a proposito. */
export const VALORES: Record<string, Map<string, DivergenciaValor>> = {
  en_linea: new Map([
    [
      '\\>',
      {
        motivo:
          'El Python escapa el HTML ANTES de buscar los escapes, asi que al llegar a «\\>» el ' +
          'caracter tras la barra ya es «&» (de «&gt;») y no esta en la clase de escapables: la ' +
          'barra se queda VISIBLE en el libro. Guardar los escapes primero lo arregla. Es el ' +
          'unico caso que cambia, porque «>» es el unico caracter que esta a la vez en la clase ' +
          'de escapables y en los que se convierten en entidad HTML.',
        python: '\\&gt;',
        nuestro: '&gt;',
      },
    ],
  ]),
}

/**
 * El CSS: los trozos en que nuestra hoja se aparta de la del Python.
 *
 * Cada entrada es una sustitucion TEXTUAL sobre la hoja del Python. Aplicarlas
 * todas tiene que dar exactamente nuestra hoja: asi el test de paridad sigue
 * demostrando que no nos apartamos en ningun otro sitio, en vez de dejar de
 * comparar el CSS entero en cuanto cambia una regla.
 */
export const CSS_REGLAS: readonly DivergenciaValor[] = [
  {
    motivo:
      'La pagina de ilustracion abria una pagina en blanco detras. La imagen se media con ' +
      'max-height: 95vh, es decir contra la VENTANA, pero la pagina no es la ventana: el lector ' +
      'se reserva sus margenes, y los pone en «em», asi que crecen con el tamaño de letra. Con ' +
      'la letra grande, imagen (95vh) + margenes del lector pasaba del alto de la pagina y el ' +
      'motor de paginado abria una columna mas, que es la pagina en blanco. Medido en un ' +
      'paginador por columnas como el de Apple Books: 22 combinaciones de pantalla, tamaño de ' +
      'letra y proporcion de la imagen daban 2 o 3 paginas; con height: 100% + box-sizing, ' +
      'ninguna. Es inconsistente porque depende de la proporcion de la imagen: cuando el ancho ' +
      'manda, el tope de alto ni se toca. Lo mismo valia para div.portada.',
    python: `/* Páginas de ilustración y portada */
body.pagina-imagen { margin: 0; padding: 0; text-align: center; }
div.ilustracion, div.portada {
  margin: 0; padding: 0; text-align: center; text-indent: 0;
  page-break-inside: avoid; break-inside: avoid;
}
div.ilustracion img, div.portada img {
  display: block; margin: 0 auto;
  width: auto; height: auto;
  max-width: 100%;
  max-height: 100%;
  max-height: 95vh;
}`,
    nuestro: `/* Páginas de ilustración y portada.
   La imagen se mide contra la caja de la PÁGINA, nunca contra «vh»: el alto de
   la ventana no es el de la página. El lector se reserva sus márgenes, y los
   pone en «em», así que crecen con el tamaño de letra; con max-height: 95vh la
   imagen los ignoraba, rebasaba la página y el lector abría una página en
   blanco detrás. box-sizing es lo que hace que ese margen reste en vez de
   sumar: sin él, height: 100% más el relleno del lector vuelve a desbordar. */
body.pagina-imagen {
  margin: 0; padding: 0; text-align: center;
  height: 100%; box-sizing: border-box;
}
div.ilustracion, div.portada {
  margin: 0; padding: 0; text-align: center; text-indent: 0;
  height: 100%; box-sizing: border-box;
  page-break-inside: avoid; break-inside: avoid;
}
div.ilustracion img, div.portada img {
  display: block; margin: 0 auto;
  width: auto; height: auto;
  max-width: 100%;
  max-height: 100%;
}`,
  },
]

/**
 * La hoja del Python con nuestras divergencias aplicadas. Es lo que el CSS de
 * Pubteca tiene que ser, caracter a caracter: el comentario de la regla entra
 * en la sustitucion, para que la comparacion siga siendo exacta.
 */
export function conDivergenciasCss(css: string): string {
  let r = css
  for (const d of CSS_REGLAS) {
    if (!r.includes(d.python)) throw new Error(`La divergencia del CSS ya no encaja: ${d.motivo}`)
    r = r.replace(d.python, d.nuestro)
  }
  return r
}

/** Capitulos del oraculo que ahora se parsean distinto. */
export const CAPITULOS: Map<string, DivergenciaCapitulo> = new Map([
  [
    'escapes',
    {
      motivo: MOTIVO_ESCAPE,
      titulo: 'Capítulo 14: Escapes',
      bloques: [
        ['p', 'Texto con *asteriscos* y [corchetes].'],
        ['p', '&gt; no es verso.'],
      ],
      tramos: [
        [
          'texto',
          [
            '<p class="primero">Texto con *asteriscos* y [corchetes].</p>',
            '<p>&gt; no es verso.</p>',
          ],
        ],
      ],
    },
  ],
  [
    'escapar_verso',
    {
      motivo: MOTIVO_ESCAPE,
      titulo: 'T',
      bloques: [['p', '&gt; cita']],
      tramos: [['texto', ['<p class="primero">&gt; cita</p>']]],
    },
  ],
  [
    'escapar_ilus',
    {
      motivo: MOTIVO_ESCAPE,
      titulo: 'T',
      bloques: [['p', '[ilustración: x | y]']],
      tramos: [['texto', ['<p class="primero">[ilustración: x | y]</p>']]],
    },
  ],
  [
    'escapar_sub',
    {
      motivo: MOTIVO_ESCAPE,
      titulo: 'T',
      bloques: [['p', '# no subtitulo']],
      tramos: [['texto', ['<p class="primero"># no subtitulo</p>']]],
    },
  ],
  [
    'escapar_escena',
    {
      motivo: MOTIVO_ESCAPE,
      titulo: 'T',
      bloques: [['p', '* * *']],
      tramos: [['texto', ['<p class="primero">* * *</p>']]],
    },
  ],
])

/**
 * Las divergencias que no se expresan como un par entrada -> salida del
 * oraculo, sino como comportamiento. Cada una tiene su propio test; esta lista
 * existe para que el registro este completo en un solo sitio.
 */
export const DE_COMPORTAMIENTO = [
  {
    nombre: 'Cap. 3: El bosque',
    motivo:
      'El Python volvia a partir el titulo crudo por el PRIMER separador, que en «Cap. 3» es el ' +
      'punto de la abreviatura, y el titulo salia como «3: El bosque». Ahora se aplica la misma ' +
      'regex al titulo crudo: sale el titulo correcto y se conserva su markdown.',
    donde: 'src/core/libro.ts (capitulos)',
  },
  {
    nombre: 'PNG truncado',
    motivo:
      'struct.unpack(">IIBB", b[16:26]) no comprueba el limite, asi que un PNG copiado a medias ' +
      'lanzaba struct.error sin capturar y el generador abortaba con un traceback: el autor no ' +
      'recibia un libro, recibia un error de Python. Ahora devuelve tipo null y acaba en el ' +
      'mismo mensaje de error que cualquier otro archivo que no es una imagen.',
    donde: 'src/core/imagen-inspeccion.ts',
  },
  {
    nombre: 'Imagenes huerfanas por stem',
    motivo:
      'Se comparaban por stem en minusculas CRUZANDO carpetas, asi que un ilustraciones/logo.png ' +
      'sin marcar quedaba tapado por el portada/logo.png que si entro, y el aviso no salia. El ' +
      'sintoma era la AUSENCIA de un aviso, que es dificilisimo de notar. Ahora se compara por ruta.',
    donde: 'src/core/construir.ts',
  },
  {
    nombre: 'Libro sin capitulos',
    motivo:
      'Sin ningun capitulo con texto, el Python emitia el error y generaba IGUAL un EPUB sin ' +
      'cuerpo que ninguna tienda acepta. Ahora bloquea: mas vale no dar archivo que darlo roto.',
    donde: 'src/core/construir.ts',
  },
  {
    nombre: 'Recurso referenciado y ausente',
    motivo:
      'Comprobacion NUEVA, no la hacia el Python. Al empaquetar se verifica que ninguna pagina ' +
      'incluida referencie un recurso ausente del paquete de su tienda. Pasa si el autor usa la ' +
      'misma imagen como logo y como ilustracion, y en la interfaz grafica sera MAS facil caer ' +
      'en eso porque sera un clic.',
    donde: 'src/core/construir.ts',
  },
  {
    nombre: 'Caracteres que XML no admite',
    motivo:
      'El Python los dejaba pasar, y basta UNO (un U+0001 copiado de un PDF, un NUL, un U+FFFE) ' +
      'para que el XHTML deje de ser XML valido: la tienda rechaza el EPUB. Ahora esc() y ' +
      'enLinea() los quitan. En enLinea va ANTES de poner los centinelas, porque el centinela es ' +
      'un NUL: un «NUL 0 NUL» en el texto restauraba un guardado inexistente y el generador ' +
      'reventaba. Solo cambia la salida si el texto los lleva, y entonces la del Python era invalida.',
    donde: 'src/core/texto.ts (sinNoXml)',
  },
  {
    nombre: 'Textos del libro en su idioma',
    motivo:
      'El Python escribia en español «Indice», «Comienzo», «Portada», «Lamina a color», ' +
      '«Publicado por», «Edicion digital» y el resumen de accesibilidad, fuera cual fuera el ' +
      'idioma del libro, y la interfaz ofrece elegirlo: un libro en ingles salia con lang="en" y ' +
      'esos textos en español. Ahora salen de una tabla por idioma. En español la salida es ' +
      'identica byte a byte, y los golden tests lo fijan.',
    donde: 'src/core/textos-libro.ts',
  },
  {
    nombre: 'Imagenes sin comprimir dentro del zip',
    motivo:
      'El Python pasa por deflate tambien los PNG y los JPEG, que ya vienen comprimidos: no les ' +
      'quita casi nada y cuesta mucho. Con 40 ilustraciones (173 MB) el motor bloqueaba la pagina ' +
      '7,7 s en un Mac, y en un iPad mucho mas. Ahora una imagen de mas de 256 KB solo se comprime ' +
      'si un trozo de su centro baja al menos un 10 %; las pequeñas, siempre, como antes. El ' +
      'contenido de cada archivo es identico (los golden tests comparan el sha256); solo cambia ' +
      'el metodo de cada entrada, y el formato EPUB admite los dos para todo salvo el mimetype.',
    donde: 'src/core/zip.ts',
  },
  {
    nombre: 'Portadilla a pagina completa',
    motivo:
      'portada/logo.png se trataba SIEMPRE como un logotipo: se metia en un h1 al 88 % de ancho y ' +
      'debajo iban el subtitulo, el autor y el sello. Pero por ese mismo sitio se sube otra cosa ' +
      'distinta, una portadilla ya diseñada que ocupa la pagina entera y que trae esos datos ' +
      'dibujados: salian dos veces, y el diseño encogido. Con «portadilla: pagina» en libro.txt, ' +
      'Apple Books recibe la imagen SOLA en una pagina de imagen, como una ilustracion, y no se le ' +
      'añade nada; tampoco se busca ni se echa de menos la version blanca, porque a pagina completa ' +
      'es una imagen normal y el modo oscuro no la cambia. Kindle no recibe la imagen en ningun ' +
      'caso (alli el titulo va en texto), asi que se queda con su portadilla de texto entera, y por ' +
      'eso su body necesita otra clase que el de Apple. La clave NO esta en CONFIG_DEFAULT: el ' +
      'Python no la conoce y leerConfig conserva igual lo que no es suyo, asi que un proyecto sin ' +
      'ella sale byte a byte como antes, y los golden lo fijan.',
    donde: 'src/core/libro.ts (portadilla)',
  },
  {
    nombre: 'Audio y video en Apple Books',
    motivo:
      'Funcion NUEVA: el Python no conoce el audio ni el video. Las marcas «[video: nombre | ' +
      'descripcion]» y «[audio: ...]» las imprimiria como un parrafo con corchetes; aqui son un ' +
      'bloque «medio» que va DENTRO del texto (no parte el capitulo, no reinicia el parrafo ' +
      'primero), con sus archivos en medios/ y el poster del video al lado, con el mismo nombre. ' +
      'Solo llegan al EPUB de Apple Books: KDP no acepta libros con audio ni video, asi que el de ' +
      'Kindle se construye sin esos bloques, y una pagina que solo tenia medios no existe alli. El ' +
      'media-type del audio es audio/mp4 y no el audio/m4a del ejemplo de Apple, porque EPUBCheck ' +
      'rechaza ese con RSC-032. Las entradas del indice van anidadas bajo su capitulo: al final del ' +
      'indice dan NAV-011. Un libro sin medios produce los mismos bytes que antes: la hoja de ' +
      'estilo solo lleva las reglas de medios si hay medios, y los golden lo fijan. Su propio ' +
      'fixture es tests/fixtures/libro-medios, y su test tests/medios.test.ts.',
    donde: 'src/core/parser.ts, secuencia.ts, medios.ts, libro.ts, opf.ts, nav.ts, css.ts',
  },
  {
    nombre: 'Cabeceras de capitulo en ingles',
    motivo:
      'RE_TITULO solo conocia «Capitulo», «Prologo», «Epilogo» e «Interludio». La app se puede ' +
      'usar en ingles y el libro puede estar en ingles, y entonces «Chapter 3: The Lighthouse» ' +
      'salia entero como titulo, sin su etiqueta encima; al importar un manuscrito en ingles no se ' +
      'proponia ni un capitulo, y la interfaz avisaba de que «Chapter 3» no era una etiqueta. Se ' +
      'añaden las cuatro palabras en ingles, con la misma forma. Un libro en español sale byte a ' +
      'byte igual: ningun caso del oraculo ni ningun golden cambia. Los casos, en CABECERAS_EN_INGLES.',
    donde: 'src/core/parser.ts (RE_TITULO), que usan libro.ts, impreso/contenido.ts y la app',
  },
  {
    nombre: 'n_ilus muerto',
    motivo:
      'seccion_con_titulo declaraba un n_ilus que solo contaba las ilustraciones del cuerpo, ' +
      'pero devolvia k, que cuenta todas. La variable muerta se borro y se devuelve el total, ' +
      'que es lo que el reporte ya usaba. Sin cambio de salida.',
    donde: 'src/core/libro.ts',
  },
] as const

/** Lo que RE_TITULO separa y el Python no: [linea, etiqueta, titulo o null si no lo trae]. */
export const CABECERAS_EN_INGLES: readonly (readonly [string, string, string | null])[] = [
  ['Chapter 3: The Lighthouse', 'Chapter 3', 'The Lighthouse'],
  ['CHAPTER ONE', 'CHAPTER ONE', null],
  ['Chapter XII — Salt', 'Chapter XII', 'Salt'],
  ['Prologue', 'Prologue', null],
  ['Epilogue. Home', 'Epilogue', 'Home'],
  ['Interlude: rain', 'Interlude', 'rain'],
]

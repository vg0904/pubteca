/**
 * Plantillas XHTML. Port de generar_epub.py 448-468.
 *
 * Tiene que producir el string BYTE A BYTE, saltos de linea y newline final
 * incluidos: los golden tests comparan los archivos completos.
 */
import { esc } from './texto'

/**
 * La pagina XHTML completa.
 *
 * Nota: el `idioma` se interpola SIN esc(), igual que en el Python. En el OPF y
 * en el NCX si va escapado. Se conserva la asimetria; si algun dia se corrige,
 * hay que hacerlo en los dos sitios a la vez y regenerar los golden.
 */
export function xhtml(titulo: string, cuerpo: string, idioma: string, claseBody = ''): string {
  const clase = claseBody ? ` class="${claseBody}"` : ''
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${idioma}" xml:lang="${idioma}">
<head>
<meta charset="utf-8"/>
<title>${esc(titulo)}</title>
<link rel="stylesheet" type="text/css" href="../estilos/estilo.css"/>
</head>
<body${clase}>
${cuerpo}
</body>
</html>
`
}

/** El div de una imagen a pagina completa, en UNA sola linea. */
export function paginaImagen(href: string, alt: string, clase = 'ilustracion'): string {
  return `<div class="${clase}"><img src="../${href}" alt="${esc(alt)}"/></div>`
}

/**
 * Lo mas alto que puede ser una ilustracion que va dentro del texto, en
 * centesimas del alto de la pantalla. Medido con el paginador de WebKit (el de
 * Libros) en 60 combinaciones de pantalla, letra y proporcion: hasta 95 cabe
 * siempre y con 100 se parte. El resto es para los margenes del lector.
 */
const ALTO_SEGUIDA = 80

/**
 * La ilustracion que NO abre un XHTML nuevo: va en su pagina, pero dentro del
 * archivo del audio que esta sonando (ver `Libro.seccionConTitulo`).
 *
 * El tope de alto se pone por el ANCHO, con la proporcion de la imagen. Un
 * `max-height` en la imagen no sirve: Libros impone el suyo (`95% !important`),
 * y un porcentaje de alto dentro de un texto largo no tiene contra que medirse,
 * asi que una imagen vertical se salia y se partia en dos paginas.
 *
 * `ancho` y `alto`, los que se VEN (una foto girada los lleva cambiados). Con
 * 0, sin tope: no se conocen.
 */
export function ilustracionSeguida(href: string, alt: string, ancho: number, alto: number): string {
  const tope = ancho > 0 && alto > 0 ? ` style="max-width: ${((ALTO_SEGUIDA * ancho) / alto).toFixed(2)}vh"` : ''
  return `<div class="ilustracion-seguida"${tope}><img src="../${href}" alt="${esc(alt)}"/></div>`
}

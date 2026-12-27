# app

La capa de navegador: React, canvas, IndexedDB, File API, mammoth.

Nada de aqui puede importarse desde `src/core/`. La flecha va siempre
`app -> core`, nunca al reves.

## Como esta organizada

- **Logica pura, sin React y sin navegador** (se prueba en node): `estado.ts`
  (el reductor de toda la interfaz, con deshacer y el foco), `tramos.ts`,
  `versos.ts`, `importacion.ts` y `importar/lista.ts` (la pantalla de importar:
  su estado y lo que enseña de cada capitulo), `importar/portadilla.ts` (el
  titulo y el autor que trae el manuscrito, para proponerlos), `avisos.ts`,
  `revision.ts`, `imagen-ajuste.ts` (el encuadre y el tamano de una imagen),
  `entrega.ts` (que imagenes recibe cada tienda), `formato.ts` (la mecanica de
  los numeros, sin el idioma), `navegacion.ts` (los grupos del menu y a que
  pantalla manda cada aviso), `direccion.ts` (que pantalla dice cada direccion y
  que hace «Atras»), `descarga.ts`, `preparador.ts` y
  `revision-descarga.ts` (la pantalla de descarga), mas lo de H4 (`modelo`, `serializar`,
  `exportar`, `html`). Si una decision de la interfaz se puede tomar aqui, se
  toma aqui.
- **Navegador**: `editor-dom.ts` (contenteditable <-> tramos), `pegar.ts`,
  `subir.ts` (bytes ANTES que canvas), `imagen-canvas.ts` (recortar,
  redimensionar y recodificar), `repositorio.ts` (los Blob de las imagenes),
  `generar.ts`, `copia.ts`, `almacen.ts`.
- **Componentes** en `ui/`. Solo pintan el estado y despachan acciones. El
  editor de texto (`ui/TextoEditable.tsx`) no deja que React gestione sus
  hijos: mientras el autor escribe, el DOM manda.

## Los dos idiomas

Los textos de la interfaz estan en `src/i18n/` y llegan a los componentes por
contexto (`useTextos()`), NUNCA por un `import` directo a `i18n/es`: un modulo
importado se resuelve una vez y no habria forma de cambiar de idioma sin
recargar. Por el mismo motivo nada lee `ui` en el cuerpo de un modulo — un
`const X = ui.algo` arriba del archivo se congelaria en el idioma inicial. Lo
vigila `tests/i18n.test.ts`, que ademas comprueba que `en.ts` tenga todas las
claves de `es.ts` y que no se haya quedado ni una frase en español.

El idioma de la interfaz NO es el idioma del libro: ese se elige en «Datos
del libro», vive en `datos.idioma` y decide los textos que van DENTRO del EPUB
(`core/textos-libro.ts`).

Un libro nuevo empieza en el idioma de la interfaz, y al importar mandan las
cabeceras del manuscrito («Chapter 3» es un libro en ingles). Las palabras con
las que se numera y se sugiere estan en `etiquetas.ts`, y son las que separa el
motor (`RE_TITULO`).

## El foco del teclado

Al cambiar de pantalla o cerrar un cuadro desaparece el boton que se pulso, y el
navegador deja el foco en `<body>`. `ui/enfocar.ts` lo lleva a la pantalla nueva
(`useFocoAlEntrar`) o lo devuelve a quien abrio el cuadro (`useDevolverFoco`).
Una pantalla o un cuadro nuevos tienen que usar uno de los dos. Entre las partes
de un libro lo hace `useFocoAlCambiar`, y solo si lo que se pulso ya no se ve: en
un escritorio el menu sigue ahi, y quitarle el foco obligaria a volver a el.

## El inicio

Son dos pantallas en una (`ui/Inicio.tsx`): con libros, la lista va lo primero;
sin ninguno, la presentacion. Hasta que el almacen contesta no se sabe cual toca
(`proyectos` es null), y el CSS espera un momento antes de enseñar nada.

- Un libro abierto desde una copia se guarda con la hora de ahora, asi que sale
  el primero aunque su texto sea viejo. Por eso el proyecto recuerda de cuando
  era la copia (`deCopia`), y `inicio.ts` decide cuando hace falta decirlo.
- «Abrir copia» lee tambien la carpeta de un libro de `generar_epub.py`
  comprimida en .zip. La pantalla no lo cuenta: solo lo entiende quien conoce
  ese script.

## La barra y el indice

- `ui/Barra.tsx` es una fila en los tres tamaños. Lo que no cabe pasa al menu
  «⋯» por CSS (el idioma por debajo de 60rem, la copia por debajo de 800px), sin
  leer el ancho desde React. Su alto se mide y se deja en `--alto-barra`: de ahi
  cuelgan la barra de formato y el indice.
- `ui/Indice.tsx` llena el alto de la ventana y solo encoge la lista de capitulos,
  que tiene su propio desplazamiento. Las demas pantallas van FUERA de ella: antes
  colgaban de su primer renglon, y con veintidos capitulos empezaban a 1281 px en
  una ventana de 900. En un telefono se abre encima del libro, y tambien en una
  ventana de menos de 30rem de alto (un telefono tumbado), en dos columnas.
- Una pantalla nueva se pone en `MENU` (`navegacion.ts`); si no, no la encuentra
  nadie. Lo vigila `tests/navegacion.test.ts`.
- Un aviso que se arregla en otra pantalla lleva su «Ir» (`ui/Problemas.tsx`), y a
  «Datos del libro» se llega con el cursor ya en el campo (`irADato`).

## «Atras» y recargar

La pantalla abierta va en la direccion, detras de `#`: `#libro/<id>/datos`,
`#libro/<id>/capitulos/<id>`, `#importar/<id>`. Solo lleva ids de la app, nunca
texto del autor, y no puede ir en la ruta: GitHub Pages daria 404 al recargar.

- `direccion.ts` decide (si una pantalla es una parada mas u ocupa el sitio de la
  de antes, que se salta, por que se pregunta antes de salir), `ui/historial.ts`
  habla con el navegador y `ui/App.tsx` los junta. Los componentes no saben nada:
  despachan acciones, y la direccion sigue al estado.
- Una pantalla nueva necesita su nombre en `direccion.ts` (si falta, no compila).
- Lo que se abra encima de una pantalla (un cuadro, un menu) llama a `useCuadro`
  (`ui/cuadros.ts`). Si no, «Atras» cambia la pantalla de debajo con el abierto.
- Lo que espere a algo y luego cambie de libro tiene que mirar si el autor sigue
  ahi: con «Atras» se puede ir en cualquier momento (`turno`, `ahora` y
  `noInterrumpir` en `App.tsx`).
- La lista de una importacion a medias se guarda (`lista-guardada.ts`), en su
  propia base. Avisar antes de recargar no basta: Safari no lo hace en el iPad. Si
  cambia la forma de `Importacion`, hay que subir `FORMATO_LISTA`.

## El «Deshacer» de los avisos

El de la barra deshace lo ultimo. El de un aviso («Borraste el capitulo 3»)
deshace lo que dice ESE aviso, aunque despues se haya escrito o borrado otra
cosa: lleva sus propias acciones (`devolverCapitulo`, `devolverBloque`...), que
sacan lo borrado de la historia y lo ponen en su sitio como un cambio mas. Un
aviso cuyas acciones ya no cambian nada (`trasAviso`) deja de verse.

## Las imagenes: dos decisiones distintas

- **De autor, imagen por imagen** (`imagen-ajuste.ts` + `ui/AjustarImagen.tsx`):
  que trozo del dibujo se ve y a que resolucion sale. Es creativo, asi que se
  decide en cada imagen. El cuadro codifica la imagen de verdad para decir lo
  que va a pesar; una tabla de bytes/pixel se equivoca por mucho con un dibujo
  concreto.
  Se abre con el dibujo entero, salvo que se venga a arreglar la proporcion, y
  enseña apagado lo que se recorta. Nada se guarda hasta pulsar guardar.
- **De entrega, para todas a la vez** (`entrega.ts` + la pantalla de descarga):
  si a Kindle se le manda una version mas ligera. Es la misma decision para las
  treinta ilustraciones del libro, asi que pedirla una por una serian treinta
  veces el mismo gesto. Ahi el peso se estima midiendo una muestra. Una imagen
  puede llevar ademas su propio ajuste (`kindlePorImagen`), que manda sobre el de
  todas y vale aunque ese este apagado.

## Los archivos que se descargan

En «Descargar EPUB», «Libro impreso» y «Cubierta» los archivos se preparan solos y
el boton solo los baja. Tiene que ser asi: Safari descarta una descarga que llega
tarde tras el clic.

- `preparador.ts` guarda lo preparado con su HUELLA (las partes del libro de las
  que sale), hace un trabajo cada vez y suelta la memoria en cuanto el libro
  cambia. Hay cuatro (los EPUB, la portada en JPG, el interior y la cubierta) y
  viven en `ui/Libro.tsx`: por eso siguen listos al ir a otra pantalla y volver.
  La pantalla los usa con `ui/preparado.ts` y los pinta con `ui/Archivo.tsx`.
- `descarga.ts` decide la huella de cada archivo. Una parte nueva del `Proyecto`
  que cambie el EPUB tiene que estar ahi, o se bajaria uno viejo: lo pregunta el
  tipo de la tabla de `tests/descarga.test.ts`. Tambien decide si se preparan
  solos: con mas de 100 MB de imagenes espera a que el autor lo pida, porque los
  dos EPUB se quedan en memoria mientras sigue escribiendo.
- `revision-descarga.ts` junta lo que ve la app con lo que dice el motor en una
  sola lista, sin repetir: lo que hay que arreglar y lo que conviene mirar.
- A KDP se suben dos archivos: el EPUB y la portada en JPG, que no va dentro del
  EPUB. Es la que tambien se baja desde «Cubierta»: se hace una vez para las dos.
- «Libro impreso» y «Cubierta» recomponen a cada paso de un deslizador, asi que
  sus archivos esperan a que el autor pare (`esperaDelInterior`,
  `esperaDeCubierta`), mas cuanto mas cuestan. El PDF del interior se escribe solo
  hasta 100 MB de pixeles; por encima, a peticion.
- La cubierta se compone por partes que llegan cada una a su hora. No se escribe
  hasta que las paginas, la letra y los dibujos son los del libro de ahora
  (`cubiertaAlDia`): si no, saldria un PDF sin dibujo o con el lomo de antes.

## Añadir audio o video

`medios/` en cuatro piezas, de lo que se decide a lo que se hace:

- `clasificar.ts` (puro, se prueba en Node): que es el archivo y que hay que
  hacerle para que quede como lo pide Apple. `valido`, `convertible` o
  `imposible`, con cada paso y su motivo. Es lo que el autor ve y confirma
  ANTES de que se toque nada.
- `inspeccionar.ts`: lee el archivo con Mediabunny (cabeceras e indice, sin
  decodificar) y pregunta al navegador que puede hacer. Y aparte, decodificando,
  si el primer y el ultimo fotograma son negros.
- `convertir.ts` + `conversion.worker.ts`: la conversion, en su hilo. El negro
  se pone como fotograma I420 hecho a mano, sin lienzo: con un lienzo, Safari se
  colgaba con los videos verticales. La salida va a OPFS, no a memoria.
- `hilo.ts`: el perro guardian, en la pagina. Si el hilo pasa 30 s sin dar
  señales, se mata y se dice por que.

Mediabunny se carga con `import('./mb')`, nunca del paquete entero: asi el
empaquetador deja fuera los formatos que no se usan.

## El audio y el video no pasan por memoria

Un video del iPhone son cientos de MB, y en un iPad eso mata la pestaña. Por eso
ni el motor ni la pagina tienen nunca un video entero:

- `repositorio.ts` lo guarda en IndexedDB y se queda con el Blob que devuelve,
  que vive en disco. Su CRC-32 se saca una vez, leyendolo por trozos.
- `exportar.ts` se lo pasa al motor como FICHA (tamaño y CRC). El motor escribe
  el EPUB en segmentos, con un hueco donde va cada medio (`core/zip.ts`).
- `generar.ts` arma el archivo con `new Blob([trozo, video, trozo...])`, que no
  copia: el navegador apunta a los Blob del almacen.
- La copia `.zip` va igual, y al abrirla `leerZip` (abrir-copia.ts) lee el
  directorio central y CORTA el archivo donde esta cada medio, sin leerlo.

Para que las dos tiendas lleven imagenes distintas, el motor se corre DOS veces
(`generar.ts`), cada una con los bytes de una, y de cada vuelta se guarda un
libro. El core no se entera: sigue construyendo los dos EPUB de un solo
proyecto, con sus golden tests intactos.


## El libro para la web

`ui/Web.tsx`, con `import()` al entrar, y `web/`:

- `preparar.ts` (puro): que se puede publicar, en el orden de lectura, y lo que
  le llega al core. Lo omitido se guarda por ids de la app y llega por el nombre
  de su archivo (`archivosCapitulos` y `archivosExtras` de la exportacion).
- `imagenes.ts` (puro salvo codificar): lo grande, a 1600 px de lado largo; lo
  opaco, a JPEG; lo transparente sigue en PNG con su alfa (el lector tiene tema
  oscuro). Lo que sale mas gordo se queda como estaba. Solo se codifica lo que
  viaja.
- `motor.ts` + `web.worker.ts` + `generar.ts`: lo mismo que los EPUB, en su
  hilo. El lector y su LEEME se traen con `import('…?raw')` solo al preparar, y
  las letras de `public/fuentes/impreso/` con `fetch` (sin conexion, el libro
  sale igual con la letra del aparato, y se dice).
- `ui/Web.tsx` deja elegir como se abre el libro: desplazar o pasar paginas, y
  la letra, con cada nombre escrito en su letra (`FontFace` sobre los TTF del
  impreso).
- Los pedidos a los dos hilos (este y el de los EPUB) van numerados, en
  `src/app/hilo.ts`: cabe preparar, corregir y volver a preparar antes de que
  acabe el primero, y cada uno tiene que recibir SU libro.
- `preparar.ts` tambien decide que problemas de la revision le tocan a la web
  (no los 2 GB de Apple, ni lo de un capitulo que no se publica), y encuentra lo
  omitido en una copia editada fuera: perderlo publicaria lo que el autor quito.

Las opciones viven en `Proyecto.web`, opcional: un libro que nunca las toco se
guarda igual que antes, y uno que si, como formato 8. En la copia, lo omitido
apunta a los capitulos y extras con sus ids nuevos.

## El libro impreso

`ui/Impreso.tsx` se carga con `import()` al entrar en «Libro impreso», y
`impreso/` hace el resto:

- `preparar.ts` (puro, se prueba en Node): del libro de la app a lo que lee
  el compositor, por el MISMO `exportar()` que los EPUB. Para componer bastan
  las medidas de las imagenes, asi que se exporta con bytes vacios. El orden de
  las paginas extra se guarda por ids de la app y llega al core por el nombre
  de su archivo.
- `motor.ts` + `impreso.worker.ts`: componer y escribir el PDF, en su hilo.
  El PDF sale de la ULTIMA composicion, la que el autor esta viendo.
- `interior.ts`: el PDF que se descarga. Prepara los pixeles en la pagina y se lo
  pide al hilo, con el `idDeClave` de ESA composicion (las claves van por posicion
  y cambian de imagen al borrar una).
- `hilo.ts`: la cola. Mientras se compone, de lo que llega solo espera el
  ultimo (arrastrar un deslizador no encola veinte libros). Sin Worker, el
  motor corre en la pagina.
- `fuentes.ts` trae las letras de `public/fuentes/impreso/` la primera vez.
- `lienzo.ts` pinta una pagina con los contornos de los glifos que da el core:
  las mismas operaciones que el PDF. En blanco y negro la miniatura entera va en
  gris por CSS; a color, las imagenes llegan ya pasadas por la prueba de imprenta
  (`comoSeImprime`), la misma que usa la vista de la cubierta (`ui/prueba.ts`).
- `color.ts`: con la tinta a color, cada imagen separada en CMYK en el hilo de la
  cubierta. La que no tiene color (un dibujo a tinta) se queda en gris: con cuatro
  tintas, sus lineas saldrian borrosas.
- `grises.ts`: cada imagen, en gris, aplanada sobre blanco y a 300 ppi del
  tamaño al que se imprime (sin ampliar nunca).
- `avisos.ts` agrupa los avisos por clase, con su nivel. Nada bloquea.
- `temas.ts`: los temas de «Más opciones», que ha cambiado el autor en cada uno
  (respecto al estilo elegido, no a un valor fijo), como se vuelve atras y que
  aviso se arregla en cual.

La pantalla enseña lo que Pubteca no puede decidir (donde, tamaño, papel, tinta,
estilo e ISBN) y lo que sale; lo demas va en «Más opciones» (`ui/MasOpciones.tsx`),
que tambien usa la cubierta. Lo abierto lo lleva la pantalla: el «Ir» de un aviso
tiene que poder abrir la tapa y el tema donde se arregla. Un aviso nuevo que se
arregle ahi dentro va en `TEMA_DE_AVISO`, o el autor no lo encontrara.

Los estilos que guarda el autor van en `localStorage` (`estilos.ts` es la parte
pura; `ui/estilos.ts`, el almacen): son del navegador, no de un libro. Cada libro
lleva dentro el que usa (`ConfigImpreso.propio`), asi que borrarlo de la lista o
abrir la copia en otro equipo no le cambia nada.

Las opciones viven en `Proyecto.impreso`, opcional: un libro que nunca las
toco se guarda igual que antes, y uno que si, como formato 3 (ver
`VERSION_PROYECTO`).

## La cubierta

`ui/Cubierta.tsx`, tambien con `import()`, y `cubierta/`:

- `preparar.ts` (puro): lo que lee la cubierta del core. El corte, el papel,
  el destino y el ISBN salen de las opciones del impreso; las paginas, del
  interior ya compuesto en su hilo: por eso el lomo cambia solo.
- `medir.ts`: la luminancia de cada dibujo en una rejilla pequeña (con ella el
  core elige la tinta de cada pieza) y el color del borde de abajo a la
  izquierda de la portada (el que sigue en el lomo).
- `pintar.ts`: las capas del fondo y el texto en vectores sobre un lienzo. Lo
  usan la vista previa (con guias), el PNG y la imagen del fondo del PDF (solo
  capas, a 300 ppi; el texto lo pone el PDF). `pintarSueltas` pinta unas
  operaciones solas: el codigo suelto en PNG.
- `mover.ts` (puro): mover a mano las piezas de la portada y de la
  contraportada: que pieza hay bajo el puntero, cuanto se mueve al arrastrar
  (desde lo que de verdad estaba movido), un paso con las flechas y el tamaño
  de las de la contraportada. Debajo de la vista hay una pastilla por pieza y,
  con una elegida, sus mandos (alinear, tamaño, a su sitio). La vista
  (`ui/VistaCubierta.tsx`) arrastra con raton o lapiz, con el dedo despues de
  tocar la pieza, y con las flechas: solo con el foco en el dibujo, que lo
  recibe al tocar una pieza o con Intro en su pastilla. En dos columnas, la
  vista se queda fija mientras se baja por «Más opciones».
- `temas.ts`: los temas de «Más opciones» de la cubierta, como `impreso/temas.ts`.
- `muestra.ts`: el dibujo de ejemplo de los seis estilos cuando el libro no tiene
  el suyo. Son la portada de verdad compuesta con otro dibujo, y solo salen en los
  botones: nunca en la cubierta entera ni en un archivo.
- `iman.ts` (puro): colocar sin que quede a ojo. Al arrastrar, la pieza se
  pega (a menos de 8 px de pantalla) al centro de su cara, al margen de los
  estilos (1/10 A, y la linea base por abajo), a los bordes y centros de las
  otras piezas de su cara y a su sitio; cada cosa es una guia. Con Alt, sin
  iman. Siempre, dentro de lo seguro y sin pisar a ninguna: va en linea recta
  y se para a 3 mm de la primera que encuentra (aunque el puntero la salte en
  un cuadro), y resbala a lo largo de ella. Tambien los botones de alinear
  (al margen o al centro de su cara) y el tamaño con asas: tirar de una
  esquina deja quieta la contraria, y no crece encima de otra.
- `capa.ts`: lo que se pinta encima de la vista y no se imprime, en su propio
  lienzo (pasar el raton no repinta la cubierta): los contornos de lo que se
  mueve, el marco con su nombre y sus asas, y las guias.
- `archivos.ts`: el PDF y el PNG de la cubierta, de la misma cubierta compuesta.
- `epub.ts`: la portada del ebook (la de la cubierta con su texto, por su
  corte, a 2560 px de alto, en JPEG). Se descarga para KDP y, si el autor lo
  pide, `generar.ts` la compone al generar y la pone en el EPUB de Apple Books
  en lugar del dibujo limpio, sin tocar el proyecto (el de Kindle no lleva
  portada dentro). Se carga con `import()` solo entonces.
- `perfil.ts` trae el perfil CMYK (1 MB) la primera vez que se elige CMYK;
  `cmyk.ts` separa el fondo de la cubierta en su hilo (`cmyk.worker.ts`), con
  el mismo motor que la pagina usa si el hilo no se abre (`cmyk-motor.ts`):
  unos segundos a 300 ppi, sin congelar la pagina. La prueba en pantalla (como
  sale impreso) se pinta en la vista con la misma separacion.
- `codigo.ts` (puro): la muestra del codigo cuando la caja queda libre (sin
  ISBN, o para el de KDP), que solo se pinta en pantalla, en gris y con las
  barras de un numero que ningun lector acepta; y el codigo suelto en SVG y en
  PNG a 300 ppi (con su bloque pHYs, `core/png.ts`) para quien monta la
  cubierta en otro programa. El PNG de la cubierta lleva tambien sus 150 ppi.
  `isbn.ts`, fuera de la carpeta porque lo usa tambien «Libro impreso», dice al
  autor que le pasa a su ISBN.
- `fuentes.ts` trae las cinco letras de `public/fuentes/cubierta/`.
- `avisos.ts`, sus avisos con su nivel.

Lo que se teclea en un campo de numero (el ancho del lomo, el encuadre, los
margenes del impreso) lo lee `numero-escrito.ts` (puro): borrar no repone el
valor viejo, y un decimal a medias no se pierde.

El estilo puede estar sin elegir (`estilo: null`), y entonces lo decide
`estiloDe` en el core, en un solo sitio: con dibujo, el Mínimo (el dibujo ya trae
su titulo); sin el, el Clásico (el Mínimo dejaria una cubierta sin titulo). La
pantalla, el JPG de Kindle y el EPUB salen de la misma composicion, asi que no
pueden decir estilos distintos.

El logo del sello y su isotipo son papeles nuevos de la portada (`sello`,
`isotipo`, con su version clara hecha al subirlos). Solo los usa la cubierta:
el EPUB no los busca, pero la copia (.zip) si los guarda. Con ellos, o con
opciones de cubierta, el libro se guarda como formato 4.


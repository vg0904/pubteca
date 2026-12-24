# Pubteca

App web que convierte un manuscrito en dos EPUB (Kindle/KDP y Apple Books) y en el libro impreso: el PDF interior y la cubierta. Corre entera en el navegador, sin servidor: el manuscrito nunca sale del equipo del autor. La usan escritores que no saben de maquetación, y un fallo se descubre tarde, cuando la tienda rechaza el libro o el lector lo abre mal. Por eso pesan más la fidelidad de la salida y no perder nunca el trabajo del autor que añadir funciones.

El autor del proyecto es Victor Guerra («Victor» sin tilde). El repo es público.

## Dónde está cada cosa

- `src/core/`: el motor. TypeScript puro y síncrono, port de un script de Python (`generar_epub.py`). El impreso y la cubierta están en `src/core/impreso/`.
- `src/app/`: React, canvas, IndexedDB, workers. Los componentes, en `src/app/ui/`.
- `src/i18n/`: los textos de la interfaz, `es.ts` (el original) y `en.ts`.
- `scripts/`: generar libros de prueba y recursos desde Node o Python.

Antes de tocar una zona, lee su README, que explica cada módulo y el porqué de sus decisiones: [src/core/README.md](src/core/README.md), [src/app/README.md](src/app/README.md) y [tests/README.md](tests/README.md). Si tu cambio deja algo de ahí desactualizado, actualízalo en el mismo cambio.

Algunos comentarios citan `plan.md`: son notas locales de Victor, fuera de git. En un worktree no está.

## Comandos

```bash
npm ci              # lo primero en un worktree nuevo
npm run dev         # la app se sirve en /pubteca/, no en la raíz
npm run typecheck   # src, tests y scripts
npm test
npx vitest run tests/iman.test.ts   # un solo archivo
npm run lint
npm run build
npm run epubs       # los EPUB de prueba, en tmp/epubs
npm run pdfs        # los PDF de prueba, en tmp/pdfs, con nuestra lista de PDF/X-1a
```

- Sin `npm ci`, un worktree usa el `node_modules` de la carpeta principal, que puede ser antiguo, y falla con paquetes que no encuentra.
- En un pull request, CI solo pasa los EPUB por EPUBCheck y los PDF por qpdf, pdffonts y zbarimg. Los tipos y los tests corren al llegar a `main`, justo antes de desplegar en GitHub Pages, y el lint no corre nunca. Así que antes de dar un cambio por terminado, corre aquí typecheck, test, lint y build: tardan segundos. Si toca la salida, también `epubs` o `pdfs`.
- EPUBCheck necesita Java y solo corre en CI. Que `npm run epubs` termine bien no significa que EPUBCheck pase.
- Los tests no tienen canvas ni WebCodecs. Un cambio en la interfaz, en imágenes o en audio y video se comprueba además en la app abierta.

## Reglas del código

**El core es síncrono y no conoce el navegador.** Sin DOM, `Blob`, `async` ni reloj propio (la hora se le pasa). De eso dependen los golden tests y que CI genere los libros sin navegador. `app` importa de `core`, nunca al revés. Lo vigila `tests/frontera.test.ts`.

**Las decisiones de la interfaz van en módulos puros**, sobre todo `src/app/estado.ts`, que se prueban en Node. Los componentes pintan el estado y despachan acciones. Los ids nuevos y la hora llegan dentro de la acción.

**Hay dos idiomas, y son independientes.**
- El de la interfaz: cada texto va en `es.ts` y en `en.ts`, y el componente lo lee con `useTextos()`, dentro de la función. Leído en el cuerpo del módulo, se queda congelado en el idioma inicial.
- El del libro: lo que se imprime dentro del EPUB o del PDF sale de `src/core/textos-libro.ts`.

**Lo guardado tiene que poder abrirse siempre.** Si un cambio añade algo al `Proyecto`, mira `VERSION_PROYECTO` y `versionNecesaria` en `src/app/modelo.ts`: cada libro se guarda con la versión mínima que necesita, y una versión vieja de la app se niega a abrir lo que no entiende en vez de perderlo. El dato nuevo tiene que sobrevivir a IndexedDB (`almacen.ts`), a la copia `.zip` de ida y vuelta (`copia.ts`, `abrir-copia.ts`) y a deshacer.

**El audio y el video no se cargan enteros en memoria**: cientos de MB matan la pestaña en un iPad. Viajan como `Blob` en disco y como ficha (tamaño y CRC) hacia el motor.

**Los bytes de una imagen se inspeccionan antes de pasarla por canvas**, que convierte a RGB y borra el perfil de color y el CMYK de los que hay que avisar.

**El navegador mínimo es Safari 16.4.** Si una API es más nueva, comprueba si existe y dile al autor qué pasa cuando falta.

**Las dependencias de producción son seis**, sin WASM ni router. Lo pesado (mammoth, mediabunny, las pantallas del impreso y la cubierta) se carga con `import()`. Añadir otra dependencia lo decide Victor: proponla con su peso y la alternativa sin ella.

## Tests

- Un test nuevo tiene que fallar al romper a mano lo que protege. Compruébalo antes de darlo por bueno: aquí ya hubo tests que pasaban con el código roto.
- `tests/golden/libro-prueba/` y `tests/casos-texto.json` son la salida real del Python. No se editan ni se regeneran con nuestra salida para que un test pase. Si nos apartamos del Python a propósito, se anota con su motivo en `tests/divergencias.ts`.
- `tests/golden/libro-impreso/` sí es nuestra propia salida. Si un cambio la modifica a propósito, regenérala con `npx tsx scripts/impreso-prueba.ts --golden` y revisa el diff línea a línea.
- `npm run golden` no regenera ningún golden: escribe los EPUB del libro de prueba en `tmp/epubs`.
- `npm run oraculo` necesita `generar_epub.py`, que no está en el repo. Desde un worktree, pásale la ruta: `npm run oraculo -- <ruta>`.
- Los patrones de `src/core/impreso/patrones/` y las letras de `public/fuentes/impreso/` y `public/fuentes/cubierta/` los genera `scripts/impreso-recursos.py`: se cambia el script, no el resultado.

## Contenido

Ningún libro real entra en el repo, ni un fragmento en un test o en un mensaje de commit: los fixtures son libros inventados. Para probar con un manuscrito de verdad, trabaja sobre una copia en un directorio temporal.

## Estilo

- Nombres, comentarios, tests, commits y pull requests, en español.
- Los comentarios del código van sin tildes, pero con ñ. Los textos que lee el autor llevan su ortografía completa.
- Un comentario explica por qué el código es así, sobre todo cuando lo evidente ya falló.
- El título de un commit dice qué cambia para quien usa la app, en una frase: «Un video de 300 MB entra al EPUB sin pasar por la memoria». El cuerpo cuenta qué se hizo y por qué; el pull request, además, cómo se comprobó.

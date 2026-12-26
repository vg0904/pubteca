// Textos de la INTERFAZ. Siguen el idioma de la app.
// No poner aqui ningun texto que acabe dentro del EPUB: eso va en
// src/core/textos-libro.ts y sigue el idioma del LIBRO. Mezclarlos produce
// libros en ingles que dicen «Indice».
import type { ClaveAvisoCopia, ErrorCopia } from '../app/abrir-copia'
import type { ClaveGrupo } from '../app/avisos'
import type { ClaveProblema } from '../app/revision'
import type { Seccion } from '../app/estado'
import type { GrupoDelMenu } from '../app/navegacion'
import { decimal, diasEntre, dolares, duracion, fecha, frecuencia, hora, numero, tamano, type Separadores } from '../app/formato'

const SEPARADORES: Separadores = { miles: '.', decimal: ',' }

const haceDias = (dias: number): string => (dias === 0 ? 'hoy' : dias === 1 ? 'ayer' : `hace ${dias} días`)

export const ui = {
  nombre: 'Pubteca',
  lema: 'Tu libro, listo para las tiendas.',
  descripcion:
    'Convierte tu manuscrito en todo lo que necesitas para publicarlo. Gratis y sin instalar nada.',
  privacidad: 'Tu libro se queda en este navegador. Nunca se sube a ningún servidor.',

  /** El idioma de la INTERFAZ, que no es el del libro: ver core/textos-libro.ts. */
  idiomaUi: 'Idioma de Pubteca',


  /**
   * Como se leen aqui los numeros y las fechas. La mecanica esta en
   * `app/formato.ts`; esto es la parte que cambia con el idioma.
   */
  formato: {
    numero: (n: number) => numero(n, SEPARADORES),
    tamano: (bytes: number) => tamano(bytes, SEPARADORES),
    dolares: (x: number) => dolares(x, SEPARADORES),
    duracion: (segundos: number) => duracion(segundos),
    frecuencia: (hz: number) => frecuencia(hz, SEPARADORES),
    decimal: (n: number, cifras = 1) => decimal(n, SEPARADORES, cifras),
    haceDias,
    lista: (xs: readonly string[]) => new Intl.ListFormat('es', { type: 'conjunction' }).format(xs),
    /** «hoy, 10:24» · «el 17 de diciembre, 18:05»: con la hora, dos libros iguales nunca dicen lo mismo. */
    diaYHora: (ms: number, ahora: number) => {
      const dias = diasEntre(ms, ahora)
      return `${dias < 2 ? haceDias(dias) : `el ${fecha(ms, ahora, 'es')}`}, ${hora(ms, 'es')}`
    },
  },

  inicio: {
    /** Lo que sale de Pubteca. El impreso y el de la web se llaman como sus pantallas: ver `secciones`. */
    sale: {
      epub: 'Libro electrónico',
      epubDetalle: 'Dos EPUB: uno para Kindle (KDP) y otro para Apple Books.',
      impresoDetalle: 'El PDF del interior y la cubierta entera, para KDP, IngramSpark o tu imprenta.',
      webDetalle: 'Para leerlo en el navegador, entero o solo una muestra.',
    },
    empezar: 'Empezar un libro',
    empezarOtro: 'Empezar otro libro',
    /** Pubteca no es un editor de textos: por eso no busca ni reemplaza. */
    yaCorregido: 'Trae tu texto ya editado y corregido.',
    yaCorregidoDetalle: 'Pubteca lo convierte en libro, pero no corrige lo escrito.',
    nuevo: 'Libro nuevo',
    nuevoDetalle: 'Empieza con un capítulo en blanco.',
    nuevoBoton: 'Empezar a escribir',
    importar: 'Importar un manuscrito',
    importarDetalle: 'Un .docx de Word, o tus capítulos en .md o .txt. Nada se aplica sin que lo confirmes.',
    continuar: 'Continuar',
    tusLibros: 'Tus libros en este navegador',
    sinTitulo: 'Libro sin título',
    modificado: (cuando: string) => `Modificado ${cuando}`,
    capitulos: (n: number) => (n === 1 ? '1 capítulo' : `${n} capítulos`),
    /** Sin fecha, si la copia no dice cuando se hizo. */
    deCopia: (fecha: string | null) => (fecha === null ? 'Abierto desde una copia' : `Abierto desde la copia del ${fecha}`),
    borrar: 'Borrar',
    /** Con su fecha: de dos libros que se llaman igual, hay que saber cual se borra. */
    confirmarBorrar: (titulo: string, modificado: string) =>
      `¿Borrar «${titulo}» (modificado ${modificado}) de este navegador? Se borran también sus imágenes. Si no tienes una copia (.zip), no se puede recuperar.`,
    honestidad:
      'Ojo: Safari y otros navegadores pueden borrar lo que guarda una página si pasas semanas sin abrirla. La copia de verdad es el .zip que guardas tú: el botón «Guardar copia» está siempre arriba, y «Abrir copia» la recupera.',
    privado:
      'No puedo guardar nada en este navegador (¿ventana privada?). Puedes trabajar, pero al cerrar la pestaña se pierde todo: guarda una copia antes.',
    cargando: 'Abriendo…',
    /** No se sabe si se borro: la direccion tambien se puede abrir en otro aparato. */
    falta: {
      libro: 'Ese libro no está guardado en este navegador. Si tienes su copia (.zip), recupérala con «Abrir copia».',
      lista: 'La lista de capítulos que estabas revisando no está guardada en este navegador. Elige otra vez el archivo para importarlo.',
    },
  },

  vistaPrevia: {
    titulo: 'Vista previa',
    resumen: 'Los EPUB de verdad, página a página.',
    abrir: 'Abrir',
    cerrar: 'Cerrar',
    ayuda:
      'Es el EPUB de verdad, el mismo que se descarga, página a página. Cada lector lo pinta a su manera: el tamaño de la letra y los márgenes los elige quien lee.',
    tienda: 'Tienda',
    tema: 'Fondo',
    temas: { claro: 'Claro', sepia: 'Sepia', oscuro: 'Oscuro' },
    pagina: (i: number, n: number) => `Página ${i} de ${n}`,
    anterior: '← Anterior',
    siguiente: 'Siguiente →',
    marco: (titulo: string) => `Vista previa: ${titulo}`,
  },

  copia: {
    abrir: 'Abrir copia (.zip)',
    abrirDetalle:
      'La copia que guardaste con Pubteca. Se abre como un libro nuevo: no pisa nada.',
    leyendo: 'Leyendo la copia…',
    titulo: 'Esto trae la copia',
    hecha: (fecha: string) => `Copia hecha el ${fecha}.`,
    deCarpetas: 'Se leyó desde sus carpetas (libro.txt, capitulos/, ilustraciones/…), como las lee el generador.',
    medios: (n: number, tamano: string) => (n === 1 ? `Y 1 audio o video (${tamano}).` : `Y ${n} audios o videos (${tamano} en total).`),
    resumen: (capitulos: number, extras: number, imagenes: number) =>
      [
        capitulos === 1 ? '1 capítulo' : `${capitulos} capítulos`,
        extras === 0 ? '' : extras === 1 ? '1 página extra' : `${extras} páginas extra`,
        imagenes === 0 ? '' : imagenes === 1 ? '1 imagen' : `${imagenes} imágenes`,
      ]
        .filter(Boolean)
        .join(' · '),
    hayAvisos: 'Lo que no se pudo recuperar tal cual:',
    abrirLibro: 'Abrir como libro nuevo',
    cancelar: 'Cancelar',
    soloCopia: 'Una copia (.zip) se abre sola: el resto de archivos no se importaron.',
    errores: {
      noEsZip: 'Ese archivo no es un .zip, o está dañado.',
      noEsCopia:
        'En ese .zip no hay ningún libro: no es una copia de Pubteca y no trae la carpeta capitulos/ con tus capítulos en .md o .txt.',
      danada: 'La copia está dañada: su proyecto.json no se puede leer.',
      versionFutura: 'Esta copia se hizo con una versión más nueva de Pubteca. Recarga la página e inténtalo otra vez.',
    } satisfies Record<ErrorCopia, string>,
    avisos: {
      faltaImagen: (d: string) => `Falta una imagen (${d}). Donde iba, el libro te lo marcará para que la vuelvas a poner.`,
      faltaMedio: (d: string) => `Falta un audio o un video (${d}). Su sitio se queda en el capítulo para que lo vuelvas a poner.`,
      imagenIlegible: (d: string) => `${d} no es PNG ni JPG, o está dañada: no se abrió.`,
      imagenSinUsar: (d: string) => `${d} no la usa ningún capítulo, así que se quedó fuera (el generador tampoco la usaba).`,
      capituloVacio: (d: string) => `${d} está vacío: no se abrió.`,
      idioma: (d: string) => `El libro no sabe escribir en «${d}»: se puso en español. Cámbialo en «Datos del libro».`,
      fecha: (d: string) => `«${d}» no es una fecha (año-mes-día): la fecha de publicación se quitó.`,
      sinLibroTxt: () => 'No traía libro.txt: el título, el autor y los demás datos se ponen en «Datos del libro».',
      descartados: (d: string) => `${d} ${d === '1' ? 'parte' : 'partes'} de la copia no se entendieron y se quedaron fuera.`,
      dedicatoriaDeMas: (d: string) =>
        `${d}: un libro lleva una sola dedicatoria. Esta pasó a ser una página del principio, con su texto entero.`,
      epigrafeDeMas: (d: string) =>
        `${d}: un libro lleva un solo epígrafe. Este pasó a ser una página del principio, con su texto entero.`,
      copiaAntigua: () =>
        'Es una copia de una versión anterior de Pubteca: vuelve todo el texto y las imágenes, pero no qué ilustraciones eran decorativas ni el nombre con que subiste cada imagen.',
      editadaFuera: () =>
        'Los archivos de texto de la copia se cambiaron fuera de Pubteca después de hacerla: se abrió lo que dicen ellos, que es lo último que escribiste.',
      sinPublicarPerdidos: (d: string) =>
        d === '1'
          ? 'Había una parte sin publicar en «Libro para la web» que no encuentro entre los archivos. Revisa allí qué se publica antes de prepararlo.'
          : `Había ${d} partes sin publicar en «Libro para la web» que no encuentro entre los archivos. Revisa allí qué se publica antes de prepararlo.`,
      fuentesPropias: () => 'Traía fuentes propias: Pubteca usa la suya, Libre Baskerville.',
    } satisfies Record<ClaveAvisoCopia, (d: string) => string>,
  },

  barra: {
    inicio: 'Volver a tus libros',
    guardado: 'Guardado en este navegador',
    guardando: 'Guardando…',
    errorGuardar: 'No se pudo guardar',
    noSeGuarda: 'Sin guardar: abierto en otra pestaña',
    conflicto: 'Este libro se cambió en otra pestaña o ventana.',
    conflictoDetalle:
      'Para no borrar esos cambios, aquí se dejó de guardar. Si lo que tienes en esta pestaña te importa, guarda una copia (.zip) antes de recargar.',
    recargar: 'Recargar el libro guardado',
    salirSinGuardar: 'Este libro no se está guardando en este navegador. Si sales, se pierde lo que no tengas en una copia (.zip). ¿Salir?',
    /** En una barra estrecha: caben al lado del titulo del libro. */
    corto: {
      guardado: 'Guardado',
      guardando: 'Guardando…',
      error: 'No se pudo guardar',
      sinAlmacen: 'No se guarda aquí',
      conflicto: 'Sin guardar',
    },
    ponTitulo: 'Ponle título a tu libro',
    cambiarDatos: 'Cambiar los datos del libro',
    mas: 'Copia e idioma',
    copia: 'Guardar copia (.zip)',
    copiaNunca: 'Sin copia todavía',
    copiaHace: (cuando: string) => `Copia: ${cuando}`,
    copiaVieja: 'Hace más de una semana de tu última copia. Guarda una ahora.',
    copiaLista: 'Tu copia está lista',
    descargarCopia: 'Descargar la copia',
    preparandoCopia: 'Preparando la copia…',
    deshacer: 'Deshacer',
    rehacer: 'Rehacer',
  },

  /** Como se llama lo que el autor no ha nombrado, y cada imagen por su papel. */
  nombres: {
    libro: 'El libro',
    capituloSinTitulo: (n: number) => `Capítulo sin título (${n}.º)`,
    paginaSinTitulo: 'Página sin título',
    dedicatoria: 'Dedicatoria',
    epigrafe: 'Epígrafe',
    portadaYLaminas: 'Portada y láminas',
    lamina: (n: number) => `Lámina a color ${n}`,
    ilustracion: (n: number) => `ilustración ${n}`,
    roles: {
      portada: 'La portada',
      contraportada: 'La contraportada',
      logo: 'El logo',
      logoBlanco: 'El logo para modo oscuro',
      sello: 'El logo del sello',
      selloBlanco: 'El logo del sello, en claro',
      isotipo: 'El isotipo del sello',
      isotipoBlanco: 'El isotipo del sello, en claro',
    } as Record<string, string>,
  },

  /** Enlaces que solo se ven al llegar con el teclado. */
  saltar: {
    contenido: 'Saltar al contenido',
    capitulos: 'Saltar la lista de capítulos',
  },

  secciones: {
    capitulos: 'Capítulos',
    extras: 'Páginas extra',
    datos: 'Datos del libro',
    portada: 'Portada y láminas',
    impreso: 'Libro impreso',
    cubierta: 'Cubierta',
    descargar: 'Descargar EPUB',
    web: 'Libro para la web',
  } satisfies Record<Seccion, string>,

  indice: {
    abrir: 'Índice del libro',
    cerrar: 'Cerrar el índice',
    grupos: { escribir: 'Escribir', disenar: 'Diseñar', publicar: 'Publicar' } satisfies Record<GrupoDelMenu, string>,
  },

  /** El boton de un aviso que se arregla en otra pantalla. */
  ir: {
    boton: 'Ir',
    a: (sitio: string) => `Ir a «${sitio}»`,
  },

  capitulos: {
    nuevo: 'Capítulo nuevo',
    importarMas: 'Importar más…',
    vacio: 'Este libro todavía no tiene capítulos.',
    menu: (nombre: string) => `Opciones de «${nombre}»`,
    subir: 'Subir',
    bajar: 'Bajar',
    alPrincipio: 'Mover al principio',
    alFinal: 'Mover al final',
    borrar: 'Borrar el capítulo',
    borrado: (nombre: string) => `Borraste «${nombre}».`,
    arrastrar: 'Arrastra para reordenar, o usa el menú ⋯',
    desordenada: 'Al reordenar, los números de «Capítulo N» quedaron fuera de orden.',
    renumerar: 'Numerar en orden',
  },

  editor: {
    etiqueta: 'Etiqueta',
    etiquetaAyuda: 'Capítulo 3, Prólogo, Epílogo, Interludio… o nada.',
    etiquetaNoReconocida: (etiqueta: string) =>
      `El libro solo separa «Capítulo N», «Prólogo», «Epílogo» o «Interludio», también en inglés. «${etiqueta}» saldrá pegada al título.`,
    titulo: 'Título del capítulo',
    tituloPagina: 'Título de la página',
    parrafo: 'Escribe aquí, o pega tu texto…',
    sinTitulo: 'Sin título ni etiqueta, el libro tomaría el primer párrafo como título. Ponle uno.',
    aperturas: 'El capítulo abre con',
    soltarApertura: 'Suelta aquí la ilustración para abrir el capítulo con ella',
    atajos: (mod: string) => `${mod}+I cursiva · ${mod}+B negrita · Intro: párrafo nuevo`,
    // barra de formato
    tipo: 'Tipo de bloque',
    tipos: { parrafo: 'Párrafo', subtitulo: 'Subtítulo', versos: 'Versos' },
    cursiva: 'Cursiva',
    negrita: 'Negrita',
    /** Lo que se ve en el boton: la inicial de cada una. */
    letraCursiva: 'C',
    letraNegrita: 'N',
    subirBloque: 'Subir el bloque',
    bajarBloque: 'Bajar el bloque',
    borrarBloque: 'Borrar el bloque',
    /** Lo que dice el aviso al quitar un bloque, por su tipo. */
    quitado: {
      parrafo: 'Quitaste el párrafo.',
      subtitulo: 'Quitaste el subtítulo.',
      escena: 'Quitaste el cambio de escena.',
      versos: 'Quitaste los versos.',
      ilustracion: 'Quitaste la ilustración.',
      audio: 'Quitaste el audio.',
      video: 'Quitaste el video.',
    },
    // insertar
    insertar: 'Insertar aquí',
    insertarDebajo: 'Insertar debajo',
    insertarAlFinal: 'Añadir:',
    soltarImagen: 'Suelta aquí la imagen',
    insertables: {
      parrafo: 'Párrafo',
      subtitulo: 'Subtítulo',
      escena: 'Cambio de escena',
      versos: 'Versos',
      ilustracion: 'Ilustración…',
      medio: 'Audio o video…',
    },
    escena: 'Cambio de escena',
    escenaAyuda: 'Borrar o Suprimir para quitarlo',
    versosAyuda: 'Intro: verso nuevo · Intro en un verso vacío: estrofa nueva (otra vez: salir)',
    verso: (estrofa: number, verso: number) => `Estrofa ${estrofa}, verso ${verso}`,
  },

  ilustracion: {
    alt: '¿Qué se ve en el dibujo?',
    altAyuda: 'Lo leen en voz alta los lectores de pantalla.',
    decorativa: 'Es solo decorativa: no hace falta describirla',
    paginaPropia: 'La ilustración ocupa su propia página',
    falta: (nombre: string) => `Falta la imagen «${nombre}»`,
    elegir: 'Elegir la imagen…',
    cambiar: 'Cambiar la imagen…',
    menu: 'Opciones de la ilustración',
    abrirCapitulo: 'Abrir el capítulo con este dibujo',
    devolver: 'Pasarla al texto del capítulo',
    quitar: 'Quitar la ilustración',
    subir: 'Subir',
    bajar: 'Bajar',
    arrastrar: 'Arrástrala sobre el título para abrir el capítulo con ella',
  },

  // Audio y video. Solo van en el EPUB de Apple Books, y la tarjeta lo dice
  // siempre: es lo unico que el autor ve en la app y su lector de Kindle no.
  medio: {
    video: 'Video',
    audio: 'Audio',
    soloApple: 'Solo va en el EPUB de Apple Books: Kindle no admite audio ni video.',
    acompana: 'Sigue sonando mientras se lee este capítulo y se corta poco después de pasar al siguiente. Si es su narración o su música, ponlo al principio.',
    sinDescripcion: 'Sin descripción',
    sinPoster: 'Falta la imagen de portada del video (el póster): Apple Books la exige.',
    menu: 'Opciones del audio o del video',
    quitar: 'Quitar',
    insertar: 'Audio o video…',
    altVideo: '¿Qué se ve y se oye?',
    altAudio: '¿Qué se oye?',
    altAyuda: 'Lo leen los lectores de pantalla al llegar al reproductor.',
    decorativo: 'No hace falta describirlo (es solo ambiente)',
    poster: 'Póster',
    elegirPoster: 'Cambiar el póster…',
    falta: 'Este archivo no está en este navegador. Quítalo y vuelve a añadirlo.',
    datos: (duracion: string, tamano: string) => `${duracion} · ${tamano}`,
    contenedores: { mp4: 'MPEG-4', mov: '.mov (QuickTime)', wave: 'WAV', mp3: 'MP3', adts: 'AAC suelto (.aac)', otro: '?' } as Record<string, string>,
    preparar: {
      titulo: (nombre: string) => `Añadir «${nombre}»`,
      leyendo: 'Mirando qué es el archivo…',
      cargando: 'Cargando el conversor (solo la primera vez)…',
      esVideo: (codec: string, ancho: number, alto: number, duracion: string, tamano: string, hdr: boolean) =>
        `Video ${codec}${hdr ? ' HDR' : ''} de ${ancho}×${alto}, ${duracion}, ${tamano}.`,
      esAudio: (codec: string, frecuencia: string, canales: number, duracion: string, tamano: string) =>
        `Audio ${codec}, ${frecuencia}, ${canales === 1 ? 'mono' : canales === 2 ? 'estéreo' : `${canales} canales`}, ${duracion}, ${tamano}.`,
      yaValido: 'Ya está como lo pide Apple Books: entra tal cual.',
      plan: 'Para que Apple Books lo acepte, esto es lo que se le va a hacer. Tu archivo original no se toca.',
      pasos: {
        contenedor: (de: string, soloCaja: boolean) => (soloCaja ? `Pasarlo de ${de} a MPEG-4, sin recodificar.` : `Pasarlo de ${de} a MPEG-4.`),
        videoCodec: (codec: string) => `Recodificar el video a H.264: Apple Books no acepta ${codec}.`,
        videoHdr: 'Recodificar el video a H.264 en color normal (SDR): es HDR, y Apple pide color estándar.',
        videoNegro: 'Recodificar el video a H.264 para que empiece y acabe con un fotograma negro: Apple lo exige.',
        reducir: (antes: string, despues: string) => `Reducirlo de ${antes} a ${despues}: lo que Apple pide para HD, y pesa mucho menos.`,
        audioCodec: (codec: string) => `Pasar el sonido a AAC: Apple Books no acepta ${codec}.`,
        audioFrecuencia: (de: string, a: string) => `Pasar el sonido de ${de} a ${a}: todos los audios del libro tienen que ir a la misma frecuencia.`,
        audioCanales: (canales: number) => `Pasar el sonido de ${canales} canales a estéreo.`,
        metadatos: 'Quitarle los datos de la grabación (dónde se grabó, qué teléfono): no se publican dentro del libro.',
        poster: 'Tomar un fotograma como póster. Luego puedes elegir otro o subir una imagen.',
      },
      soloApple: 'Solo irá en el EPUB de Apple Books: Kindle no admite audio ni video.',
      imposible: {
        formato: { porque: 'No es un archivo de audio o video que se pueda leer.', consejo: 'Expórtalo como .mp4, .mov, .m4a, .mp3 o .wav.' },
        sinPistas: { porque: 'El archivo no trae ni imagen ni sonido.', consejo: 'Vuelve a exportarlo desde donde lo hiciste.' },
        noDecodifica: { porque: 'Este navegador no sabe leer este video o este sonido.', consejo: 'Prueba en Chrome, o expórtalo como .mp4 (H.264) o .m4a.' },
        sinH264: { porque: 'Hay que recodificar el video a H.264, y este navegador no puede.', consejo: 'Prueba en Chrome o en Safari 26, o expórtalo antes en H.264.' },
        sinAac: {
          porque: 'Hay que pasar el sonido a AAC, y este navegador no sabe codificarlo (Safari lo hace desde la versión 26).',
          consejo: 'Actualiza Safari, prueba en Chrome, o pásalo antes a .m4a: en la app Música, Archivo > Convertir > Crear versión AAC.',
        },
      },
      anadir: 'Añadir',
      convertir: 'Convertir y añadir',
      cancelar: 'Cancelar',
      cerrar: 'Cerrar',
      convirtiendo: (porcentaje: number) => `Convirtiendo… ${porcentaje} %`,
      noCerrar: 'Un video largo tarda unos minutos. No cierres esta pestaña.',
      guardando: 'Guardando…',
      parado:
        'Este navegador se quedó parado convirtiendo el archivo, sin dar ningún error (a Safari le pasa con algunos videos verticales). Prueba en Chrome o en Firefox, o expórtalo antes en tu Mac: en QuickTime, Archivo > Exportar como > 1080p.',
      fallo: (mensaje: string) => `No se pudo convertir: ${mensaje}`,
    },
    elegirPosterDialogo: {
      titulo: 'El póster del video',
      ayuda: 'Es la imagen que Apple Books enseña antes de reproducir el video. Mueve el deslizador hasta el fotograma que quieras.',
      momento: 'Fotograma',
      usar: 'Usar este fotograma',
      subir: 'Subir una imagen…',
      subirAyuda: 'Se recorta al centro, a la proporción del video.',
      cargando: 'Sacando el fotograma…',
    },
  },

  imagen: {
    rechazada: {
      heic: 'Es una foto HEIC (la del iPhone). El EPUB solo admite PNG o JPG: ábrela y expórtala como JPG.',
      webp: 'Es una imagen WebP. El EPUB solo admite PNG o JPG: conviértela antes de subirla.',
      tiff: 'Es un TIFF. KDP lo acepta para la portada que se sube aparte, pero dentro del EPUB solo valen PNG o JPG.',
      gif: 'Es un GIF. El EPUB de un libro solo admite PNG o JPG.',
      bmp: 'Es un BMP. El EPUB solo admite PNG o JPG.',
      desconocido: 'No es un PNG ni un JPG de verdad (¿un archivo renombrado?).',
      truncada: 'La imagen está incompleta: parece que se copió a medias. Vuelve a exportarla.',
      ilegible: 'El navegador no consigue abrir esta imagen: puede estar dañada.',
    },
    subiendo: 'Subiendo…',
  },

  // Ajustar UNA imagen: recortarla y ponerla en la resolucion que toca. Es
  // decision de autor (que parte del dibujo se ve), asi que va imagen por
  // imagen. Lo que es decision de ENTREGA (comprimir para Kindle) va en la
  // pantalla de descarga, para todas de una vez: ver `descargar.imagenes`.
  ajustar: {
    abrir: 'Ajustar la imagen…',
    arreglar: 'Arreglar',
    pestanas: 'Para qué tienda',
    resolucion: 'Resolución',
    guardarKindle: 'Guardar para Kindle',
    // La pestaña de Kindle no ajusta OTRA imagen: dice que hacerle a esta al
    // entregarla. Ver la cabecera de ui/AjustarImagen.tsx.
    kindle: {
      marca: 'propio',
      titulo: 'Solo para esta imagen',
      ayuda:
        'El encuadre es el mismo en las dos tiendas: es tu dibujo. Lo que cambia es cuánto puede pesar, porque Amazon cobra la entrega por MB y Apple Books no cobra por el tamaño del archivo.',
      propio: 'Dar a esta imagen un ajuste propio para Kindle',
      general: (calidad: number, grises: boolean) =>
        `Sigue lo que pusiste en «Descargar EPUB»: JPEG de calidad ${calidad}${grises ? ', en blanco y negro' : ''}.`,
      sinComprimir: 'Ahora mismo Kindle recibe esta imagen tal cual, como Apple Books. Se cambia para todas en «Descargar EPUB».',
      resolucionAyuda: (ancho: number, alto: number) => `A Kindle le llegará en ${ancho} × ${alto} px.`,
      volverAlGeneral: 'Volver al ajuste de todas',
      cuando: 'La versión de Kindle se prepara al descargar los EPUB, con lo que guardes aquí.',
      hecho: 'Ajuste de Kindle guardado.',
    },
    titulo: 'Ajustar la imagen',
    ayuda: 'Se guarda como una imagen nueva; la que subiste no se toca, y «Deshacer» la devuelve.',
    original: (ancho: number, alto: number, peso: string) => `Ahora: ${ancho} × ${alto} px · ${peso}`,
    proporcion: 'Proporción',
    proporcionAyuda: 'La de las pantallas de los lectores es alta y estrecha: 2:3 es la que mejor les cabe.',
    aspectos: {
      '2:3': '2:3 · la recomendada',
      '3:4': '3:4 · algo más cuadrada',
      '1:1': 'Cuadrada',
      '3:2': '3:2 · horizontal',
      '4:3': '4:3 · horizontal',
      original: 'La de esta imagen',
    } as Record<string, string>,
    zoom: 'Acercar',
    zoomAyuda: 'Acerca el marco para dejar fuera lo que no quieras.',
    encuadre: 'Qué parte se ve',
    encuadreAyuda: 'Arrastra el dibujo para encuadrarlo. Lo que se ve apagado, fuera del marco, no entra al libro.',
    entera: 'Entra el dibujo entero: no se recorta nada.',
    recorta: (ancho: number, alto: number) =>
      `Se recorta ${[ancho > 0 && `un ${ancho} % del ancho`, alto > 0 && `un ${alto} % del alto`].filter(Boolean).join(' y ')}.`,
    centrar: 'Centrar',
    todo: 'La imagen entera',
    tamano: 'Tamaño final',
    ancho: 'Ancho',
    alto: 'Alto',
    px: 'px',
    sugerido: (ancho: number, alto: number) => `Recomendado: ${ancho} × ${alto} px`,
    usarSugerido: 'Usar el recomendado',
    resultado: (ancho: number, alto: number, peso: string) => `Quedará en ${ancho} × ${alto} px · ${peso}`,
    midiendo: (ancho: number, alto: number) => `Quedará en ${ancho} × ${alto} px · calculando el peso…`,
    formato: 'Formato',
    formatos: { png: 'PNG · sin pérdida', jpeg: 'JPEG · más ligero' } as Record<string, string>,
    formatoAyuda:
      'PNG guarda el dibujo exacto y es lo mejor para Apple Books. JPEG pesa mucho menos; si el libro va a Kindle, comprimir se puede hacer de golpe en «Descargar EPUB».',
    calidad: 'Calidad del JPEG',
    grises: 'Pasarla a blanco y negro',
    aplicar: 'Guardar la imagen ajustada',
    aplicando: 'Ajustando…',
    cancelar: 'Cancelar',
    hecho: 'Imagen ajustada.',
    error: 'No pude ajustar esta imagen en este navegador.',
    sinCambios: 'Así como está, no cambia nada.',
    subira: 'El tamaño que pides es mayor que el trozo que has encuadrado: el dibujo se verá peor, no mejor.',
    tope: 'Más de 5,6 millones de píxeles: Apple Books no lo admite. Baja el tamaño.',
  },

  portada: {
    paraLaCubierta: 'Para la cubierta impresa',
    paraLaCubiertaAyuda: 'El logo de tu sello editorial y su isotipo (el símbolo solo). Van en la cubierta del libro impreso, no en el EPUB.',
    sello: 'Logo del sello',
    selloAyuda: 'Va en la portada (1/6 del ancho, sobre la línea base) y en la contraportada (1/3). Sin él, va el nombre del sello en letra.',
    isotipo: 'Isotipo del sello',
    isotipoAyuda: 'El símbolo solo, sin el nombre: va al pie del lomo cuando el lomo pasa de 8 mm.',
    selloOpaco: 'No tiene fondo transparente: se verá con su recuadro sobre el dibujo.',
    selloClaro: 'Versión clara, para fondos oscuros (hecha por Pubteca)',
    titulo: 'Portada y láminas',
    portada: 'Portada',
    portadaAyuda:
      'Esta portada va dentro del EPUB de Apple Books. En KDP la portada se sube aparte, y ese campo solo acepta JPG o TIFF.',
    contraportada: 'Contraportada',
    contraportadaAyuda: 'Va al final del libro, como última página.',
    incluirContraportada: 'Incluir la contraportada en el libro',
    kindlePideJpg: 'KDP no acepta PNG: en «Descargar EPUB» la tienes en JPG.',
    logo: 'La portadilla',
    logoAyuda:
      'La portadilla es la página del título, antes del primer capítulo. Kindle no usa imagen aquí: allí el título va en texto, que se adapta solo.',
    diseno: {
      pregunta: '¿Qué es lo que vas a subir?',
      opciones: {
        logo: 'Solo el logotipo del título',
        pagina: 'La portadilla entera, ya diseñada',
      },
      ayuda: {
        logo: 'Súbelo monocromático (en negro) y con fondo transparente (PNG): es lo que permite que Pubteca haga sola la versión blanca para el modo oscuro. Debajo, Pubteca pone el subtítulo, tu nombre y el sello.',
        pagina: 'Se trata como una imagen normal y ocupa la página entera, así que Pubteca no le añade nada: el subtítulo, tu nombre y el sello tienen que ir ya en tu diseño. Tampoco hace la versión blanca para el modo oscuro, porque la imagen se respeta tal cual.',
      },
    },
    logoBlanco: 'Así se verá en modo oscuro',
    logoOpaco:
      'Este logo no tiene fondo transparente, así que no puedo hacer la versión blanca: en modo oscuro se verá un recuadro. Expórtalo como PNG con transparencia.',
    sinLogoBlanco:
      'Este logo no tiene versión para el modo oscuro: en Apple Books con fondo oscuro casi no se verá. Si tiene el fondo pintado, expórtalo como PNG con el fondo transparente y vuelve a subirlo; o sube tú una versión blanca.',
    otroLogoBlanco: 'Usar otra versión blanca…',
    laminas: 'Láminas a color',
    laminasAyuda: 'Van solas al principio del libro, antes de la portadilla, cada una en su página.',
    anadirLamina: 'Añadir lámina…',
    elegir: 'Elegir imagen…',
    cambiar: 'Cambiar…',
    quitar: 'Quitar',
    soltar: 'o suéltala aquí',
    medidas: (ancho: number, alto: number, peso: string) => `${ancho} × ${alto} px · ${peso}`,
  },

  extras: {
    titulo: 'Páginas extra',
    ayuda: 'Las páginas que no son capítulos: la dedicatoria, una cita al principio, los agradecimientos…',
    dedicatoria: 'Dedicatoria',
    epigrafe: 'Epígrafe',
    inicio: 'Página al principio',
    final: 'Página al final',
    anadirDedicatoria: '+ Dedicatoria',
    anadirEpigrafe: '+ Epígrafe (una cita)',
    anadirInicio: '+ Página al principio',
    anadirFinal: '+ Página al final',
    yaHay: 'Ya hay una',
    vacio: 'Todavía no hay páginas extra. Ninguna es obligatoria.',
    alPrincipio: 'Al principio, antes del primer capítulo',
    alFinal: 'Al final, después del último capítulo',
    moverAlFinal: 'Llevarla al final',
    moverAlPrincipio: 'Llevarla al principio',
    borrar: 'Borrar la página',
    subir: 'Subir',
    bajar: 'Bajar',
    dedicatoriaAyuda: 'Va sola en su página, centrada y en cursiva.',
    epigrafeAyuda: 'Una cita que abre el libro. Va sola en su página.',
  },

  datos: {
    titulo: 'Datos del libro',
    ayuda: 'Salen en los EPUB, el libro impreso, la cubierta y el libro para la web. Solo el título es obligatorio.',
    paraTiendas: 'Para las tiendas y los créditos',
    /** Los idiomas del LIBRO que se ofrecen: los que tienen textos en core/textos-libro.ts. */
    idiomas: {
      es: 'Español',
      en: 'Inglés',
      ca: 'Catalán',
      gl: 'Gallego',
      eu: 'Euskera',
      pt: 'Portugués',
      fr: 'Francés',
      it: 'Italiano',
      de: 'Alemán',
    } as Record<string, string>,
    campos: {
      titulo: 'Título',
      subtitulo: 'Subtítulo',
      autor: 'Autor o autora',
      sello: 'Sello editorial',
      isbn: 'ISBN',
      isbnAyuda: 'Opcional. Si lo pones, es la identidad del libro para las tiendas.',
      fechaPublicacion: 'Fecha de publicación',
      descripcion: 'Descripción',
      descripcionAyuda: 'También es la sinopsis de la contraportada.',
      derechos: 'Línea de derechos',
      derechosAyuda: '{año} y {autor} se rellenan solos.',
      idioma: 'Idioma del libro',
    },
    identidad: (titulo: string, autor: string) =>
      `Ya descargaste este libro como «${titulo}»${autor ? ` de ${autor}` : ''}. Si ya lo publicaste, cambiar el título o el autor lo convierte en OTRO libro para las tiendas (sin ISBN, su identificador sale de esos dos datos). Si aún no lo has publicado, no pasa nada.`,
  },

  descargar: {
    titulo: 'Descargar los EPUB',
    cambiarDatos: 'Cambiar los datos del libro',
    /** Los nombres de los dos libros en la vista previa. */
    kindle: 'EPUB para Kindle (KDP)',
    apple: 'EPUB para Apple Books',
    afectadas: (n: number) => (n === 1 ? '1 afectada' : `${n} afectadas`),
    reporte: 'Descargar el reporte (.txt)',

    // Como van los archivos: se preparan solos, y aqui se dice si ya estan.
    estado: {
      preparando: 'Preparando los archivos…',
      preparandoDetalle: 'No hace falta que esperes aquí: puedes seguir con el libro.',
      /** Le sigue una de las tres de abajo, con su puntuacion. */
      listos: 'Listos para descargar',
      limpio: '. La revisión no encontró nada.',
      porMirar: (mirar: number) => (mirar === 1 ? '. Hay 1 cosa que conviene mirar.' : `. Hay ${mirar} cosas que conviene mirar.`),
      porArreglar: (arreglar: number, mirar: number) =>
        `, pero hay ${arreglar === 1 ? '1 cosa' : `${arreglar} cosas`} por arreglar${mirar > 0 ? ` y ${mirar} que conviene mirar` : ''}.`,
      verRevision: 'Ver la revisión',
      grande: (peso: string) => `Este libro lleva ${peso} de imágenes.`,
      grandeDetalle: 'Prepararlo ocupa mucha memoria, así que no empieza hasta que tú lo digas.',
      preparar: 'Preparar los archivos',
      impedido: 'Todavía no se puede descargar.',
      impedidoDetalle: 'Arregla lo que dice «Impide descargar».',
      fallo: 'No se pudieron preparar los archivos.',
      reintentar: 'Volver a intentarlo',
    },

    // Que se sube a cada tienda. KDP pide la portada aparte, y quien no lo sabe
    // llega alli sin ella.
    tiendas: {
      kindle: 'Para Kindle',
      kindleDetalle: 'Dos archivos: KDP los pide por separado.',
      apple: 'Para Apple Books',
      appleDetalle: 'Un solo archivo.',
      libro: 'El libro (EPUB)',
      portada: 'La portada (JPG)',
      descargar: 'Descargar',
      /** El nombre completo de cada boton: tres «Descargar» seguidos suenan igual. */
      descargarKindle: 'Descargar el EPUB para Kindle',
      descargarPortada: 'Descargar la portada para Kindle',
      descargarApple: 'Descargar el EPUB para Apple Books',
      preparando: 'Preparando…',
      sinPreparar: 'Sin preparar',
      aproximado: (tamano: string) => `Unos ${tamano}`,
      entrega: (dolares: string) => `entrega ≈ ${dolares}`,
      entregaAyuda: 'La entrega la descuenta Amazon en cada venta, por MB, con la regalía del 70 % (EE. UU.).',
      medidas: (ancho: number, alto: number) => `${ancho} × ${alto}`,
      aparte: 'La portada no va dentro del EPUB de Kindle.',
      cambiarPortada: 'Cambiarla en «Cubierta»',
      sinDibujo: 'Todavía no tiene dibujo',
      portadaFallo: 'No se pudo componer. ¿Sin conexión?',
      conPortada: 'con su portada',
      conPortadaYTexto: 'con la portada de «Cubierta»',
      sinPortada: 'sin portada',
      medios: (videos: number, audios: number) =>
        [videos === 1 ? '1 video' : videos > 1 ? `${videos} videos` : '', audios === 1 ? '1 audio' : audios > 1 ? `${audios} audios` : ''].filter(Boolean).join(' y '),
      sinMedios: 'El audio y el video no van en Kindle: solo en el EPUB de Apple Books.',
    },

    // Una sola revision, con dos montones. Ver revision-descarga.ts.
    revision: {
      titulo: 'Revisión',
      arreglar: 'Hay que arreglarlo',
      mirar: 'Conviene mirarlo',
      nadaImpide: 'Nada de esto te impide descargar.',
      soloEn: (tienda: string) => `Solo ${tienda}`,
      ver: (n: number) => `Ver dónde (${n})`,
      ocultar: 'Ocultar',
      varios: {
        capituloSinTitulo: (n: number) => `${n} capítulos no tienen título ni etiqueta: el libro tomaría su primer párrafo como título.`,
        paginaSinTitulo: (n: number) => `${n} páginas extra no tienen título: el libro tomaría su primer párrafo como título.`,
      },
      lote: {
        titulo: (n: number) => (n === 1 ? 'Pubteca puede arreglar 1 imagen sin recortarla' : `Pubteca puede arreglar ${n} imágenes sin recortarlas`),
        tambienKindle: 'Además, a Kindle irán en JPEG.',
        arreglarUna: 'Arreglarla',
        arreglarVarias: 'Arreglarlas',
        comprimir: 'Comprimir para Kindle',
        arreglando: 'Arreglando…',
        hecho: (n: number) => (n === 1 ? 'Arreglada 1 imagen.' : `Arregladas ${n} imágenes.`),
        comprimidas: 'A Kindle irán en JPEG.',
        nada: 'Este navegador no pudo arreglar ninguna imagen.',
      },
      identidad: 'Ya lo descargaste con otro título u otro autor',
      sinFuentes: 'No se pudo cargar la letra del libro (¿sin conexión?): el EPUB de Apple Books usará la Baskerville del sistema.',
      portadaSinTexto: 'No se pudo poner el texto en la portada (¿sin conexión para las letras?): el EPUB de Apple Books lleva el dibujo limpio.',
    },

    // Decision de ENTREGA, no de autor: va aqui y vale para todas las imagenes
    // del libro, para no configurarlas una por una.
    imagenes: {
      sinComprimir: 'Imágenes para Kindle: sin comprimir',
      comprimidas: (calidad: number) => `Imágenes para Kindle: en JPEG, calidad ${calidad}`,
      propias: (n: number) => (n === 1 ? 'Imágenes para Kindle: 1 con su propio ajuste' : `Imágenes para Kindle: ${n} con su propio ajuste`),
      porMb: 'Amazon cobra la entrega por MB.',
      bajarian: (antes: string, ahora: string) => `En JPEG pesarían unos ${ahora} en vez de ${antes}.`,
      ahorro: (antes: string, ahora: string) => `${antes} → ${ahora}`,
      cambiar: 'Cambiar',
      cerrar: 'Cerrar',
      ayuda: 'Solo cambia lo que recibe Kindle: a Apple Books van tal como las subiste, y tus originales no se tocan.',
      comprimir: 'Comprimirlas en JPEG para Kindle',
      calidad: 'Calidad',
      calidadAyuda: 'Entre 70 y 85 casi no se nota al leer y el archivo baja mucho.',
      grises: 'Pasarlas a blanco y negro',
      grisesAyuda:
        'Casi todos los Kindle son de tinta electrónica en gris: así pesan bastante menos y en esos lectores se ven igual.',
      sinAhorro:
        'Con estas imágenes, comprimir no ahorra nada: el PNG ya las guarda mejor que el JPEG. Las que no mejoren se mandan tal cual.',
      calculando: 'Calculando…',
      noSePudo: 'No pude calcular el tamaño aquí. Lo verás junto al EPUB cuando esté listo.',
      transparencia:
        'JPEG no guarda transparencias: lo transparente saldrá blanco. Kindle hace eso de todas formas.',
      soloKindle: 'La portada y el logo no entran al EPUB de Kindle, así que no se comprimen.',
    },
  },

  // Las dos tiendas, como las nombra la interfaz cuando hay que separar lo
  // que le toca a cada una (los avisos de una imagen, el recordatorio antes de
  // descargar). El reparto esta en app/avisos.ts.
  tiendas: {
    apple: 'Apple Books',
    kindle: 'Kindle',
    lista: 'Lista',
  },

  niveles: {
    bloquea: { icono: '⛔', palabra: 'Impide descargar' },
    error: { icono: '✗', palabra: 'Error' },
    aviso: { icono: '!', palabra: 'Aviso' },
    nota: { icono: 'i', palabra: 'Nota' },
  },

  problemas: {
    sinTitulo: 'El libro no tiene título.',
    sinTexto: 'El libro no tiene ningún capítulo con texto.',
    capituloSinTitulo: 'Un capítulo no tiene título ni etiqueta: el libro tomaría su primer párrafo como título.',
    paginaSinTitulo: 'Una página extra no tiene título: el libro tomaría su primer párrafo como título.',
    faltaImagen: 'Una ilustración no tiene imagen: no entrará al libro.',
    capituloVacio: 'Un capítulo está vacío: no saldrá en el libro.',
    faltaMedio: 'Un audio o un video no está en este navegador: no entrará al libro.',
    mediosPesan: 'Con el audio y el video, el EPUB de Apple Books pasa de 500 MB, lo máximo que Apple recomienda. Se puede publicar, pero tarda en bajar.',
    sinPoster: 'Un video no tiene póster: Apple Books no lo aceptaría. Elígelo en su tarjeta.',
    mediosPasanLimite: 'Con el audio y el video, el EPUB de Apple Books pasaría de 2 GB, lo máximo que Apple acepta. Quita o acorta algún video.',
  } satisfies Record<ClaveProblema, string>,

  // Cada grupo de avisos dice la CONSECUENCIA para el lector, no el tecnicismo.
  // `uno`, cuando le pasa a una sola cosa y en plural sonaria raro.
  grupos: {
    noEsImagen: {
      titulo: 'Imágenes que no se pueden abrir',
      consejo: 'No entran al libro. Expórtalas como PNG o JPG.',
      uno: { titulo: 'Una imagen que no se puede abrir', consejo: 'No entra al libro. Expórtala como PNG o JPG.' },
    },
    faltaImagen: {
      titulo: 'Ilustraciones sin imagen',
      consejo: 'No entran al libro. Elige la imagen en su tarjeta.',
      uno: { titulo: 'Una ilustración no tiene imagen: no entrará al libro' },
    },
    recursoAusente: {
      titulo: 'Una imagen usada dos veces con papeles distintos',
      consejo: 'Usa una imagen distinta para el logo y para las ilustraciones.',
    },
    transparencia: {
      titulo: 'Con zonas transparentes: Kindle las pinta de blanco',
      consejo: 'Aplánalas sobre su fondo al exportarlas.',
      uno: { titulo: 'Con zonas transparentes: Kindle las pinta de blanco', consejo: 'Aplánala sobre su fondo al exportarla.' },
    },
    cmyk: {
      titulo: 'En CMYK: en pantalla los colores salen apagados o raros',
      consejo: 'Conviértelas a sRGB.',
      uno: { titulo: 'En CMYK: en pantalla los colores salen apagados o raros', consejo: 'Conviértela a sRGB.' },
    },
    p3: {
      titulo: 'En Display P3: los colores cambian de un lector a otro',
      consejo: 'Expórtalas en sRGB (Procreate y el iPad usan P3 por defecto).',
      uno: { titulo: 'En Display P3: los colores cambian de un lector a otro', consejo: 'Expórtala en sRGB (Procreate y el iPad usan P3 por defecto).' },
    },
    pixeles: {
      titulo: 'Demasiado grandes para Apple Books (más de 5,6 millones de píxeles)',
      consejo: 'Redúcelas.',
      uno: { titulo: 'Demasiado grande para Apple Books (más de 5,6 millones de píxeles)', consejo: 'Redúcela.' },
    },
    portadaLadoCorto: { titulo: 'Portada pequeña para Apple Books', consejo: 'Apple pide al menos 1400 px en el lado corto.' },
    portadaBaja: { titulo: 'Portada algo baja para pantallas de alta resolución', consejo: 'KDP recomienda 2500 px de alto o más.' },
    resolucion: {
      titulo: 'Se verán borrosas en pantallas grandes',
      consejo: 'Lo ideal es 1600 × 2400 px (horizontal, 2400 × 1600).',
      uno: { titulo: 'Se verá borrosa en pantallas grandes', consejo: 'Lo ideal es 1600 × 2400 px (horizontal, 2400 × 1600).' },
    },
    horizontal: {
      titulo: 'Horizontales: en pantallas verticales se verán reducidas',
      consejo: '',
      uno: { titulo: 'Horizontal: en pantallas verticales se verá reducida' },
    },
    proporcion: { titulo: 'Con franjas vacías en algunas pantallas', consejo: 'La proporción ideal es 2:3 (por ejemplo 1600 × 2400).' },
    peso: {
      titulo: 'Pesadas: encarecen la tarifa de entrega de Kindle',
      consejo: 'Comprímelas: Amazon cobra la entrega por MB.',
      uno: { titulo: 'Pesada: encarece la tarifa de entrega de Kindle', consejo: 'Comprímela: Amazon cobra la entrega por MB.' },
    },
    logoOpaco: { titulo: 'Logo sin fondo transparente: en modo oscuro se verá un recuadro', consejo: 'Súbelo como PNG transparente.' },
    sinLogoBlanco: { titulo: 'Sin logo blanco: en modo oscuro el logo casi no se verá', consejo: 'Sube el logo en negro sobre transparente y se genera solo.' },
    sinPortada: { titulo: 'Sin portada: el EPUB de Apple Books sale sin portada interna', consejo: 'Súbela en «Portada y láminas».' },
    capituloVacio: {
      titulo: 'Capítulos vacíos que no salen en el libro',
      consejo: '',
      uno: { titulo: 'Un capítulo está vacío: no saldrá en el libro' },
    },
    sinDescripcion: {
      titulo: 'Ilustraciones sin descripción: los lectores de pantalla dirán solo «Ilustración»',
      consejo: 'Escribe qué se ve en cada una, o márcalas como decorativas.',
      uno: { titulo: 'Una ilustración sin descripción: los lectores de pantalla dirán solo «Ilustración»', consejo: 'Escribe qué se ve en ella, o márcala como decorativa.' },
    },
    soloApple: {
      titulo: 'El audio y el video solo van en el EPUB de Apple Books',
      consejo: 'KDP no acepta libros con audio ni video: el EPUB de Kindle sale sin ellos, y el texto queda igual.',
    },
    faltaMedio: {
      titulo: 'Audio o video que no está en este navegador',
      consejo: 'No entra al libro. Quítalo y vuelve a añadirlo.',
      uno: { titulo: 'Un audio o un video no está en este navegador: no entrará al libro', consejo: 'Quítalo y vuelve a añadirlo.' },
    },
    sinPoster: {
      titulo: 'Videos sin póster: Apple Books no los acepta',
      consejo: 'Elige el póster en la tarjeta de cada video.',
      uno: { titulo: 'Un video no tiene póster: Apple Books no lo acepta', consejo: 'Elígelo en su tarjeta.' },
    },
    medioSinDescripcion: {
      titulo: 'Audio y video sin descripción: un lector de pantalla no sabrá qué es',
      consejo: 'Escribe qué se ve y se oye en cada uno, o márcalos como ambiente.',
      uno: { titulo: 'Un audio o un video sin descripción: un lector de pantalla no sabrá qué es', consejo: 'Escribe qué se ve y se oye, o márcalo como ambiente.' },
    },
    otro: { titulo: '', consejo: '' },
  } satisfies Record<ClaveGrupo, { titulo: string; consejo: string; uno?: { titulo: string; consejo?: string } }>,

  importar: {
    titulo: 'Importar',
    elegir: 'Elegir archivos…',
    soltar: 'o suelta el archivo en cualquier parte de esta página',
    soltarDetalle:
      'Un .docx de Word con el libro entero, o tus capítulos en .md o .txt (con sus imágenes, si las tienen). También puedes pegar el texto.',
    pegar: 'Pegar texto…',
    /** El nombre de lo que se importa cuando no viene de un archivo. */
    textoPegado: 'Texto pegado',
    pegarAyuda: 'Pega aquí el texto (Cmd+V o Ctrl+V). La cursiva se conserva si viene de Word, Pages o Google Docs.',
    pegarListo: 'Usar este texto',
    leyendo: 'Leyendo el documento…',
    noEntiendo: (nombre: string) => `No sé leer «${nombre}». Pubteca entiende .docx, .md, .txt y, para las ilustraciones, PNG y JPG.`,
    docxYOtros: 'Importa el .docx solo: un documento de Word ya trae sus capítulos e imágenes.',
    variosDocx: 'Importa los .docx de uno en uno.',
    error: (nombre: string, mensaje: string) => `No pude leer «${nombre}»: ${mensaje}`,
    cancelar: 'Cancelar',
    // pantalla de cortes
    revisa: 'Revisa dónde empieza cada capítulo',
    revisaAyuda:
      'Pubteca propone los cortes; tú decides. Abre un capítulo para ver su texto: «Cortar aquí» en cualquier línea empieza otro. «No cortar aquí» lo une con el anterior.',
    cortarAqui: 'Cortar aquí',
    noCortar: 'No cortar aquí',
    motivos: {
      estiloTitulo: 'Tiene el estilo «Título 1» de Word',
      lineaCapitulo: 'Parece la cabecera de un capítulo',
      saltoDePagina: 'Hay un salto de página',
      manual: 'Lo cortaste tú',
      archivo: 'Empieza un archivo',
      lineaSuelta: 'Esta línea suelta parece un título',
    },
    parrafosDe: (n: number) => (n === 1 ? '1 párrafo' : `${n} párrafos`),
    sinTexto: 'Sin texto',
    empiezaAqui: '¿Empieza aquí un capítulo?',
    /** Una linea del manuscrito, citada en la lista. */
    cita: (linea: string) => `«${linea}»`,
    /** Las dudas de un mismo capitulo, juntas en una linea cuando en el libro hay muchas. */
    dudas: (n: number, primera: string) =>
      n === 1 ? `1 línea más podría empezar un capítulo: «${primera}»` : `${n} líneas más podrían empezar un capítulo: «${primera}»…`,
    indiceAMano: (n: number) =>
      `Índice escrito a mano · ${n === 1 ? '1 línea' : `${n} líneas`}. No se corta ahí: Pubteca hace el índice sola.`,
    buscar: {
      falta: '¿Falta un capítulo?',
      escribe: 'Escribe una palabra de su título',
      ninguna: (texto: string) => `Ninguna línea lleva «${texto}».`,
      encontradas: (n: number) => (n === 1 ? '1 línea' : `${n} líneas, las más cortas primero`),
      primeras: (n: number, total: number) => `Las ${n} más cortas de ${total} líneas. Escribe otra palabra del título para acotar.`,
      dentroDe: (nombre: string) => `Dentro de «${nombre}»`,
      yaEs: (n: number) => `Ya es el capítulo ${n} de la lista`,
    },
    indice: (n: number) =>
      n === 1
        ? 'La primera línea parece el índice del libro: no se cortó ahí.'
        : `Las ${n} primeras líneas parecen el índice del libro, no capítulos: no se cortó ahí.`,
    indiceAyuda:
      'Pubteca hace el índice sola, con los capítulos que importes: el escrito a mano no entra en el libro, salvo que cortes en la línea que lo encabeza. Si alguna de esas líneas sí empieza un capítulo, abre el índice en la lista y pulsa «Cortar aquí» en ella.',
    lineaSiguiente: 'El título es la línea siguiente',
    usarLineaSiguiente: 'Usar la línea siguiente como título',
    esTexto: 'Es texto, no título',
    /** El titulo y el autor que se leyeron en la primera pagina del manuscrito. */
    datos: {
      pregunta: '¿Son estos el título y el autor?',
      soloTitulo: '¿Es este el título del libro?',
      ayuda: 'Pubteca lo leyó en las primeras líneas del manuscrito. Corrige aquí lo que haga falta.',
      usar: 'Sí, usar estos datos en el libro',
    },
    antes: 'Antes del primer capítulo',
    huerfanos: {
      dedicatoria: 'Es la dedicatoria: llevarla a «Páginas extra»',
      fuera: 'No lo importes (por ejemplo, la portadilla: Pubteca la hace sola con los datos del libro)',
      yaHay: 'El libro ya tiene dedicatoria',
      imagenes: 'Las imágenes de esta parte no se importan.',
      primerCapitulo: '¿Es el primer capítulo? Abre el texto y pulsa «Cortar aquí» en su primera línea.',
    },
    asiQueda: 'Así queda',
    resumen: {
      capitulos: (n: string) => `${n} capítulos`,
      capitulo: '1 capítulo',
      parrafos: (n: string) => `${n} párrafos`,
      enfasis: (n: string) => `${n} cursivas y negritas`,
      escenas: (n: string) => `${n} cambios de escena`,
      versos: (n: string) => `${n} versos`,
      ilustraciones: (n: string) => `${n} ilustraciones`,
      descartados: (n: string) => `${n} elementos descartados`,
    },
    vacios: (n: number) =>
      n === 1
        ? 'Un capítulo no tiene texto. ¿Era un índice escrito a mano?'
        : `${n} capítulos no tienen texto. ¿Era un índice escrito a mano?`,
    quitarVacios: 'Quitar esos cortes',
    descartado: 'Lo que un EPUB no puede llevar',
    descartadoQue: {
      table: 'tablas',
      ul: 'listas',
      ol: 'listas numeradas',
      s: 'tachados',
      u: 'subrayados',
      a: 'enlaces',
      sup: 'superíndices',
      sub: 'subíndices',
      br: 'saltos de línea sueltos',
      nota: 'notas al pie',
    } as Record<string, string>,
    /** Por que se queda fuera cada cosa. Las claves son DESCARTABLES, de importar/docx.ts. */
    descartadoPorque: {
      table: 'Un EPUB de novela no lleva tablas, y en la pantalla de un móvil no caben.',
      ul: 'Las listas no forman parte del formato del libro.',
      ol: 'Las listas no forman parte del formato del libro.',
      s: 'El tachado no se conserva.',
      u: 'El subrayado no se conserva: en un libro se usa la cursiva.',
      a: 'Los enlaces se quedan como texto.',
      sup: 'Los superíndices no se conservan.',
      sub: 'Los subíndices no se conservan.',
      br: 'Un salto de línea suelto se convierte en un párrafo nuevo (y dentro de una cita, en un verso nuevo).',
      nota: 'El formato del libro no tiene notas al pie: la llamada se queda como [1] en el texto y la nota, como un párrafo al final del documento. Revisa dónde quieres que vayan.',
    } as Record<string, string>,
    faltan: (n: number) =>
      n === 1
        ? 'Una ilustración pide una imagen que no venía con los archivos:'
        : `${n} ilustraciones piden imágenes que no venían con los archivos:`,
    faltanAyuda: 'Puedes importarlas igual y elegir cada imagen después en su tarjeta.',
    sobrantes: (n: number) =>
      n === 1
        ? 'Una imagen no la pide ninguna marca del texto, así que no se importa:'
        : `${n} imágenes no las pide ninguna marca del texto, así que no se importan:`,
    sobrantesAyuda: 'Puedes añadirlas después en su sitio con el «+» entre párrafos.',
    inservibles: (n: number) =>
      n === 1
        ? 'Una imagen del documento no es PNG ni JPG y no puede ir en el EPUB:'
        : `${n} imágenes del documento no son PNG ni JPG y no pueden ir en el EPUB:`,
    inserviblesAyuda: 'Su sitio queda marcado en el capítulo para que la cambies.',
    sinCortes: 'Todavía no hay ningún capítulo. Pulsa «Cortar aquí» en la línea donde empieza el primero.',
    vistaPrevia: 'Vista previa',
    verCapitulo: 'Ver',
    confirmar: (n: number) => (n === 1 ? 'Importar 1 capítulo' : `Importar ${n} capítulos`),
    descartar: 'No es esto, descartar',
    confirmarDescartar: '¿Descartar esta importación? Se pierde lo que has corregido en la lista de capítulos.',
    importando: 'Importando…',
    lineas: (n: string) => `${n} líneas`,
    ilustracion: 'Ilustración',
    video: 'Video',
    audio: 'Audio',
    escena: 'Cambio de escena',
    versos: 'Versos',
  },

  impreso: {
    titulo: 'Libro impreso',
    intro: 'El interior de tu libro en un PDF, listo para imprimir.',
    sinCapitulos: 'Todavía no hay capítulos que imprimir.',
    error: (detalle: string) => `No se pudo componer el libro: ${detalle}`,
    sinFuentes: 'No se pudo traer la letra (¿sin conexión?). Vuelve a intentarlo cuando haya red.',
    componiendo: 'Componiendo…',
    paginas: (n: number) => (n === 1 ? '1 página' : `${n} páginas`),

    // Lo que Pubteca no puede decidir por el autor: va arriba y siempre a la vista.
    destino: {
      titulo: 'Dónde lo imprimes',
      kdp: 'Amazon KDP',
      ingram: 'IngramSpark',
      imprenta: 'Una imprenta',
      ayuda: {
        kdp: 'Los márgenes ya cumplen lo que pide Amazon.',
        ingram: 'Los márgenes y la última página en blanco ya van como los pide.',
        imprenta: 'Pregúntale qué tamaño y qué márgenes quiere.',
      },
    },
    formato: {
      corte: 'Tamaño',
      corteNombre: (pulgadas: string, cm: string) => `${pulgadas} in · ${cm} cm`,
      corteAyuda: { usual: 'El de casi todas las novelas.', manejable: 'Uno más manejable, también de novela.', otro: 'El de casi todas las novelas es 6 × 9 in.' },
      personalizado: 'Personalizado, en milímetros',
      personalizadoAyuda: 'El que te pida tu imprenta. KDP e IngramSpark solo aceptan los de la lista.',
      ancho: 'Ancho',
      alto: 'Alto',
      papel: 'Papel',
      crema: 'Crema',
      blanco: 'Blanco',
      papelAyuda: 'Crema para novelas; blanco si lleva fotos.',
      soloBlanco: 'A color, Amazon e IngramSpark solo imprimen en papel blanco.',
      tinta: 'Tinta',
      negro: 'Negro',
      color: 'Color',
      tintaAyuda: 'Las imágenes salen a color. El texto sigue en negro.',
      clase: 'Clase de color',
      clases: { estandar: 'Estándar', premium: 'Premium' },
      clasesAyuda: {
        estandar: 'Más barato: para dibujos y algunas ilustraciones.',
        premium: 'Más caro: papel más grueso y colores más vivos, para fotos y álbumes.',
      },
    },
    creditos: {
      isbn: 'ISBN del libro impreso',
      isbnPista: 'Si lo tienes',
      isbnAyuda: 'No es el del EPUB. Sin él, Amazon te da uno gratis.',
      isbnMal: {
        forma: 'Un ISBN son 13 cifras (o 10, si es antiguo), con o sin guiones.',
        prefijo: 'Un ISBN de 13 cifras empieza por 978 o 979: este número es de otra cosa, no de un libro.',
        control: (esperado: string) => `El dígito de control no cuadra: con las cifras de antes tendría que ser ${esperado}. Revisa el número que te dio la agencia; el error puede estar en cualquier cifra.`,
      },
    },

    // Los estilos de libro: los de Pubteca y los que guarda el autor.
    estilos: {
      titulo: 'Estilo',
      nombres: { clasico: 'Clásico', elegante: 'Elegante', moderno: 'Moderno', grande: 'Letra grande', compacto: 'Compacto' },
      descripciones: {
        clasico: 'Como casi todas las novelas.',
        elegante: 'Letra antigua, márgenes anchos y el número al pie.',
        moderno: 'Sin cabeceras ni adornos, y con aire entre líneas.',
        grande: 'Para leer sin esfuerzo. Salen más páginas.',
        compacto: 'Menos páginas: cuesta menos imprimirlo.',
      },
      tuyo: 'Un estilo tuyo.',
      guardar: 'Guardar como estilo mío',
      guardarAyuda: 'Para usar estos ajustes en cualquiera de tus libros. Se guarda en este navegador.',
      nombre: 'Nombre del estilo',
      repetido: 'Ya tienes un estilo con ese nombre.',
      aceptar: 'Guardar',
      cancelar: 'Cancelar',
      actualizar: (nombre: string) => `Guardar los cambios en «${nombre}»`,
      borrar: (nombre: string) => `Borrar «${nombre}»`,
      confirmarBorrar: (nombre: string) => `¿Borrar «${nombre}» de tus estilos? Este libro no cambia.`,
      siBorrar: 'Borrar',
      guardado: (nombre: string) => `Guardaste el estilo «${nombre}». Ya está en todos tus libros.`,
      borrado: (nombre: string) => `Borraste el estilo «${nombre}».`,
      sinSitio: 'Este navegador no deja guardar estilos (¿ventana privada?). Los ajustes de este libro sí se guardan.',
    },

    // Los archivos, y como van.
    estado: {
      preparando: 'Preparando el PDF…',
      separando: 'Pasando las imágenes a colores de imprenta…',
      listo: 'Listo para descargar.',
      mirar: (n: number) => (n === 1 ? 'Hay 1 cosa que conviene mirar.' : `Hay ${n} cosas que conviene mirar.`),
      pesado: 'Este libro lleva muchas imágenes.',
      pesadoDetalle: 'Preparar su PDF ocupa mucha memoria, así que no empieza hasta que tú lo digas.',
      pesadoColor: 'Pasar sus colores a los de imprenta puede tardar un minuto o más, así que no empieza hasta que tú lo digas.',
      preparar: 'Preparar el PDF',
      fallo: 'No se pudo preparar el PDF.',
    },
    archivos: {
      para: { kdp: 'Para Amazon KDP', ingram: 'Para IngramSpark', imprenta: 'Para tu imprenta' },
      dos: { kdp: 'Dos archivos: KDP los pide por separado.', otros: 'Dos archivos, por separado.' },
      interior: 'El interior (PDF)',
      detalle: { negro: 'en blanco y negro', color: 'a color' },
      descargar: 'Descargar el PDF del interior',
      cubierta: 'La cubierta (PDF)',
      cubiertaDetalle: 'Se hace en su pantalla',
      sinImagen: (nombre: string) => `No se pudo leer «${nombre}»: sale como un recuadro gris.`,
    },
    /** Lo que una imprenta puede pedir por su nombre. Va plegado: a casi nadie le hace falta. */
    datos: {
      titulo: 'Datos para la imprenta',
      formato: 'Formato',
      tamano: 'Tamaño',
      sinSangrado: (medida: string) => `${medida}, sin sangrado`,
      tinta: 'Tinta',
      negro: 'Negro, a una tinta; imágenes en grises',
      color: 'Texto en negro, a una tinta; imágenes en CMYK, perfil ISO Coated v2 300 % (FOGRA39)',
      tintaMaxima: 'Tinta máxima',
      letras: 'Letras',
      incrustadas: 'Incrustadas',
      paginas: 'Páginas',
      paginasEn: { crema: (n: number) => `${n}, en papel crema`, blanco: (n: number) => `${n}, en papel blanco` },
    },

    // «Más opciones»: lo que ya trae bien puesto cada estilo.
    mas: {
      titulo: 'Más opciones',
      detalle: 'Letra, márgenes, capítulos, números de página y qué páginas lleva.',
      abrir: 'Abrir',
      cerrar: 'Cerrar',
      nombreAbrir: 'Abrir más opciones',
      nombreCerrar: 'Cerrar más opciones',
      sinCambios: (estilo: string) => `Todo como viene en «${estilo}».`,
      cambios: (n: number, lista: string) => `Has cambiado ${n}: ${lista}.`,
      cambiado: 'Cambiado',
      volver: 'Volver a lo del estilo',
      temas: { letra: 'Letra', margenes: 'Márgenes', capitulos: 'Capítulos', numeros: 'Números de página y cabeceras', paginas: 'Qué páginas lleva' },
      /** Lo mismo, dentro de una frase. */
      enFrase: { letra: 'la letra', margenes: 'los márgenes', capitulos: 'los capítulos', numeros: 'los números de página', paginas: 'qué páginas lleva' },
      valores: {
        letra: (fuente: string, puntos: string) => `${fuente}, ${puntos} puntos`,
        margenes: (dentro: string, fuera: string, arriba: string, abajo: string) => `Dentro ${dentro}, fuera ${fuera}, arriba ${arriba}, abajo ${abajo} mm`,
        capitulos: { derecha: 'Empiezan en la página de la derecha', seguidos: 'Empiezan en la página siguiente' },
        numeros: { arriba: 'Arriba', abajo: 'Abajo' },
        cabeceras: { titulo: 'con el título del libro', autor: 'con tu nombre', ninguna: 'sin cabecera' },
        paginas: { portada: 'portada', creditos: 'créditos', indice: 'índice', colofon: 'nota final', extras: (n: number) => (n === 1 ? '1 página extra' : `${n} páginas extra`) },
      },
    },
    letra: {
      fuente: 'Letra del libro',
      fuenteAyuda: 'Seis letras de libro. Al cambiarla, el tamaño se ajusta solo.',
      cuerpo: 'Tamaño de la letra',
      cuerpoAyuda: 'Entre 10 y 12 se lee bien en papel.',
      interlineado: 'Espacio entre líneas',
      interlineadoAyuda: 'Entre 120 y 150 % es lo cómodo.',
      sangria: 'Hueco al empezar cada párrafo',
      sangriaAyuda: 'La sangría, en em: el ancho de una «M». El primer párrafo de un capítulo va sin ella.',
      puntos: (pt: string) => `${pt} puntos`,
      porcentaje: (pct: number, pt: string) => `${pct} % · ${pt} puntos`,
      em: (em: string) => `${em} em`,
      alineacion: 'Bordes del texto',
      justificado: 'Rectos a los dos lados, cortando palabras con guion',
      bandera: 'Recto solo a la izquierda, sin cortar palabras',
      asiQueda: 'Así queda',
      medida: (letras: number, lineas: number) => `${letras} letras por línea y ${lineas} líneas por página. Lo cómodo: entre 45 y 75 letras.`,
    },
    margenes: {
      interior: 'Dentro (lomo)',
      exterior: 'Fuera',
      superior: 'Arriba',
      inferior: 'Abajo',
      ayuda: 'En milímetros, del borde del papel al texto. Si uno se queda corto, se sube solo y sale en los avisos.',
      medianil: (mm: string, paginas: number) => `Con ${paginas} páginas, el de dentro necesita al menos ${mm} mm.`,
    },
    capitulos: {
      impar: 'Empezar siempre en la página de la derecha',
      imparAyuda: 'Como en casi todos los libros.',
      caida: 'Altura del título',
      alta: 'Arriba',
      media: 'A un tercio de la página',
      baja: 'Más abajo',
      escena: 'Cambio de escena',
      adorno: (adorno: string) => `Con su adorno: ${adorno}`,
      blanco: 'Con una línea en blanco',
      escenaAyuda: 'Arriba o al pie de una página lleva siempre el adorno, para que no se pierda.',
    },
    numeros: {
      cabecera: 'Arriba de la página izquierda',
      cabeceraAyuda: 'En la derecha va el título del capítulo.',
      cabeceraTitulo: 'El título del libro',
      cabeceraAutor: 'Tu nombre',
      cabeceraNinguna: 'Nada',
      folio: 'Número de página',
      arriba: 'Arriba, hacia fuera',
      abajo: 'Abajo, en el centro',
      preliminares: 'Páginas antes del capítulo 1',
      sin: 'Sin número, como casi todas las novelas',
      romanos: 'En romanos: i, ii, iii',
    },
    lleva: {
      ayuda: 'La portada y los créditos van siempre; los créditos dicen «Edición impresa». Las páginas en blanco las pone Pubteca, para que cada parte empiece donde toca.',
      anteportada: 'Una hoja con solo el título, al principio',
      anteportadaAyuda: 'La anteportada.',
      indice: 'Índice, con sus números de página',
      colofon: 'Una nota al final con la letra que lleva el libro',
      colofonAyuda: 'El colofón.',
      extras: 'Páginas extra',
      extrasAyuda: 'El libro impreso puede llevar su propio orden.',
      sinExtras: 'Este libro no tiene páginas extra.',
      antes: 'Antes de la novela',
      despues: 'Después de la novela',
      subir: 'Subir',
      bajar: 'Bajar',
      dedicatoria: 'Dedicatoria',
      epigrafe: 'Epígrafe',
      laminas: (n: number) => `Láminas a color (${n})`,
      enGrises: 'En grises',
      aColor: 'A color',
      omitir: 'No ponerlas',
      laminasAyuda: 'Para que salgan a color, elige «Color» en «Tinta».',
    },
    plan: {
      titulo: 'Cómo quedan las páginas',
      ayuda: 'De dos en dos, como el libro abierto. Toca una para verla grande.',
      verTodas: (n: number) => `Ver las ${n} páginas`,
      verMenos: 'Ver solo las primeras',
      blanca: 'en blanco',
      clases: {
        anteportada: 'Solo el título',
        lamina: 'Lámina',
        portada: 'Portada',
        creditos: 'Créditos',
        dedicatoria: 'Dedicatoria',
        epigrafe: 'Epígrafe',
        extra: 'Página extra',
        indice: 'Índice',
        capitulo: 'Capítulo',
        colofon: 'Nota final',
      },
      pagina: (n: number) => `Página ${n}`,
      folio: (folio: string) => `lleva el número ${folio}`,
      anterior: 'Anterior',
      siguiente: 'Siguiente',
    },
    /** De cada aviso, que pasa y que hacer. */
    avisos: {
      titulo: 'Antes de imprimir',
      todoBien: 'Nada que avisar.',
      faltanGlifos: { que: (signos: string) => `A esta letra le faltan signos: ${signos}`, haz: 'Saldrían como un hueco. Prueba otra letra.' },
      adornoSinGlifo: { que: (adorno: string, usado: string) => `Los cambios de escena llevan «${usado}», no «${adorno}»`, haz: 'Esta letra no tiene ese signo.' },
      lineaDesbordada: { que: (paginas: string) => `Una palabra se sale del renglón (página ${paginas})`, haz: 'Es muy larga y no hay por dónde partirla. Prueba una letra más pequeña.' },
      guionEnImpar: { que: (paginas: string) => `Una página de la derecha acaba con una palabra cortada (${paginas})`, haz: 'No se pudo evitar. Cambiar algo de ese párrafo suele arreglarlo.' },
      ilustracionPerdida: { que: (nombres: string) => `Falta la imagen: ${nombres}`, haz: 'Vuelve a subirla en su capítulo.' },
      sinParticion: { que: (idioma: string) => `Pubteca no sabe cortar palabras en ${idioma}`, haz: 'Quedarán huecos entre palabras. Prueba con el texto recto solo a la izquierda.' },
      resolucionBaja: {
        que: (lista: string, n: number) => `${lista} ${n === 1 ? 'se verá borrosa' : 'se verán borrosas'} en papel`,
        haz: 'Sube una más grande: hacen falta 300 puntos por pulgada (ppi) al tamaño en que se imprime.',
      },
      ppi: (nombre: string, ppi: number) => `«${nombre}» (${ppi} ppi)`,
      margenSubido: { que: (lista: string) => `Pubteca ha subido un margen: ${lista}`, haz: 'Con menos, algo quedaría demasiado cerca del borde.' },
      margen: (lado: string, elegido: string, usado: string, porque: string) => `${lado}, de ${elegido} a ${usado} mm, ${porque}`,
      porque: {
        medianil: 'el del lomo para este número de páginas',
        destino: 'el que pide quien lo imprime',
        cabecera: 'para que la cabecera quede dentro',
        folio: 'para que el número al pie quede dentro',
      },
      paginasFueraDeRango: { que: (paginas: number, min: number, max: number) => `${paginas} páginas: Amazon admite de ${min} a ${max}`, haz: 'Depende del tamaño, el papel y la tinta. Prueba a cambiar alguno.' },
      tintaNoDisponible: { que: (destino: string, clase: string) => `${destino} no imprime en color ${clase.toLocaleLowerCase('es')} en este tamaño`, haz: (otra: string) => `Prueba el ${otra.toLocaleLowerCase('es')}, u otro tamaño.` },
      colorSinImagenes: { que: 'Pagarías color sin usarlo', haz: 'El libro no lleva ninguna imagen: en blanco y negro sale igual y cuesta menos.' },
      medidaFuera: { que: (n: number) => `${n} letras por línea: cansa leerlo`, haz: 'Lo cómodo es entre 45 y 75. Cambia el tamaño de la letra o los márgenes.' },
      mediosFuera: { que: (n: number) => (n === 1 ? 'Un audio o video no va en papel' : `${n} audios y videos no van en papel`), haz: 'En el EPUB de Apple Books siguen estando.' },
      laminasOmitidas: { que: (n: number) => (n === 1 ? 'Una lámina se queda fuera del libro impreso' : `${n} láminas se quedan fuera del libro impreso`), haz: 'Así lo elegiste en «Qué páginas lleva».' },
      isbnNoValido: { que: (isbn: string) => `El ISBN del libro impreso no es válido: ${isbn}`, haz: (motivo: string) => motivo },
      sinIsbn: { que: 'Sin ISBN del libro impreso', haz: 'Para Amazon no hace falta: te da uno gratis. IngramSpark y las imprentas te piden el tuyo.' },
      sinTitulo: { que: 'El libro no tiene título', haz: 'La portada saldría en blanco.' },
      sinAutor: { que: 'El libro no tiene autor', haz: 'La portada y los derechos irían sin nombre.' },
      blancasSeguidas: { que: (cuantas: number, desde: number) => `${cuantas} páginas en blanco seguidas desde la ${desde}`, haz: 'Amazon no admite más de 4 (10 al final).' },
    },
  },

  cubierta: {
    titulo: 'Cubierta',
    /** Le sigue «Cambiar», que lleva a «Libro impreso»: de alli salen las tres cosas. */
    para: (destino: string, tamano: string, papel: string) => `${destino}, ${tamano}, ${papel}.`,
    destinos: { kdp: 'Para Amazon KDP', ingram: 'Para IngramSpark', imprenta: 'Para tu imprenta' },
    papeles: { crema: 'papel crema', blanco: 'papel blanco' },
    cambiar: 'Cambiar',
    componiendo: 'Componiendo el interior para medir el lomo…',
    error: (detalle: string) => `No se pudo componer la cubierta: ${detalle}`,
    sinFuentes: 'No se pudieron traer las letras (¿sin conexión?). Vuelve a intentarlo cuando haya red.',

    estilos: {
      titulo: 'Elige un estilo',
      muestras: 'Son muestras con un dibujo de ejemplo. Con el tuyo las verás de verdad.',
      subir: 'Subir mi dibujo',
      muestraRotulo: 'Título',
      muestraTitulo: 'El título de tu libro',
      muestraAutor: 'Tu nombre',
      nombres: { minimo: 'Mínimo', clasico: 'Clásico', cartel: 'Cartel', franja: 'Franja', esquina: 'Esquina', vertical: 'Vertical' },
      descripciones: {
        minimo: 'solo tu nombre y el sello: el título ya viene en el dibujo.',
        clasico: 'el título arriba, tu nombre debajo y el sello al pie.',
        cartel: 'el título en mayúsculas grandes, a todo el ancho.',
        franja: 'una franja clara al pie: se lee sobre cualquier dibujo.',
        esquina: 'todo abajo a la izquierda, con el sello a la derecha.',
        vertical: 'el título girado, en el borde de fuera.',
      },
    },
    vista: {
      titulo: 'Tu cubierta',
      guias: 'Ver por dónde se corta',
      prueba: 'Ver los colores como saldrán impresos',
      lomo: (mm: string, paginas: number) => `El lomo mide ${mm} mm: sale de tus ${paginas} páginas.`,
      lomoPropio: (mm: string) => `El lomo mide ${mm} mm: el que has puesto aquí debajo.`,
      muestra: 'El código de barras gris es una muestra: no sale en el PDF.',
      lomoManual: 'Ancho del lomo de tu plantilla',
      lomoManualAyuda: 'IngramSpark y cada imprenta lo calculan con su papel. En 0, el de Amazon.',
      sinDibujo: 'Todavía sin dibujo',
      sinDibujoAyuda: 'Sale de este color, liso.',
      cambiarColor: 'Cambiar el color',
    },
    mover: {
      enPortada: 'Mover en la portada:',
      detras: 'Detrás:',
      piezas: { titulo: 'Título', autor: 'Autor', sello: 'Sello', codigo: 'Código', selloContra: 'Sello', sinopsis: 'Sinopsis' },
      /** Lo que oye quien no ve en que cara esta: hay dos sellos. */
      completas: { titulo: 'El título', autor: 'El autor', sello: 'El sello de la portada', codigo: 'El código de barras', selloContra: 'El sello de la contraportada', sinopsis: 'La sinopsis' },
      movida: 'movida',
      toca: 'Toca una pieza, aquí o en el dibujo, y arrástrala.',
      ayuda: 'Arrástrala. Con el teclado, pulsa Intro y muévela con las flechas: 1 mm cada vez, 5 con Mayúsculas. Se pega sola a los centros, a los márgenes y a las otras; con Alt va suelta.',
      ayudaTamano: 'Para cambiar su tamaño, tira de una esquina, usa el número o las teclas + y −.',
      tamano: 'Tamaño',
      tamanoCodigo: 'Más pequeño del 90 %, los lectores no lo leen bien.',
      codigoFijo: 'El código de barras no se mueve mientras su hueco quede libre: Amazon pone ahí el suyo.',
      alinear: {
        titulo: 'Alinear en su cara',
        ayudas: {
          izquierda: 'Al margen de la izquierda',
          centro: 'Al centro, a lo ancho',
          derecha: 'Al margen de la derecha',
          arriba: 'Al margen de arriba',
          medio: 'Al centro, a lo alto',
          abajo: 'Abajo, a la línea del sello',
        },
      },
      aSuSitio: 'A su sitio',
      todas: 'Todas a su sitio',
    },

    estado: {
      preparando: 'Preparando los archivos…',
      separando: 'Pasando los colores a los de imprenta…',
      sinPerfil: 'No se pudieron traer los colores de imprenta (¿sin conexión?). Vuelve a intentarlo cuando haya red.',
      fallo: 'No se pudieron preparar los archivos.',
    },
    archivos: {
      pdf: 'La cubierta (PDF)',
      pdfDetalle: 'Contraportada, lomo y portada',
      descargarPdf: 'Descargar el PDF de la cubierta',
      interior: 'El interior (PDF)',
      interiorDetalle: 'Está en «Libro impreso»',
      pantallas: 'Para pantallas',
      pantallasAyuda: 'La misma portada, para tu ebook y para enseñarla.',
      jpg: 'La portada para Kindle (JPG)',
      jpgDetalle: 'La misma que en «Descargar EPUB»',
      enEpub: 'Ponerla también en el EPUB de Apple Books',
      enEpubAyuda: { conDibujo: 'Si no, ese EPUB lleva tu dibujo limpio, sin este texto.', sinDibujo: 'Si no, ese EPUB sale sin portada hasta que subas tu dibujo.' },
      png: 'La cubierta entera (PNG)',
      pngDetalle: 'Para tu web o tus redes',
      descargarPng: 'Descargar el PNG de la cubierta',
    },
    datos: {
      color: 'Color',
      rgb: 'RGB (sRGB)',
      cmyk: 'CMYK, perfil ISO Coated v2 300 % (FOGRA39)',
      hoja: 'Hoja',
      conSangrado: (medida: string) => `${medida}, con sangrado de 3,2 mm`,
      lomo: 'Lomo',
      lomoDe: (mm: string, paginas: number, papel: string) => `${mm} mm, para ${paginas} páginas en ${papel}`,
      texto: 'Texto',
      vectores: 'En vectores, letras incrustadas',
    },

    mas: {
      detalle: 'Qué texto lleva, encuadre del dibujo, colores, lomo, código de barras y color del PDF.',
      sinCambios: 'Todo como lo recomienda Pubteca.',
      volver: 'Volver a lo recomendado',
      temas: { texto: 'Qué texto lleva', dibujo: 'Qué parte del dibujo se ve', colores: 'Colores', lomo: 'Texto del lomo', codigo: 'Código de barras', pdf: 'Color del PDF' },
      enFrase: { texto: 'qué texto lleva', dibujo: 'qué parte del dibujo se ve', colores: 'los colores', lomo: 'el texto del lomo', codigo: 'el código de barras', pdf: 'el color del PDF' },
      valores: {
        texto: { titulo: 'título', autor: 'autor', sinopsis: 'sinopsis', nada: 'Ninguno' },
        dibujo: { centro: 'El centro', otra: 'La que has elegido', nada: 'No hay dibujo todavía' },
        colores: { solos: 'Los que mejor se leen', tuyos: 'Los que has elegido' },
        codigo: { generar: 'Con tu ISBN', sinIsbn: 'El hueco, hasta que pongas el ISBN', kdp: 'El hueco, para el de Amazon' },
      },
    },
    texto: {
      titulo: 'El título en la portada',
      tituloAyuda: 'Quítalo si tu dibujo ya lo trae.',
      autor: 'Tu nombre en la portada',
      autorAyuda: 'Quítalo si tu dibujo ya lo trae. En el lomo sigue.',
      sinopsis: 'La sinopsis en la contraportada',
      sinopsisAyuda: 'Es la descripción de «Datos del libro».',
    },
    dibujo: {
      ayuda: 'Un dibujo casi nunca tiene la forma justa de la cubierta, y se recorta un poco. Elige qué parte se queda: 0 % es el borde de la izquierda, o el de arriba.',
      portada: 'Portada',
      contraportada: 'Contraportada',
      horizontal: 'De lado a lado',
      vertical: 'De arriba abajo',
      cabe: (eje: string) => `${eje} cabe justo: no hay nada que mover.`,
      cabeEntero: 'Tiene justo la forma de la cubierta: se ve entero.',
      sinDibujo: 'Todavía no hay dibujo que encuadrar. Se sube en «Portada y láminas».',
    },
    colores: {
      fondo: 'Lomo y contraportada',
      fondoAyuda: 'Donde no hay dibujo.',
      fondoAuto: 'El del borde del dibujo',
      letras: 'Letras',
      tinta: { auto: 'La que mejor se lee', clara: 'Clara', oscura: 'Oscura' },
      piezas: { titulo: 'Título', autor: 'Autor', sello: 'Sello', sinopsis: 'Sinopsis', lomo: 'Lomo' },
    },
    lomo: {
      leyenda: 'Se lee',
      descendente: 'De arriba abajo',
      ascendente: 'De abajo arriba',
      ayuda: 'De arriba abajo es lo habitual en Amazon (norma ISO 6357).',
    },
    codigo: {
      leyenda: 'En la contraportada',
      generar: 'Hacerlo con tu ISBN',
      kdp: 'Dejar el hueco: Amazon pone el suyo',
      sinIsbn: 'Pon el ISBN del impreso en «Libro impreso» y sale solo.',
      suelto: 'Solo el código, para tu propio diseño',
      sueltoAyuda: '50,8 × 30,5 mm, con su margen en blanco.',
      svg: 'Descargar en SVG',
      png300: 'Descargar en PNG',
      muestraSinIsbn: 'MUESTRA · FALTA EL ISBN',
      muestraKdp: 'AQUÍ PONE KDP EL SUYO',
    },
    pdf: {
      leyenda: 'Colores del PDF de la cubierta',
      nombres: { rgb: 'De pantalla (RGB)', cmyk: 'De imprenta (CMYK)' },
      ayudas: {
        rgb: 'Más vivos. Quien lo imprime los convierte, y alguno puede salir más apagado.',
        cmyk: 'Lo que ves con «Ver los colores como saldrán impresos» es lo que sale.',
      },
      recomendado: (destino: string) => `Lo recomendado para ${destino}`,
      para: { kdp: 'Amazon', ingram: 'IngramSpark', imprenta: 'una imprenta' },
      solo: 'Si cambias dónde lo imprimes, cambia solo.',
    },

    /** De cada aviso, que pasa y que hacer. */
    avisos: {
      titulo: 'Antes de imprimir',
      todoBien: 'Nada que avisar.',
      dibujos: { portada: 'El dibujo de portada', contraportada: 'El de contraportada' },
      resolucionArte: { que: (dibujo: string, ppi: number) => `${dibujo} se verá borroso en papel (${ppi} ppi)`, haz: (ancho: number, alto: number) => `Hacen falta ${ancho} × ${alto} píxeles para llegar a 300 ppi. Sube uno más grande.` },
      sinPortada: { que: 'Todavía no hay dibujo de portada', haz: 'Se sube en «Portada y láminas». Mientras, la portada sale de un color liso.' },
      lomoSinTexto: { que: (paginas: number) => `Con ${paginas} páginas, el lomo va sin texto`, haz: (minimo: number) => `Solo se admite desde ${minimo}.` },
      lomoEstrecho: { que: 'El lomo va sin texto', haz: 'Es tan estrecho que no se leería.' },
      isotipoOmitido: { que: (mm: string) => `El símbolo de tu sello no cabe en el lomo (${mm} mm)`, haz: 'Hacen falta 8 mm.' },
      sinIsotipo: { que: 'En el lomo cabe el símbolo de tu sello', haz: 'Si lo tienes, súbelo en «Portada y láminas».' },
      codigoSinIsbn: {
        que: 'Falta el ISBN del libro impreso',
        haz: { kdp: 'Sin él no hay código de barras. Amazon pone el suyo en el hueco.', otros: 'Sin él, el hueco del código de barras sale en blanco. IngramSpark y las imprentas te piden el tuyo.' },
      },
      codigoKdp: {
        que: 'El hueco del código de barras queda libre',
        haz: { kdp: 'Amazon pone ahí el suyo.', otros: 'Eso sirve para Amazon, que pone el suyo. Aquí elige «Hacerlo con tu ISBN».' },
      },
      codigoMovido: { que: 'Has movido el código de barras', haz: 'Ya no está donde Amazon pone el suyo. Si la subes a KDP, mira en su vista previa que no tape nada.' },
      velo: { que: (pieza: string) => `${pieza} lleva una sombra suave detrás`, haz: 'Para que se lea sobre el dibujo.' },
      contrasteBajo: { que: (pieza: string, contraste: string) => `${pieza} cuesta de leer (contraste ${contraste}:1)`, haz: 'Prueba otro estilo, otra parte del dibujo u otro color de letra.' },
      sinopsisCortada: { que: 'La sinopsis no cabe entera, y se corta', haz: 'Acórtala en «Datos del libro».' },
      lomoDeIngram: { que: 'Falta el ancho del lomo de la plantilla de IngramSpark', haz: 'Se pone debajo del dibujo. Mientras, va el de Amazon, que puede no coincidir.' },
      piezasSeTocan: { que: (a: string, b: string) => `${a} y ${b.toLocaleLowerCase('es')} se pisan`, haz: 'Muévelos un poco.' },
      piezas: {
        titulo: 'El título',
        autor: 'El autor',
        sello: 'El sello',
        sinopsis: 'La sinopsis',
        lomoTitulo: 'El título del lomo',
        lomoAutor: 'El autor del lomo',
        isotipo: 'El símbolo del lomo',
        selloContra: 'El sello de la contraportada',
        codigo: 'El código',
      },
    },
  },

  web: {
    titulo: 'Libro para la web',
    que: 'Tu libro, o una muestra, listo para leerse en un sitio web: el tuyo o uno nuevo. Descargas un .zip que se sube tal cual a cualquier hosting, o que quien lleve tu sitio (una persona o una IA) integra con dos líneas.',
    cargando: 'Abriendo…',
    publicar: {
      titulo: 'Qué se publica',
      ayuda: 'Todo viene marcado. Desmarca lo que no quieras en abierto: si dejas capítulos fuera, el libro web se presenta como una muestra y lo dice al final.',
      extra: 'Página extra',
      entero: 'Se publica el libro entero.',
      muestra: (n: number, total: number) => `Es una muestra: ${n} de ${total} capítulos.`,
      ninguno: 'No queda ningún capítulo marcado: no hay nada que publicar.',
      todo: 'Marcar todo',
      siempre: 'La portada, las láminas y la página de derechos van siempre.',
    },
    enlaces: {
      titulo: 'Dónde se consigue el libro',
      ayuda: 'Opcional. Las tiendas o la página donde está el libro completo. Salen como botones en la última página del libro web.',
      etiqueta: 'Nombre',
      etiquetaEjemplo: 'Amazon',
      url: 'Dirección',
      urlEjemplo: 'https://…',
      mal: 'No parece una dirección web: este enlace no saldrá.',
      anadir: 'Añadir enlace',
      quitar: (n: number) => `Quitar el enlace ${n}`,
    },
    lectura: {
      titulo: 'Cómo se abre el libro',
      ayuda: 'Lo que ve quien llega por primera vez. Cada lector puede cambiarlo después en «Aa», junto con el tema, el tamaño, el interlineado y la alineación.',
      modo: 'Lectura',
      desplazar: 'Desplazar',
      desplazarTexto: 'De corrido, bajando por la página, como un artículo.',
      paginas: 'Pasar páginas',
      paginasTexto: 'Como en Kindle o Apple Books: deslizando el dedo, tocando los lados, con las flechas del teclado o con los botones.',
      letra: 'Tipo de letra',
      letraAyuda: 'Las seis van dentro del libro web, así que se ven igual en cualquier teléfono u ordenador. Quien lee solo descarga la que usa.',
      sistema: 'Del sistema',
      sistemaTexto: 'La del aparato de cada lector: no se descarga nada.',
    },
    imagenes: {
      titulo: 'Imágenes',
      aligerar: 'Aligerar las imágenes para la web',
      ayuda: 'Recomendado. Las ilustraciones grandes se reducen a 1600 px de lado largo y se guardan en JPEG: en pantalla se ven igual y cargan mucho antes. Tus originales no se tocan, y los EPUB tampoco.',
      aligeradas: (antes: string, ahora: string) => `Las imágenes pasaron de ${antes} a ${ahora}.`,
    },
    copiar: 'Lo que se publica en la web se puede copiar: no hay forma real de impedirlo. Si no quieres el libro entero en abierto, publica una muestra.',
    preparar: 'Preparar el libro web',
    preparando: 'Preparando…',
    otraVez: 'Volver a preparar',
    bloqueado: 'Antes hay que arreglar esto:',
    listo: 'El libro web está listo.',
    desactualizado: 'Has cambiado el libro desde que se preparó. Vuelve a prepararlo para descargar la versión actual.',
    descargar: 'Descargar el libro web (.zip)',
    detalle: (tamano: string, partes: number, imagenes: number, letras: number) =>
      `${tamano} · ${partes} partes · ${imagenes === 1 ? '1 imagen' : `${imagenes} imágenes`} · ${letras === 1 ? '1 letra' : `${letras} letras`}`,
    sinLetras: 'No se pudieron traer las letras (¿sin conexión?): el libro web se abre con la letra del aparato de cada lector. Vuelve a prepararlo con conexión para incluirlas.',
    esMuestra: 'Es una muestra: el lector lo dice en la portada y en la última página.',
    sinMedios: (videos: number, audios: number) =>
      `El libro web lleva solo texto e ilustraciones, de momento. Se quedan fuera ${videos === 1 ? '1 video' : `${videos} videos`} y ${audios === 1 ? '1 audio' : `${audios} audios`}.`,
    como: {
      titulo: 'Cómo publicarlo',
      tal: {
        titulo: 'Tal cual',
        texto: 'Descomprime el .zip y sube la carpeta a cualquier hosting de archivos estáticos (Netlify, GitHub Pages, el FTP de tu dominio…). El libro se abre en index.html.',
      },
      incrustado: {
        titulo: 'En WordPress, Wix o Squarespace',
        texto: 'Publica la carpeta como en el punto anterior e incrústala en tu página con un bloque de HTML.',
      },
      integrado: {
        titulo: 'Integrado en tu sitio',
        texto: 'Pásale el .zip a quien lleve tu sitio, o a una IA: dentro va un LEEME.md con las instrucciones. Es copiar dos cosas y escribir dos líneas.',
      },
      probar: 'Para echarle un vistazo en tu equipo puedes abrir index.html con doble clic. Los temas y el tamaño de letra aparecen cuando está publicado.',
    },
  },

  menu: 'Más opciones',
  cerrar: 'Cerrar',
  deshacer: 'Deshacer',
  credito: 'Una producción de Victor Guerra',
}

/**
 * La forma de los textos de la interfaz. Sale del español, que es el original.
 *
 * SIN `as const` a proposito: con el, cada cadena tendria su tipo literal y
 * `en.ts` solo podria repetir las palabras en español. Asi `Ui` dice «aqui va
 * un string» y el compilador exige que esten TODAS las claves, con la misma
 * forma y la misma firma en las funciones.
 */
export type Ui = typeof ui

/**
 * La lista de capitulos de una importacion a medias, para que recargar no se
 * lleve los cortes hechos a mano.
 *
 * Se guarda en vez de avisar antes de salir porque Safari no enseña ese aviso en
 * el iPad ni en el iPhone, y el iPad ademas cierra pestañas por su cuenta: ahi no
 * hay a quien preguntar.
 *
 * Va en una base APARTE de la de los libros: subir la version de aquella por algo
 * que dura un rato la bloquearia mientras hubiera otra pestaña abierta, y un
 * fallo aqui no puede tocar un libro.
 *
 * Lleva el manuscrito entero, asi que se borra en cuanto sobra: al importar y al
 * descartar. La que se quedo sin nadie, porque se cerro la pestaña, a los
 * `DIAS_LISTA` dias.
 */
import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Sitio } from './direccion'
import type { Importacion } from './importacion'

const NOMBRE_BD = 'pubteca-listas'

/**
 * La forma de `Importacion` con la que se guardo. Si `Importacion` cambia hay que
 * subirlo: una lista de antes no se intenta leer. Lo vigila su test.
 */
export const FORMATO_LISTA = 1

/** Cuanto se guarda una lista que nadie toca. */
export const DIAS_LISTA = 7

/** Lo que no cambia al corregir. Aparte, para no reescribir las imagenes del manuscrito en cada clic. */
type Documento = Pick<Importacion, 'bloques' | 'imagenes'>
type Correcciones = Omit<Importacion, keyof Documento>

/** El libro al que se le añaden los capitulos, y la pantalla desde la que se empezo. */
export interface DeLibro extends Sitio {
  readonly libro: string
}

interface Esquema extends DBSchema {
  documentos: { key: string; value: Documento & { readonly id: string } }
  correcciones: {
    key: string
    value: { readonly id: string; readonly formato: number; readonly cuando: number; readonly de: DeLibro | null; readonly correcciones: Correcciones }
  }
}

export type Listas = IDBPDatabase<Esquema>

export interface ListaGuardada {
  readonly importacion: Importacion
  readonly de: DeLibro | null
}

// `async` aunque no espere a nada: en una ventana privada, abrir puede lanzar en
// vez de fallar, y quien llama solo mira la promesa.
export async function abrirListas(): Promise<Listas> {
  return openDB<Esquema>(NOMBRE_BD, 1, {
    upgrade(db) {
      db.createObjectStore('documentos', { keyPath: 'id' })
      db.createObjectStore('correcciones', { keyPath: 'id' })
    },
  })
}

/** Guarda la lista tal como esta. El documento solo se escribe la primera vez. */
export async function guardarLista(db: Listas, id: string, importacion: Importacion, de: DeLibro | null, cuando: number): Promise<void> {
  const { bloques, imagenes, ...correcciones } = importacion
  const tx = db.transaction(['documentos', 'correcciones'], 'readwrite')
  const documentos = tx.objectStore('documentos')
  const siFalta = async (): Promise<void> => {
    if ((await documentos.getKey(id)) === undefined) await documentos.put({ id, bloques, imagenes })
  }
  // Lo corregido, lo primero: si la pestaña se cierra ahora mismo, ya esta pedido.
  await Promise.all([
    tx.objectStore('correcciones').put({ id, formato: FORMATO_LISTA, cuando, de, correcciones }),
    siFalta(),
    tx.done,
  ])
}

/** null si ya no esta, o si es de una version anterior de la app. */
export async function leerLista(db: Listas, id: string): Promise<ListaGuardada | null> {
  const tx = db.transaction(['documentos', 'correcciones'])
  const [documento, resto] = await Promise.all([tx.objectStore('documentos').get(id), tx.objectStore('correcciones').get(id)])
  if (!documento || resto?.formato !== FORMATO_LISTA) return null
  return { importacion: { ...resto.correcciones, bloques: documento.bloques, imagenes: documento.imagenes }, de: resto.de }
}

export async function borrarLista(db: Listas, id: string): Promise<void> {
  const tx = db.transaction(['documentos', 'correcciones'], 'readwrite')
  await Promise.all([tx.objectStore('documentos').delete(id), tx.objectStore('correcciones').delete(id), tx.done])
}

/** Borra las que se quedaron sin nadie. Devuelve cuantas. */
export async function limpiarListas(db: Listas, ahora: number): Promise<number> {
  const tx = db.transaction(['documentos', 'correcciones'], 'readwrite')
  let borradas = 0
  for (const l of await tx.objectStore('correcciones').getAll()) {
    if (l.formato === FORMATO_LISTA && ahora - l.cuando < DIAS_LISTA * 24 * 60 * 60 * 1000) continue
    void tx.objectStore('correcciones').delete(l.id)
    void tx.objectStore('documentos').delete(l.id)
    borradas += 1
  }
  await tx.done
  return borradas
}

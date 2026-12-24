import { describe, expect, it, vi } from 'vitest'
import { mismaHuella, Preparador } from '../src/app/preparador'

/**
 * Los archivos se preparan antes de pulsar «Descargar» y se conservan mientras
 * el libro no cambie. Lo que no puede pasar nunca es bajar el de ANTES de una
 * correccion: el autor lo subiria a la tienda sin enterarse.
 */

/** Un trabajo que termina cuando lo dice el test. */
function trabajo<T>() {
  let resolver: (v: T) => void = () => undefined
  let rechazar: (e: Error) => void = () => undefined
  const promesa = new Promise<T>((r, x) => {
    resolver = r
    rechazar = x
  })
  const hacer = vi.fn(() => promesa)
  return { hacer, acabar: (v: T) => resolver(v), fallar: (e: Error) => rechazar(e) }
}
/** Deja correr lo que ya esta resuelto. */
const turno = (): Promise<void> => new Promise((r) => setTimeout(r, 0))

const texto = { capitulos: 1 }
const antes = [texto, 'portada']
const despues = [{ capitulos: 1 }, 'portada']

describe('conservar lo preparado', () => {
  it('la huella se compara por identidad, parte por parte', () => {
    expect(mismaHuella(antes, [texto, 'portada'])).toBe(true)
    expect(mismaHuella(antes, despues)).toBe(false)
    expect(mismaHuella([texto], antes)).toBe(false)
  })

  it('lo prepara una vez, y sigue ahi al volver a pedirlo', async () => {
    const pr = new Preparador<string>()
    const t = trabajo<string>()
    pr.pedir(antes, t.hacer)
    expect(pr.de(antes)).toEqual({ fase: 'preparando' })
    t.acabar('epub')
    await turno()
    pr.pedir([...antes], t.hacer)
    expect(pr.de([...antes])).toEqual({ fase: 'listo', valor: 'epub' })
    expect(t.hacer).toHaveBeenCalledTimes(1)
  })

  it('el de otro libro no se da nunca, aunque nadie lo haya soltado aun', async () => {
    const pr = new Preparador<string>()
    const t = trabajo<string>()
    pr.pedir(antes, t.hacer)
    t.acabar('viejo')
    await turno()
    expect(pr.de(despues)).toEqual({ fase: 'nada' })
  })

  it('al cambiar el libro se suelta ya: pueden ser cientos de MB', async () => {
    const soltado = vi.fn()
    const pr = new Preparador<string>(soltado)
    const t = trabajo<string>()
    pr.pedir(antes, t.hacer)
    t.acabar('viejo')
    await turno()
    pr.conservar([...antes])
    expect(soltado).not.toHaveBeenCalled()
    pr.conservar(despues)
    expect(soltado).toHaveBeenCalledExactlyOnceWith('viejo')
    expect(pr.de(antes)).toEqual({ fase: 'nada' })
  })
})

describe('el libro cambia mientras se prepara', () => {
  it('lo que llega tarde se tira', async () => {
    const soltado = vi.fn()
    const pr = new Preparador<string>(soltado)
    const t = trabajo<string>()
    pr.pedir(antes, t.hacer)
    pr.conservar(despues)
    expect(pr.de(antes)).toEqual({ fase: 'nada' })
    t.acabar('viejo')
    await turno()
    expect(pr.de(antes)).toEqual({ fase: 'nada' })
    expect(pr.de(despues)).toEqual({ fase: 'nada' })
    expect(soltado).toHaveBeenCalledExactlyOnceWith('viejo')
  })

  it('uno cada vez, y de los que esperan solo el ultimo', async () => {
    const pr = new Preparador<string>()
    const [uno, dos, tres] = [trabajo<string>(), trabajo<string>(), trabajo<string>()]
    const final = [{ capitulos: 1 }, 'portada']
    pr.pedir(antes, uno.hacer)
    pr.pedir(despues, dos.hacer)
    pr.pedir(final, tres.hacer)
    // Dos libros ilustrados a la vez no caben en la memoria de un iPad.
    expect(dos.hacer).not.toHaveBeenCalled()
    expect(tres.hacer).not.toHaveBeenCalled()
    expect(pr.de(final)).toEqual({ fase: 'preparando' })
    uno.acabar('viejo')
    await turno()
    expect(pr.de(final)).toEqual({ fase: 'preparando' })
    expect(dos.hacer).not.toHaveBeenCalled()
    tres.acabar('el bueno')
    await turno()
    expect(pr.de(final)).toEqual({ fase: 'listo', valor: 'el bueno' })
  })

  it('si se deshace el cambio, vale el que ya estaba en marcha', async () => {
    const pr = new Preparador<string>()
    const [uno, dos, otra] = [trabajo<string>(), trabajo<string>(), trabajo<string>()]
    pr.pedir(antes, uno.hacer)
    pr.pedir(despues, dos.hacer)
    pr.pedir([...antes], otra.hacer)
    uno.acabar('epub')
    await turno()
    expect(pr.de(antes)).toEqual({ fase: 'listo', valor: 'epub' })
    expect(dos.hacer).not.toHaveBeenCalled()
    expect(otra.hacer).not.toHaveBeenCalled()
  })

  it('al salir del libro, lo que esperaba turno ya no se hace', async () => {
    const pr = new Preparador<string>()
    const [uno, dos] = [trabajo<string>(), trabajo<string>()]
    pr.pedir(antes, uno.hacer)
    pr.pedir(despues, dos.hacer)
    pr.soltar()
    uno.acabar('viejo')
    await turno()
    expect(dos.hacer).not.toHaveBeenCalled()
  })
})

describe('un fallo', () => {
  it('se cuenta, no se reintenta solo, y se puede volver a pedir', async () => {
    const pr = new Preparador<string>()
    const mal = trabajo<string>()
    pr.pedir(antes, mal.hacer)
    mal.fallar(new Error('sin memoria'))
    await turno()
    expect(pr.de(antes)).toEqual({ fase: 'fallo', error: 'sin memoria' })
    const bien = trabajo<string>()
    pr.pedir(antes, bien.hacer)
    bien.acabar('epub')
    await turno()
    expect(pr.de(antes)).toEqual({ fase: 'listo', valor: 'epub' })
  })

  it('el de un libro que ya cambio no se enseña, y no para al siguiente', async () => {
    const pr = new Preparador<string>()
    const [mal, bien] = [trabajo<string>(), trabajo<string>()]
    pr.pedir(antes, mal.hacer)
    pr.pedir(despues, bien.hacer)
    mal.fallar(new Error('sin memoria'))
    bien.acabar('epub')
    await turno()
    expect(pr.de(despues)).toEqual({ fase: 'listo', valor: 'epub' })
  })
})

it('avisa a quien lo pinta en cada cambio, con una foto nueva', async () => {
  const pr = new Preparador<string>()
  const fotos: unknown[] = []
  const dejar = pr.suscribir(() => fotos.push(pr.leer()))
  const t = trabajo<string>()
  pr.pedir(antes, t.hacer)
  t.acabar('epub')
  await turno()
  expect(new Set(fotos).size).toBe(2)
  dejar()
  pr.soltar()
  expect(fotos).toHaveLength(2)
})

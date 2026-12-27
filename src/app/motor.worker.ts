/**
 * El hilo del motor. Solo recibe, corre `correrMotor` y devuelve: ver motor.ts.
 *
 * Los EPUB vuelven TRANSFERIDOS, no copiados: son del hilo y nadie los vuelve a
 * usar aqui, y con un libro ilustrado son cientos de MB.
 */
import { atender, memoriaPropia } from './hilo'
import { correrMotor } from './motor'

atender(self, correrMotor, (r) => [
  ...new Set(r.resultados.flatMap((x) => x.segmentos.flatMap((s) => (s instanceof Uint8Array ? memoriaPropia(s) : [])))),
])

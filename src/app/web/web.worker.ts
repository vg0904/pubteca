/**
 * El hilo del libro web. Solo recibe, corre `correrWeb` y devuelve: ver
 * motor.ts. El .zip vuelve TRANSFERIDO, no copiado.
 */
import { atender, memoriaPropia } from '../hilo'
import { correrWeb } from './motor'

atender(self, correrWeb, (r) => (r.bytes ? memoriaPropia(r.bytes) : []))

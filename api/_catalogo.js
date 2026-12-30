// Precios, fotos y perfumes nuevos que se editan desde el panel (hash de Redis id → cambio)
import { randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { redis } from './_db.js'
import { aplicarPrecios } from '../src/data/precios.js'
import { aplicarCambios } from '../src/data/cambios.js'

const require = createRequire(import.meta.url)
export const BASE = aplicarPrecios(require('../src/productos.json'))

const CHANGES_KEY = 'wf:catalogo'
const FIRST_NEW_ID = 100000
const photoKey = (code) => `wf:foto:${code}`

export async function allChanges() {
  const flat = (await redis('HGETALL', CHANGES_KEY)) || []
  const out = []
  for (let i = 1; i < flat.length; i += 2) {
    try { out.push(JSON.parse(flat[i])) } catch { /* registro dañado: se ignora */ }
  }
  return out.sort((a, b) => a.id - b.id)
}
export const allProducts = async () => aplicarCambios(BASE, await allChanges())
export const saveChange = (c) => redis('HSET', CHANGES_KEY, String(c.id), JSON.stringify(c))
export const deleteChange = (id) => redis('HDEL', CHANGES_KEY, String(id))
export const nextId = async () => FIRST_NEW_ID + Number(await redis('INCR', 'wf:catalogo:numero'))

// Solo JPEG (el panel convierte la foto antes de mandarla)
const MAX_PHOTO = 700 * 1024
export function readPhoto(dataUrl) {
  const b64 = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(String(dataUrl))?.[1]
  const bytes = b64 && Buffer.from(b64, 'base64')
  return bytes && bytes.length <= MAX_PHOTO && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? b64 : null
}
export async function savePhoto(b64) {
  const code = randomBytes(12).toString('hex')
  await redis('SET', photoKey(code), b64)
  return code
}
export const getPhoto = (code) => redis('GET', photoKey(code))
// La foto anterior se borra en un día: alguien puede tener la página abierta con ella
export const retirePhoto = (code) => redis('EXPIRE', photoKey(code), '86400')

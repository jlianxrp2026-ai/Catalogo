// Enlace con el sistema de la tienda (WORLD OF MIA, en otra PC). El sistema manda en existencias y precios.
//  POST  (x-clave-sistema, lo llama sistema/enlace-web cada minuto)
//        { productos: [{ id, nombre, precio, stock }], facturas: [{ pedido, factura } | { pedido, error }] }
//        → pone al día la página y responde { facturar: [...] }: pedidos web entregados que aún no tienen factura
//  GET   (clave del panel) → { conectado, visto, productos, enlaces, facturas }
//  PUT   (clave del panel) → { enlaces: { idSistema: { id, size } | 'no' | null } }
//        o { aceptar: código } (conecta la PC que muestra ese código)  o  { desconectar: true }
//  Para conectarse, la PC crea su propia clave y manda solo la huella: POST { vincular: huella } hasta que el panel la acepta
import { createHash, timingSafeEqual } from 'node:crypto'
import { allOrders, dbConfigured, isLocked, json, panelGuard, redis, registerFail } from './_db.js'
import { allChanges, BASE, saveChange } from './_catalogo.js'
import { allStock, fieldOf, setQty } from './_inventario.js'
import { aplicarCambios } from '../src/data/cambios.js'
import { orderTotal } from '../src/pedidos/orders.js'

const CONFIG = 'wf:sistema:config' // { hash, desde }
const FOTO = 'wf:sistema:productos' // { visto, productos }: lo último que mandó la tienda
const ENLACES = 'wf:sistema:enlaces' // idSistema → "idPerfume|presentación" o "no"
const FACTURAS = 'wf:sistema:facturas' // idPedido → { factura, error, at }

const SOLICITUDES = 'wf:sistema:solicitudes' // huella → cuándo la pidió (vence a los 2 minutos sin insistir)

const sha = (s) => createHash('sha256').update(String(s)).digest()
const leer = async (key) => JSON.parse((await redis('GET', key)) || 'null')
const cents = (n) => Math.round(Number(n) * 100)

async function hash(key) {
  const flat = (await redis('HGETALL', key)) || []
  const out = {}
  for (let i = 0; i < flat.length; i += 2) out[flat[i]] = flat[i + 1]
  return out
}
const leerFacturas = async () => Object.fromEntries(Object.entries(await hash(FACTURAS)).map(([k, v]) => [k, JSON.parse(v)]))

function leerProductos(list) {
  if (!Array.isArray(list) || !list.length || list.length > 3000) return null
  const out = list.map((p) => ({ id: p?.id, nombre: String(p?.nombre || '').slice(0, 120), precio: Number(p?.precio), stock: Math.max(0, Math.trunc(Number(p?.stock)) || 0) }))
  return out.every((p) => Number.isInteger(p.id) && p.nombre && Number.isFinite(p.precio) && p.precio >= 0) ? out : null
}

// Pedidos que ya apartaron unidades que el sistema todavía no descontó.
// Los de la página, hasta tener factura; los demás se cobran a mano en la tienda, así que solo mientras se preparan.
const porFacturar = (o, facturas, desde) => o.channel === 'web' && o.status === 'entregado' && !facturas[o.id]?.factura && o.deliveredAt >= desde
const aparta = (o, facturas, desde) => (['preparando', 'listo'].includes(o.status) && !facturas[o.id]?.factura) || porFacturar(o, facturas, desde)

// Arma la factura de un pedido con los productos del sistema, o explica qué falta
function armarFactura(o, porCampo, libres) {
  const items = []
  const usados = new Map()
  let subtotal = 0
  for (const i of o.items) {
    const campo = fieldOf(i.name, i.variant)
    const etiqueta = `${i.name} (${i.variant})`
    const productos = porCampo.get(campo)
    if (!productos) return { error: `Falta enlazar ${etiqueta} con el sistema` }
    let faltan = Math.max(1, Number(i.qty) || 1)
    for (const p of productos) {
      const n = Math.min(faltan, (libres.get(p.id) || 0) - (usados.get(p.id) || 0))
      if (n <= 0) continue
      usados.set(p.id, (usados.get(p.id) || 0) + n)
      items.push({ producto_id: p.id, cantidad: n })
      subtotal += cents(p.precio) * n
      faltan -= n
    }
    if (faltan) return { error: `El sistema no tiene existencia de ${etiqueta}: ingrésalo y la factura se hace sola` }
  }
  // El cargo de contra entrega es del envío: no entra en la factura, solo se anota
  const logistica = o.payment === 'Contra entrega' ? Number(o.logistica) || 0 : 0
  const cobrado = cents(orderTotal(o) - logistica)
  if (!(cobrado > 0)) return { error: 'El pedido no tiene total' }
  if (cobrado > subtotal) return { error: `El pedido se cobró a Q${cobrado / 100} y en el sistema suma Q${subtotal / 100}: revisa el precio` }
  for (const [id, n] of usados) libres.set(id, libres.get(id) - n)
  return {
    pedido: o.id,
    items,
    descuento: (subtotal - cobrado) / 100,
    metodo_pago: /transf|dep/i.test(o.payment) ? 'transferencia' : /tarjeta/i.test(o.payment) ? 'tarjeta' : 'efectivo',
    notas: [`Pedido web #${o.number}`, o.customer?.name, o.customer?.phone, logistica && `Contra entrega: +Q${logistica} de logística aparte`].filter(Boolean).join(' · ').slice(0, 400),
  }
}

// Número corto que se ve igual en la PC y en el panel. enlace.mjs lo calcula de la misma forma.
const codigoDe = (huella) => String(parseInt(huella.slice(0, 12), 16) % 1_000_000).padStart(6, '0')

async function solicitudes() {
  const todas = Object.entries(await hash(SOLICITUDES)).sort((a, b) => Number(b[1]) - Number(a[1]))
  const vigentes = todas.filter(([, at], i) => i < 5 && Date.now() - Number(at) < 2 * 60 * 1000)
  const sobran = todas.filter((s) => !vigentes.includes(s)).map(([h]) => h)
  if (sobran.length) await redis('HDEL', SOLICITUDES, ...sobran)
  return vigentes.map(([huella]) => ({ huella, codigo: codigoDe(huella) }))
}

async function vincular(huella) {
  if (typeof huella !== 'string' || !/^[0-9a-f]{64}$/.test(huella)) return json({ error: 'Datos inválidos' }, 400)
  if ((await leer(CONFIG))?.hash === huella) return json({ aceptada: true })
  await redis('HSET', SOLICITUDES, huella, String(Date.now()))
  await solicitudes()
  return json({ aceptada: false })
}

export async function POST(request) {
  if (!dbConfigured()) return json({ error: 'La página no tiene base de datos' }, 503)
  if (!request.headers.get('x-clave-sistema')) {
    const s = await request.json().catch(() => null)
    if (s?.vincular) return vincular(s.vincular)
    return json({ error: 'Clave incorrecta' }, 401)
  }
  if (await isLocked(request, 'sistema')) return json({ error: 'Demasiados intentos con clave incorrecta. Espera 15 minutos.' }, 429)
  const config = await leer(CONFIG)
  const dada = request.headers.get('x-clave-sistema')
  if (!config?.hash || !dada || !timingSafeEqual(sha(dada), Buffer.from(config.hash, 'hex'))) {
    await registerFail(request, 'sistema')
    return json({ error: 'Clave incorrecta' }, 401)
  }
  const b = await request.json().catch(() => null)
  const productos = leerProductos(b?.productos)
  if (!productos) return json({ error: 'Datos inválidos' }, 400)

  const now = new Date().toISOString()
  const [facturas, enlaces, changes, stock, orders] = await Promise.all([leerFacturas(), hash(ENLACES), allChanges(), allStock(), allOrders()])
  const guardar = async (id, dato) => {
    if (facturas[id]?.factura || (facturas[id]?.error && facturas[id].error === dato.error)) return
    facturas[id] = { ...dato, at: now }
    await redis('HSET', FACTURAS, id, JSON.stringify(facturas[id]))
  }
  for (const f of Array.isArray(b.facturas) ? b.facturas.slice(0, 100) : []) {
    if (!orders.some((o) => o.id === f?.pedido)) continue
    if (/^WOM-\d+$/.test(f.factura)) await guardar(f.pedido, { factura: f.factura })
    else if (f.error) await guardar(f.pedido, { error: String(f.error).slice(0, 200) })
  }

  // Productos del sistema por "perfume|presentación" (primero los que tienen existencia)
  const byId = new Map(aplicarCambios(BASE, changes).map((p) => [p.id, p]))
  const porCampo = new Map()
  const precios = new Map() // id del perfume → { presentación: precio }
  const enlazados = new Set()
  for (const [idSistema, valor] of Object.entries(enlaces)) {
    const [id, size] = valor.split('|')
    const p = byId.get(Number(id))
    if (!p?.options.some((o) => o.size === size)) continue
    const campo = fieldOf(p.name, size)
    enlazados.add(campo)
    const s = productos.find((x) => x.id === Number(idSistema))
    if (!s) continue
    porCampo.set(campo, [...(porCampo.get(campo) || []), s].sort((a, c) => Number(c.stock > 0) - Number(a.stock > 0) || a.id - c.id))
    const manda = porCampo.get(campo)[0]
    if (manda.precio > 0) precios.set(p.id, { ...precios.get(p.id), [size]: manda.precio })
  }

  // Facturas pendientes
  const libres = new Map(productos.map((p) => [p.id, p.stock]))
  const facturar = []
  for (const o of orders.filter((x) => porFacturar(x, facturas, config.desde)).sort((a, c) => a.deliveredAt.localeCompare(c.deliveredAt))) {
    const f = armarFactura(o, porCampo, libres)
    if (f.error) await guardar(o.id, { error: f.error })
    else facturar.push(f)
  }

  // Existencias: lo que hay en la tienda menos lo apartado en pedidos
  const apartado = new Map()
  for (const o of orders.filter((x) => aparta(x, facturas, config.desde))) {
    for (const i of o.items) {
      const campo = fieldOf(i.name, i.variant)
      apartado.set(campo, (apartado.get(campo) || 0) + Math.max(1, Number(i.qty) || 1))
    }
  }
  const actual = new Map(stock.map((s) => [fieldOf(s.name, s.size), s.qty]))
  for (const campo of enlazados) {
    const hay = (porCampo.get(campo) || []).reduce((n, p) => n + p.stock, 0)
    const qty = Math.max(0, hay - (apartado.get(campo) || 0))
    if (actual.get(campo) !== qty && (qty || actual.has(campo))) await setQty(campo, qty)
  }
  // Precios
  for (const [id, nuevos] of precios) {
    const p = byId.get(id)
    if (p.options.every((o) => !(o.size in nuevos) || o.price === nuevos[o.size])) continue
    const prev = changes.find((c) => c.id === id)
    await saveChange({ ...prev, id, prices: { ...prev?.prices, ...nuevos } })
  }

  await redis('SET', FOTO, JSON.stringify({ visto: now, productos }))
  return json({ ok: true, facturar })
}

async function estado() {
  const [config, foto, enlaces, facturas, piden] = await Promise.all([leer(CONFIG), leer(FOTO), hash(ENLACES), leerFacturas(), solicitudes()])
  return json({ conectado: Boolean(config?.hash), visto: foto?.visto || null, productos: foto?.productos || [], enlaces, facturas, solicitudes: piden.map((s) => s.codigo) })
}

export async function GET(request) {
  return (await panelGuard(request)) || estado()
}

export async function PUT(request) {
  const blocked = await panelGuard(request)
  if (blocked) return blocked
  const b = await request.json().catch(() => null)
  if (b?.aceptar) {
    const iguales = (await solicitudes()).filter((s) => s.codigo === b.aceptar)
    if (iguales.length !== 1) return json({ error: 'Ese código ya venció. Vuelve a abrir Configurar_ENLACE_WEB en la PC del sistema.' }, 409)
    // Aquí solo queda la huella de la clave. Los pedidos entregados antes de la primera conexión no se facturan.
    const prev = await leer(CONFIG)
    await redis('SET', CONFIG, JSON.stringify({ hash: iguales[0].huella, desde: prev?.desde || new Date().toISOString() }))
    await redis('DEL', SOLICITUDES)
    return estado()
  }
  if (b?.desconectar === true) {
    const prev = await leer(CONFIG)
    if (prev) await redis('SET', CONFIG, JSON.stringify({ desde: prev.desde }))
    return estado()
  }
  if (!b?.enlaces || typeof b.enlaces !== 'object') return json({ error: 'Datos inválidos' }, 400)
  const byId = new Map(aplicarCambios(BASE, await allChanges()).map((p) => [p.id, p]))
  const cambios = Object.entries(b.enlaces)
  const ok = ([id, v]) => /^\d+$/.test(id) && (v === null || v === 'no' || byId.get(v?.id)?.options.some((o) => o.size === v.size))
  if (!cambios.length || cambios.length > 500 || !cambios.every(ok)) return json({ error: 'Revisa los enlaces' }, 400)
  const set = cambios.filter(([, v]) => v !== null).flatMap(([id, v]) => [id, v === 'no' ? 'no' : `${v.id}|${v.size}`])
  const del = cambios.filter(([, v]) => v === null).map(([id]) => id)
  if (set.length) await redis('HSET', ENLACES, ...set)
  if (del.length) await redis('HDEL', ENLACES, ...del)
  return estado()
}
